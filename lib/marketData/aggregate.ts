// تجمیع کندل‌ها به تایم‌فریم بزرگ‌تر. خالص و کلاینت‌سیف.
// 4h و کمتر از یک هفته: هم‌تراز با UTC 0؛ هفتگی: شروع از دوشنبه UTC؛ ماهانه: ماه میلادی.
import { TF_SECONDS, type Candle, type Timeframe } from "./types";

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

/**
 * قیمت زنده (bid) رو روی کندل در حال شکل‌گیری می‌شونه: close = bid و high/low گسترش پیدا می‌کنن.
 * فقط وقتی آخرین کندل واقعا الان در جریانه و قیمت با اون هم‌مقیاسه (حداکثر 2% فاصله؛ وگرنه منبع‌ها قاطی شدن) اعمال می‌شه.
 * ورودی دست نمی‌خوره (آرایه‌ی تازه برمی‌گردونه).
 */
export function applySpotToLastCandle(candles: Candle[], tf: Timeframe, bid: number, nowSec: number, digits: number): Candle[] {
  const last = candles[candles.length - 1];
  if (!last || !Number.isFinite(bid) || bid <= 0) return candles;
  if (nowSec < last.time || nowSec >= last.time + TF_SECONDS[tf]) return candles;
  if (Math.abs(bid - last.close) / last.close > 0.02) return candles;
  const f = 10 ** Math.min(10, digits + 1);
  const v = Math.round(bid * f) / f;
  return [...candles.slice(0, -1), { ...last, close: v, high: Math.max(last.high, v), low: Math.min(last.low, v) }];
}

/** وضعیت کندل زنده‌ی در حال شکل‌گیری (از bid اسپات) برای یک نماد و تایم‌فریم */
export interface LiveBarState { bucket: number; open: number; high: number; low: number; close: number }

/**
 * کندل در حال شکل‌گیری رو از bid اسپات می‌سازه/ادغام می‌کنه (برای منبعی که کندل جاری رو نداره یا 1-2 دقیقه عقبه).
 * هیچ کندل قدیمی‌تر از آخری دست نمی‌خوره. وقتی بازار بسته است، قیمت هم‌مقیاس نیست یا ورودی نامعتبره بدون تغییر برمی‌گرده.
 * ورودی دست نمی‌خوره.
 */
export function applyLiveBar(
  candles: Candle[], tf: Timeframe, bid: number, nowSec: number, digits: number, state?: LiveBarState,
  opts: { sessionGrid?: boolean } = {},
): { candles: Candle[]; state: LiveBarState | undefined } {
  const last = candles[candles.length - 1];
  if (!last || !Number.isFinite(bid) || bid <= 0) return { candles, state };
  const tfSec = TF_SECONDS[tf];
  if (nowSec - last.time > 3 * tfSec + 3600) return { candles, state };
  if (Math.abs(bid - last.close) / last.close > 0.02) return { candles, state };
  // کندل‌های جلسه‌ای (شاخص/سهام تجمیعی) روی شبکه‌ی UTC نیستن: سطل از روی آخرین کندل همون جلسه می‌آد، و بعد از وقفه‌ی جلسه
  // (مبدا شبکه‌ی جدید نامعلومه) هیچ کندلی ساخته نمی‌شه تا کندل هم‌پوشان/جابه‌جا ساخته نشه
  if (opts.sessionGrid && (nowSec < last.time || nowSec - last.time >= SESSION_GAP)) return { candles, state };
  const bucket = opts.sessionGrid ? last.time + Math.floor((nowSec - last.time) / tfSec) * tfSec : bucketStart(nowSec, tfSec);
  if (last.time > bucket) return { candles, state };
  const f = 10 ** Math.min(10, digits + 1);
  const v = Math.round(bid * f) / f;
  const st = state && state.bucket === bucket ? state : undefined;
  if (last.time === bucket) {
    const high = Math.max(last.high, st?.high ?? v, v);
    const low = Math.min(last.low, st?.low ?? v, v);
    const next: LiveBarState = { bucket, open: last.open, high, low, close: v };
    return { candles: [...candles.slice(0, -1), { ...last, high, low, close: v }], state: next };
  }
  const open = st ? st.open : last.time === bucket - tfSec ? last.close : v;
  const high = Math.max(open, st?.high ?? v, v);
  const low = Math.min(open, st?.low ?? v, v);
  const next: LiveBarState = { bucket, open, high, low, close: v };
  return { candles: [...candles, { time: bucket, open, high, low, close: v, volume: 0 }], state: next };
}
