// کمک‌های مشترک ارائه‌دهنده‌های پرپچوال (OKX / Hyperliquid / Gate.io): برچسب صادقانه و نرمال‌سازی کندل. خالص.
import { swissquotePair } from "../symbolMap";
import type { Candle, MarketSymbol, SourceInfo } from "../types";

export const PERP_NOTE = "Perpetual swap price";
export const PERP_SPOT_NOTE = "Perpetual swap — differs from spot";

/** همه‌ی پرپچوال‌ها proxy ان؛ فلز با اسپات Swissquote (بعد از تعدیل note عوض می‌شه)، بقیه فقط «قیمت پرپچوال» */
export function describePerp(source: string, sourceSymbol: string, s: MarketSymbol): SourceInfo & { source: string } {
  return { source, sourceSymbol, isProxy: true, note: swissquotePair(s) ? PERP_SPOT_NOTE : PERP_NOTE };
}

/** صعودی، یکتا بر اساس زمان، حذف مقدار نامعتبر/غیرمثبت؛ حجم فقط وقتی مثبت */
export function normalizeCandles(rows: { time: number; open: number; high: number; low: number; close: number; volume?: number }[]): Candle[] {
  const map = new Map<number, Candle>();
  for (const r of rows) {
    if (![r.time, r.open, r.high, r.low, r.close].every(Number.isFinite) || r.open <= 0 || r.high <= 0 || r.low <= 0 || r.close <= 0) continue;
    const { volume } = r;
    map.set(r.time, { time: r.time, open: r.open, high: r.high, low: r.low, close: r.close, ...(volume !== undefined && Number.isFinite(volume) && volume > 0 ? { volume } : {}) });
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}
