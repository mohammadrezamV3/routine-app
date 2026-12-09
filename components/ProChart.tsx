"use client";

import "./pro-chart.css";
import "./pro-countdown.css";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { ChevronDown, ChevronsRight, ChevronUp, Copy, Eye, EyeOff, Library, List, Lock, LockOpen, Maximize2, Minimize2, RefreshCw, Settings, Trash2, X, ZoomIn, ZoomOut } from "lucide-react";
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
  INDICATOR_COLORS, LIVE_POLL_MS, loadProChartState, mergeCandles, newIndicatorId, nextLivePollDelay, saveProChartState, type ProChartState,
} from "@/lib/proChart/state";
import { useTheme } from "./ThemeProvider";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { ProChartToolbar } from "./ProChartToolbar";
import type { CustomIndicatorsApi } from "./useCustomIndicators";
import { ProCommunityIndicators } from "./ProCommunityIndicators";
import type { IndicatorKind } from "@/lib/marketData/types";
import { ProDrawingLayer } from "./ProDrawingLayer";
import { drawToolMeta, ProDrawCompact, ProDrawToolbar } from "./ProDrawToolbar";
import { DrawingStore } from "@/lib/proChart/drawStore";
import { sanitizeDrawings } from "@/lib/proChart/layoutInput";
import { flushChartLayout, getChartLayout, getSetting, saveChartLayout, setSetting } from "@/lib/storage";
import {
  backgroundCss, candleColors, CHART_SETTINGS_KEY, DEFAULT_CHART_SETTINGS, normalizeChartSettings, type ChartSettings,
} from "@/lib/proChart/chartSettings";
import { fmtCloseIn, nextBarClose } from "@/lib/proChart/barClose";
import { loadTermState, saveTermState, TERM_LIMITS, type TermState } from "@/lib/proChart/termState";
import type { DrawingTool } from "@/lib/marketData/types";
import { ProWatchlist } from "./ProWatchlist";
import { ProSymbolSearch } from "./ProSymbolSearch";
import { ProIndicatorsSheet } from "./ProIndicatorsSheet";
import { SegmentedTabs } from "./SegmentedTabs";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";

const ProChartSettingsDialog = dynamic(() => import("./ProChartSettings").then((m) => m.ProChartSettingsDialog), { ssr: false });
const ProDrawingSettingsDialog = dynamic(() => import("./ProDrawingSettings").then((m) => m.ProDrawingSettingsDialog), { ssr: false });

type LW = typeof import("lightweight-charts");

/** رابط برای فازهای بعد (ترسیم، بک‌تست، هشدار): بعد از اولین لود داده صدا زده می‌شه */
export type ProChartApi = {
  chart: IChartApi;
  container: HTMLElement;
  getMainSeries: () => ISeriesApi<SeriesType> | null;
  getCandles: () => Candle[];
  getSymbol: () => MarketSymbol | undefined;
  getTimeframe: () => Timeframe;
  /** پنجره‌ی تنظیمات چارت (از منوی راست‌کلیک) */
  openSettings?: () => void;
  getSettings?: () => ChartSettings;
  updateSettings?: (p: (s: ChartSettings) => ChartSettings) => void;
};

/** تب ریل کناری ترمینال (هشدار، ژورنال، تقویم، گفت‌وگو، ...) — واچ‌لیست همیشه اولین تب داخلیه */
export type ProRailTab = { id: string; label: string; icon: React.ReactNode; content: React.ReactNode | ((host: HTMLElement | null) => React.ReactNode); badge?: number };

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
  /** تب‌های ریل کناری بعد از واچ‌لیست */
  rail?: ProRailTab[];
  /** اندیکاتورهای سفارشی (useCustomIndicators): تب‌های جامعه/من در پنجره‌ی شاخص‌ها و کتابخانه در ریل */
  customInd?: CustomIndicatorsApi;
  /** اگه null نیست به‌جای کندل‌های واقعی رندر می‌شه؛ پولینگ زنده و صفحه‌بندی تاریخچه متوقف */
  replayCandles?: Candle[] | null;
  replayActive?: boolean;
  onReplayToggle?: () => void;
  /** درخواست باز شدن یک تب پنل پایین (n برای تکرار درخواست یکسان عوض می‌شه) */
  bottomRequest?: { id: string; n: number } | null;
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

/** گزینه‌های ظاهری چارت از روی رنگ‌های تم و تنظیمات کاربر */
function chartLook(lw: LW, c: Colors, cs: ChartSettings) {
  const k = cs.canvas;
  const grid = (on: boolean, col: string | null) => ({ visible: on, color: col ?? c.grid });
  const ls = k.crossStyle === "solid" ? lw.LineStyle.Solid : k.crossStyle === "dotted" ? lw.LineStyle.Dotted : lw.LineStyle.Dashed;
  const cross = k.crossColor ?? c.cross;
  const mode = cs.scale.mode === "log" ? lw.PriceScaleMode.Logarithmic : cs.scale.mode === "percent" ? lw.PriceScaleMode.Percentage : lw.PriceScaleMode.Normal;
  const crossMode = cs.magnet === "strong" ? lw.CrosshairMode.MagnetOHLC : cs.magnet === "weak" ? lw.CrosshairMode.Magnet : lw.CrosshairMode.Normal;
  return {
    layout: { textColor: k.textColor ?? c.text, fontSize: k.fontSize, panes: { separatorColor: c.grid, separatorHoverColor: withAlpha(c.accent, 0.3), enableResize: true } },
    grid: { vertLines: grid(k.vGrid, k.vGridColor), horzLines: grid(k.hGrid, k.hGridColor) },
    crosshair: { mode: crossMode, vertLine: { color: cross, style: ls }, horzLine: { color: cross, style: ls } },
    rightPriceScale: { visible: cs.scale.side === "right", mode, borderVisible: false },
    leftPriceScale: { visible: cs.scale.side === "left", mode, borderVisible: false },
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

function fmtVol(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  return String(Math.round(v));
}

function fmtNum(v: number | undefined, digits: number): string {
  return v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

type IndSeries = { cfg: IndicatorConfig; lineIdx: number; key: string; label: string; color: string; histogram: boolean; series: ISeriesApi<SeriesType> };
type Legend = { time: number | null; o?: number; h?: number; l?: number; c?: number; prevClose?: number; vals: Record<string, number | undefined> };

export default function ProChart({ initialSymbol, symbol: symbolProp, onSymbolChange, leftSlot, bottomTabs, overlaySlot, onReady, rail, customInd, replayCandles, replayActive, onReplayToggle, bottomRequest }: Props) {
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
  const [cs, setCs] = useState<ChartSettings>(DEFAULT_CHART_SETTINGS);
  const csRef = useRef(cs); csRef.current = cs;
  const csLoaded = useRef(false);
  const [csOpen, setCsOpen] = useState(false);
  const [drawSetId, setDrawSetId] = useState<string | null>(null);
  const [drawMenu, setDrawMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [narrow, setNarrow] = useState(false);
  const [realFull, setRealFull] = useState(false);
  const [pseudoFull, setPseudoFull] = useState(false);
  const [dialog, setDialog] = useState<null | "symbol" | "indicators" | "watchAdd">(null);
  const [favs, setFavs] = useState<DrawingTool[]>([]);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem("arion:proDrawFav") || "[]"); if (Array.isArray(v)) setFavs((v as DrawingTool[]).filter((x) => typeof x === "string").slice(0, 8)); } catch { /* */ } }, []);
  const toggleFav = (t: DrawingTool) => setFavs((f) => { const n = f.includes(t) ? f.filter((x) => x !== t) : [...f, t].slice(-8); try { localStorage.setItem("arion:proDrawFav", JSON.stringify(n)); } catch { /* */ } return n; });
  const [typed, setTyped] = useState("");
  const [indTab, setIndTab] = useState<"active" | "builtin">("builtin");
  const cdRef = useRef<HTMLDivElement>(null);
  const [bottomId, setBottomId] = useState<string | null>(null);
  const [bottomMax, setBottomMax] = useState(false);
  const [term, setTerm] = useState<TermState>(() => loadTermState());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [visited, setVisited] = useState<Set<string>>(() => new Set([loadTermState().railTab]));
  const [tool, setTool] = useState<DrawingTool | null>(null);
  const [keepTool, setKeepTool] = useState(false);
  const [autoScale, setAutoScale] = useState(true);
  const [, setLayoutTick] = useState(0);
  const storeRef = useRef<DrawingStore | null>(null);
  if (!storeRef.current) storeRef.current = new DrawingStore();
  const store = storeRef.current;
  const storeVer = useSyncExternalStore(store.subscribe, store.getVersion, () => 0);
  const replayRef = useRef<Candle[] | null>(null);
  replayRef.current = replayCandles ?? null;
  const prevReplayRef = useRef<Candle[] | null>(null);
  const rootHover = useRef(false);
  const layoutSymRef = useRef<string | null>(null);
  const lastSavedRef = useRef("");
  const bottomOpen = term.bottomOpen;
  useEffect(() => { if (bottomRequest) { setBottomId(bottomRequest.id); setTerm((t) => ({ ...t, bottomOpen: true })); } }, [bottomRequest]);
  const setBottomOpen = (f: (o: boolean) => boolean) => setTerm((t) => ({ ...t, bottomOpen: f(t.bottomOpen) }));
  const fullscreen = realFull || pseudoFull;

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
  const dialogRef = useRef<string | null>(null);
  const colorsRef = useRef<Colors | null>(null);
  const reqRef = useRef(0);
  /** «نماد|تایم‌فریم» کندل‌های داخل candlesRef؛ null = در حال بارگیری. آپدیت زنده فقط وقتی با نماد فعلی بخونه کار می‌کنه */
  const dataKeyRef = useRef<string | null>(null);
  const loadAcRef = useRef<AbortController | null>(null);
  const loadingRef = useRef(true);
  const sessionEndRef = useRef<number | undefined>(undefined);
  const cdPaintRef = useRef<((text: boolean) => void) | null>(null);
  const measureRef = useRef<CanvasRenderingContext2D | null>(null);
  const legendRaf = useRef(0);
  const notifiedRef = useRef<string | null>(null);
  const firstPropRun = useRef(true);
  const apiRef = useRef<ProChartApi | null>(null);

  /** کندل‌هایی که واقعا روی چارت نمایش داده می‌شن (بازپخش یا واقعی) */
  const viewCandles = () => replayRef.current ?? candlesRef.current;

  useEffect(() => { saveTermState(term); }, [term]);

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
    const f = () => setRealFull(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  useLockBodyScroll(pseudoFull);
  useEffect(() => {
    if (!pseudoFull) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setPseudoFull(false); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [pseudoFull]);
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
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
        handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true } },
        kineticScroll: { touch: true, mouse: true },
        rightPriceScale: { borderVisible: false },
        leftPriceScale: { visible: false, borderVisible: false },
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
      chart.applyOptions(chartLook(lw, c, csRef.current));

      chart.subscribeCrosshairMove((p) => {
        cancelAnimationFrame(legendRaf.current);
        legendRaf.current = requestAnimationFrame(() => { const n = readLegend(p); setLegend((prev) => (prev && n && prev.time === n.time && prev.c === n.c && prev.o === n.o ? prev : n)); });
      });
      chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
        if (r && r.from < 25 && hasMoreRef.current && !loadingMoreRef.current && !replayRef.current && candlesRef.current.length) void loadMore();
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

  // ظاهر چارت: تم + تنظیمات کاربر (زنده)
  useEffect(() => {
    const chart = chartRef.current; const lw = lwRef.current;
    if (!chart || !lw || !ready) return;
    const c = readColors(light);
    colorsRef.current = c;
    chart.applyOptions(chartLook(lw, c, cs));
    const t = setTimeout(() => {
      const range = chart.timeScale().getVisibleLogicalRange();
      applyAll();
      if (range) chart.timeScale().setVisibleLogicalRange(range);
    }, 90);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [light, ready, cs]);

  // تنظیمات: خواندن اولیه (کاربر/مهمان) و ذخیره‌ی با تاخیر
  useEffect(() => {
    let cancel = false;
    void getSetting<unknown>(CHART_SETTINGS_KEY, null).then((v) => {
      if (cancel) return;
      if (v) setCs(normalizeChartSettings(v));
      csLoaded.current = true;
    });
    return () => { cancel = true; };
  }, []);
  useEffect(() => {
    if (!csLoaded.current) return;
    const t = setTimeout(() => { void setSetting(CHART_SETTINGS_KEY, cs); }, 600);
    return () => clearTimeout(t);
  }, [cs]);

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
      const cs = viewCandles();
      let lo = 0, hi = cs.length - 1, idx = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (cs[mid].time === time) { idx = mid; break; } if (cs[mid].time < time) lo = mid + 1; else hi = mid - 1; }
      if (idx > 0) prevClose = cs[idx - 1].close;
    }
    return { time, o, h, l, c, prevClose, vals };
  }
  const refreshLegend = useCallback(() => setLegend(readLegend()), []);

  // ── ساخت همه‌ی سری‌ها از روی کندل‌های فعلی ─────────────────
  function applyAll() {
    const chart = chartRef.current; const lw = lwRef.current; const colors0 = colorsRef.current;
    if (!chart || !lw || !colors0) return;
    const { style, volume, indicators } = stRef.current;
    const candles = viewCandles();

    for (const s of indRef.current) { try { chart.removeSeries(s.series); } catch { /* */ } }
    if (mainRef.current) { try { chart.removeSeries(mainRef.current); } catch { /* */ } }
    if (volRef.current) { try { chart.removeSeries(volRef.current); } catch { /* */ } }
    indRef.current = []; mainRef.current = null; volRef.current = null;
    while (chart.panes().length > 1) chart.removePane(chart.panes().length - 1);
    if (!candles.length) { setLegend(null); return; }

    const cset = csRef.current;
    const side = cset.scale.side;
    const d = cset.precision ?? digitsRef.current;
    const upC = cset.candle.upBody, downC = cset.candle.downBody;
    const colors = { ...colors0, win: upC, loss: downC };
    const priceFormat = { type: "price" as const, precision: d, minMove: Number((1 / 10 ** d).toFixed(d)) };
    const base = { priceFormat, lastValueVisible: cset.scale.lastLabel, priceLineVisible: cset.scale.lastLabel, priceScaleId: side };
    const lineCol = cset.lineColor ?? colors.accent;
    let main: ISeriesApi<SeriesType>;
    const data = style === "heikin" ? heikinAshi(candles) : candles;
    const pts = data.map((c) => toPoint(style, c));
    if (style === "line") {
      main = chart.addSeries(lw.LineSeries, { ...base, color: lineCol, lineWidth: 2 });
    } else if (style === "area") {
      main = chart.addSeries(lw.AreaSeries, { ...base, lineColor: lineCol, topColor: withAlpha(lineCol, 0.35), bottomColor: withAlpha(lineCol, 0), lineWidth: 2 });
    } else if (style === "bars") {
      main = chart.addSeries(lw.BarSeries, { ...base, upColor: upC, downColor: downC });
    } else {
      const hollow = style === "hollow";
      const cc = candleColors(cset);
      main = chart.addSeries(lw.CandlestickSeries, { ...base, ...cc, ...(hollow ? { upColor: "rgba(0,0,0,0)" } : {}) });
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
        const fmt = { priceFormat: { type: "price" as const, precision: out.overlay ? d : 2, minMove: out.overlay ? priceFormat.minMove : 0.01 }, ...(out.overlay ? { priceScaleId: side } : {}) };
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
  async function fetchCandles(symbol: string, tf: Timeframe, o: { to?: number; tail?: boolean; signal?: AbortSignal } = {}): Promise<CandlesResponse> {
    const qs = new URLSearchParams({ symbol, tf });
    if (o.tail) qs.set("tail", "1");
    else if (o.to) qs.set("to", String(o.to));
    const r = await fetch(`/api/market/candles?${qs}`, { signal: o.signal });
    if (!r.ok) {
      const e = new Error(String(r.status)) as Error & { status: number; retryAfter: number };
      e.status = r.status;
      e.retryAfter = Number(r.headers.get("Retry-After")) || 0;
      throw e;
    }
    return (await r.json()) as CandlesResponse;
  }

  const load = useCallback(async () => {
    const chart = chartRef.current;
    if (!chart) return;
    const { symbol, tf } = stRef.current;
    const my = ++reqRef.current;
    // درخواست قبلی (نماد/تایم‌فریم قبلی) لغو می‌شه و جوابش هیچ‌وقت چیزی رو عوض نمی‌کنه
    loadAcRef.current?.abort();
    const ac = new AbortController();
    loadAcRef.current = ac;
    dataKeyRef.current = null;
    loadingRef.current = true;
    setLoading(true); setError(null);
    try {
      const res = await fetchCandles(symbol, tf, { signal: ac.signal });
      if (reqRef.current !== my) return;
      candlesRef.current = mergeCandles([], res.candles || []);
      sessionEndRef.current = res.sessionEnd;
      hasMoreRef.current = !!res.hasMore;
      dataKeyRef.current = `${symbol}|${tf}`;
      setSource(res.source || "");
      applyAll();
      const n = candlesRef.current.length;
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 120), to: n + 6 });
      if (!apiRef.current) {
        apiRef.current = {
          chart, container: hostElRef.current!,
          getMainSeries: () => mainRef.current, getCandles: () => candlesRef.current,
          getSymbol: () => findSymbol(stRef.current.symbol), getTimeframe: () => stRef.current.tf,
          openSettings: () => setCsOpen(true), getSettings: () => csRef.current, updateSettings: (f) => setCs(f),
        };
        onReady?.(apiRef.current);
      }
      if (!n) setError(tr("داده‌ای برای این نماد نیست", "No data for this symbol"));
    } catch {
      if (reqRef.current === my) { candlesRef.current = []; dataKeyRef.current = `${symbol}|${tf}`; applyAll(); setError(tr("دریافت داده ممکن نشد", "Couldn't load data")); }
    } finally {
      if (reqRef.current === my) { loadingRef.current = false; setLoading(false); }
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
      const res = await fetchCandles(symbol, tf, { to: first.time - 1 });
      if (reqRef.current !== my || dataKeyRef.current !== `${symbol}|${tf}`) return;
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

  // ── بازپخش: کندل‌های نمایشی عوض می‌شن ──────────────
  useEffect(() => {
    const prev = prevReplayRef.current;
    prevReplayRef.current = replayCandles ?? null;
    const chart = chartRef.current;
    if (!ready || !chart || prev === (replayCandles ?? null)) return;
    if (replayCandles && prev && replayCandles.length === prev.length + 1 && prev.length && prev[prev.length - 1].time === replayCandles[prev.length - 1].time) {
      applyTail(prev.length - 1);
      return;
    }
    const range = chart.timeScale().getVisibleLogicalRange();
    applyAll();
    if (range) chart.timeScale().setVisibleLogicalRange(range);
    // بعد از بازپخش کندل‌های واقعی ممکنه عقب باشن (آپدیت زنده متوقف بود): یک بارگیری تازه
    if (prev && !replayCandles) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayCandles, ready]);

  // ── چیدمان ذخیره‌شده‌ی هر نماد: ترسیم‌ها (+ شاخص‌ها و سبک) ──────
  const persist = useCallback(() => {
    const sym = layoutSymRef.current;
    if (!sym || sym !== stRef.current.symbol) return;
    const { indicators, style, tf } = stRef.current;
    const data = { drawings: store.items, indicators, style, tf };
    const j = JSON.stringify(data);
    if (j === lastSavedRef.current) return;
    lastSavedRef.current = j;
    saveChartLayout(sym, data);
  }, [store]);
  useEffect(() => { store.onPersist = persist; return () => { store.onPersist = undefined; }; }, [store, persist]);
  useEffect(() => { persist(); }, [st.indicators, st.style, st.tf, persist]);
  useEffect(() => {
    let cancel = false;
    const sym = st.symbol;
    layoutSymRef.current = null;
    store.load([]);
    void getChartLayout(sym).then((l) => {
      if (cancel) return;
      store.load(sanitizeDrawings(l?.drawings));
      layoutSymRef.current = sym;
      lastSavedRef.current = l ? JSON.stringify({ drawings: store.items, indicators: l.indicators, style: l.style, tf: l.tf }) : "";
      if (l && Array.isArray(l.indicators)) setSt((s) => ({ ...s, indicators: l.indicators, style: l.style ?? s.style }));
    });
    return () => { cancel = true; void flushChartLayout(sym); };
  }, [st.symbol, store]);
  useEffect(() => {
    const f = () => { void flushChartLayout(stRef.current.symbol); };
    window.addEventListener("pagehide", f);
    return () => window.removeEventListener("pagehide", f);
  }, []);

  // ── ناوبری: زوم، ریست، مقیاس خودکار/لگاریتمی ───────────
  const zoom = useCallback((factor: number) => {
    const ts = chartRef.current?.timeScale();
    const r = ts?.getVisibleLogicalRange();
    if (!ts || !r) return;
    const c = r.to; // لبه‌ی راست ثابت می‌مونه
    const span = Math.max(5, Math.min(5000, (r.to - r.from) * factor));
    ts.setVisibleLogicalRange({ from: c - span, to: c });
  }, []);
  const panBars = useCallback((bars: number) => {
    const ts = chartRef.current?.timeScale();
    const r = ts?.getVisibleLogicalRange();
    if (ts && r) ts.setVisibleLogicalRange({ from: r.from + bars, to: r.to + bars });
  }, []);
  const resetView = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const n = viewCandles().length;
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 120), to: n + 6 });
    chart.priceScale(csRef.current.scale.side).applyOptions({ autoScale: true });
    setAutoScale(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggleAuto = () => {
    const chart = chartRef.current;
    if (!chart) return;
    const next = !chart.priceScale(csRef.current.scale.side).options().autoScale;
    chart.priceScale(csRef.current.scale.side).applyOptions({ autoScale: next });
    setAutoScale(next);
  };
  const toggleLog = () => setCs((c) => ({ ...c, scale: { ...c.scale, mode: c.scale.mode === "log" ? "auto" : "log" } }));
  const logScale = cs.scale.mode === "log";
  // کاربر با کشیدن محور قیمت خودکار رو خاموش می‌کنه؛ هم‌گام نگه می‌داریم
  useEffect(() => {
    if (!ready) return;
    const iv = setInterval(() => {
      const chart = chartRef.current;
      if (!chart || document.hidden) return;
      try { const a = chart.priceScale(csRef.current.scale.side).options().autoScale; setAutoScale((o) => (o === a ? o : a)); } catch { /* */ }
    }, 600);
    return () => clearInterval(iv);
  }, [ready]);

  // نشان نماد پشت چارت
  useEffect(() => {
    const chart = chartRef.current; const lw = lwRef.current;
    if (!ready || !chart || !lw || !cs.canvas.watermark) return;
    let wm: { detach: () => void } | null = null;
    try {
      wm = lw.createTextWatermark(chart.panes()[0], {
        horzAlign: "center", vertAlign: "center",
        lines: [{ text: `${st.symbol}, ${st.tf}`, color: light ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.07)", fontSize: 46, fontStyle: "bold" }],
      });
    } catch { /* */ }
    return () => { try { wm?.detach(); } catch { /* */ } };
  }, [ready, cs.canvas.watermark, st.symbol, st.tf, light]);

  // شمارش معکوس تا بسته‌شدن کندل زیر برچسب آخرین قیمت: فقط DOM (بدون رندر ریاکت)، یک تایمر یک‌ثانیه‌ای.
  // جای برچسب با priceToCoordinate دنبال می‌شه (آپدیت داده، اسکرول، زوم، تغییر اندازه، کشیدن محور قیمت).
  useEffect(() => {
    const el = cdRef.current; const host = hostElRef.current;
    if (!ready || !el || !host || !cs.scale.closeTimer || !cs.scale.lastLabel) return;
    const category = findSymbol(st.symbol)?.category;
    const hide = () => { if (el.style.display !== "none") el.style.display = "none"; };
    const paint = (text: boolean) => {
      const chart = chartRef.current; const main = mainRef.current;
      if (!chart || !main || replayRef.current || dataKeyRef.current !== `${stRef.current.symbol}|${stRef.current.tf}`) { hide(); return; }
      const arr = candlesRef.current;
      const real = arr[arr.length - 1];
      if (!real) { hide(); return; }
      const now = Date.now() / 1000;
      const close = nextBarClose({ nowSec: now, tf: stRef.current.tf, lastTime: real.time, category, sessionEnd: sessionEndRef.current });
      if (close == null) { hide(); return; }
      // آخرین مقدار خود سری (برای هایکن‌آشی همون بسته‌ی هایکن‌آشی)
      const data = main.data() as unknown as { open?: number; close?: number; value?: number }[];
      const pt = data[data.length - 1];
      const price = pt?.close ?? pt?.value;
      if (price == null) { hide(); return; }
      const y = main.priceToCoordinate(price);
      const paneH = chart.paneSize(0).height;
      const c = csRef.current;
      const labelH = c.canvas.fontSize + 10;
      if (y == null || y < 0 || y + labelH / 2 > paneH) { hide(); return; }
      const style = stRef.current.style;
      const up = pt.open != null ? price >= pt.open : true;
      const cc = c.candle;
      const col = style === "line" || style === "area"
        ? (c.lineColor ?? colorsRef.current?.accent ?? cc.upBody)
        : up
          ? (style === "bars" || cc.bodyOn ? cc.upBody : cc.borderOn ? cc.upBorder : cc.upWick)
          : (style === "bars" || cc.bodyOn ? cc.downBody : cc.borderOn ? cc.downBorder : cc.downWick);
      const side = c.scale.side;
      const scaleW = chart.priceScale(side).width();
      const fs = Math.max(9, c.canvas.fontSize);
      const remain = fmtCloseIn(close - now);
      // عرض برچسب آخرین قیمت = عرض متنش + حاشیه (lightweight-charts چپ‌چین توی مقیاس می‌ذاره)؛ همون رو برای شمارنده می‌گیریم
      let w = scaleW - 7;
      const mode = c.scale.mode;
      if (mode !== "percent") {
        const g = (measureRef.current ??= document.createElement("canvas").getContext("2d"));
        if (g) {
          g.font = `${fs}px Inter, sans-serif`;
          const dd = c.precision ?? digitsRef.current;
          const priceW = g.measureText(price.toFixed(dd)).width;
          g.font = `600 ${fs}px ui-monospace, Menlo, Consolas, monospace`;
          const ownW = g.measureText(remain).width + 10;
          w = Math.max(priceW + fs + 3, ownW);
        }
      }
      w = Math.min(scaleW, Math.max(36, Math.ceil(w)));
      el.style.display = "block";
      el.style.width = `${w}px`;
      el.style.left = `${Math.max(0, side === "left" ? scaleW - w : host.clientWidth - scaleW)}px`;
      el.style.right = "auto";
      el.style.top = `${Math.round(y + labelH / 2 - 1)}px`;
      el.style.background = col;
      el.style.fontSize = `${fs}px`;
      if (text || !el.textContent) el.textContent = remain;
    };
    cdPaintRef.current = paint;
    let raf = 0;
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint(false)); };
    paint(true);
    const iv = setInterval(() => { if (!document.hidden) paint(true); }, 1000);
    const ts = chartRef.current?.timeScale();
    ts?.subscribeVisibleLogicalRangeChange(soon);
    const ro = new ResizeObserver(soon);
    ro.observe(host);
    host.addEventListener("wheel", soon, { passive: true });
    host.addEventListener("pointermove", soon, { passive: true });
    host.addEventListener("pointerup", soon, { passive: true });
    return () => {
      clearInterval(iv); cancelAnimationFrame(raf); ro.disconnect();
      host.removeEventListener("wheel", soon); host.removeEventListener("pointermove", soon); host.removeEventListener("pointerup", soon);
      try { ts?.unsubscribeVisibleLogicalRangeChange(soon); } catch { /* */ }
      if (cdPaintRef.current === paint) cdPaintRef.current = null;
      el.style.display = "none";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, cs.scale.closeTimer, cs.scale.lastLabel, cs.scale.side, cs.canvas.fontSize, cs.candle, cs.lineColor, st.tf, st.symbol, st.style]);

  // Shift+چرخ = حرکت افقی؛ کلیدهای جهتی، Ctrl +/- و Alt+R
  useEffect(() => {
    const el = hostElRef.current;
    if (!el || !ready) return;
    const wheel = (e: WheelEvent) => {
      if (!e.shiftKey || e.deltaX !== 0) return;
      e.preventDefault(); e.stopPropagation();
      const ts = chartRef.current?.timeScale();
      const spacing = ts?.options().barSpacing || 6;
      panBars(Math.sign(e.deltaY) * Math.max(1, Math.abs(e.deltaY) / spacing));
    };
    el.addEventListener("wheel", wheel, { capture: true, passive: false });
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (!rootHover.current && !rootRef.current?.contains(document.activeElement)) return;
      if (e.altKey && (e.key === "r" || e.key === "R")) { e.preventDefault(); resetView(); return; }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = e.code === "KeyT" ? "trend" : e.code === "KeyH" ? "hline" : e.code === "KeyF" ? "fib" : null;
        if (k) { e.preventDefault(); setTool(k); return; }
      }
      // شروع تایپ روی چارت = جست‌وجوی نماد
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && /[a-z0-9]/i.test(e.key) && !dialogRef.current) {
        e.preventDefault(); setTyped(e.key.toUpperCase()); setDialog("symbol"); return;
      }
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "+" || e.key === "=") { e.preventDefault(); zoom(0.8); }
        else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoom(1.25); }
        return;
      }
      if (e.key === "ArrowLeft") { e.preventDefault(); panBars(e.shiftKey ? -20 : -5); }
      else if (e.key === "ArrowRight") { e.preventDefault(); panBars(e.shiftKey ? 20 : 5); }
    };
    document.addEventListener("keydown", key);
    return () => { el.removeEventListener("wheel", wheel, true); document.removeEventListener("keydown", key); };
  }, [ready, panBars, resetView, zoom]);

  // ── کندل زنده: هر 3 ثانیه فقط چند کندل آخر (tail)؛ با مکث وقتی تب مخفیه یا بازپخش فعاله ──────────
  useEffect(() => {
    if (!ready) return;
    const key = `${st.symbol}|${st.tf}`;
    let stopped = false;
    let busy = false;
    let delay = LIVE_POLL_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ac: AbortController | null = null;
    const schedule = (ms: number) => { if (!stopped) { clearTimeout(timer); timer = setTimeout(() => { void run(); }, ms); } };
    const run = async () => {
      if (stopped || busy) return;
      if (document.hidden || replayRef.current || loadingRef.current || dataKeyRef.current !== key) { schedule(delay); return; }
      if (!candlesRef.current.length) {
        // بارگیری اول خطا داده بود: با همون فاصله‌ی پس‌رونده دوباره تلاش کامل
        delay = nextLivePollDelay(delay, {});
        void load();
        schedule(delay);
        return;
      }
      busy = true;
      const my = reqRef.current;
      ac = new AbortController();
      let failure: { status?: number; retryAfterSec?: number } | null = null;
      try {
        const res = await fetchCandles(st.symbol, st.tf, { tail: true, signal: ac.signal });
        if (stopped || reqRef.current !== my || dataKeyRef.current !== key || replayRef.current) return;
        if (res.sessionEnd) sessionEndRef.current = res.sessionEnd;
        applyLive(res.candles || []);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        const x = e as { status?: number; retryAfter?: number };
        failure = { status: x.status, retryAfterSec: x.retryAfter };
      } finally {
        busy = false;
        if (!stopped) { delay = nextLivePollDelay(delay, failure); schedule(delay); }
      }
    };
    schedule(LIVE_POLL_MS);
    const vis = () => { if (!document.hidden && !busy) { clearTimeout(timer); void run(); } };
    document.addEventListener("visibilitychange", vis);
    return () => { stopped = true; clearTimeout(timer); ac?.abort(); document.removeEventListener("visibilitychange", vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, st.symbol, st.tf]);

  /** کندل‌های تازه رو با کندل‌های فعلی ادغام می‌کنه: کندل آخر درجا آپدیت، کندل جدید اضافه؛ اگه کندل قدیمی‌تری عوض شده باشه کل سری از نو */
  function applyLive(incoming: Candle[]) {
    const cur = candlesRef.current;
    if (!cur.length || !incoming.length) return;
    const fresh = incoming.filter((c) => c.time >= cur[0].time && [c.open, c.high, c.low, c.close].every(Number.isFinite));
    if (!fresh.length) return;
    const merged = mergeCandles(cur, fresh);
    let diff = -1;
    for (let i = 0; i < merged.length; i++) {
      const a = merged[i], b = cur[i];
      if (!b || a.time !== b.time || a.open !== b.open || a.high !== b.high || a.low !== b.low || a.close !== b.close || a.volume !== b.volume) { diff = i; break; }
    }
    if (diff < 0) return;
    candlesRef.current = merged;
    const chart = chartRef.current;
    if (diff >= cur.length - 1) {
      applyTail(cur.length - 1);
    } else if (chart) {
      const range = chart.timeScale().getVisibleLogicalRange();
      applyAll();
      if (range) chart.timeScale().setVisibleLogicalRange(range);
    }
    cdPaintRef.current?.(false);
  }

  function applyTail(startIdx: number) {
    const main = mainRef.current; const colors0 = colorsRef.current;
    const candles = viewCandles();
    if (!main || !colors0) return;
    const colors = { ...colors0, win: csRef.current.candle.upBody, loss: csRef.current.candle.downBody };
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
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    if (pseudoFull) { setPseudoFull(false); return; }
    // آیفون و مرورگرهای بدون Fullscreen API: لایه‌ی ثابت تمام‌صفحه
    if (typeof el.requestFullscreen !== "function") { setPseudoFull(true); return; }
    el.requestFullscreen().catch(() => setPseudoFull(true));
  };

  const addWatch = (code: string) => update({ watchlist: st.watchlist.includes(code) ? st.watchlist : [...st.watchlist, code] });
  const tabs = bottomTabs ?? [];
  const activeTab = tabs.find((t) => t.id === bottomId) ?? tabs[0];
  const watchPanel = (
    <ProWatchlist
      symbols={st.watchlist}
      active={st.symbol}
      onSelect={(code) => { update({ symbol: code }); if (narrow) setSheetOpen(false); }}
      onAdd={() => setDialog("watchAdd")}
      onRemove={(code) => update({ watchlist: st.watchlist.filter((c) => c !== code) })}
    />
  );
  const addBuiltin = (kind: IndicatorKind) => {
    const meta = INDICATOR_META[kind];
    const color = INDICATOR_COLORS[st.indicators.length % INDICATOR_COLORS.length];
    update({ indicators: [...st.indicators, { id: newIndicatorId(), kind, params: { ...meta.defaults }, color }] });
  };
  const railTabs: ProRailTab[] = useMemo(
    () => [
      { id: "watch", label: tr("واچ‌لیست", "Watchlist"), icon: <List size={18} />, content: watchPanel },
      ...(rail ?? []),
      ...(customInd ? [{ id: "library", label: tr("کتابخانه‌ی اندیکاتور", "Indicator library"), icon: <Library size={18} />, content: (h: HTMLElement | null) => <ProCommunityIndicators host={h} ctl={customInd} onAddBuiltin={addBuiltin} /> }] : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rail, st.watchlist, st.symbol, narrow, customInd, st.indicators],
  );
  const curRail = railTabs.find((t) => t.id === term.railTab) ?? railTabs[0];
  const pickRail = (id: string) => {
    setVisited((v) => (v.has(id) ? v : new Set(v).add(id)));
    if (narrow) { setTerm((t) => ({ ...t, railTab: id })); setSheetOpen(true); return; }
    setTerm((t) => (t.railOpen && t.railTab === id ? { ...t, railOpen: false } : { ...t, railOpen: true, railTab: id }));
  };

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

  const ltrDir = "ltr" as const;
  const bgCss = backgroundCss(cs);
  dialogRef.current = dialog || (csOpen ? "cs" : drawSetId ? "ds" : null);
  const volNow = (() => { const cs2 = viewCandles(); if (!lgd) return null; const t = lgd.time; const i = t == null ? cs2.length - 1 : cs2.findIndex((c) => c.time === t); return i >= 0 ? (cs2[i]?.volume ?? null) : null; })();
  const drawProps = {
    store, version: storeVer, tool, onTool: setTool, keep: keepTool, onKeep: () => setKeepTool((k) => !k),
    magnet: cs.magnet, favs, onFav: toggleFav, onMagnet: () => setCs((c) => ({ ...c, magnet: c.magnet === "off" ? "weak" : c.magnet === "weak" ? "strong" : "off" })), host,
  };

  const sheetRail = narrow && sheetOpen ? railTabs.find((t) => t.id === term.railTab) : null;
  const railBody = (
    <>
      {railTabs.filter((t) => visited.has(t.id)).map((t) => (
        <div key={t.id} className="pc-rail-pane" hidden={t.id !== curRail?.id}>{typeof t.content === "function" ? t.content(host) : t.content}</div>
      ))}
    </>
  );

  // تقسیم‌کننده‌ها
  const dragSplit = (kind: "rail" | "bottom") => (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX, startY = e.clientY;
    const startW = term.railW, startH = term.bottomH;
    const maxH = Math.max(TERM_LIMITS.bottomMin, (rootRef.current?.clientHeight ?? 700) * 0.6);
    const move = (ev: PointerEvent) => {
      if (kind === "rail") setTerm((t) => ({ ...t, railW: Math.max(TERM_LIMITS.railMin, Math.min(TERM_LIMITS.railMax, startW - (ev.clientX - startX))) }));
      else setTerm((t) => ({ ...t, bottomH: Math.max(TERM_LIMITS.bottomMin, Math.min(Math.min(TERM_LIMITS.bottomMax, maxH), startH - (ev.clientY - startY))) }));
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const splitKey = (kind: "rail" | "bottom") => (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowLeft" || e.key === "ArrowUp" ? 24 : e.key === "ArrowRight" || e.key === "ArrowDown" ? -24 : 0;
    if (!d) return;
    e.preventDefault();
    if (kind === "rail") setTerm((t) => ({ ...t, railW: Math.max(TERM_LIMITS.railMin, Math.min(TERM_LIMITS.railMax, t.railW + d)) }));
    else setTerm((t) => ({ ...t, bottomH: Math.max(TERM_LIMITS.bottomMin, Math.min(TERM_LIMITS.bottomMax, t.bottomH + d)) }));
  };

  return (
    <div
      className={`pc-root pc-term${fullscreen ? " is-full" : ""}${pseudoFull ? " is-pfull" : ""}${narrow ? " is-narrow" : ""}`}
      ref={rootRef}
      onPointerEnter={() => { rootHover.current = true; }}
      onPointerLeave={() => { rootHover.current = false; }}
      style={{ ["--pc-rail-w" as string]: `${term.railW}px`, ["--pc-bottom-h" as string]: `${term.bottomH}px` }}
    >
      <ProChartToolbar
        host={host}
        symbol={st.symbol}
        tf={st.tf}
        style={st.style}
        volume={st.volume}
        fullscreen={fullscreen}
        watchOpen={false}
        indicatorCount={st.indicators.length}
        onOpenSymbol={() => setDialog("symbol")}
        onTf={(tf) => update({ tf })}
        onStyle={(style) => update({ style })}
        onOpenIndicators={() => { setIndTab("builtin"); setDialog("indicators"); }}
        onSettings={() => setCsOpen(true)}
        onVolume={() => update({ volume: !st.volume })}
        onScreenshot={shot}
        onFullscreen={toggleFullscreen}
        onWatch={() => pickRail("watch")}
        terminal
        railOpen={term.railOpen}
        onRail={() => setTerm((t) => ({ ...t, railOpen: !t.railOpen }))}
        drawSlot={narrow ? <ProDrawCompact {...drawProps} /> : null}
        onReplay={onReplayToggle}
        replayActive={replayActive}
      />

      <div className="pc-body">
        {!narrow && (
          <div className="pc-left" data-slot="left-tools" aria-label={tr("ابزارها", "Tools")}>
            <ProDrawToolbar {...drawProps} />
            {leftSlot && <><span className="pc-left-sep" aria-hidden />{leftSlot}</>}
          </div>
        )}

        <div className="pc-center">
          <div className="pc-chartwrap" style={bgCss ? { background: bgCss } : undefined}>
            <div className="pc-chart" ref={hostElRef} dir="ltr" />
            {ready && (
              <ProDrawingLayer
                store={store}
                tool={tool}
                keep={keepTool}
                magnet={cs.magnet !== "off"}
                magnetPx={cs.magnet === "weak" ? 14 : 60}
                side={cs.scale.side}
                onOpenSettings={(id) => setDrawSetId(id)}
                onContextHit={(id, x, y) => setDrawMenu({ id, x, y })}
                tf={st.tf}
                digits={digits}
                pip={symInfo?.pip ?? 0.0001}
                color="#4C9AFF"
                getChart={() => chartRef.current}
                getSeries={() => mainRef.current}
                getCandles={viewCandles}
                onToolDone={() => setTool(null)}
              />
            )}
            {lgd && (
              <div className="pc-legend" dir="ltr">
                {(cs.status.symbol || (cs.status.ohlc && lgd.o != null)) && (
                  <div className="pc-legend-main">
                    {cs.status.symbol && <><b>{st.symbol}</b><span>{st.tf}</span></>}
                    {cs.status.ohlc && lgd.o != null && (
                      <span className={`pc-ohlc ${up ? "is-up" : "is-down"}`}>
                        <i>O</i>{fmtNum(lgd.o, cs.precision ?? digits)} <i>H</i>{fmtNum(lgd.h, cs.precision ?? digits)} <i>L</i>{fmtNum(lgd.l, cs.precision ?? digits)} <i>C</i>{fmtNum(lgd.c, cs.precision ?? digits)}
                        {cs.status.change && chg != null && <> {chg >= 0 ? "+" : ""}{fmtNum(chg, cs.precision ?? digits)} ({chgPct! >= 0 ? "+" : ""}{chgPct!.toFixed(2)}%)</>}
                      </span>
                    )}
                    {cs.status.volume && volNow != null && <span className="pc-legend-vol"><bdi>{tr("حجم", "Vol")}</bdi> <bdi dir="ltr">{fmtVol(volNow)}</bdi></span>}
                  </div>
                )}
                {(cs.status.indTitles || cs.status.indValues) && indLegend.map((s) => (
                  <div key={s.cfg.id + s.lineIdx} className={`pc-legend-ind${s.cfg.hidden ? " is-off" : ""}`} style={{ color: s.color }}>
                    {cs.status.indTitles && <>{s.lineIdx === 0 ? INDICATOR_META[s.cfg.kind].label : ""} <em>{s.label}</em></>} {cs.status.indValues && fmtNum(lgd.vals[`${s.cfg.id}:${s.key}`], 2)}
                    {s.lineIdx === 0 && (
                      <span className="pc-legend-acts" dir={ltrDir}>
                        <button type="button" aria-label={tr("پنهان کردن", "Hide")} title={tr("پنهان کردن", "Hide")} onClick={() => update({ indicators: st.indicators.map((i) => (i.id === s.cfg.id ? { ...i, hidden: !i.hidden } : i)) })}><EyeOff size={13} /></button>
                        <button type="button" aria-label={tr("تنظیمات شاخص", "Indicator settings")} title={tr("تنظیمات", "Settings")} onClick={() => { setIndTab("active"); setDialog("indicators"); }}><Settings size={13} /></button>
                        <button type="button" aria-label={tr("حذف", "Remove")} title={tr("حذف", "Remove")} onClick={() => update({ indicators: st.indicators.filter((i) => i.id !== s.cfg.id) })}><X size={13} /></button>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {favs.length > 0 && !narrow && (
              <div className="pc-favbar pd-ui" role="toolbar" aria-label={tr("ابزارهای محبوب", "Favorite tools")}>
                {favs.map((t) => { const m = drawToolMeta(t); return m ? (
                  <button key={t} type="button" className={`btn btn-icon btn-bare btn-sm ${tool === t ? "btn-tonal" : ""}`} aria-pressed={tool === t} aria-label={m.label} title={m.label} onClick={() => setTool(tool === t ? null : t)}>{m.icon}</button>
                ) : null; })}
              </div>
            )}
            {overlaySlot}
            {cs.scale.closeTimer && cs.scale.lastLabel && <div ref={cdRef} className="pc-closein" dir="ltr" role="timer" aria-label={tr("زمان باقی‌مانده تا بسته‌شدن کندل", "Time to bar close")} />}
            {drawMenu && (() => {
              const d = store.get(drawMenu.id);
              if (!d) return null;
              const close = () => setDrawMenu(null);
              return (
                <>
                  <div className="pp-menu-backdrop pd-ui" style={{ position: "absolute", inset: 0, zIndex: 8 }} onPointerDown={close} />
                  <div className="pp-menu pd-ui pc-ctx" style={{ left: Math.max(4, drawMenu.x), top: Math.max(4, drawMenu.y), zIndex: 9 }} role="menu" dir={tr("rtl", "ltr")}>
                    <button type="button" role="menuitem" className="btn btn-ghost btn-sm" onClick={() => { setDrawSetId(d.id); close(); }}><Settings size={14} />{tr("تنظیمات…", "Settings…")}</button>
                    <button type="button" role="menuitem" className="btn btn-ghost btn-sm" onClick={() => { store.commit([...store.items, { ...d, id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, points: d.points.map((p) => ({ ...p })) }]); close(); }}><Copy size={14} />{tr("کپی", "Duplicate")}</button>
                    <button type="button" role="menuitem" className="btn btn-ghost btn-sm" onClick={() => { store.update(d.id, { locked: !d.locked }); close(); }}>{d.locked ? <LockOpen size={14} /> : <Lock size={14} />}{d.locked ? tr("باز کردن قفل", "Unlock") : tr("قفل", "Lock")}</button>
                    <button type="button" role="menuitem" className="btn btn-ghost btn-sm" onClick={() => { store.update(d.id, { hidden: true }); close(); }}><EyeOff size={14} />{tr("پنهان کردن", "Hide")}</button>
                    <button type="button" role="menuitem" className="btn btn-ghost btn-sm" onClick={() => { store.remove(d.id); close(); }}><Trash2 size={14} />{tr("حذف", "Delete")}</button>
                  </div>
                </>
              );
            })()}
            <div className="pc-nav pd-ui" role="group" aria-label={tr("ناوبری چارت", "Chart navigation")}>
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بزرگ‌نمایی", "Zoom in")} title="Ctrl +" onClick={() => zoom(0.8)}><ZoomIn size={15} /></button>
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("کوچک‌نمایی", "Zoom out")} title="Ctrl -" onClick={() => zoom(1.25)}><ZoomOut size={15} /></button>
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("رفتن به کندل زنده و بازنشانی", "Reset and go to latest")} title="Alt+R" onClick={resetView}><ChevronsRight size={15} className="dir-flip-ltr" /></button>
            </div>
            <div className="pc-axisbtns pd-ui" dir="ltr">
              <button type="button" className={autoScale ? "is-on" : ""} aria-pressed={autoScale} aria-label={tr("مقیاس خودکار قیمت", "Auto scale price")} title={tr("مقیاس خودکار", "Auto scale")} onClick={toggleAuto}>A</button>
              <button type="button" className={logScale ? "is-on" : ""} aria-pressed={logScale} aria-label={tr("مقیاس لگاریتمی", "Logarithmic scale")} title={tr("مقیاس لگاریتمی", "Log scale")} onClick={toggleLog}>log</button>
            </div>
            {loading && <div className="pc-state" role="status"><Spinner size={22} label={null} /></div>}
            {!loading && error && (
              <div className="pc-state pc-state-err" role="alert">
                <p>{error}</p>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}><RefreshCw size={14} />{tr("تلاش دوباره", "Retry")}</button>
              </div>
            )}
          </div>

          {tabs.length > 0 && (
            <div className={`pc-bottom${bottomOpen ? " is-open" : ""}`} data-slot="bottom-panel" style={bottomOpen ? { height: bottomMax ? "62%" : term.bottomH } : undefined}>
              {bottomOpen && !narrow && (
                <div className="pc-split pc-split-h" role="separator" aria-orientation="horizontal" tabIndex={0} aria-label={tr("تغییر ارتفاع پنل پایین", "Resize bottom panel")} onPointerDown={dragSplit("bottom")} onKeyDown={splitKey("bottom")} />
              )}
              <div className="pc-bottom-bar">
                <div className="pc-bottom-tabs" onClickCapture={() => { if (!bottomOpen) setBottomOpen(() => true); }}>
                <SegmentedTabs<string>
                  className="pc-seg-line"
                  ariaLabel={tr("پنل پایین", "Bottom panel")}
                  options={tabs.map((t) => ({ value: t.id, label: t.label }))}
                  active={activeTab?.id ?? null}
                  onChange={(v) => { setBottomId(v); setBottomOpen(() => true); }}
                />
                </div>
                <span className="pc-grow" />
                {bottomOpen && !narrow && (
                  <button type="button" className="btn btn-icon btn-bare btn-sm" title={bottomMax ? tr("کوچک‌کردن پنل", "Restore panel") : tr("بزرگ‌کردن پنل", "Maximize panel")} aria-label={bottomMax ? tr("کوچک‌کردن پنل", "Restore panel") : tr("بزرگ‌کردن پنل", "Maximize panel")} onClick={() => setBottomMax((m) => !m)}>
                    {bottomMax ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                  </button>
                )}
                <button type="button" className="btn btn-icon btn-bare btn-sm" title={bottomOpen ? tr("بستن پنل", "Collapse panel") : tr("باز کردن پنل", "Expand panel")} aria-expanded={bottomOpen} aria-label={bottomOpen ? tr("بستن پنل", "Collapse panel") : tr("باز کردن پنل", "Expand panel")} onClick={() => setBottomOpen((o) => !o)}>
                  {bottomOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                </button>
              </div>
              {bottomOpen && activeTab && <div className="pc-bottom-body">{activeTab.content}</div>}
            </div>
          )}

          {narrow && (
            <div className="pc-railbar" role="tablist" aria-label={tr("پنل‌ها", "Panels")}>
              {railTabs.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={sheetOpen && t.id === term.railTab} className={`btn btn-sm ${sheetOpen && t.id === term.railTab ? "btn-tonal" : "btn-ghost"}`} aria-label={t.label} onClick={() => pickRail(t.id)}>
                  {t.icon}{t.badge ? <i className="pc-count">{t.badge}</i> : null}
                </button>
              ))}
            </div>
          )}

          <div className="pc-foot">
            {source && <span>{tr("منبع داده", "Data")}: {source}</span>}
            <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">Charts by TradingView</a>
          </div>
        </div>

        {!narrow && term.railOpen && (
          <>
            <div className="pc-split pc-split-v" role="separator" aria-orientation="vertical" tabIndex={0} aria-label={tr("تغییر عرض پنل کناری", "Resize side panel")} onPointerDown={dragSplit("rail")} onKeyDown={splitKey("rail")} />
            <div className="pc-rail-panel" aria-label={curRail?.label}>
              <div className="pc-rail-head"><b>{curRail?.label}</b></div>
              <div className="pc-rail-body">{railBody}</div>
            </div>
          </>
        )}
        {!narrow && (
          <div className="pc-rail-strip" role="tablist" aria-orientation="vertical" aria-label={tr("پنل‌های کناری", "Side panels")}>
            {railTabs.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={term.railOpen && t.id === term.railTab} className={`btn btn-icon btn-bare btn-sm ${term.railOpen && t.id === term.railTab ? "btn-tonal" : ""}`} aria-label={t.label} title={t.label} onClick={() => pickRail(t.id)}>
                {t.icon}{t.badge ? <i className="pc-count pc-rail-badge">{t.badge}</i> : null}
              </button>
            ))}
          </div>
        )}
      </div>

      {dialog === "symbol" && <ProSymbolSearch host={host} current={st.symbol} initialQuery={typed} onPick={(code) => update({ symbol: code })} onClose={() => { setDialog(null); setTyped(""); }} />}
      {dialog === "watchAdd" && <ProSymbolSearch host={host} title={tr("افزودن به واچ‌لیست", "Add to watchlist")} onPick={addWatch} onClose={() => setDialog(null)} />}
      {dialog === "indicators" && <ProIndicatorsSheet host={host} initialTab={indTab} indicators={st.indicators} customInd={customInd} onChange={(indicators) => update({ indicators })} onClose={() => setDialog(null)} />}
      {csOpen && (
        <ProChartSettingsDialog
          host={host}
          settings={cs}
          onChange={setCs}
          onReset={() => setCs(DEFAULT_CHART_SETTINGS)}
          onClose={() => setCsOpen(false)}
          precisionAuto={digits}
          themeColors={{ bg: light ? "#ffffff" : "#0b1220", grid: colorsRef.current?.grid ?? "rgba(128,128,128,0.1)", cross: colorsRef.current?.cross ?? "#888888", text: colorsRef.current?.text ?? "#8a9099", accent: colorsRef.current?.accent ?? "#00a86b" }}
        />
      )}
      {drawSetId && <ProDrawingSettingsDialog host={host} store={store} id={drawSetId} digits={digits} onClose={() => setDrawSetId(null)} />}
      {sheetRail && <RailSheet host={host} title={sheetRail.label} onClose={() => setSheetOpen(false)}>{railBody}</RailSheet>}
    </div>
  );
}

function RailSheet({ host, title, onClose, children }: { host: HTMLElement | null; title: string; onClose: () => void; children: React.ReactNode }) {
  useLockBodyScroll(true);
  return createPortal(
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog pc-sheet" role="dialog" aria-label={title}>
        <div className="pc-dialog-head">
          <h3>{title}</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </>,
    host ?? document.body,
  );
}
