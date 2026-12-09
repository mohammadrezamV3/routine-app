// تجزیه‌ی پاسخ chart یاهو (v8). خالص؛ کندل‌های null (تعطیلی/ناقص) حذف می‌شن.
import type { Candle } from "./types";

export type YahooChartMeta = {
  regularMarketPrice?: number; previousClose?: number; chartPreviousClose?: number; regularMarketTime?: number;
  currentTradingPeriod?: { regular?: { start?: number; end?: number } };
};

/** پایان جلسه‌ی عادی امروز (ثانیه، به بالا تا دقیقه: یاهو 23:59 می‌ده) یا undefined */
export function yahooSessionEnd(json: unknown): number | undefined {
  const end = parseYahooMeta(json).currentTradingPeriod?.regular?.end;
  return typeof end === "number" && Number.isFinite(end) ? Math.ceil(end / 60) * 60 : undefined;
}

/**
 * @param intervalSec طول کندل اصلی (برای ادغام ردیف‌های «زنده»ی یاهو): یاهو آخر پاسخ یک ردیف اضافه با
 *   زمان آخرین معامله می‌ذاره (مثلا 07:08 بعد از کندل 07:00، یا ردیف امروز بعد از ردیف هفته‌ی جاری در 1wk).
 *   اگه فاصله‌ی یک ردیف تا قبلی کمتر از یک کندل باشه (90 درصد برای روزانه به بالا)، اون ردیف جزو همون کندله و ادغام می‌شه، نه کندل جدا.
 */
export function parseYahooChart(json: unknown, intervalSec?: number): Candle[] {
  const result = (json as any)?.chart?.result?.[0];
  const ts: unknown = result?.timestamp;
  const q = result?.indicators?.quote?.[0];
  if (!Array.isArray(ts) || !q) return [];
  const rows: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i], o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i], v = q.volume?.[i];
    if (![t, o, h, l, c].every((x) => typeof x === "number" && Number.isFinite(x))) continue;
    if (t <= 0 || o <= 0 || h <= 0 || l <= 0 || c <= 0) continue;
    const candle: Candle = { time: t, open: o, high: Math.max(h, o, c), low: Math.min(l, o, c), close: c };
    if (typeof v === "number" && Number.isFinite(v) && v > 0) candle.volume = v;
    rows.push(candle);
  }
  rows.sort((a, b) => a.time - b.time);
  // روی شبکه‌ی ریز فاصله‌ی درست دقیقا یک کندله؛ برای روزانه به بالا (ساعت تابستانی، 23 ساعته) 90 درصد
  const minGap = !intervalSec ? 0 : intervalSec < 86400 ? intervalSec : intervalSec * 0.9;
  const out: Candle[] = [];
  for (const c of rows) {
    const prev = out[out.length - 1];
    if (prev && c.time === prev.time) {
      // ردیف تکراری با همون زمان: تازه‌تر برنده‌ست
      out[out.length - 1] = c;
    } else if (prev && c.time - prev.time < minGap) {
      prev.high = Math.max(prev.high, c.high);
      prev.low = Math.min(prev.low, c.low);
      prev.close = c.close;
      // حجم ردیف زنده معمولا داخل ردیف قبلی حساب شده؛ جمع نمی‌زنیم
      if (prev.volume == null && c.volume != null) prev.volume = c.volume;
    } else {
      out.push(c);
    }
  }
  // ردیف زنده‌ی آخر (زمان آخرین معامله) اگه کندل جدید باشه ولی روی شبکه نیفته (مثلا 07:08:31 برای کندل 1 دقیقه‌ای
  // 07:08) به شبکه‌ی کندل قبلی می‌چسبه تا کندل جاری با زمان درست و بدون تکرار ساخته بشه.
  if (intervalSec && intervalSec < 86400 && out.length >= 2) {
    const last = out[out.length - 1];
    const off = (last.time - out[out.length - 2].time) % intervalSec;
    if (off) last.time -= off;
  }
  // یاهو برای فارکس (و بعضی نمادهای دیگه) در هر کندل فقط یک تیک نمونه می‌ده: open=high=low=close. نتیجه روی چارت
  // ابری از خط‌چین‌های جدا از هم می‌شد. کندل کاملا تخت رو به close کندل قبلی وصل می‌کنیم (باز شدن = بسته شدن قبلی).
  // فقط کندل تخت و دارای قبلی؛ مسیر tail هم از همین تابع رد می‌شه و باز شدن کندل زنده به کندل بسته‌ی قبلی میاد،
  // نه به نمونه‌ی قبلی، پس بین درخواست‌های پشت هم ثابت می‌مونه.
  for (let i = 1; i < out.length; i++) {
    const c = out[i];
    if (c.open === c.high && c.high === c.low && c.low === c.close) {
      c.open = out[i - 1].close;
      c.high = Math.max(c.open, c.close);
      c.low = Math.min(c.open, c.close);
    }
  }
  return out;
}

export function parseYahooMeta(json: unknown): YahooChartMeta {
  return ((json as any)?.chart?.result?.[0]?.meta ?? {}) as YahooChartMeta;
}

/** خطای ساختاریافته‌ی یاهو (مثل نماد ناموجود)، وگرنه null */
export function yahooError(json: unknown): string | null {
  const e = (json as any)?.chart?.error;
  return e ? String(e.description || e.code || "error") : null;
}
