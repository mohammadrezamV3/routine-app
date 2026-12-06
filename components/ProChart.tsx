"use client";

import "./pro-chart.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crosshair, Magnet, RefreshCw, X } from "lucide-react";
import type {
  IChartApi, ISeriesApi, SeriesType, UTCTimestamp, LineWidth, MouseEventParams, Time,
} from "lightweight-charts";
import { findSymbol } from "@/lib/marketData/catalog";
import {
  TF_SECONDS, type Candle, type CandlesResponse, type ChartStyle, type IndicatorConfig, type MarketSymbol, type Timeframe,
} from "@/lib/marketData/types";
import { computeIndicator, heikinAshi } from "@/lib/indicators";
import { INDICATOR_META } from "@/lib/indicators/meta";
import {
  INDICATOR_COLORS, loadProChartState, mergeCandles, pollMsFor, saveProChartState, type ProChartState,
} from "@/lib/proChart/state";
import { useTheme } from "./ThemeProvider";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { ProChartToolbar } from "./ProChartToolbar";
import { ProWatchlist } from "./ProWatchlist";
import { ProSymbolSearch } from "./ProSymbolSearch";
import { ProIndicatorsSheet } from "./ProIndicatorsSheet";
import { SegmentedTabs } from "./SegmentedTabs";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";

type LW = typeof import("lightweight-charts");

/** رابط برای فازهای بعد (ترسیم، بک‌تست، هشدار): بعد از اولین لود داده صدا زده می‌شه */
export type ProChartApi = {
  chart: IChartApi;
  container: HTMLElement;
  getMainSeries: () => ISeriesApi<SeriesType> | null;
  getCandles: () => Candle[];
  getSymbol: () => MarketSymbol | undefined;
  getTimeframe: () => Timeframe;
};

/** تب پنل پایین چارت (بک‌تست، هشدارها، ...) */
export type ProChartBottomTab = { id: string; label: string; content: React.ReactNode };

type Props = {
  /** نماد اولیه (مثلا از ?symbol= آدرس)؛ از چیدمان ذخیره‌شده جلو می‌افته */
  initialSymbol?: string;
  /** اگه بدی، با تغییر بیرونی نماد هم‌گام می‌شه (بعد از اولین رندر) */
  symbol?: string;
  onSymbolChange?: (code: string) => void;
  /** جای ابزارهای ترسیم (ستون نازک چپ، زیر حالت‌های نشانگر) */
  leftSlot?: React.ReactNode;
  /** تب‌های پنل پایین؛ خالی = پنل نیست */
  bottomTabs?: ProChartBottomTab[];
  /** روی چارت (مثلا لایه‌ی ترسیم) — کنار legend، با pointer-events خودش */
  overlaySlot?: React.ReactNode;
  onReady?: (api: ProChartApi) => void;
};

type Colors = { text: string; win: string; loss: string; grid: string; cross: string; accent: string; light: boolean };

function readColors(light: boolean): Colors {
  const cs = getComputedStyle(document.body);
  const v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
  return {
    text: v("--muted", "#8A9099"),
    win: v("--pnl-win", "#16C79A"),
    loss: v("--pnl-loss", "#E05252"),
    accent: v("--accent", "#00A86B"),
    grid: light ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.05)",
    cross: light ? "rgba(0,0,0,0.35)" : "rgba(255,255,255,0.35)",
    light,
  };
}

function withAlpha(color: string, a: number): string {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const p2 = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** زمان به وقت محلی کاربر با ارقام انگلیسی */
function fmtTime(sec: number, tf: Timeframe): string {
  const d = new Date(sec * 1000);
  const date = `${p2(d.getDate())} ${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
  return TF_SECONDS[tf] >= 86400 ? date : `${date}  ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
function fmtTick(sec: number, type: number): string {
  const d = new Date(sec * 1000);
  // 0 سال، 1 ماه، 2 روز، 3 ساعت، 4 ساعت با ثانیه
  if (type === 0) return String(d.getFullYear());
  if (type === 1) return MONTHS[d.getMonth()];
  if (type === 2) return String(d.getDate());
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

function toPoint(style: ChartStyle, c: Candle) {
  const time = c.time as UTCTimestamp;
  return style === "line" || style === "area"
    ? { time, value: c.close }
    : { time, open: c.open, high: c.high, low: c.low, close: c.close };
}

function fmtNum(v: number | undefined, digits: number): string {
  return v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

type IndSeries = { cfg: IndicatorConfig; lineIdx: number; key: string; label: string; color: string; histogram: boolean; series: ISeriesApi<SeriesType> };
type Legend = { time: number | null; o?: number; h?: number; l?: number; c?: number; prevClose?: number; vals: Record<string, number | undefined> };

export default function ProChart({ initialSymbol, symbol: symbolProp, onSymbolChange, leftSlot, bottomTabs, overlaySlot, onReady }: Props) {
  const { theme } = useTheme();
  const light = theme === "light";

  // ── وضعیت قابل ذخیره ───────────────────────────────
  const [st, setSt] = useState<ProChartState>(() => {
    const s = loadProChartState();
    const init = findSymbol(initialSymbol);
    return init ? { ...s, symbol: init.code } : s;
  });
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState("");
  const [legend, setLegend] = useState<Legend | null>(null);
  const [cursor, setCursor] = useState<"cross" | "magnet">("cross");
  const [narrow, setNarrow] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [dialog, setDialog] = useState<null | "symbol" | "indicators" | "watchAdd" | "watch">(null);
  const [bottomId, setBottomId] = useState<string | null>(null);
  const [bottomOpen, setBottomOpen] = useState(true);

  const rootRef = useRef<HTMLDivElement>(null);
  const hostElRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const lwRef = useRef<LW | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const volRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const indRef = useRef<IndSeries[]>([]);
  const candlesRef = useRef<Candle[]>([]);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const stRef = useRef(st); stRef.current = st;
  const colorsRef = useRef<Colors | null>(null);
  const reqRef = useRef(0);
  const legendRaf = useRef(0);
  const notifiedRef = useRef<string | null>(null);
  const firstPropRun = useRef(true);
  const apiRef = useRef<ProChartApi | null>(null);

  const symInfo = findSymbol(st.symbol);
  const digits = symInfo?.digits ?? 4;
  const digitsRef = useRef(digits); digitsRef.current = digits;

  const update = useCallback((p: Partial<ProChartState>) => setSt((s) => ({ ...s, ...p })), []);

  // ذخیره‌ی چیدمان
  useEffect(() => { saveProChartState(st); }, [st]);

  // اطلاع به والد از نماد (یک‌بار در شروع و با هر تغییر)
  useEffect(() => {
    if (notifiedRef.current === st.symbol) return;
    notifiedRef.current = st.symbol;
    onSymbolChange?.(st.symbol);
  }, [st.symbol, onSymbolChange]);

  // تغییر بیرونی نماد
  useEffect(() => {
    if (firstPropRun.current) { firstPropRun.current = false; return; }
    if (symbolProp && symbolProp !== notifiedRef.current && findSymbol(symbolProp)) {
      const code = findSymbol(symbolProp)!.code;
      notifiedRef.current = code;
      update({ symbol: code });
    }
  }, [symbolProp, update]);

  // موبایل/دسکتاپ
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);

  // تمام‌صفحه
  useEffect(() => {
    const f = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const host = fullscreen ? rootRef.current : null;

  // ── ساخت چارت (فقط روی همین صفحه، import پویا) ─────────────
  useEffect(() => {
    let cancelled = false;
    let chart: IChartApi | null = null;
    (async () => {
      const lw = await import("lightweight-charts");
      if (cancelled || !hostElRef.current) return;
      lwRef.current = lw;
      const c = readColors(light);
      colorsRef.current = c;
      chart = lw.createChart(hostElRef.current, {
        autoSize: true,
        layout: {
          background: { type: lw.ColorType.Solid, color: "transparent" },
          textColor: c.text,
          fontFamily: "Inter, var(--font-latin), sans-serif",
          fontSize: 11,
          attributionLogo: true,
          panes: { separatorColor: c.grid, separatorHoverColor: withAlpha(c.accent, 0.3), enableResize: true },
        },
        grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
        crosshair: { mode: lw.CrosshairMode.Normal, vertLine: { color: c.cross, labelBackgroundColor: "#3a3f45" }, horzLine: { color: c.cross, labelBackgroundColor: "#3a3f45" } },
        rightPriceScale: { borderVisible: false },
        timeScale: {
          borderVisible: false,
          timeVisible: true,
          secondsVisible: false,
          rightOffset: 6,
          tickMarkFormatter: (t: Time, type: number) => fmtTick(Number(t), type),
        },
        localization: { timeFormatter: (t: Time) => fmtTime(Number(t), stRef.current.tf) },
      });
      chartRef.current = chart;

      chart.subscribeCrosshairMove((p) => {
        cancelAnimationFrame(legendRaf.current);
        legendRaf.current = requestAnimationFrame(() => setLegend(readLegend(p)));
      });
      chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
        if (r && r.from < 25 && hasMoreRef.current && !loadingMoreRef.current && candlesRef.current.length) void loadMore();
      });
      setReady(true);
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(legendRaf.current);
      chart?.remove();
      chartRef.current = null; mainRef.current = null; volRef.current = null; indRef.current = [];
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // تم
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready) return;
    const c = readColors(light);
    colorsRef.current = c;
    chart.applyOptions({
      layout: { textColor: c.text, panes: { separatorColor: c.grid, separatorHoverColor: withAlpha(c.accent, 0.3), enableResize: true } },
      grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
      crosshair: { vertLine: { color: c.cross }, horzLine: { color: c.cross } },
    });
    applyAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [light, ready]);

  // حالت نشانگر
  useEffect(() => {
    const chart = chartRef.current; const lw = lwRef.current;
    if (!chart || !lw) return;
    chart.applyOptions({ crosshair: { mode: cursor === "magnet" ? lw.CrosshairMode.Magnet : lw.CrosshairMode.Normal } });
  }, [cursor, ready]);

  // ── خواندن legend ─────────────────────────────────
  function readLegend(p?: MouseEventParams<Time>): Legend | null {
    const main = mainRef.current;
    if (!main) return null;
    const vals: Record<string, number | undefined> = {};
    let time: number | null = null;
    let o: number | undefined, h: number | undefined, l: number | undefined, c: number | undefined;
    const sd = p?.time != null ? p.seriesData : null;
    if (sd) {
      time = Number(p!.time);
      const d = sd.get(main) as { open?: number; high?: number; low?: number; close?: number; value?: number } | undefined;
      if (d) { o = d.open ?? d.value; h = d.high ?? d.value; l = d.low ?? d.value; c = d.close ?? d.value; }
      for (const s of indRef.current) {
        const v = sd.get(s.series) as { value?: number } | undefined;
        vals[`${s.cfg.id}:${s.key}`] = v?.value;
      }
    } else {
      const arr = main.data() as unknown as { time: number; open?: number; high?: number; low?: number; close?: number; value?: number }[];
      const d = arr[arr.length - 1];
      if (d) { time = Number(d.time); o = d.open ?? d.value; h = d.high ?? d.value; l = d.low ?? d.value; c = d.close ?? d.value; }
      for (const s of indRef.current) {
        const a = s.series.data() as unknown as { value?: number }[];
        for (let i = a.length - 1; i >= 0; i--) { if (a[i].value != null) { vals[`${s.cfg.id}:${s.key}`] = a[i].value; break; } }
      }
    }
    let prevClose: number | undefined;
    if (time != null) {
      const cs = candlesRef.current;
      let lo = 0, hi = cs.length - 1, idx = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (cs[mid].time === time) { idx = mid; break; } if (cs[mid].time < time) lo = mid + 1; else hi = mid - 1; }
      if (idx > 0) prevClose = cs[idx - 1].close;
    }
    return { time, o, h, l, c, prevClose, vals };
  }
  const refreshLegend = useCallback(() => setLegend(readLegend()), []);

  // ── ساخت همه‌ی سری‌ها از روی کندل‌های فعلی ─────────────────
  function applyAll() {
    const chart = chartRef.current; const lw = lwRef.current; const colors = colorsRef.current;
    if (!chart || !lw || !colors) return;
    const { style, volume, indicators } = stRef.current;
    const candles = candlesRef.current;

    for (const s of indRef.current) { try { chart.removeSeries(s.series); } catch { /* */ } }
    if (mainRef.current) { try { chart.removeSeries(mainRef.current); } catch { /* */ } }
    if (volRef.current) { try { chart.removeSeries(volRef.current); } catch { /* */ } }
    indRef.current = []; mainRef.current = null; volRef.current = null;
    while (chart.panes().length > 1) chart.removePane(chart.panes().length - 1);
    if (!candles.length) { setLegend(null); return; }

    const d = digitsRef.current;
    const priceFormat = { type: "price" as const, precision: d, minMove: Number((1 / 10 ** d).toFixed(d)) };
    const base = { priceFormat, lastValueVisible: true, priceLineVisible: true };
    let main: ISeriesApi<SeriesType>;
    const data = style === "heikin" ? heikinAshi(candles) : candles;
    const pts = data.map((c) => toPoint(style, c));
    if (style === "line") {
      main = chart.addSeries(lw.LineSeries, { ...base, color: colors.accent, lineWidth: 2 });
    } else if (style === "area") {
      main = chart.addSeries(lw.AreaSeries, { ...base, lineColor: colors.accent, topColor: withAlpha(colors.accent, 0.35), bottomColor: withAlpha(colors.accent, 0) , lineWidth: 2 });
    } else if (style === "bars") {
      main = chart.addSeries(lw.BarSeries, { ...base, upColor: colors.win, downColor: colors.loss });
    } else {
      const hollow = style === "hollow";
      main = chart.addSeries(lw.CandlestickSeries, {
        ...base,
        upColor: hollow ? "transparent" : colors.win, downColor: colors.loss,
        borderUpColor: colors.win, borderDownColor: colors.loss, wickUpColor: colors.win, wickDownColor: colors.loss,
      });
    }
    main.setData(pts as never);
    mainRef.current = main;

    const hasVol = volume && candles.some((c) => (c.volume ?? 0) > 0);
    main.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: hasVol ? 0.22 : 0.08 } });
    if (hasVol) {
      const vol = chart.addSeries(lw.HistogramSeries, { priceFormat: { type: "volume" }, priceScaleId: "pc-vol", lastValueVisible: false, priceLineVisible: false });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      vol.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, value: c.volume ?? 0, color: withAlpha(c.close >= c.open ? colors.win : colors.loss, 0.35) })));
      volRef.current = vol;
    }

    // شاخص‌ها
    let pane = 1;
    const made: IndSeries[] = [];
    indicators.forEach((cfg, ci) => {
      if (cfg.hidden || !INDICATOR_META[cfg.kind]) return;
      let out;
      try { out = computeIndicator(cfg.kind, candles, cfg.params); } catch { return; }
      const idx = out.overlay ? 0 : pane++;
      let first: ISeriesApi<SeriesType> | null = null;
      out.lines.forEach((line, li) => {
        const color = li === 0 && cfg.color ? cfg.color : INDICATOR_COLORS[(ci + li) % INDICATOR_COLORS.length];
        const fmt = { priceFormat: { type: "price" as const, precision: out.overlay ? d : 2, minMove: out.overlay ? priceFormat.minMove : 0.01 } };
        const s = line.histogram
          ? chart.addSeries(lw.HistogramSeries, { ...fmt, lastValueVisible: false, priceLineVisible: false }, idx)
          : chart.addSeries(lw.LineSeries, { ...fmt, color, lineWidth: (out.overlay ? 2 : 1.5) as LineWidth, lastValueVisible: !out.overlay, priceLineVisible: false, crosshairMarkerVisible: false }, idx);
        s.setData(indPoints(line.values, candles, line.histogram ?? false, colors, color) as never);
        if (!first) first = s;
        made.push({ cfg, lineIdx: li, key: line.key, label: line.label, color, histogram: !!line.histogram, series: s });
      });
      if (!out.overlay && first && out.levels) {
        for (const lv of out.levels) (first as ISeriesApi<SeriesType>).createPriceLine({ price: lv, color: colors.text, lineStyle: lw.LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
      }
    });
    indRef.current = made;
    const panes = chart.panes();
    panes.forEach((p, i) => p.setStretchFactor(i === 0 ? 1 : 0.32));
    refreshLegend();
  }

  // سری‌های شاخص: نقطه‌ها (null = فضای خالی)
  function indPoints(values: (number | null)[], candles: Candle[], hist: boolean, colors: Colors, color: string) {
    return candles.map((c, i) => {
      const v = values[i];
      if (v == null || !Number.isFinite(v)) return { time: c.time as UTCTimestamp };
      return hist ? { time: c.time as UTCTimestamp, value: v, color: withAlpha(v >= 0 ? colors.win : colors.loss, 0.7) } : { time: c.time as UTCTimestamp, value: v, ...(color ? {} : {}) };
    });
  }

  // ── گرفتن کندل‌ها ───────────────────────────────────
  async function fetchCandles(symbol: string, tf: Timeframe, to?: number, signal?: AbortSignal): Promise<CandlesResponse> {
    const qs = new URLSearchParams({ symbol, tf });
    if (to) qs.set("to", String(to));
    const r = await fetch(`/api/market/candles?${qs}`, { signal });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as CandlesResponse;
  }

  const load = useCallback(async () => {
    const chart = chartRef.current;
    if (!chart) return;
    const { symbol, tf } = stRef.current;
    const my = ++reqRef.current;
    setLoading(true); setError(null);
    try {
      const res = await fetchCandles(symbol, tf);
      if (reqRef.current !== my) return;
      candlesRef.current = mergeCandles([], res.candles || []);
      hasMoreRef.current = !!res.hasMore;
      setSource(res.source || "");
      applyAll();
      const n = candlesRef.current.length;
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 120), to: n + 6 });
      if (!apiRef.current) {
        apiRef.current = {
          chart, container: hostElRef.current!,
          getMainSeries: () => mainRef.current, getCandles: () => candlesRef.current,
          getSymbol: () => findSymbol(stRef.current.symbol), getTimeframe: () => stRef.current.tf,
        };
        onReady?.(apiRef.current);
      }
      if (!n) setError(tr("داده‌ای برای این نماد نیست", "No data for this symbol"));
    } catch {
      if (reqRef.current === my) { candlesRef.current = []; applyAll(); setError(tr("دریافت داده ممکن نشد", "Couldn't load data")); }
    } finally {
      if (reqRef.current === my) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadMore() {
    const chart = chartRef.current;
    const first = candlesRef.current[0];
    if (!chart || !first || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    const my = reqRef.current;
    const { symbol, tf } = stRef.current;
    try {
      const res = await fetchCandles(symbol, tf, first.time - 1);
      if (reqRef.current !== my) return;
      const before = candlesRef.current.length;
      candlesRef.current = mergeCandles(candlesRef.current, res.candles || []);
      const added = candlesRef.current.length - before;
      hasMoreRef.current = !!res.hasMore && added > 0;
      if (added > 0) {
        const ts = chart.timeScale();
        const range = ts.getVisibleLogicalRange();
        applyAll();
        // اندیس‌ها به اندازه‌ی کندل‌های اضافه‌شده جلو می‌رن؛ نمای کاربر ثابت می‌مونه
        if (range) ts.setVisibleLogicalRange({ from: range.from + added, to: range.to + added });
      }
    } catch { /* دفعه‌ی بعد دوباره */ } finally { loadingMoreRef.current = false; }
  }

  // لود با تغییر نماد یا تایم‌فریم
  useEffect(() => { if (ready) void load(); }, [ready, st.symbol, st.tf, load]);
  // بازسازی با تغییر ظاهر/شاخص/حجم
  useEffect(() => { if (ready) applyAll(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [st.style, st.indicators, st.volume]);

  // ── کندل زنده ───────────────────────────────────────
  useEffect(() => {
    if (!ready) return;
    let stopped = false;
    let busy = false;
    const tick = async () => {
      if (document.hidden || busy || loading || !candlesRef.current.length) return;
      busy = true;
      const { symbol, tf } = stRef.current;
      const my = reqRef.current;
      try {
        const res = await fetchCandles(symbol, tf);
        if (stopped || reqRef.current !== my || !res.candles?.length) return;
        const cur = candlesRef.current;
        const lastT = cur[cur.length - 1].time;
        const fresh = res.candles.filter((c) => c.time >= lastT);
        if (!fresh.length) return;
        const startIdx = cur.length - 1;
        candlesRef.current = mergeCandles(cur, fresh);
        applyTail(startIdx);
      } catch { /* بی‌صدا؛ دفعه‌ی بعد */ } finally { busy = false; }
    };
    const t = setInterval(tick, pollMsFor(st.tf));
    const vis = () => { if (!document.hidden) void tick(); };
    document.addEventListener("visibilitychange", vis);
    return () => { stopped = true; clearInterval(t); document.removeEventListener("visibilitychange", vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, st.symbol, st.tf, loading]);

  function applyTail(startIdx: number) {
    const main = mainRef.current; const colors = colorsRef.current;
    const candles = candlesRef.current;
    if (!main || !colors) return;
    const { style } = stRef.current;
    const data = style === "heikin" ? heikinAshi(candles) : candles;
    for (let i = Math.max(0, startIdx); i < data.length; i++) main.update(toPoint(style, data[i]) as never);
    if (volRef.current) {
      for (let i = Math.max(0, startIdx); i < candles.length; i++) {
        const c = candles[i];
        volRef.current.update({ time: c.time as UTCTimestamp, value: c.volume ?? 0, color: withAlpha(c.close >= c.open ? colors.win : colors.loss, 0.35) } as never);
      }
    }
    const byCfg = new Map<string, ReturnType<typeof computeIndicator>>();
    for (const s of indRef.current) {
      let out = byCfg.get(s.cfg.id);
      if (!out) { try { out = computeIndicator(s.cfg.kind, candles, s.cfg.params); byCfg.set(s.cfg.id, out); } catch { continue; } }
      const line = out.lines[s.lineIdx];
      if (!line) continue;
      const pts = indPoints(line.values, candles, s.histogram, colors, s.color);
      for (let i = Math.max(0, startIdx); i < pts.length; i++) s.series.update(pts[i] as never);
    }
    refreshLegend();
  }

  // ── اقدام‌ها ───────────────────────────────────────
  const shot = () => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      chart.takeScreenshot().toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `${stRef.current.symbol}-${stRef.current.tf}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      });
    } catch { /* */ }
  };
  const toggleFullscreen = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => {});
  };

  const addWatch = (code: string) => update({ watchlist: st.watchlist.includes(code) ? st.watchlist : [...st.watchlist, code] });
  const tabs = bottomTabs ?? [];
  const activeTab = tabs.find((t) => t.id === bottomId) ?? tabs[0];
  const watchPanel = (
    <ProWatchlist
      symbols={st.watchlist}
      active={st.symbol}
      onSelect={(code) => { update({ symbol: code }); if (narrow) setDialog(null); }}
      onAdd={() => setDialog("watchAdd")}
      onRemove={(code) => update({ watchlist: st.watchlist.filter((c) => c !== code) })}
    />
  );

  // legend render
  const lgd = legend;
  const chg = lgd?.c != null && lgd.prevClose != null ? lgd.c - lgd.prevClose : null;
  const chgPct = chg != null && lgd?.prevClose ? (chg / lgd.prevClose) * 100 : null;
  const up = (chg ?? (lgd?.c != null && lgd.o != null ? lgd.c - lgd.o : 0)) >= 0;
  const indLegend = useMemo(() => {
    const seen = new Set<string>();
    return indRef.current.filter((s) => { if (seen.has(s.cfg.id + s.lineIdx)) return false; seen.add(s.cfg.id + s.lineIdx); return true; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legend, st.indicators]);

  return (
    <div className={`pc-root${fullscreen ? " is-full" : ""}${narrow ? " is-narrow" : ""}`} ref={rootRef}>
      <ProChartToolbar
        host={host}
        symbol={st.symbol}
        tf={st.tf}
        style={st.style}
        volume={st.volume}
        fullscreen={fullscreen}
        watchOpen={narrow ? dialog === "watch" : st.showWatchlist}
        indicatorCount={st.indicators.length}
        onOpenSymbol={() => setDialog("symbol")}
        onTf={(tf) => update({ tf })}
        onStyle={(style) => update({ style })}
        onOpenIndicators={() => setDialog("indicators")}
        onVolume={() => update({ volume: !st.volume })}
        onScreenshot={shot}
        onFullscreen={toggleFullscreen}
        onWatch={() => (narrow ? setDialog(dialog === "watch" ? null : "watch") : update({ showWatchlist: !st.showWatchlist }))}
      />

      <div className="pc-body">
        <div className="pc-left" data-slot="left-tools" aria-label={tr("ابزارها", "Tools")}>
          <button type="button" className={`btn btn-icon btn-bare btn-sm ${cursor === "cross" ? "btn-tonal" : ""}`} aria-pressed={cursor === "cross"} aria-label={tr("نشانگر آزاد", "Free crosshair")} onClick={() => setCursor("cross")}><Crosshair size={16} /></button>
          <button type="button" className={`btn btn-icon btn-bare btn-sm ${cursor === "magnet" ? "btn-tonal" : ""}`} aria-pressed={cursor === "magnet"} aria-label={tr("نشانگر چسبان به قیمت", "Magnet crosshair")} onClick={() => setCursor("magnet")}><Magnet size={16} /></button>
          {leftSlot && <><span className="pc-left-sep" aria-hidden />{leftSlot}</>}
        </div>

        <div className="pc-center">
          <div className="pc-chartwrap">
            <div className="pc-chart" ref={hostElRef} dir="ltr" />
            {lgd && (
              <div className="pc-legend" dir="ltr">
                <div className="pc-legend-main">
                  <b>{st.symbol}</b><span>{st.tf}</span>
                  {lgd.o != null && (
                    <span className={`pc-ohlc ${up ? "is-up" : "is-down"}`}>
                      <i>O</i>{fmtNum(lgd.o, digits)} <i>H</i>{fmtNum(lgd.h, digits)} <i>L</i>{fmtNum(lgd.l, digits)} <i>C</i>{fmtNum(lgd.c, digits)}
                      {chg != null && <> {chg >= 0 ? "+" : ""}{fmtNum(chg, digits)} ({chgPct! >= 0 ? "+" : ""}{chgPct!.toFixed(2)}%)</>}
                    </span>
                  )}
                </div>
                {indLegend.map((s) => (
                  <div key={s.cfg.id + s.lineIdx} className="pc-legend-ind" style={{ color: s.color }}>
                    {s.lineIdx === 0 ? INDICATOR_META[s.cfg.kind].label : ""} <em>{s.label}</em> {fmtNum(lgd.vals[`${s.cfg.id}:${s.key}`], 2)}
                  </div>
                ))}
              </div>
            )}
            {overlaySlot}
            {loading && <div className="pc-state" role="status"><Spinner size={22} label={null} /></div>}
            {!loading && error && (
              <div className="pc-state pc-state-err" role="alert">
                <p>{error}</p>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}><RefreshCw size={14} />{tr("تلاش دوباره", "Retry")}</button>
              </div>
            )}
          </div>

          {tabs.length > 0 && (
            <div className="pc-bottom" data-slot="bottom-panel">
              <div className="pc-bottom-bar">
                <SegmentedTabs<string>
                  options={tabs.map((t) => ({ value: t.id, label: t.label }))}
                  active={activeTab?.id ?? null}
                  onChange={(v) => { setBottomId(v); setBottomOpen(true); }}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBottomOpen((o) => !o)}>{bottomOpen ? tr("بستن", "Hide") : tr("باز کردن", "Show")}</button>
              </div>
              {bottomOpen && activeTab && <div className="pc-bottom-body">{activeTab.content}</div>}
            </div>
          )}

          <div className="pc-foot">
            {source && <span>{tr("منبع داده", "Data")}: {source}</span>}
            <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">Charts by TradingView</a>
          </div>
        </div>

        {!narrow && st.showWatchlist && watchPanel}
      </div>

      {dialog === "symbol" && <ProSymbolSearch host={host} current={st.symbol} onPick={(code) => update({ symbol: code })} onClose={() => setDialog(null)} />}
      {dialog === "watchAdd" && <ProSymbolSearch host={host} title={tr("افزودن به واچ‌لیست", "Add to watchlist")} onPick={addWatch} onClose={() => setDialog(narrow ? "watch" : null)} />}
      {dialog === "indicators" && <ProIndicatorsSheet host={host} indicators={st.indicators} onChange={(indicators) => update({ indicators })} onClose={() => setDialog(null)} />}
      {dialog === "watch" && narrow && <WatchSheet host={host} onClose={() => setDialog(null)}>{watchPanel}</WatchSheet>}
    </div>
  );
}

function WatchSheet({ host, onClose, children }: { host: HTMLElement | null; onClose: () => void; children: React.ReactNode }) {
  useLockBodyScroll(true);
  return createPortal(
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog pc-sheet" role="dialog" aria-label={tr("واچ‌لیست", "Watchlist")}>
        <div className="pc-dialog-head">
          <span />
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </>,
    host ?? document.body,
  );
}
