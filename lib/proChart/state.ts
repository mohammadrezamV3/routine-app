// وضعیت ذخیره‌شده‌ی چارت حرفه‌ای (فعلا فقط localStorage همین دستگاه؛ فاز بعد به lib/storage.ts می‌ره).
// خالص و بدون وابستگی به DOM به‌جز خود localStorage (همه‌جا try/catch).
import type { ChartStyle, IndicatorConfig, Timeframe } from "@/lib/marketData/types";
import { TIMEFRAMES } from "@/lib/marketData/types";

export const PRO_CHART_KEY = "arion:proChart";

export type ProChartState = {
  symbol: string;
  tf: Timeframe;
  style: ChartStyle;
  indicators: IndicatorConfig[];
  volume: boolean;
  watchlist: string[];
  showWatchlist: boolean;
};

export const DEFAULT_WATCHLIST = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "BTCUSD", "ETHUSD", "USDCAD", "AUDUSD"];

export const DEFAULT_PRO_STATE: ProChartState = {
  symbol: "EURUSD",
  tf: "1h",
  style: "candles",
  indicators: [],
  volume: true,
  watchlist: DEFAULT_WATCHLIST,
  showWatchlist: true,
};

const STYLES: ChartStyle[] = ["candles", "bars", "hollow", "heikin", "line", "area"];

/** رنگ‌های پیش‌فرض خطوط شاخص‌ها (به ترتیب افزودن) */
export const INDICATOR_COLORS = ["#F5B83D", "#4C9AFF", "#C77DFF", "#2DD4BF", "#FF7A59", "#8BD450", "#FF6FB5", "#9AA5B1"];

export function normalizeState(raw: unknown): ProChartState {
  const d = DEFAULT_PRO_STATE;
  if (!raw || typeof raw !== "object") return { ...d };
  const r = raw as Partial<ProChartState>;
  const inds = Array.isArray(r.indicators)
    ? r.indicators.filter((i) => i && typeof i.id === "string" && typeof i.kind === "string" && i.params && typeof i.params === "object")
    : [];
  return {
    symbol: typeof r.symbol === "string" && r.symbol ? r.symbol : d.symbol,
    tf: (TIMEFRAMES as readonly string[]).includes(r.tf as string) ? (r.tf as Timeframe) : d.tf,
    style: STYLES.includes(r.style as ChartStyle) ? (r.style as ChartStyle) : d.style,
    indicators: inds,
    volume: typeof r.volume === "boolean" ? r.volume : d.volume,
    watchlist: Array.isArray(r.watchlist) ? r.watchlist.filter((s) => typeof s === "string").slice(0, 60) : d.watchlist,
    showWatchlist: typeof r.showWatchlist === "boolean" ? r.showWatchlist : d.showWatchlist,
  };
}

export function loadProChartState(): ProChartState {
  try {
    const s = localStorage.getItem(PRO_CHART_KEY);
    if (s) return normalizeState(JSON.parse(s));
  } catch { /* بدون ذخیره هم درست کار می‌کنه */ }
  return { ...DEFAULT_PRO_STATE };
}

export function saveProChartState(state: ProChartState) {
  try { localStorage.setItem(PRO_CHART_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

/** ادغام کندل‌های جدید در آرایه‌ی موجود: ترتیب صعودی و بدون زمان تکراری */
export function mergeCandles<T extends { time: number }>(base: T[], incoming: T[]): T[] {
  if (!incoming.length) return base;
  const map = new Map<number, T>();
  for (const c of base) map.set(c.time, c);
  for (const c of incoming) map.set(c.time, c);
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

/** فاصله‌ی به‌روزرسانی زنده‌ی کندل آخر (میلی‌ثانیه) */
export const LIVE_POLL_MS = 3_000;
const LIVE_BACKOFF_MAX_MS = 60_000;

/**
 * فاصله‌ی تلاش بعدی بعد از یک درخواست زنده: موفق = 3 ثانیه؛ شکست = دو برابر (سقف 60 ثانیه)
 * و در 429/503 حداقل به اندازه‌ی Retry-After سرور (ثانیه). طوفان درخواست روی خطا نمی‌سازه.
 */
export function nextLivePollDelay(prevMs: number, failure: { status?: number; retryAfterSec?: number } | null): number {
  if (!failure) return LIVE_POLL_MS;
  const doubled = Math.max(LIVE_POLL_MS, prevMs) * 2;
  const ra = (failure.status === 429 || failure.status === 503) && failure.retryAfterSec ? failure.retryAfterSec * 1000 : 0;
  return Math.min(LIVE_BACKOFF_MAX_MS, Math.max(doubled, ra));
}

let idSeq = 0;
export function newIndicatorId(): string {
  idSeq += 1;
  return `ind_${Date.now().toString(36)}_${idSeq}`;
}
