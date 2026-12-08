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

/** ورودی باید به ترتیب زمان باشه (اگه نبود مرتب می‌شه). کندل‌های نامعتبر (NaN) رد می‌شن. */
export function aggregateCandles(candles: Candle[], tfSeconds: number): Candle[] {
  const sorted = [...candles]
    .filter((c) => [c.time, c.open, c.high, c.low, c.close].every(Number.isFinite))
    .sort((a, b) => a.time - b.time);
  const out: Candle[] = [];
  let cur: Candle | null = null;
  let curStart = -1;
  for (const c of sorted) {
    const start = bucketStart(c.time, tfSeconds);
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
