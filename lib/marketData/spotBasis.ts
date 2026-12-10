// پایه‌ی (basis) فیوچرز تا اسپات برای فلزات: کندل‌های یاهو فیوچرزی‌ان و چند دلار بالاتر از اسپات واقعی می‌شینن.
// basis = bid اسپات Swissquote - آخرین قیمت فیوچرز (همون لحظه)؛ با EMA کند (ثابت زمانی 10 دقیقه) روی میانه‌ی چند نمونه نرم می‌شه تا کندل‌ها بین poll ها جابه‌جا نشن
// و به همه‌ی کندل‌های سری (کل تاریخچه، یکنواخت) اضافه می‌شه تا صفحه‌های تاریخچه و دم زنده به هم بچسبن. فقط سمت سرور.
import type { Candle, MarketSymbol } from "./types";

/** basis نرم‌شده تا این مدت برای صفحه‌های تاریخچه دوباره استفاده می‌شه */
export const BASIS_TTL_MS = 60_000;
/** ثابت زمانی EMA (کند و پایدار: کندل‌های بسته نباید با هر poll جابه‌جا بشن) */
export const BASIS_TAU_MS = 10 * 60_000;
/** حداقل فاصله‌ی دو نمونه‌ی ورودی به EMA */
export const BASIS_SAMPLE_MS = 5_000;
/** تعداد نمونه‌های خام اخیر برای میانه (حذف نقطه‌ی پرت) */
export const BASIS_MEDIAN_N = 5;
/** اگه از این مدت بی‌به‌روزرسانی بمونه EMA قدیمیه و از نو شروع می‌شه */
export const BASIS_RESET_MS = 15 * 60_000;
export const BASIS_MAX_FRACTION = 0.02;
export const SPOT_MAX_AGE_MS = 10_000;
export const ADJUSTED_NOTE = "Futures data adjusted to spot";
export const PERP_ADJUSTED_NOTE = "Perpetual data adjusted to spot";
/** منبع‌های پرپچوال (نام نمایشی provider) */
const PERP_SOURCES = new Set(["OKX", "Hyperliquid", "Gate.io"]);
/** متن تعدیل به اسپات به‌ازای منبع کندل: پرپچوال یا فیوچرز */
export const adjustedNote = (source: string | undefined) => (source && PERP_SOURCES.has(source) ? PERP_ADJUSTED_NOTE : ADJUSTED_NOTE);

/** پایه‌ی خام یک لحظه؛ null اگه ورودی نامعتبر یا نامعقول */
export function rawBasis(spotBid: number, futuresLast: number): number | null {
  if (!Number.isFinite(spotBid) || !Number.isFinite(futuresLast) || spotBid <= 0 || futuresLast <= 0) return null;
  const b = spotBid - futuresLast;
  return Math.abs(b) / spotBid > BASIS_MAX_FRACTION ? null : b;
}

/** EMA: prev نبود یا کهنه = مقدار خام */
export function smoothBasis(prev: number | null | undefined, raw: number, alpha = 0.05): number {
  if (prev === null || prev === undefined || !Number.isFinite(prev)) return raw;
  return prev + alpha * (raw - prev);
}

/** فید اسپات تازه‌ست؟ (ts میلی‌ثانیه؛ مقدار نامعقول = تازه فرض می‌شه) */
export function spotFresh(ts: number, now = Date.now()): boolean {
  if (!Number.isFinite(ts) || ts < 1e12) return true;
  return now - ts <= SPOT_MAX_AGE_MS;
}

/** basis رو به OHLC همه‌ی کندل‌ها اضافه می‌کنه (حجم دست نمی‌خوره) و گرد می‌کنه */
export function shiftCandles(candles: Candle[], basis: number, digits: number): Candle[] {
  if (!basis || !candles.length) return candles;
  const f = 10 ** Math.min(10, digits + 1);
  const r = (v: number) => Math.round((v + basis) * f) / f;
  return candles.map((c) => ({ ...c, open: r(c.open), high: r(c.high), low: r(c.low), close: r(c.close) }));
}

/** فقط فلزات (فیوچرزی یاهو) تعدیل می‌شن، نه انرژی/شاخص */
export const isBasisSymbol = (s: Pick<MarketSymbol, "category">) => s.category === "metals";

type State = { ema: number; at: number; samples: number[] };
const states = new Map<string, State>();

export function medianOf(v: number[]): number {
  const a = [...v].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/** basis رو به گام قیمت نماد (10^-digits) گرد می‌کنه تا تغییر ریز همه‌ی کندل‌ها رو بازنویسی نکنه */
export function roundBasis(basis: number, digits: number): number {
  const f = 10 ** Math.min(10, digits);
  return Math.round(basis * f) / f;
}

/**
 * نمونه‌ی تازه رو می‌گیره و basis نرم‌شده رو برمی‌گردونه (null = نامعتبر).
 * نمونه‌ها حداکثر هر 5 ثانیه وارد می‌شن، میانه‌ی 5 نمونه‌ی اخیر به EMA کند با alpha = 1 - exp(-dt/tau) می‌ره.
 */
export function updateBasis(code: string, spotBid: number, futuresLast: number, now = Date.now()): number | null {
  const raw = rawBasis(spotBid, futuresLast);
  if (raw === null) return null;
  let st = states.get(code);
  if (st && now - st.at > BASIS_RESET_MS) st = undefined;
  if (!st) {
    st = { ema: raw, at: now, samples: [raw] };
    states.set(code, st);
    return st.ema;
  }
  if (now - st.at < BASIS_SAMPLE_MS) return st.ema;
  st.samples.push(raw);
  if (st.samples.length > BASIS_MEDIAN_N) st.samples.shift();
  const alpha = 1 - Math.exp(-(now - st.at) / BASIS_TAU_MS);
  st.ema = smoothBasis(st.ema, medianOf(st.samples), alpha);
  st.at = now;
  return st.ema;
}

/** basis نرم‌شده‌ی کش‌شده اگه کمتر از 60 ثانیه از به‌روزرسانیش گذشته */
export function cachedBasis(code: string, now = Date.now()): number | null {
  const s = states.get(code);
  return s && now - s.at < BASIS_TTL_MS ? s.ema : null;
}

export function clearBasis(): void { states.clear(); }
