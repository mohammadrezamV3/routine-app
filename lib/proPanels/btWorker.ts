// Web Worker بک‌تست: محاسبه‌ی سنگین بیرون از نخ رابط. ورودی/خروجی با postMessage.
import { runBacktest, type SymbolMeta } from "@/lib/backtest/engine";
import type { BtResult, BtStrategy, Candle } from "@/lib/marketData/types";

export type BtJob = { id: number; candles: Candle[]; strategy: BtStrategy; meta: SymbolMeta };
export type BtJobResult = { id: number; result?: BtResult; error?: string };

const ctx = self as unknown as { onmessage: ((e: MessageEvent<BtJob>) => void) | null; postMessage: (m: BtJobResult) => void };
ctx.onmessage = (e) => {
  const { id, candles, strategy, meta } = e.data;
  try { ctx.postMessage({ id, result: runBacktest(candles, strategy, meta) }); }
  catch (err) { ctx.postMessage({ id, error: err instanceof Error ? err.message : "error" }); }
};
