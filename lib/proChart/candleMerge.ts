// Pure candle hygiene + merge helpers for the pro chart (client side, no DOM). The server already validates its data, but
// the chart must never trust it blindly: one bad bar (high < close, NaN, duplicate or out-of-order time) corrupts the whole
// canvas. Everything here returns new arrays and never mutates its input.
import type { Candle } from "@/lib/marketData/types";

/** Two bars closer than this can only belong to the same trading session (same time grid). Mirrors SESSION_GAP in aggregate.ts. */
const SESSION_GAP_SEC = 4 * 3600;
/** Live tail responses may only touch this many bars before the last one (the server tail is 3 bars + a forming bar). */
export const LIVE_TAIL_WINDOW = 4;

const nums = (c: Candle) => [c.time, c.open, c.high, c.low, c.close].every(Number.isFinite);

/** Fixes high/low so they contain open and close; null when the bar has non-finite values or a non-positive time/price. */
export function repairCandle(c: Candle): Candle | null {
  if (!nums(c) || c.time <= 0 || c.open <= 0 || c.close <= 0 || c.high <= 0 || c.low <= 0) return null;
  const hi = Math.max(c.open, c.high, c.low, c.close);
  const lo = Math.min(c.open, c.high, c.low, c.close);
  if (hi === c.high && lo === c.low) return c;
  return { ...c, high: hi, low: lo };
}

/** Repairs every bar, drops unusable ones, sorts ascending and keeps one bar per time (the later one wins). Same reference when already clean. */
export function sanitizeCandles(list: Candle[]): Candle[] {
  let clean = true;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!nums(c) || c.high < Math.max(c.open, c.close, c.low) || c.low > Math.min(c.open, c.close, c.high) || c.time <= 0 || c.low <= 0 || (i && c.time <= list[i - 1].time)) { clean = false; break; }
  }
  if (clean) return list;
  const map = new Map<number, Candle>();
  for (const c of list) { const r = repairCandle(c); if (r) map.set(r.time, r); }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

const same = (a: Candle, b: Candle) => a.time === b.time && a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;

/** Index of the first bar that differs between two lists (length difference counts); -1 = identical. */
export function firstDiff(a: Candle[], b: Candle[]): number {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) if (!a[i] || !b[i] || !same(a[i], b[i])) return i;
  return -1;
}

/** Smallest legal distance between two consecutive bars (daily and above get 10% slack for DST shifts of exchange-time bars). */
export function minBarGap(tfSec: number): number {
  return tfSec >= 86400 ? Math.floor(tfSec * 0.9) : tfSec;
}

/**
 * Live tail merge. `cur` is the series on screen, `incoming` the last few bars from the server.
 *  - bars are repaired/sorted first; bars older than the last LIVE_TAIL_WINDOW bars never touch history
 *  - a bar closer than one bar length to the last bar but not on its time grid (a different source/anchor) is rejected
 *    instead of creating an overlapping ghost bar; bars from a different session (>= 4h away) are accepted as they are
 *  - bars later than `maxTime` (server clock, seconds) are rejected
 * Returns the merged series and the index of the first changed bar (-1 = nothing changed; cur is returned as is).
 */
export function mergeLiveTail(cur: Candle[], incoming: Candle[], tfSec: number, maxTime?: number): { candles: Candle[]; changedFrom: number } {
  if (!cur.length || !incoming.length) return { candles: cur, changedFrom: -1 };
  const last = cur[cur.length - 1];
  const minTime = cur[Math.max(0, cur.length - LIVE_TAIL_WINDOW)].time;
  const ok = sanitizeCandles(incoming).filter((b) => {
    if (b.time < minTime) return false;
    if (maxTime !== undefined && b.time > maxTime) return false;
    const d = b.time - last.time;
    if (d !== 0 && Math.abs(d) < SESSION_GAP_SEC && d % tfSec !== 0) return false;
    return true;
  });
  if (!ok.length) return { candles: cur, changedFrom: -1 };
  const map = new Map<number, Candle>();
  for (const c of cur) map.set(c.time, c);
  for (const c of ok) map.set(c.time, c);
  const merged = Array.from(map.values()).sort((a, b) => a.time - b.time);
  const diff = firstDiff(cur, merged);
  return diff < 0 ? { candles: cur, changedFrom: -1 } : { candles: merged, changedFrom: diff };
}

/** Older history page: repaired, strictly before the first bar on screen (minus one bar length, so nothing overlaps), then prepended. */
export function mergeOlderPage(cur: Candle[], page: Candle[], tfSec: number): { candles: Candle[]; added: number } {
  if (!cur.length) { const s = sanitizeCandles(page); return { candles: s, added: s.length }; }
  const limit = cur[0].time - minBarGap(tfSec);
  const older = sanitizeCandles(page).filter((c) => c.time <= limit);
  if (!older.length) return { candles: cur, added: 0 };
  return { candles: [...older, ...cur], added: older.length };
}

/** True when `a` and `b` bars (same series) overlap in time or are out of order; used by tests and the debug assertions. */
export function seriesProblems(list: Candle[], tfSec: number): string[] {
  const out: string[] = [];
  const gap = minBarGap(tfSec);
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!nums(c)) out.push(`#${i} not finite`);
    else if (c.high < Math.max(c.open, c.close, c.low) || c.low > Math.min(c.open, c.close, c.high)) out.push(`#${i} invalid OHLC`);
    if (i && list[i].time <= list[i - 1].time) out.push(`#${i} order`);
    else if (i && list[i].time - list[i - 1].time < gap) out.push(`#${i} overlap`);
  }
  return out;
}
