// منطق خالص بازپخش کندل (Bar Replay): پیدا کردن اندیس شروع و برش کندل‌ها تا مکان‌نما.
import type { Candle } from "@/lib/marketData/types";

export const REPLAY_SPEEDS = ["1", "2", "5", "10"] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];
export const REPLAY_MIN_CANDLES = 20;

/** اندیس آخرین کندلی که زمانش <= t (ثانیه)؛ -1 اگه t قبل از اولین کندل باشه */
export function indexAtTime(candles: Candle[], t: number): number {
  let lo = 0, hi = candles.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
/** برش تا مکان‌نما (شامل خودش) */
export function sliceTo(candles: Candle[], cursor: number): Candle[] {
  return candles.slice(0, Math.max(0, Math.min(candles.length - 1, cursor)) + 1);
}
/** بیشترین نقطه‌ی شروع مجاز: حداقل یک کندل جلوتر برای پخش */
export function clampStart(candles: Candle[], idx: number): number {
  return Math.max(Math.min(REPLAY_MIN_CANDLES - 1, candles.length - 2), Math.min(idx, candles.length - 2));
}
export function nextCursor(cursor: number, total: number, step = 1): number {
  return Math.min(total - 1, cursor + step);
}

// ── پرش (Jump to) ─────────────────────────────────────────────

/** کمترین مکان‌نمای مجاز در پرش (همون حداقل کندلی که بازپخش برای شروع می‌خواد) */
export function minCursor(total: number): number {
  return Math.max(0, Math.min(REPLAY_MIN_CANDLES - 1, total - 2));
}
/** اندیس آخرین کندل */
export function lastIndex(total: number): number {
  return Math.max(0, total - 1);
}
/** پرش نسبی: مثبت = جلو، منفی = عقب؛ همیشه داخل [minCursor, آخرین] */
export function jumpIndex(cursor: number, total: number, delta: number): number {
  if (total <= 0) return 0;
  return Math.max(minCursor(total), Math.min(lastIndex(total), cursor + Math.trunc(delta)));
}
/** پرش به زمان (ثانیه): نزدیک‌ترین کندل قبل از t؛ بیرون از بازه به لبه می‌چسبه و clamped می‌گیره */
export function jumpToTimeIndex(candles: Candle[], t: number): { index: number; clamped: "before" | "after" | null } {
  if (!candles.length) return { index: 0, clamped: null };
  const idx = indexAtTime(candles, t);
  const min = minCursor(candles.length);
  if (idx < 0) return { index: min, clamped: "before" };
  if (t > candles[candles.length - 1].time + (candles.length > 1 ? candles[candles.length - 1].time - candles[candles.length - 2].time : 0)) {
    return { index: lastIndex(candles.length), clamped: "after" };
  }
  return { index: Math.max(min, idx), clamped: null };
}
/** تایم‌فریم‌های درون‌روزی ورودی تاریخ+ساعت می‌گیرن */
export function isIntradayTf(tf: string): boolean {
  return (tf.endsWith("m") && tf !== "1M") || tf === "1h" || tf === "4h";
}
/** مقدار input تاریخ یا datetime-local (به UTC) → ثانیه؛ نامعتبر = null */
export function parseJumpInput(value: string): number | null {
  const v = value.trim();
  let iso: string;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) iso = `${v}T00:00:00Z`;
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) iso = `${v}:00Z`;
  else return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms / 1000 : null;
}
export const JUMP_STEPS = [10, 50, 100] as const;
