// Candle quality checks (pure). Sparse-trade sources (e.g. an exchange FX book, Yahoo ticks) produce "stair-step" series:
// most bars have high == low (no wick, no body). Used by the chain (server.ts) and the admin health probe.
import { TF_SECONDS, type Candle, type MarketCategory, type Timeframe } from "./types";

/** Minimum number of bars before the flat check is meaningful (a 3-bar live tail is never judged). */
export const FLAT_MIN_BARS = 20;
/** More than this fraction of bars with high == low = stair-step data. */
export const FLAT_MAX_FRACTION = 0.6;

/** Fraction of bars with high == low (0 for an empty list). */
export function flatFraction(candles: readonly Candle[]): number {
  if (!candles.length) return 0;
  let n = 0;
  for (const c of candles) if (c.high === c.low) n++;
  return n / candles.length;
}

/** Fraction of bars with high > low (they have a range). */
export function rangeFraction(candles: readonly Candle[]): number {
  if (!candles.length) return 0;
  let n = 0;
  for (const c of candles) if (c.high > c.low) n++;
  return n / candles.length;
}

/** Fraction of fully flat bars: open == high == low == close. */
export function fullyFlatFraction(candles: readonly Candle[]): number {
  if (!candles.length) return 0;
  let n = 0;
  for (const c of candles) if (c.open === c.high && c.high === c.low && c.low === c.close) n++;
  return n / candles.length;
}

/** Only forex and metals below one hour are judged (that is where spot sources must have real ranges). */
export function qualityApplies(category: MarketCategory, tf: Timeframe): boolean {
  return (category === "forex" || category === "metals") && TF_SECONDS[tf] < 3600;
}

/** True when this page of candles looks like stair-step data and should be rejected in favour of the next provider. */
export function isStairStep(candles: readonly Candle[], category: MarketCategory, tf: Timeframe): boolean {
  if (!qualityApplies(category, tf) || candles.length < FLAT_MIN_BARS) return false;
  return flatFraction(candles) > FLAT_MAX_FRACTION;
}
