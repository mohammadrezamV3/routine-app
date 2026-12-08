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
