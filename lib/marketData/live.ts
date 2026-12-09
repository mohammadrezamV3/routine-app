// پاسخ زنده‌ی یکجا: دم کندل چارت + قیمت واچ‌لیست در یک درخواست (به‌جای دو درخواست جدا هر 3 ثانیه).
import { findSymbol } from "./catalog";
import { getCandles, getQuotes } from "./server";
import type { LiveResponse, Timeframe } from "./types";
import { TIMEFRAMES } from "./types";

export const LIVE_MAX_QUOTES = 100;

export type LiveQuery = { chart?: { code: string; tf: Timeframe }; quotes: string[] };

/** "XAUUSD:5m" → { code, tf } یا null اگه نماد/تایم‌فریم نامعتبر */
export function parseChartParam(raw: string | null | undefined): { code: string; tf: Timeframe } | null {
  if (!raw) return null;
  const [c, tf] = raw.split(":");
  const sym = findSymbol(c);
  if (!sym || !(TIMEFRAMES as readonly string[]).includes(tf)) return null;
  return { code: sym.code, tf: tf as Timeframe };
}

/** "EURUSD,GBPUSD" → کدهای یکتای معتبر کاتالوگ (حداکثر LIVE_MAX_QUOTES) */
export function parseQuoteParam(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const code = findSymbol(part.trim())?.code;
    if (code) seen.add(code);
    if (seen.size >= LIVE_MAX_QUOTES) break;
  }
  return Array.from(seen);
}

/** هر بخش مستقل: اگه یکی شکست بخوره اون یکی همچنان میاد. هیچ بخشی نیومد = ok:false */
export async function getLive(q: LiveQuery): Promise<{ ok: boolean; body: LiveResponse }> {
  const [c, qs] = await Promise.allSettled([
    q.chart ? getCandles(q.chart.code, q.chart.tf, undefined, { tail: true }) : Promise.resolve(undefined),
    q.quotes.length ? getQuotes(q.quotes) : Promise.resolve(undefined),
  ]);
  const body: LiveResponse = { at: Date.now() };
  let ok = false;
  if (c.status === "fulfilled" && c.value) { body.candles = c.value; ok = true; }
  if (qs.status === "fulfilled" && qs.value && qs.value.length) { body.quotes = qs.value; ok = true; }
  // چیزی خواسته نشده بود (نباید پیش بیاد) یا همه شکست خورد
  return { ok, body };
}
