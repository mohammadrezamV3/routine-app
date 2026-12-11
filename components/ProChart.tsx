"use client";

import "./pro-chart.css";
import "./pro-countdown.css";
import "./pro-app.css";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { AlarmClock, BookOpen, CalendarDays, ChevronDown, ChevronsRight, ChevronUp, Copy, Eye, EyeOff, Layers, Library, List, Lock, LockOpen, Maximize2, MessageCircle, Minimize2, RefreshCw, Settings, Trash2, X, ZoomIn, ZoomOut } from "lucide-react";
import type {
  IChartApi, ISeriesApi, SeriesType, UTCTimestamp, LineWidth, MouseEventParams, Time,
} from "lightweight-charts";
import { findSymbol } from "@/lib/marketData/catalog";
import { isTfSupported, nearestSupportedTf } from "@/lib/marketData/timeframes";
import {
  TF_SECONDS, type Candle, type CandlesResponse, type ChartStyle, type IndicatorConfig, type MarketSymbol, type Timeframe,
} from "@/lib/marketData/types";
import { subscribeLive } from "@/lib/marketData/liveClient";
import { shiftCandles } from "@/lib/marketData/spotBasis";
import { computeIndicator, heikinAshi } from "@/lib/indicators";
import { INDICATOR_META } from "@/lib/indicators/meta";
import {
  DEFAULT_WATCHLIST, INDICATOR_COLORS, loadProChartState, newIndicatorId, saveProChartState, type ProChartState,
} from "@/lib/proChart/state";
import { mergeLiveTail, mergeOlderPage, sanitizeCandles } from "@/lib/proChart/candleMerge";
import { useTheme } from "./ThemeProvider";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useNarrow } from "./ProDrawSheet";
import { ProChartToolbar } from "./ProChartToolbar";
import type { CustomIndicatorsApi } from "./useCustomIndicators";
import type { IndicatorKind } from "@/lib/marketData/types";
import { ProDrawingLayer } from "./ProDrawingLayer";
import { ProDrawCompact, ProDrawToolbar } from "./ProDrawToolbar";
import { ProDrawFavBar } from "./ProDrawFavBar";
import { ProDrawMobileBar } from "./ProDrawMobileBar";
import { DrawingStore, newDrawingId } from "@/lib/proChart/drawStore";
import { sanitizeDrawings } from "@/lib/proChart/layoutInput";
import { flushChartLayout, getChartLayout, getSetting, saveChartLayout, setSetting } from "@/lib/storage";
import {
  backgroundCss, candleColors, CHART_SETTINGS_KEY, DEFAULT_CHART_SETTINGS, normalizeChartSettings, prevCloseColors, type ChartSettings,
} from "@/lib/proChart/chartSettings";
import { fmtCloseIn, nextBarClose } from "@/lib/proChart/barClose";
import { loadTermState, saveTermState, TERM_LIMITS, type TermState } from "@/lib/proChart/termState";
import type { DrawingTool } from "@/lib/marketData/types";
import { ProWatchlist, type WatchDetail } from "./ProWatchlist";
const ProObjectTreePane = dynamic(() => import("./ProObjectTree").then((m) => m.ProObjectTreePane), { ssr: false });
import { Spinner } from "./Spinner";
import { ProBottomBar } from "./ProBottomBar";
import { ProSymIcon } from "./ProSymIcon";
import { sectionWordmarkSm } from "@/lib/sectionAssets";
import { fmtAxisTick, fmtClock, fmtCrossTime, fmtPct, fmtPriceTv, fmtSigned, fmtVolShort, isValidTz, legendInterval, rangeStart, tfForRange, TZ_KEY, type RangeKey } from "@/lib/proChart/tvFormat";
import { symbolKind, symbolName } from "@/lib/proChart/symbolMeta";
import "./pro-tv.css";
import "./pro-motion.css";
import { ProTip } from "./ProTip";
import { animateToRealTime, cancelScrollAnim, isScrolledAway } from "@/lib/proChart/motion";

// opened only by a user action: split out of the first chart load
const ProCommunityIndicators = dynamic(() => import("./ProCommunityIndicators").then((m) => m.ProCommunityIndicators), { ssr: false });
import { mobileTickFx } from "./ProMobileFx";
const ProMobileChrome = dynamic(() => import("./ProMobileChrome"), { ssr: false });
const ProSymbolSearch = dynamic(() => import("./ProSymbolSearch").then((m) => m.ProSymbolSearch), { ssr: false });
const ProIndicatorsSheet = dynamic(() => import("./ProIndicatorsSheet").then((m) => m.ProIndicatorsSheet), { ssr: false });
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
  /** chart context menu */
  resetView?: () => void;
  getDrawStore?: () => DrawingStore;
  getIndicators?: () => IndicatorConfig[];
  setIndicators?: (list: IndicatorConfig[]) => void;
  openObjectTree?: () => void;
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
  /** ساخت هشدار قیمت از نوار ویرایش ترسیم (خط افقی) */
  onAlertAtPrice?: (price: number) => void;
  /** alert on a line drawing (trend / ray / extended / horizontal); the host page wires it */
  onAlertLine?: (d: import("@/lib/marketData/types").Drawing) => void;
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

type Colors = { text: string; win: string; loss: string; grid: string; cross: string; accent: string; light: boolean; black: boolean };

/** پالت TradingView (روشن و تیره): متن محور، شبکه، کراس‌هیر */
/** black: the phone terminal in the dark theme is true black (see pro-app.css), so grid and scale lines get quieter greys */
function readColors(light: boolean, black = false): Colors {
  return {
    text: light ? "#131722" : "#D1D4DC",
    win: "#089981",
    loss: "#F23645",
    accent: "#2962FF",
    grid: light ? "#F0F3FA" : black ? "#161616" : "#242832",
    cross: "#9598A1",
    light,
    black: black && !light,
  };
}

// static placeholder candles shown only while the very first load has no data yet (deterministic: no hydration or layout surprises)
const SKEL_BARS = Array.from({ length: 30 }, (_, i) => ({ h: 8 + Math.round(Math.abs(Math.sin(i * 1.7)) * 14), y: 30 + Math.round(Math.sin(i * 0.45) * 16 + Math.cos(i * 0.9) * 6) }));
const TV_FONT = '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif';

/** گزینه‌های ظاهری چارت از روی رنگ‌های تم و تنظیمات کاربر */
function chartLook(lw: LW, c: Colors, cs: ChartSettings) {
  const k = cs.canvas;
  const grid = (on: boolean, col: string | null) => ({ visible: on, color: col ?? c.grid });
  const ls = k.crossStyle === "solid" ? lw.LineStyle.Solid : k.crossStyle === "dotted" ? lw.LineStyle.Dotted : lw.LineStyle.Dashed;
  const cross = k.crossColor ?? c.cross;
  const mode = cs.scale.mode === "log" ? lw.PriceScaleMode.Logarithmic : cs.scale.mode === "percent" ? lw.PriceScaleMode.Percentage : lw.PriceScaleMode.Normal;
  const crossMode = !k.crossOn ? lw.CrosshairMode.Hidden : cs.magnet === "strong" ? lw.CrosshairMode.MagnetOHLC : cs.magnet === "weak" ? lw.CrosshairMode.Magnet : lw.CrosshairMode.Normal;
  const line = k.linesColor ?? (c.light ? "#E0E3EB" : c.black ? "#1F1F1F" : "#2A2E39");
  return {
    layout: { textColor: k.textColor ?? c.text, fontSize: k.fontSize, panes: { separatorColor: line, separatorHoverColor: withAlpha(c.accent, 0.3), enableResize: true } },
    grid: { vertLines: grid(k.vGrid, k.vGridColor), horzLines: grid(k.hGrid, k.hGridColor) },
    crosshair: { mode: crossMode, vertLine: { color: cross, style: ls, labelBackgroundColor: c.light ? "#131722" : "#363A45" }, horzLine: { color: cross, style: ls, labelBackgroundColor: c.light ? "#131722" : "#363A45" } },
    rightPriceScale: { visible: cs.scale.side === "right", mode, borderVisible: true, borderColor: line },
    leftPriceScale: { visible: cs.scale.side === "left", mode, borderVisible: true, borderColor: line },
    timeScale: { borderVisible: true, borderColor: line, rightOffset: k.marginRight },
  };
}

function withAlpha(color: string, a: number): string {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function toPoint(style: ChartStyle, c: Candle) {
  const time = c.time as UTCTimestamp;
  return style === "line" || style === "area"
    ? { time, value: c.close }
    : { time, open: c.open, high: c.high, low: c.low, close: c.close };
}

/** main-series point; with "color bars based on previous close" each bar carries its own colors (not for line, area and hollow candles) */
function toPointCs(style: ChartStyle, data: Candle[], i: number, cs: ChartSettings) {
  const p = toPoint(style, data[i]);
  if (!cs.candle.colorByPrev || style === "line" || style === "area" || style === "hollow") return p;
  const o = prevCloseColors(data, i, cs);
  return style === "bars" ? { ...p, color: o.barColor } : { ...p, color: o.color, borderColor: o.borderColor, wickColor: o.wickColor };
}

const fmtVol = fmtVolShort;
function fmtNum(v: number | undefined, digits: number): string { return fmtPriceTv(v, digits); }

type IndSeries = { cfg: IndicatorConfig; lineIdx: number; key: string; label: string; color: string; histogram: boolean; series: ISeriesApi<SeriesType> };
type Legend = { time: number | null; o?: number; h?: number; l?: number; c?: number; prevClose?: number; vals: Record<string, number | undefined> };

export default function ProChart({ initialSymbol, symbol: symbolProp, onSymbolChange, leftSlot, bottomTabs, overlaySlot, onAlertAtPrice, onAlertLine, onReady, rail, customInd, replayCandles, replayActive, onReplayToggle, bottomRequest }: Props) {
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
  const [tz, setTzState] = useState("UTC");
  const tzRef = useRef(tz); tzRef.current = tz;
  const [activeRange, setActiveRange] = useState<RangeKey | null>(null);
  const pendingRangeRef = useRef<RangeKey | null>(null);
  const showRangeRef = useRef<((k: RangeKey) => Promise<void>) | null>(null);
  const [meta, setMeta] = useState<{ isProxy?: boolean; bid?: number; ask?: number; note?: string; adjusted?: string }>({});
  const [marketOpen, setMarketOpen] = useState<boolean | null>(null);
  const [csOpen, setCsOpen] = useState(false);
  const [drawSetId, setDrawSetId] = useState<string | null>(null);
  const [drawMenu, setDrawMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  // ProChart is client-only (ssr:false), so the real breakpoint is known on the first render: no desktop flash on phones
  const narrow = useNarrow();
  const [focus, setFocus] = useState(false);
  const [lgOpen, setLgOpen] = useState(false);
  const [indFold, setIndFold] = useState(false);
  const [realFull, setRealFull] = useState(false);
  const [pseudoFull, setPseudoFull] = useState(false);
  const [dialog, setDialog] = useState<null | "symbol" | "indicators" | "watchAdd">(null);
  // ابزارهای محبوب ترسیم: جزو تنظیمات سراسری کاربر (کاربر = حساب، مهمان = همین دستگاه)
  const favs = cs.drawFavorites;
  const toggleFav = (t: DrawingTool) => setCs((c) => ({ ...c, drawFavorites: c.drawFavorites.includes(t) ? c.drawFavorites.filter((x) => x !== t) : [...c.drawFavorites, t].slice(-12) }));
  const [typed, setTyped] = useState("");
  const [indTab, setIndTab] = useState<"active" | "builtin" | "mine" | "create">("builtin");
  const cdRef = useRef<HTMLDivElement>(null);
  const nativeHiddenRef = useRef(false);
  const [bottomId, setBottomId] = useState<string | null>(null);
  const [bottomMax, setBottomMax] = useState(false);
  const [term, setTerm] = useState<TermState>(() => loadTermState());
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
  /** basis اسپات که روی کل candlesRef اعمال شده؛ با تغییرش کل سری جابه‌جا می‌شه تا هیچ پله‌ای بین کندل‌ها نیفته */
  const basisRef = useRef(0);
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
  const loadedSourceRef = useRef("");
  /** `at` (server clock) of the newest live response applied; an older/out-of-order response is ignored */
  const liveAtRef = useRef(0);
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

  // نماد دسته‌ی دیگه (مثلا ثانیه‌ای روی سهام) تایم‌فریم فعلی رو نداره: نزدیک‌ترین تایم‌فریم قابل ارائه
  useEffect(() => {
    if (symInfo && !isTfSupported(symInfo.category, st.tf)) update({ tf: nearestSupportedTf(symInfo.category, st.tf) });
  }, [symInfo, st.tf, update]);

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

  // تمام‌صفحه
  useEffect(() => {
    const f = () => setRealFull(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  useLockBodyScroll(pseudoFull);
  useEffect(() => {
    if (!pseudoFull) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".tvd-dlg, .pc-dialog")) setPseudoFull(false); };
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
      const c = readColors(light, narrow);
      colorsRef.current = c;
      chart = lw.createChart(hostElRef.current, {
        autoSize: true,
        layout: {
          background: { type: lw.ColorType.Solid, color: "transparent" },
          textColor: c.text,
          fontFamily: TV_FONT,
          fontSize: 12,
          attributionLogo: false,
          panes: { separatorColor: c.grid, separatorHoverColor: withAlpha(c.accent, 0.3), enableResize: true },
        },
        grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
        crosshair: { mode: lw.CrosshairMode.Normal, vertLine: { color: c.cross, labelBackgroundColor: light ? "#131722" : "#363A45" }, horzLine: { color: c.cross, labelBackgroundColor: light ? "#131722" : "#363A45" } },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
        handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true } },
        kineticScroll: { touch: true, mouse: false },
        // TradingView mobile: long press shows the crosshair with its price/time labels while the finger is down, releasing hides it again
        trackingMode: { exitMode: lw.TrackingModeExitMode.OnTouchEnd },
        rightPriceScale: { borderVisible: false },
        leftPriceScale: { visible: false, borderVisible: false },
        timeScale: {
          borderVisible: false,
          timeVisible: true,
          secondsVisible: false,
          rightOffset: 6,
          tickMarkFormatter: (t: Time, type: number) => fmtAxisTick(Number(t), type, tzRef.current),
        },
        localization: { locale: "en-US", timeFormatter: (t: Time) => fmtCrossTime(Number(t), stRef.current.tf, tzRef.current) },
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
    const c = readColors(light, narrow);
    colorsRef.current = c;
    chart.applyOptions(chartLook(lw, c, cs));
    const t = setTimeout(() => {
      const range = chart.timeScale().getVisibleLogicalRange();
      applyAll();
      if (range) chart.timeScale().setVisibleLogicalRange(range);
    }, 90);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [light, ready, cs, narrow]);

  // منطقه‌ی زمانی چارت: ذخیره‌شده یا منطقه‌ی مرورگر
  useEffect(() => {
    let v = "";
    try { v = localStorage.getItem(TZ_KEY) || ""; } catch { /* */ }
    if (!v || !isValidTz(v)) { try { v = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { v = "UTC"; } }
    setTzState(v);
  }, []);
  const setTz = (id: string) => { setTzState(id); try { localStorage.setItem(TZ_KEY, id); } catch { /* */ } };
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready) return;
    chart.applyOptions({
      timeScale: { tickMarkFormatter: (t: Time, type: number) => fmtAxisTick(Number(t), type, tz) },
      localization: { timeFormatter: (t: Time) => fmtCrossTime(Number(t), stRef.current.tf, tz) },
    });
  }, [tz, ready]);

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
    // while the settings dialog is open the changes are only a live preview: Ok persists them, Cancel puts the old ones back
    if (!csLoaded.current || csOpen) return;
    const t = setTimeout(() => { void setSetting(CHART_SETTINGS_KEY, cs); }, 600);
    return () => clearTimeout(t);
  }, [cs, csOpen]);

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
    const priceFormat = { type: "custom" as const, formatter: (p: number) => fmtPriceTv(p, d), minMove: Number((1 / 10 ** d).toFixed(d)) };
    const base = { priceFormat, lastValueVisible: cset.scale.lastLabel, priceLineVisible: cset.scale.lastLabel, priceScaleId: side, title: cset.scale.nameLabel ? stRef.current.symbol : "" };
    const lineCol = cset.lineColor ?? colors.accent;
    let main: ISeriesApi<SeriesType>;
    const data = style === "heikin" ? heikinAshi(candles) : candles;
    const pts = data.map((_, i) => toPointCs(style, data, i, cset));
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
    nativeHiddenRef.current = false;

    const hasVol = volume && candles.some((c) => (c.volume ?? 0) > 0);
    main.priceScale().applyOptions({ scaleMargins: { top: cset.canvas.marginTop / 100, bottom: Math.max(cset.canvas.marginBottom, hasVol ? 22 : 0) / 100 } });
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
        const fmt = { priceFormat: { type: "custom" as const, formatter: (p: number) => fmtPriceTv(p, out.overlay ? d : 2), minMove: out.overlay ? priceFormat.minMove : 0.01 }, ...(out.overlay ? { priceScaleId: side } : {}) };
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
      candlesRef.current = sanitizeCandles(res.candles || []);
      liveAtRef.current = 0;
      basisRef.current = res.basis ?? 0;
      sessionEndRef.current = res.sessionEnd;
      hasMoreRef.current = !!res.hasMore;
      dataKeyRef.current = `${symbol}|${tf}`;
      setSource(res.source || "");
      loadedSourceRef.current = res.source || "";
      setMeta({ isProxy: (res as { isProxy?: boolean }).isProxy, note: (res as { note?: string }).note, adjusted: (res as { adjusted?: string }).adjusted, bid: (res as { bid?: number }).bid, ask: (res as { ask?: number }).ask });
      applyAll();
      const n = candlesRef.current.length;
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 120), to: n + 6 });
      if (pendingRangeRef.current) { const k = pendingRangeRef.current; pendingRangeRef.current = null; void showRangeRef.current?.(k); }
      if (!apiRef.current) {
        apiRef.current = {
          chart, container: hostElRef.current!,
          getMainSeries: () => mainRef.current, getCandles: () => candlesRef.current,
          getSymbol: () => findSymbol(stRef.current.symbol), getTimeframe: () => stRef.current.tf,
          openSettings: () => setCsOpen(true), getSettings: () => csRef.current, updateSettings: (f) => setCs(f),
          resetView: () => resetView(), getDrawStore: () => store, getIndicators: () => stRef.current.indicators,
          setIndicators: (l) => update({ indicators: l }), openObjectTree: () => store.setObjectTree(true),
        };
        onReady?.(apiRef.current);
      }
      if (!n) setError("No data for this symbol");
    } catch {
      if (reqRef.current === my) { candlesRef.current = []; dataKeyRef.current = `${symbol}|${tf}`; applyAll(); setError("Couldn't load data"); }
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
      let page = res.candles || [];
      const pb = res.basis ?? 0;
      if (pb !== basisRef.current) page = shiftByDelta(page, basisRef.current - pb);
      const mo = mergeOlderPage(candlesRef.current, sanitizeCandles(page), TF_SECONDS[tf]);
      candlesRef.current = mo.candles;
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
  const togglePercent = () => setCs((c) => ({ ...c, scale: { ...c.scale, mode: c.scale.mode === "percent" ? "auto" : "percent" } }));
  const logScale = cs.scale.mode === "log";
  const percentScale = cs.scale.mode === "percent";

  /** تاریخچه رو تا رسیدن به زمان `fromSec` (یا ته داده) پشت‌سرهم می‌گیره */
  const loadUntil = async (fromSec: number | null) => {
    for (let i = 0; i < 14; i++) {
      const first = candlesRef.current[0];
      if (!first || !hasMoreRef.current || (fromSec != null && first.time <= fromSec)) break;
      await loadMore();
    }
  };
  const indexAtOrAfter = (sec: number) => {
    const a = candlesRef.current;
    let lo = 0, hi = a.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].time < sec) lo = m + 1; else hi = m; }
    return lo;
  };
  /** دکمه‌های بازه‌ی پایین چارت: 1D … All (در صورت نیاز تایم‌فریم مناسب و تاریخچه‌ی بیشتر گرفته می‌شه) */
  const showRange = async (key: RangeKey) => {
    const chart = chartRef.current;
    if (!chart || !candlesRef.current.length) return;
    const last = candlesRef.current[candlesRef.current.length - 1];
    const from = rangeStart(key, last.time, tzRef.current);
    await loadUntil(from);
    const n = candlesRef.current.length;
    if (from == null) chart.timeScale().fitContent();
    else chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, indexAtOrAfter(from)) - 0.5, to: n - 1 + 6 });
    setActiveRange(key);
  };
  showRangeRef.current = showRange;
  const pickRange = (key: RangeKey) => {
    const want = tfForRange(key, stRef.current.tf, Date.now() / 1000, tzRef.current);
    if (want !== stRef.current.tf) { pendingRangeRef.current = key; update({ tf: want }); return; }
    void showRange(key);
  };
  /** «Go to» تاریخ: چارت روی اون روز می‌ره */
  const gotoDate = async (day: string) => {
    const chart = chartRef.current;
    const t = Date.parse(`${day}T00:00:00Z`) / 1000;
    if (!chart || !Number.isFinite(t) || !candlesRef.current.length) return;
    await loadUntil(t);
    const n = candlesRef.current.length;
    const i = Math.min(n - 1, indexAtOrAfter(t));
    chart.timeScale().setVisibleLogicalRange({ from: i - 60, to: Math.min(n + 6, i + 60) });
    setActiveRange(null);
  };
  useEffect(() => { setActiveRange(null); }, [st.symbol, st.tf]);
  useEffect(() => {
    const el = hostElRef.current;
    if (!el || !ready) return;
    const f = () => setActiveRange(null);
    el.addEventListener("wheel", f, { passive: true });
    el.addEventListener("pointerdown", f, { passive: true });
    return () => { el.removeEventListener("wheel", f); el.removeEventListener("pointerdown", f); };
  }, [ready]);
  // «Go to latest» like TradingView: the round button fades/slides in only while the newest bar is scrolled away and an eased scroll takes it back;
  // any wheel/touch/mouse gesture stops that animation. A short vibration confirms the long press that starts the touch crosshair (where supported).
  const scrollBackBtn = useCallback(() => animateToRealTime(chartRef.current), []);
  useEffect(() => {
    const chart = chartRef.current;
    const el = hostElRef.current;
    const wrap = el?.closest<HTMLElement>(".pc-chartwrap");
    if (!chart || !el || !wrap || !ready) return;
    const sync = () => {
      const away = isScrolledAway(chart);
      wrap.querySelectorAll<HTMLElement>("[data-rt]").forEach((b) => {
        b.classList.toggle("is-away", away);
        if (away) b.removeAttribute("tabindex"); else b.setAttribute("tabindex", "-1");
        b.setAttribute("aria-hidden", away ? "false" : "true");
      });
    };
    sync();
    chart.timeScale().subscribeVisibleLogicalRangeChange(sync);
    const stop = () => cancelScrollAnim(chart);
    let lp = 0;
    let sx = 0, sy = 0;
    const down = (e: PointerEvent) => {
      stop();
      if (e.pointerType !== "touch") return;
      sx = e.clientX; sy = e.clientY;
      window.clearTimeout(lp);
      lp = window.setTimeout(() => { try { navigator.vibrate?.(8); } catch { /* */ } }, 260);
    };
    const mv = (e: PointerEvent) => { if (lp && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) { window.clearTimeout(lp); lp = 0; } };
    const up = () => { window.clearTimeout(lp); lp = 0; };
    el.addEventListener("wheel", stop, { passive: true });
    el.addEventListener("pointerdown", down, { passive: true });
    el.addEventListener("pointermove", mv, { passive: true });
    el.addEventListener("pointerup", up, { passive: true });
    el.addEventListener("pointercancel", up, { passive: true });
    return () => {
      try { chart.timeScale().unsubscribeVisibleLogicalRangeChange(sync); } catch { /* */ }
      stop(); window.clearTimeout(lp);
      el.removeEventListener("wheel", stop); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", mv);
      el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
    };
  }, [ready, narrow]);
  // بازار باز/بسته برای نشان لجند و پنل جزئیات (از همون منطق شمارش معکوس کندل)
  useEffect(() => {
    if (!ready) return;
    const f = () => {
      const real = candlesRef.current[candlesRef.current.length - 1];
      if (!real || replayRef.current || dataKeyRef.current !== `${stRef.current.symbol}|${stRef.current.tf}`) return;
      const c = nextBarClose({ nowSec: Date.now() / 1000, tf: stRef.current.tf, lastTime: real.time, category: findSymbol(stRef.current.symbol)?.category, sessionEnd: sessionEndRef.current });
      setMarketOpen(c != null);
    };
    f();
    const iv = setInterval(f, 15000);
    return () => clearInterval(iv);
  }, [ready, st.symbol, st.tf, loading]);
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
        lines: [{ text: `${st.symbol}, ${st.tf}`, color: cs.canvas.wmColor ?? (light ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.07)"), fontSize: 46, fontStyle: "bold" }],
      });
    } catch { /* */ }
    return () => { try { wm?.detach(); } catch { /* */ } };
  }, [ready, cs.canvas.watermark, cs.canvas.wmColor, st.symbol, st.tf, light]);

  // شمارش معکوس تا بسته‌شدن کندل زیر برچسب آخرین قیمت: فقط DOM (بدون رندر ریاکت)، یک تایمر یک‌ثانیه‌ای.
  // جای برچسب با priceToCoordinate دنبال می‌شه (آپدیت داده، اسکرول، زوم، تغییر اندازه، کشیدن محور قیمت).
  useEffect(() => {
    const el = cdRef.current; const host = hostElRef.current;
    if (!ready || !el || !host || !cs.scale.closeTimer || !cs.scale.lastLabel) return;
    const category = findSymbol(st.symbol)?.category;
    const hide = () => {
      if (el.style.display !== "none") el.style.display = "none";
      if (nativeHiddenRef.current) {
        nativeHiddenRef.current = false;
        try { mainRef.current?.applyOptions({ lastValueVisible: csRef.current.scale.lastLabel }); } catch { /* */ }
      }
    };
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
      const fs = Math.max(9, c.canvas.fontSize);
      const lh = fs + 6;
      if (y == null || y < 0 || y + lh / 2 > paneH) { hide(); return; }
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
      const remain = fmtCloseIn(close - now);
      // در حالت درصدی متن برچسب بومی درصده؛ همون می‌مونه و فقط شمارنده زیرش میاد
      const combined = c.scale.mode !== "percent";
      const priceTxt = combined ? fmtPriceTv(price, c.precision ?? digitsRef.current) : "";
      const g = (measureRef.current ??= document.createElement("canvas").getContext("2d"));
      let w = scaleW;
      if (g) {
        g.font = `600 ${fs}px ${TV_FONT}`;
        w = Math.max(g.measureText(remain).width, combined ? g.measureText(priceTxt).width : 0) + 10;
      }
      w = Math.min(scaleW, Math.max(36, Math.ceil(w)));
      if (nativeHiddenRef.current !== combined) {
        nativeHiddenRef.current = combined;
        try { main.applyOptions({ lastValueVisible: !combined && csRef.current.scale.lastLabel }); } catch { /* */ }
      }
      const pEl = el.firstElementChild as HTMLElement | null;
      const tEl = el.lastElementChild as HTMLElement | null;
      if (!pEl || !tEl) return;
      el.style.display = "block";
      el.style.width = `${w}px`;
      el.style.left = `${Math.max(0, side === "left" ? scaleW - w : host.clientWidth - scaleW)}px`;
      el.style.right = "auto";
      el.style.top = `${Math.round(combined ? y - lh / 2 : y + lh / 2 - 1)}px`;
      el.style.background = col;
      el.style.fontSize = `${fs}px`;
      el.style.lineHeight = `${lh}px`;
      pEl.style.display = combined ? "block" : "none";
      if (pEl.textContent !== priceTxt) pEl.textContent = priceTxt;
      if (text || !tEl.textContent) tEl.textContent = remain;
      mobileTickFx(el, pEl, host, chart, `${stRef.current.symbol}|${stRef.current.tf}`, price, real.time, up);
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
      if (nativeHiddenRef.current) {
        nativeHiddenRef.current = false;
        try { mainRef.current?.applyOptions({ lastValueVisible: csRef.current.scale.lastLabel }); } catch { /* */ }
      }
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
      if (document.querySelector(".tvd-dlg")) return; // drawing settings dialog owns the keyboard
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

  // ── کندل زنده: حلقه‌ی مشترک /api/market/live (هر 3 ثانیه، ETag/304)؛ بازپخش، بارگیری و تب مخفی = بدون درخواست ──────────
  useEffect(() => {
    if (!ready) return;
    const key = `${st.symbol}|${st.tf}`;
    let reloadAt = 0;
    let srcMismatch = 0;
    let retryAt = 0;
    let gap = 3000;
    return subscribeLive({
      wants: () => (replayRef.current || loadingRef.current || dataKeyRef.current !== key || !candlesRef.current.length ? {} : { chart: { symbol: st.symbol, tf: st.tf } }),
      onTick: () => {
        if (replayRef.current || loadingRef.current || dataKeyRef.current !== key) return;
        if (candlesRef.current.length) { gap = 3000; return; }
        // بارگیری اول خطا داده بود: تلاش کامل با فاصله‌ی پس‌رونده
        if (Date.now() >= retryAt) { retryAt = Date.now() + gap; gap = Math.min(60_000, gap * 2); void load(); }
      },
      onData: (d) => {
        const res = d.candles;
        if (!res || res.symbol !== st.symbol || res.tf !== st.tf || replayRef.current || loadingRef.current || dataKeyRef.current !== key) return;
        // منبع عوض شده (مثلا OANDA افتاد و یاهو جایگزین شد): شبکه‌ی زمانی کندل‌ها فرق داره، کل سری از نو
        // (یک پاسخ از منبع دیگه معمولا خطای گذرای منبع اصلیه: هرگز ادغام نمی‌شه و فقط بعد از چند پاسخ پشت‌هم کل سری از نو گرفته می‌شه)
        if (loadedSourceRef.current && res.source !== loadedSourceRef.current) {
          if (++srcMismatch >= 3 && Date.now() - reloadAt > 20_000) { reloadAt = Date.now(); srcMismatch = 0; void load(); }
          return;
        }
        srcMismatch = 0;
        // پاسخ کهنه‌ی خارج از ترتیب (قدیمی‌تر از چیزی که قبلا اعمال شده) هیچ‌وقت کندل رو به عقب برنمی‌گردونه
        if (res.at && res.at < liveAtRef.current) return;
        if (res.at) liveAtRef.current = res.at;
        if (res.sessionEnd) sessionEndRef.current = res.sessionEnd;
        const nb = res.basis ?? 0;
        if (nb !== basisRef.current) {
          // basis عوض شده: کل سری یکجا با همون اختلاف جابه‌جا می‌شه تا بین کندل‌های قدیمی و تازه پله نیفته
          candlesRef.current = shiftByDelta(candlesRef.current, nb - basisRef.current);
          basisRef.current = nb;
          const chart = chartRef.current;
          const range = chart?.timeScale().getVisibleLogicalRange();
          applyAll();
          if (chart && range) chart.timeScale().setVisibleLogicalRange(range);
        }
        applyLive(res.candles || [], res.at ? res.at / 1000 + 120 : undefined);
        { const x = res as { bid?: number; ask?: number }; if (x.bid != null && x.ask != null) setMeta((m) => (m.bid === x.bid && m.ask === x.ask ? m : { ...m, bid: x.bid, ask: x.ask })); }
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, st.symbol, st.tf]);

  /** کندل‌های تازه رو با کندل‌های فعلی ادغام می‌کنه: کندل آخر درجا آپدیت، کندل جدید اضافه؛ اگه کندل قدیمی‌تری عوض شده باشه کل سری از نو */
  function shiftByDelta(list: Candle[], delta: number): Candle[] {
    if (!delta || !list.length) return list;
    const digits = findSymbol(stRef.current.symbol)?.digits ?? 2;
    return shiftCandles(list, delta, digits);
  }

  function applyLive(incoming: Candle[], maxTime?: number) {
    const cur = candlesRef.current;
    if (!cur.length || !incoming.length) return;
    // فقط چند کندل آخر قابل تغییرن، کندل نامعتبر/هم‌پوشان/خارج از شبکه رد می‌شه (lib/proChart/candleMerge.ts)
    const { candles: merged, changedFrom: diff } = mergeLiveTail(cur, incoming, TF_SECONDS[stRef.current.tf], maxTime);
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
    try {
      for (let i = Math.max(0, startIdx); i < data.length; i++) main.update(toPointCs(style, data, i, csRef.current) as never);
    } catch {
      // lightweight-charts refuses an update older than its last bar: rebuild instead of leaving the series half-updated
      applyAll();
      return;
    }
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
  const lastBar = candlesRef.current[candlesRef.current.length - 1];
  const prevBar = candlesRef.current[candlesRef.current.length - 2];
  const cat = symInfo?.category;
  const detail: WatchDetail = {
    code: st.symbol,
    name: symbolName(st.symbol),
    venue: source,
    kind: symbolKind(cat),
    currency: cat === "forex" && st.symbol.length === 6 ? st.symbol.slice(3) : cat === "indices" ? "" : "USD",
    open: marketOpen,
    digits: cs.precision ?? digits,
    price: lastBar?.close ?? null,
    change: lastBar && prevBar ? lastBar.close - prevBar.close : null,
    changePct: lastBar && prevBar && prevBar.close ? ((lastBar.close - prevBar.close) / prevBar.close) * 100 : null,
    volume: lastBar?.volume ?? null,
    note: meta.isProxy ? meta.note || "Futures proxy" : undefined,
  };
  const detailKey = `${detail.price}|${detail.volume}|${detail.open}|${detail.venue}|${detail.note}|${detail.digits}`;
  const railPrevW = useRef(0);
  const toggleRailWide = () => {
    if (term.railW >= TERM_LIMITS.railMax - 8) setTerm((t) => ({ ...t, railW: railPrevW.current || 300 }));
    else { railPrevW.current = term.railW; setTerm((t) => ({ ...t, railW: TERM_LIMITS.railMax })); }
  };
  const watchPanel = (
    <ProWatchlist
      symbols={st.watchlist}
      active={st.symbol}
      onSelect={(code) => update({ symbol: code })}
      onAdd={() => setDialog("watchAdd")}
      onRemove={(code) => update({ watchlist: st.watchlist.filter((c) => c !== code) })}
      onReset={() => update({ watchlist: DEFAULT_WATCHLIST })}
      onClear={() => update({ watchlist: [] })}
      detail={detail}
      expanded={term.railW >= TERM_LIMITS.railMax - 8}
      onExpand={toggleRailWide}
    />
  );
  const addBuiltin = (kind: IndicatorKind) => {
    const meta = INDICATOR_META[kind];
    const color = INDICATOR_COLORS[st.indicators.length % INDICATOR_COLORS.length];
    update({ indicators: [...st.indicators, { id: newIndicatorId(), kind, params: { ...meta.defaults }, color }] });
  };
  const railTabs: ProRailTab[] = useMemo(
    () => {
      const extra = rail ?? [];
      const ai = extra.findIndex((t) => t.id === "alerts");
      const objects: ProRailTab[] = narrow ? [] : [{ id: "objects", label: "Object tree", icon: <Layers size={20} strokeWidth={1.5} />, content: <ProObjectTreePane store={store} tf={st.tf} />, badge: store.items.length || undefined }];
      return [
      { id: "watch", label: "Watchlist", icon: <List size={20} strokeWidth={1.5} />, content: watchPanel },
      ...extra.slice(0, ai + 1), ...objects, ...extra.slice(ai + 1),
      ...(customInd ? [{ id: "library", label: "Indicator library", icon: <Library size={20} strokeWidth={1.5} />, content: (h: HTMLElement | null) => <ProCommunityIndicators host={h} ctl={customInd} onAddBuiltin={addBuiltin} /> }] : []),
      ];
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rail, st.watchlist, st.symbol, st.tf, narrow, customInd, st.indicators, detailKey, storeVer, term.railW],
  );
  // desktop: "Object tree" (left toolbar / context menu) opens the side panel tab instead of a floating box
  useEffect(() => {
    if (narrow || !store.objectTree) return;
    store.setObjectTree(false);
    setVisited((v) => (v.has("objects") ? v : new Set(v).add("objects")));
    setTerm((t) => (t.railOpen && t.railTab === "objects" ? { ...t, railOpen: false } : { ...t, railOpen: true, railTab: "objects" }));
  }, [storeVer, narrow, store]);
  const curRail = railTabs.find((t) => t.id === term.railTab) ?? railTabs[0];
  // phone sheets: every rail panel plus the (hidden) bottom strip panels (paper trading)
  const mobilePanels: ProRailTab[] = narrow
    ? [...railTabs, ...tabs.map((t) => ({ id: `bt-${t.id}`, label: t.label, icon: null, content: t.content }))]
    : [];
  const pickRail = (id: string) => {
    setVisited((v) => (v.has(id) ? v : new Set(v).add(id)));
    // the chat opens roomier by default (about 1.5x the usual panel); a width the user already chose is kept
    setTerm((t) => (t.railOpen && t.railTab === id ? { ...t, railOpen: false } : { ...t, railOpen: true, railTab: id, railW: id === "chat" && t.railW < 440 ? 440 : t.railW }));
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
  const legendTitle = cs.status.titleMode === "ticker" ? st.symbol : symbolName(st.symbol);
  dialogRef.current = dialog || (csOpen ? "cs" : drawSetId ? "ds" : null);
  const volNow = (() => { const cs2 = viewCandles(); if (!lgd) return null; const t = lgd.time; const i = t == null ? cs2.length - 1 : cs2.findIndex((c) => c.time === t); return i >= 0 ? (cs2[i]?.volume ?? null) : null; })();
  const drawProps = {
    store, version: storeVer, tool, onTool: setTool, keep: keepTool, onKeep: () => setKeepTool((k) => !k),
    magnet: cs.magnet, favs, onFav: toggleFav, favShow: cs.favBarShow, onFavShow: () => setCs((c) => ({ ...c, favBarShow: !c.favBarShow })), onMagnet: () => setCs((c) => ({ ...c, magnet: c.magnet === "off" ? "weak" : c.magnet === "weak" ? "strong" : "off" })), host,
    onMagnetSet: (m: "off" | "weak" | "strong") => setCs((c) => ({ ...c, magnet: m })),
    indCount: st.indicators.length, indHidden: st.indicators.length > 0 && st.indicators.every((i) => i.hidden),
    onHideInd: (hidden: boolean) => update({ indicators: st.indicators.map((i) => ({ ...i, hidden })) }),
    onClearInd: () => update({ indicators: [] }),
  };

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
      className={`pc-root pc-term${fullscreen ? " is-full" : ""}${pseudoFull ? " is-pfull" : ""}${narrow ? " is-narrow" : ""}${narrow && focus ? " is-focus" : ""}`}
      ref={rootRef}
      onPointerEnter={() => { rootHover.current = true; }}
      onPointerLeave={() => { rootHover.current = false; }}
      style={{ ["--pc-rail-w" as string]: `${term.railW}px`, ["--pc-bottom-h" as string]: `${term.bottomH}px` }}
    >
      <ProTip />
      {!narrow && <ProChartToolbar
        host={host}
        symbol={st.symbol}
        category={symInfo?.category}
        tf={st.tf}
        style={st.style}
        fullscreen={fullscreen}
        indicatorCount={st.indicators.length}
        onOpenSymbol={() => setDialog("symbol")}
        onTf={(tf) => update({ tf })}
        onStyle={(style) => update({ style })}
        onOpenIndicators={() => { setIndTab("builtin"); setDialog("indicators"); }}
        onOpenIndicatorsTab={customInd ? (t) => { setIndTab(t); setDialog("indicators"); } : undefined}
        onAddIndicator={addBuiltin}
        onSettings={() => setCsOpen(true)}
        onScreenshot={shot}
        onFullscreen={toggleFullscreen}
        onAlert={railTabs.some((t) => t.id === "alerts") ? () => pickRail("alerts") : undefined}
        alertCount={railTabs.find((t) => t.id === "alerts")?.badge}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onUndo={() => store.undo()}
        onRedo={() => store.redo()}
        narrow={narrow}
        drawSlot={narrow ? <ProDrawCompact {...drawProps} /> : null}
        onReplay={onReplayToggle}
        replayActive={replayActive}
      />}

      <div className="pc-body">
        {!narrow && (
          <div className="pc-left" data-slot="left-tools" aria-label="Tools">
            <ProDrawToolbar {...drawProps} />
            {leftSlot && <><span className="pc-left-sep" aria-hidden />{leftSlot}</>}
          </div>
        )}

        <div className="pc-center">
          <div className="pc-chartwrap" style={bgCss ? { background: bgCss } : undefined}>
            <div className="pc-chart" ref={hostElRef} dir="ltr" />
            {/* لوگوی Arion جای واترمارک چارت (attributionLogo خاموشه)؛ ارجاع TradingView در نوار پایین می‌مونه */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="pc-brandmark" src={sectionWordmarkSm(light ? "light" : "dark")} width={66} height={9} alt="" decoding="async" draggable={false} />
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
                host={host}
                onAlert={onAlertAtPrice}
                onAlertLine={onAlertLine}
                tf={st.tf}
                digits={digits}
                pip={symInfo?.pip ?? 0.0001}
                color="#2962FF"
                tz={tz}
                getChart={() => chartRef.current}
                getSeries={() => mainRef.current}
                getCandles={viewCandles}
                onToolDone={() => setTool(null)}
              />
            )}
            {narrow && lgd && (
              <div className="pc-legend pa-legend" dir="ltr">
                <div className="pa-lg1">
                  <ProSymIcon code={st.symbol} size={20} />
                  <span className="pa-lg-name">{legendTitle}</span>
                  {source && <span className="pa-lg-src">{source}</span>}
                  {marketOpen != null && <span className={`pa-chip ${marketOpen ? "is-open" : "is-closed"}`}><i aria-hidden />{marketOpen ? "Open" : "Closed"}</span>}
                </div>
                {lgd.c != null && (
                  <div className={`pa-lg2${up ? "" : " is-down"}`}>
                    <b>{fmtNum(lgd.c, cs.precision ?? digits)}</b>
                    {chg != null && <span><i className="pa-chg-abs">{fmtSigned(chg, cs.precision ?? digits)} </i>{fmtPct(chgPct ?? 0, true)}</span>}
                  </div>
                )}
                <button type="button" className="pa-lg-chev" aria-expanded={lgOpen} aria-label={lgOpen ? "Hide chart details" : "Show chart details"} onClick={() => setLgOpen((o) => !o)}><ChevronDown size={20} strokeWidth={1.5} /></button>
                {lgOpen && (
                  <div className="pa-lg-more">
                    {lgd.o != null && (
                      <span className={`pc-ohlc ${up ? "is-up" : "is-down"}`}>
                        <span>O<b>{fmtNum(lgd.o, cs.precision ?? digits)}</b></span> <span>H<b>{fmtNum(lgd.h, cs.precision ?? digits)}</b></span> <span>L<b>{fmtNum(lgd.l, cs.precision ?? digits)}</b></span> <span>C<b>{fmtNum(lgd.c, cs.precision ?? digits)}</b></span>
                      </span>
                    )}
                    {meta.bid != null && meta.ask != null && meta.ask >= meta.bid && (
                      <div className="pc-lg-line pc-lg-bs">
                        <span className="pc-bs is-sell"><small>SELL</small><b>{fmtNum(meta.bid, cs.precision ?? digits)}</b></span>
                        <span className="pc-bs-spread">{((meta.ask - meta.bid) / (symInfo?.pip || 0.0001)).toFixed(1)}</span>
                        <span className="pc-bs is-buy"><small>BUY</small><b>{fmtNum(meta.ask, cs.precision ?? digits)}</b></span>
                      </div>
                    )}
                    {volNow != null && volNow > 0 && <div className="pc-lg-line pc-legend-vol"><span>Volume</span> <b className={up ? "is-up" : "is-down"} dir="ltr">{fmtVol(volNow)}</b></div>}
                    {meta.isProxy && <div className="pc-lg-line"><span className="pc-lg-proxy" title={meta.note}>{meta.adjusted ? "Spot-adjusted" : /perpetual/i.test(meta.note ?? "") ? "Perpetual swap" : /exchange/i.test(meta.note ?? "") ? "Exchange price" : "Futures proxy"}</span></div>}
                    {indLegend.map((s2) => (
                      <div key={s2.cfg.id + s2.lineIdx} className={`pc-lg-line pc-legend-ind${s2.cfg.hidden ? " is-off" : ""}`}>
                        <span className="pc-lg-iname">{s2.lineIdx === 0 ? INDICATOR_META[s2.cfg.kind].label : ""}</span> <span className="pc-lg-iparams">{s2.label}</span> <span className="pc-lg-ival" style={{ color: s2.color }}>{fmtNum(lgd.vals[`${s2.cfg.id}:${s2.key}`], 2)}</span>
                        {s2.lineIdx === 0 && (
                          <span className="pc-legend-acts" dir={ltrDir}>
                            <button type="button" aria-label={s2.cfg.hidden ? "Show" : "Hide"} onClick={() => update({ indicators: st.indicators.map((i) => (i.id === s2.cfg.id ? { ...i, hidden: !i.hidden } : i)) })}>{s2.cfg.hidden ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}</button>
                            <button type="button" aria-label="Indicator settings" onClick={() => { setIndTab("active"); setDialog("indicators"); }}><Settings size={16} strokeWidth={1.5} /></button>
                            <button type="button" aria-label="Remove" onClick={() => update({ indicators: st.indicators.filter((i) => i.id !== s2.cfg.id) })}><X size={16} strokeWidth={1.5} /></button>
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {narrow && (
              <>
                <button type="button" className="pc-rt pa-rt pd-ui" data-rt tabIndex={-1} aria-hidden="true" aria-label="Scroll to latest bar" onClick={scrollBackBtn}><ChevronsRight size={20} strokeWidth={1.5} /></button>
                <div className="pa-tr pd-ui">
                  <button type="button" className={focus ? "is-on" : ""} aria-pressed={focus} aria-label={focus ? "Show app navigation" : "Maximize chart"} onClick={() => setFocus((f) => !f)}>{focus ? <Minimize2 size={18} strokeWidth={1.5} /> : <Maximize2 size={18} strokeWidth={1.5} />}</button>
                </div>
                <a className="pa-tvlink" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">Charts by TradingView</a>
              </>
            )}
            {!narrow && lgd && (
              <div className="pc-legend" dir="ltr">
                {(cs.status.logo || cs.status.symbol || ((cs.status.ohlc || cs.status.change) && lgd.o != null)) && (
                  <div className="pc-lg-line pc-legend-main">
                    {cs.status.logo && <ProSymIcon code={st.symbol} size={18} />}
                    {cs.status.symbol && (
                      <>
                        <span className="pc-lg-title">{legendTitle}</span>
                        <span className="pc-lg-dot">{"\u00B7"}</span><span className="pc-lg-int">{legendInterval(st.tf)}</span>
                        {source && <><span className="pc-lg-dot">{"\u00B7"}</span><span className="pc-lg-src">{source}</span></>}
                        {cs.status.marketStatus && marketOpen != null && <span className={`pc-lg-pill ${marketOpen ? "is-open" : "is-closed"}`}><i aria-hidden />{marketOpen ? "Open" : "Closed"}</span>}
                        {meta.isProxy && <span className="pc-lg-proxy" title={meta.note}>{meta.adjusted ? "Spot-adjusted" : /perpetual/i.test(meta.note ?? "") ? "Perpetual swap" : /exchange/i.test(meta.note ?? "") ? "Exchange price" : "Futures proxy"}</span>}
                      </>
                    )}
                    {(cs.status.ohlc || cs.status.change) && lgd.o != null && (
                      <span className={`pc-ohlc ${up ? "is-up" : "is-down"}`}>
                        {cs.status.ohlc && <><span>O<b>{fmtNum(lgd.o, cs.precision ?? digits)}</b></span> <span>H<b>{fmtNum(lgd.h, cs.precision ?? digits)}</b></span> <span>L<b>{fmtNum(lgd.l, cs.precision ?? digits)}</b></span> <span>C<b>{fmtNum(lgd.c, cs.precision ?? digits)}</b></span></>}
                        {cs.status.change && chg != null && <> <b className="pc-lg-chg">{fmtSigned(chg, cs.precision ?? digits)} {fmtPct(chgPct ?? 0, true)}</b></>}
                      </span>
                    )}
                  </div>
                )}
                {cs.status.symbol && meta.bid != null && meta.ask != null && meta.ask >= meta.bid && (
                  <div className="pc-lg-line pc-lg-bs">
                    <span className="pc-bs is-sell"><small>SELL</small><b>{fmtNum(meta.bid, cs.precision ?? digits)}</b></span>
                    <span className="pc-bs-spread">{((meta.ask - meta.bid) / (symInfo?.pip || 0.0001)).toFixed(1)}</span>
                    <span className="pc-bs is-buy"><small>BUY</small><b>{fmtNum(meta.ask, cs.precision ?? digits)}</b></span>
                  </div>
                )}
                {cs.status.volume && volNow != null && volNow > 0 && (
                  <div className="pc-lg-line pc-legend-vol"><span>Volume</span> <b className={up ? "is-up" : "is-down"} dir="ltr">{fmtVol(volNow)}</b></div>
                )}
                {indLegend.length > 0 && (
                  <button type="button" className="pc-lg-fold" aria-expanded={!indFold} aria-label={indFold ? "Show indicator values" : "Hide indicator values"} onClick={() => setIndFold((f) => !f)}>
                    <ChevronDown size={14} strokeWidth={1.75} />{indFold && <span>{new Set(indLegend.map((x) => x.cfg.id)).size}</span>}
                  </button>
                )}
                {!indFold && (cs.status.indTitles || cs.status.indArgs || cs.status.indValues) && indLegend.map((s) => (
                  <div key={s.cfg.id + s.lineIdx} className={`pc-lg-line pc-legend-ind${s.cfg.hidden ? " is-off" : ""}`}>
                    {cs.status.indTitles && s.lineIdx === 0 && <span className="pc-lg-iname">{INDICATOR_META[s.cfg.kind].label}</span>} {cs.status.indArgs && <span className="pc-lg-iparams">{s.label}</span>} {cs.status.indValues && <span className="pc-lg-ival" style={{ color: s.color }}>{fmtNum(lgd.vals[`${s.cfg.id}:${s.key}`], 2)}</span>}
                    {s.lineIdx === 0 && (
                      <span className="pc-legend-acts" dir={ltrDir}>
                        <button type="button" aria-label={s.cfg.hidden ? "Show" : "Hide"} title={s.cfg.hidden ? "Show" : "Hide"} onClick={() => update({ indicators: st.indicators.map((i) => (i.id === s.cfg.id ? { ...i, hidden: !i.hidden } : i)) })}>{s.cfg.hidden ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}</button>
                        <button type="button" aria-label="Indicator settings" title="Settings" onClick={() => { setIndTab("active"); setDialog("indicators"); }}><Settings size={15} strokeWidth={1.5} /></button>
                        <button type="button" aria-label="Remove" title="Remove" onClick={() => update({ indicators: st.indicators.filter((i) => i.id !== s.cfg.id) })}><X size={15} strokeWidth={1.5} /></button>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {favs.length > 0 && cs.favBarShow && <ProDrawFavBar favs={favs} tool={tool} onTool={setTool} pos={cs.favBarPos} onPos={(p) => setCs((c) => ({ ...c, favBarPos: p }))} />}
            {narrow && <ProDrawMobileBar store={store} tool={tool} keep={keepTool} onKeep={drawProps.onKeep} magnet={cs.magnet} onMagnet={drawProps.onMagnet} />}
            {overlaySlot}
            {cs.scale.closeTimer && cs.scale.lastLabel && <div ref={cdRef} className="pc-closein" dir="ltr" role="timer" aria-label="Time to bar close"><span /><span /></div>}
            {drawMenu && (() => {
              const d = store.get(drawMenu.id);
              if (!d) return null;
              const close = () => setDrawMenu(null);
              return (
                <>
                  <div className="pp-menu-backdrop pd-ui" style={{ position: "absolute", inset: 0, zIndex: 8 }} onPointerDown={close} />
                  <div className="tvd tvd-menu pd-ui pc-ctx" style={{ left: Math.max(4, drawMenu.x), top: Math.max(4, drawMenu.y), zIndex: 9, position: "absolute", minWidth: 200 }} role="menu" dir="ltr">
                    <button type="button" role="menuitem" className="tvd-mi" onClick={() => { setDrawSetId(d.id); close(); }}><span className="tvd-ml">Settings...</span></button>
                    <button type="button" role="menuitem" className="tvd-mi" onClick={() => { store.clone(d.id, newDrawingId(), TF_SECONDS[st.tf] * 2, 0); close(); }}><span className="tvd-ml">Clone</span><span className="tvd-mkey">Ctrl+Drag</span></button>
                    <button type="button" role="menuitem" className="tvd-mi" onClick={() => { store.update(d.id, { locked: !d.locked }); close(); }}><span className="tvd-ml">{d.locked ? "Unlock" : "Lock"}</span></button>
                    <button type="button" role="menuitem" className="tvd-mi" onClick={() => { store.update(d.id, { hidden: true }); close(); }}><span className="tvd-ml">Hide</span></button>
                    <div className="tvd-msep" />
                    <button type="button" role="menuitem" className="tvd-mi is-danger" onClick={() => { store.remove(d.id); close(); }}><span className="tvd-ml">Remove</span><span className="tvd-mkey">Del</span></button>
                  </div>
                </>
              );
            })()}
            <div className="pc-nav pd-ui" role="group" aria-label="Chart navigation">
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Zoom in" title="Ctrl +" onClick={() => zoom(0.8)}><ZoomIn size={15} /></button>
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Zoom out" title="Ctrl -" onClick={() => zoom(1.25)}><ZoomOut size={15} /></button>
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Reset and go to latest" title="Alt+R" onClick={resetView}><ChevronsRight size={15} className="dir-flip-ltr" /></button>
            </div>
            {!narrow && <button type="button" className="pc-rt pc-rt-d pd-ui" data-rt tabIndex={-1} aria-hidden="true" aria-label="Scroll to latest bar" title="Jump to the latest bar" onClick={scrollBackBtn}><ChevronsRight size={16} strokeWidth={1.5} /></button>}
            {loading && !candlesRef.current.length && <div className="pc-skel" aria-hidden="true">{SKEL_BARS.map((b, i) => <i key={i} style={{ ["--h" as string]: b.h, ["--y" as string]: b.y, ["--d" as string]: `${i * 14}ms` }} />)}</div>}
            {loading && <div className="pc-state" role="status"><Spinner size={22} label={null} /></div>}
            {!loading && error && (
              <div className="pc-state pc-state-err" role="alert">
                <p>{error}</p>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}><RefreshCw size={14} />Retry</button>
              </div>
            )}
          </div>

          {!narrow && <ProBottomBar
            host={host}
            tz={tz}
            onTz={setTz}
            onRange={pickRange}
            activeRange={activeRange}
            onGoto={(d) => void gotoDate(d)}
            percent={percentScale}
            onPercent={togglePercent}
            log={logScale}
            onLog={toggleLog}
            auto={autoScale}
            onAuto={toggleAuto}
            narrow={narrow}
            showModes={cs.scale.buttons}
          />}

          {tabs.length > 0 && (
            <div className={`pc-bottom${bottomOpen ? " is-open" : ""}`} data-slot="bottom-panel" style={bottomOpen ? { height: bottomMax ? "62%" : term.bottomH } : undefined}>
              {bottomOpen && !narrow && (
                <div className="pc-split pc-split-h" role="separator" aria-orientation="horizontal" tabIndex={0} aria-label="Resize bottom panel" onPointerDown={dragSplit("bottom")} onKeyDown={splitKey("bottom")} />
              )}
              <div className="pc-bottom-bar">
                <div className="pc-btabs" role="tablist" aria-label="Bottom panel">
                  {tabs.map((t) => (
                    <button key={t.id} type="button" role="tab" aria-selected={t.id === activeTab?.id} className={`pc-btab${t.id === activeTab?.id ? " is-on" : ""}`} onClick={() => { setBottomId(t.id); setBottomOpen(() => true); }}>{t.label}</button>
                  ))}
                </div>
                <span className="pc-grow" />
                {bottomOpen && !narrow && (
                  <button type="button" className="pc-iconbtn" title={bottomMax ? "Restore panel" : "Maximize panel"} aria-label={bottomMax ? "Restore panel" : "Maximize panel"} onClick={() => setBottomMax((m) => !m)}>
                    {bottomMax ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                  </button>
                )}
                <button type="button" className="pc-iconbtn" title={bottomOpen ? "Collapse panel" : "Expand panel"} aria-expanded={bottomOpen} aria-label={bottomOpen ? "Collapse panel" : "Expand panel"} onClick={() => setBottomOpen((o) => !o)}>
                  {bottomOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                </button>
              </div>
              {bottomOpen && activeTab && <div className="pc-bottom-body">{activeTab.content}</div>}
            </div>
          )}

        </div>

        {!narrow && term.railOpen && (
          <>
            <div className="pc-split pc-split-v" role="separator" aria-orientation="vertical" tabIndex={0} aria-label="Resize side panel" onPointerDown={dragSplit("rail")} onKeyDown={splitKey("rail")} />
            <div className="pc-rail-panel" aria-label={curRail?.label}>
              {curRail?.id !== "watch" && <div className="pc-rail-head"><b>{curRail?.label}</b><span className="pc-grow" /><button type="button" className="pc-rail-x" aria-label="Close panel" title="Close panel" onClick={() => setTerm((t) => ({ ...t, railOpen: false }))}><X size={18} strokeWidth={1.4} /></button></div>}
              <div className="pc-rail-body">{railBody}</div>
            </div>
          </>
        )}
        {!narrow && (
          <div className="pc-rail-strip" role="tablist" aria-orientation="vertical" aria-label="Side panels">
            {railTabs.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={term.railOpen && t.id === term.railTab} className={`pc-rail-btn${term.railOpen && t.id === term.railTab ? " is-on" : ""}`} aria-label={t.label} data-tip={t.label} onClick={() => pickRail(t.id)}>
                {t.icon}{t.badge ? <i className="pc-count pc-rail-badge">{t.badge}</i> : null}
              </button>
            ))}
          </div>
        )}
      </div>

      {narrow && (
        <ProMobileChrome
          symbol={st.symbol}
          category={symInfo?.category}
          tf={st.tf}
          style={st.style}
          watchlist={st.watchlist}
          onSymbol={(code) => update({ symbol: code })}
          onOpenSymbolSearch={() => setDialog("symbol")}
          onTf={(tf) => update({ tf })}
          onStyle={(style) => update({ style })}
          onOpenIndicators={() => { setIndTab("builtin"); setDialog("indicators"); }}
          indicatorCount={st.indicators.length}
          drawSlot={<ProDrawCompact {...drawProps} />}
          canUndo={store.canUndo}
          canRedo={store.canRedo}
          onUndo={() => store.undo()}
          onRedo={() => store.redo()}
          fullscreen={fullscreen}
          onFullscreen={toggleFullscreen}
          focus={focus}
          onFocus={setFocus}
          onScreenshot={shot}
          onSettings={() => setCsOpen(true)}
          onReplay={onReplayToggle}
          replayActive={replayActive}
          panels={mobilePanels}
          host={host}
        />
      )}
      {dialog === "symbol" && <ProSymbolSearch host={host} current={st.symbol} initialQuery={typed} onPick={(code) => update({ symbol: code })} onClose={() => { setDialog(null); setTyped(""); }} />}
      {dialog === "watchAdd" && <ProSymbolSearch host={host} title="Add to watchlist" onPick={addWatch} onClose={() => setDialog(null)} />}
      {dialog === "indicators" && <ProIndicatorsSheet host={host} initialTab={indTab} indicators={st.indicators} customInd={customInd} onChange={(indicators) => update({ indicators })} onClose={() => setDialog(null)} />}
      {csOpen && (
        <ProChartSettingsDialog
          host={host}
          settings={cs}
          onChange={setCs}
          onClose={() => setCsOpen(false)}
          precisionAuto={digits}
          timezone={tz}
          onTimezone={setTz}
          themeColors={{ bg: light ? "#ffffff" : "#131722", grid: colorsRef.current?.grid ?? "rgba(128,128,128,0.1)", cross: colorsRef.current?.cross ?? "#888888", text: colorsRef.current?.text ?? "#8a9099", accent: colorsRef.current?.accent ?? "#00a86b" }}
        />
      )}
      {drawSetId && <ProDrawingSettingsDialog host={host} store={store} id={drawSetId} digits={digits} tf={st.tf} getCandles={viewCandles} onClose={() => setDrawSetId(null)} />}
    </div>
  );
}
