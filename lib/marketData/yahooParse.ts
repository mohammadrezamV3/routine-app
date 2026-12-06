// تجزیه‌ی پاسخ chart یاهو (v8). خالص؛ کندل‌های null (تعطیلی/ناقص) حذف می‌شن.
import type { Candle } from "./types";

export type YahooChartMeta = { regularMarketPrice?: number; previousClose?: number; chartPreviousClose?: number; regularMarketTime?: number };

export function parseYahooChart(json: unknown): Candle[] {
  const result = (json as any)?.chart?.result?.[0];
  const ts: unknown = result?.timestamp;
  const q = result?.indicators?.quote?.[0];
  if (!Array.isArray(ts) || !q) return [];
  const out: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i], o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i], v = q.volume?.[i];
    if (![t, o, h, l, c].every((x) => typeof x === "number" && Number.isFinite(x))) continue;
    const candle: Candle = { time: t, open: o, high: Math.max(h, o, c), low: Math.min(l, o, c), close: c };
    if (typeof v === "number" && Number.isFinite(v) && v > 0) candle.volume = v;
    out.push(candle);
  }
  // ممکنه یاهو یک کندل تکراری برای لحظه‌ی جاری بده
  const dedup: Candle[] = [];
  for (const c of out) {
    if (dedup.length && dedup[dedup.length - 1].time === c.time) dedup[dedup.length - 1] = c;
    else dedup.push(c);
  }
  return dedup;
}

export function parseYahooMeta(json: unknown): YahooChartMeta {
  return ((json as any)?.chart?.result?.[0]?.meta ?? {}) as YahooChartMeta;
}

/** خطای ساختاریافته‌ی یاهو (مثل نماد ناموجود)، وگرنه null */
export function yahooError(json: unknown): string | null {
  const e = (json as any)?.chart?.error;
  return e ? String(e.description || e.code || "error") : null;
}
