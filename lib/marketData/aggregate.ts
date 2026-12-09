// تجمیع کندل‌ها به تایم‌فریم بزرگ‌تر. خالص و کلاینت‌سیف.
// 4h و کمتر از یک هفته: هم‌تراز با UTC 0؛ هفتگی: شروع از دوشنبه UTC؛ ماهانه: ماه میلادی.
import type { Candle } from "./types";

const DAY = 86400;
const WEEK = 7 * DAY;
// 1970-01-05 (دوشنبه) = 4 روز بعد از epoch (پنجشنبه)
const MONDAY_OFFSET = 4 * DAY;

export function bucketStart(time: number, tfSeconds: number): number {
  if (tfSeconds >= 28 * DAY) {
    const d = new Date(time * 1000);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
  }
  if (tfSeconds === WEEK) return Math.floor((time - MONDAY_OFFSET) / WEEK) * WEEK + MONDAY_OFFSET;
  return Math.floor(time / tfSeconds) * tfSeconds;
}

/** فاصله‌ای که از اون به بعد دو کندل پشت‌سرهم دو جلسه‌ی معاملاتی جدا حساب می‌شن */
const SESSION_GAP = 4 * 3600;

/**
 * ورودی باید به ترتیب زمان باشه (اگه نبود مرتب می‌شه). کندل‌های نامعتبر (NaN) رد می‌شن.
 * `session: true` (سهام و شاخص‌ها): کندل 4 ساعته از اولین کندل هر جلسه شروع می‌شه، نه از شبکه‌ی UTC،
 * پس سهام آمریکا 14:30 و 18:30 UTC می‌شه (9:30 و 13:30 نیویورک) و کندل نیمه‌ی 20:00 UTC ساخته نمی‌شه.
 */
export function aggregateCandles(candles: Candle[], tfSeconds: number, opts: { session?: boolean } = {}): Candle[] {
  const sorted = [...candles]
    .filter((c) => [c.time, c.open, c.high, c.low, c.close].every(Number.isFinite))
    .sort((a, b) => a.time - b.time);
  const out: Candle[] = [];
  let cur: Candle | null = null;
  let curStart = -1;
  let sessionOpen = 0;
  let prevTime = -Infinity;
  for (const c of sorted) {
    let start: number;
    if (opts.session && tfSeconds < DAY) {
      if (c.time - prevTime >= SESSION_GAP) sessionOpen = c.time;
      start = sessionOpen + Math.floor((c.time - sessionOpen) / tfSeconds) * tfSeconds;
    } else {
      start = bucketStart(c.time, tfSeconds);
    }
    prevTime = c.time;
    if (!cur || start !== curStart) {
      if (cur) out.push(cur);
      curStart = start;
      cur = { time: start, open: c.open, high: c.high, low: c.low, close: c.close, ...(c.volume != null ? { volume: c.volume } : {}) };
    } else {
      cur.high = Math.max(cur.high, c.high);
      cur.low = Math.min(cur.low, c.low);
      cur.close = c.close;
      if (c.volume != null) cur.volume = (cur.volume ?? 0) + c.volume;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * اولین جلسه‌ی ناقص یک پنجره‌ی دریافتی (که شاید از وسط جلسه شروع شده) رو حذف می‌کنه تا ساخت کندل 4 ساعته
 * با شروع جلسه، بین صفحه‌های تاریخچه یکسان بمونه. اگه فقط یک جلسه باشه دست نمی‌زنه.
 */
export function dropLeadingPartialSession(sorted: Candle[]): Candle[] {
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].time - sorted[i - 1].time >= SESSION_GAP) return sorted.slice(i);
  }
  return sorted;
}

/**
 * یاهو قیمت‌ها رو با نویز float32 می‌ده (1.086130142211914). تا یک رقم بیشتر از ارقام نماد گرد می‌کنیم
 * تا همه‌جا (راهنمای OHLC، هشدار، اندیکاتور) مقدار تمیز باشه و دو دریافت پشت‌سرهم یک کندل رو متفاوت نبینن.
 */
export function roundCandles(candles: Candle[], digits: number): Candle[] {
  const f = 10 ** Math.min(10, digits + 1);
  const r = (v: number) => Math.round(v * f) / f;
  return candles.map((c) => ({ ...c, open: r(c.open), high: r(c.high), low: r(c.low), close: r(c.close) }));
}
