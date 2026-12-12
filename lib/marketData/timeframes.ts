// نقشه‌ی تایم‌فریم‌ها: هر منبع کدوم‌ها رو بومی می‌ده و بقیه از کدوم تایم‌فریم ریزتر تجمیع می‌شن،
// و کدوم تایم‌فریم‌ها برای هر دسته‌ی نماد اصلا قابل ارائه‌ست (ثانیه‌ای فقط جایی که منبع داده‌ی ثانیه‌ای داره).
// خالص و کلاینت‌سیف (فقط نوع و ثابت؛ هیچ import سروری).
import { BASE_TIMEFRAMES, TF_SECONDS, TIMEFRAMES, type MarketCategory, type Timeframe } from "./types";

/** شناسه‌ی منبع‌ها (هم‌نام UpstreamId؛ اینجا تکرار شده تا کلاینت چیزی از سرور import نکنه) */
export type TfProviderId = "oanda" | "swissquote" | "binance" | "okx" | "hyperliquid" | "gate" | "dukascopy" | "kraken" | "yahoofx" | "mtfeed" | "twelvedata" | "yahoo";

const BASE: readonly Timeframe[] = BASE_TIMEFRAMES;

/** تایم‌فریم‌هایی که هر منبع واقعا بومی می‌ده (بقیه با تجمیع از ریزتر) */
export const NATIVE_TFS: Record<TfProviderId, readonly Timeframe[]> = {
  // OANDA: S5 S10 S15 S30 M1 M2 M5 M10 M15 M30 H1 H2 H3 H4 D W M
  oanda: ["5s", "10s", "15s", "30s", "1m", "2m", "5m", "10m", "15m", "30m", "1h", "2h", "3h", "4h", "1D", "1W", "1M"],
  swissquote: [],
  // Binance klines: 1s 1m 3m 5m 15m 30m 1h 2h 4h 1d 1w 1M
  binance: ["1s", "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1D", "1W", "1M"],
  okx: BASE,
  hyperliquid: BASE,
  gate: BASE,
  // Dukascopy chart json3: 1SEC 10SEC 30SEC 1MIN 5MIN 10MIN 15MIN 30MIN 1HOUR 4HOUR 1DAY 1WEEK 1MONTH (2MIN/3MIN/45MIN/2HOUR/3HOUR خالی‌ان)
  dukascopy: ["1s", "10s", "30s", "1m", "5m", "10m", "15m", "30m", "1h", "4h", "1D", "1W", "1M"],
  // Kraken OHLC (فقط EURUSD/GBPUSD): 1 5 15 30 60 240 (دقیقه)؛ روزانه و بالاتر مرز روز متفاوت دارن و نیستن
  kraken: ["1m", "5m", "15m", "30m", "1h", "4h"],
  // فیوچرز CME فارکس در یاهو: 1m 5m 15m 30m 60m؛ بقیه (2m 3m 10m 45m 2h 3h 4h) تجمیع؛ روزانه و بالاتر از یاهوی اسپات (NO_DAILY_AGGREGATION)
  yahoofx: ["1m", "5m", "15m", "30m", "1h"],
  // فید متاتریدر (اکسپرت): تایم‌فریم‌های بومی بروکر
  mtfeed: ["1m", "5m", "15m", "30m", "1h", "1D", "1W", "1M"], // 4h بومی نیست: H4 بروکر روی شبکه‌ی UTC نیست، از 1h تجمیع می‌شه
  // Twelve Data: 1min 5min 15min 30min 45min 1h 2h 4h 1day 1week 1month
  twelvedata: ["1m", "5m", "15m", "30m", "45m", "1h", "2h", "4h", "1D", "1W", "1M"],
  yahoo: BASE,
};

/** تایم‌فریمی که از ثانیه‌ی منبع می‌گیرن (کوچک‌ترین ثانیه‌ی ممکن، نه الزاما بومی هر منبع) */
export const isSecondsTf = (tf: Timeframe): boolean => TF_SECONDS[tf] < 60;

export type TfPlan = {
  /** تایم‌فریمی که از منبع گرفته می‌شه */
  fetchTf: Timeframe;
  /** چند کندل منبع یک کندل نهایی می‌شه (1 = بومی) */
  factor: number;
};

/** ماه از روزانه، هفته از روزانه؛ بقیه از بزرگ‌ترین مقسوم‌علیه‌ی بومی */
function aggregationCandidates(tf: Timeframe): Timeframe[] {
  if (tf === "1M" || tf === "1W") return ["1D"];
  const sec = TF_SECONDS[tf];
  return TIMEFRAMES.filter((c) => TF_SECONDS[c] < sec && sec % TF_SECONDS[c] === 0).sort((a, b) => TF_SECONDS[b] - TF_SECONDS[a]);
}

/** منبع‌هایی که مرز روز/هفته/ماهشون با قرارداد فارکس فرق داره و نباید روزانه و بالاتر رو از ریزتر بسازن (کراکن: روز UTC، نه بسته‌شدن نیویورک) */
const NO_DAILY_AGGREGATION: ReadonlySet<TfProviderId> = new Set<TfProviderId>(["kraken", "yahoofx"]);

/** برنامه‌ی گرفتن یک تایم‌فریم از یک منبع؛ null = اون منبع نمی‌تونه (بدون داده‌ی کافی‌ریز) */
export function planFetch(id: TfProviderId, tf: Timeframe): TfPlan | null {
  const native = NATIVE_TFS[id];
  if (native.includes(tf)) return { fetchTf: tf, factor: 1 };
  if (NO_DAILY_AGGREGATION.has(id) && TF_SECONDS[tf] >= 86400) return null;
  for (const c of aggregationCandidates(tf)) {
    if (native.includes(c)) return { fetchTf: c, factor: tf === "1M" ? 30 : Math.round(TF_SECONDS[tf] / TF_SECONDS[c]) };
  }
  return null;
}

/** منبع‌هایی که کندل می‌دن به‌ازای دسته (برای تصمیم UI؛ هم‌نظر با routing.ts: فارکس/فلز/انرژی/شاخص/کالا → Dukascopy+Yahoo...) */
const CATEGORY_SOURCES: Record<MarketCategory, readonly TfProviderId[]> = {
  forex: ["oanda", "dukascopy", "twelvedata", "kraken", "yahoofx", "yahoo"],
  metals: ["oanda", "dukascopy", "twelvedata", "okx", "hyperliquid", "gate", "yahoo"],
  energy: ["oanda", "dukascopy", "twelvedata", "okx", "hyperliquid", "gate", "yahoo"],
  commodities: ["oanda", "dukascopy", "twelvedata", "okx", "hyperliquid", "gate", "yahoo"],
  indices: ["oanda", "dukascopy", "twelvedata", "hyperliquid", "okx", "gate", "yahoo"],
  stocks: ["twelvedata", "hyperliquid", "okx", "gate", "yahoo"],
  crypto: ["binance", "yahoo"],
};

/**
 * تایم‌فریم‌هایی که برای این دسته قابل ارائه‌ست. ثانیه‌ای: کریپتو (Binance 1s) و دسته‌هایی که Dukascopy دارن،
 * ولی نه سهام (فقط منبع بدون ثانیه). یک نماد بدون نگاشت Dukascopy ممکنه عملا ثانیه نداشته باشه؛ سرور اون موقع خطای واضح می‌ده.
 */
export function supportedTimeframes(category: MarketCategory): Timeframe[] {
  const sources = CATEGORY_SOURCES[category];
  return TIMEFRAMES.filter((tf) => sources.some((id) => planFetch(id, tf) !== null));
}

export function isTfSupported(category: MarketCategory, tf: Timeframe): boolean {
  return supportedTimeframes(category).includes(tf);
}

/** نزدیک‌ترین تایم‌فریم پشتیبانی‌شده (برای وقتی تایم‌فریم فعلی در دسته‌ی تازه نیست) */
export function nearestSupportedTf(category: MarketCategory, tf: Timeframe): Timeframe {
  const ok = supportedTimeframes(category);
  if (ok.includes(tf)) return tf;
  const t = TF_SECONDS[tf];
  let best = ok[0] ?? "1h";
  let bd = Infinity;
  for (const c of ok) {
    const d = Math.abs(Math.log(TF_SECONDS[c] / t));
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
