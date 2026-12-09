// پایه‌ی (basis) فیوچرز تا اسپات برای فلزات: کندل‌های یاهو فیوچرزی‌ان و چند دلار بالاتر از اسپات واقعی می‌شینن.
// basis = bid اسپات Swissquote - آخرین قیمت فیوچرز (همون لحظه)؛ با EMA کوتاه نرم می‌شه تا هر poll نپره
// و به همه‌ی کندل‌های سری (کل تاریخچه، یکنواخت) اضافه می‌شه تا صفحه‌های تاریخچه و دم زنده به هم بچسبن. فقط سمت سرور.
import type { Candle, MarketSymbol } from "./types";

export const BASIS_TTL_MS = 5_000;
export const BASIS_EMA_ALPHA = 0.35;
/** اگه از این مدت بی‌به‌روزرسانی بمونه EMA قدیمیه و از نو شروع می‌شه */
export const BASIS_RESET_MS = 60_000;
/** بیشتر از این نسبت به اسپات = داده‌ی قاطی (مثلا منبع غلط) و تعدیل نمی‌شه */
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
export function smoothBasis(prev: number | null | undefined, raw: number, alpha = BASIS_EMA_ALPHA): number {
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

type State = { ema: number; at: number };
const states = new Map<string, State>();

/** یک نمونه‌ی تازه رو در EMA هر نماد می‌ریزه و basis نرم‌شده رو برمی‌گردونه (null = نامعتبر) */
export function updateBasis(code: string, spotBid: number, futuresLast: number, now = Date.now()): number | null {
  const raw = rawBasis(spotBid, futuresLast);
  if (raw === null) return null;
  const prev = states.get(code);
  const ema = smoothBasis(prev && now - prev.at <= BASIS_RESET_MS ? prev.ema : null, raw);
  states.set(code, { ema, at: now });
  return ema;
}

/** basis نرم‌شده‌ی کش‌شده اگه کمتر از 5 ثانیه از به‌روزرسانیش گذشته */
export function cachedBasis(code: string, now = Date.now()): number | null {
  const s = states.get(code);
  return s && now - s.at < BASIS_TTL_MS ? s.ema : null;
}

export function clearBasis(): void { states.clear(); }
