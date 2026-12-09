// استراتژی‌های آماده‌ی بک‌تست. برچسب‌ها getter‌ان (tr هیچ‌وقت در سطح ماژول صدا زده نمی‌شه).
import type { BtCondition, BtOperand, BtStrategy } from "@/lib/marketData/types";

export type BtPreset = { id: string; readonly label: string; readonly description: string; build(): BtStrategy };

const ind = (kind: Extract<BtOperand, { type: "indicator" }>["kind"], params: Record<string, number>, output?: string): BtOperand =>
  ({ type: "indicator", kind, params, ...(output ? { output } : {}) });
const val = (value: number): BtOperand => ({ type: "value", value });
const close: BtOperand = { type: "price", field: "close" };

function base(name: string, over: Partial<BtStrategy>): BtStrategy {
  return {
    name, direction: "both", longEntry: [], shortEntry: [], longExit: [], shortExit: [],
    stopLoss: { mode: "atr", value: 2 }, takeProfit: { mode: "rr", value: 2 },
    sizing: { mode: "riskPercent", value: 1 }, initialBalance: 10000, commissionPerLot: 7, spreadPips: 1,
    ...over,
  };
}
const c = (left: BtOperand, op: BtCondition["op"], right: BtOperand): BtCondition => ({ left, op, right });

export const BT_PRESETS: readonly BtPreset[] = [
  {
    id: "ma-cross",
    get label() { return "MA cross 9/21"; },
    get description() { return "Buy when EMA 9 crosses above EMA 21, sell on the opposite cross"; },
    build() {
      const f = ind("ema", { period: 9 });
      const s = ind("ema", { period: 21 });
      return base(this.label, { longEntry: [c(f, "crossAbove", s)], shortEntry: [c(f, "crossBelow", s)] });
    },
  },
  {
    id: "rsi-reversal",
    get label() { return "RSI reversal 30/70"; },
    get description() { return "Buy when RSI crosses back above 30, sell when it crosses back below 70"; },
    build() {
      const r = ind("rsi", { period: 14 });
      return base(this.label, { longEntry: [c(r, "crossAbove", val(30))], shortEntry: [c(r, "crossBelow", val(70))] });
    },
  },
  {
    id: "macd-cross",
    get label() { return "MACD cross"; },
    get description() { return "Buy when MACD crosses above signal, sell on the opposite cross"; },
    build() {
      const m = ind("macd", { fast: 12, slow: 26, signal: 9 }, "macd");
      const s = ind("macd", { fast: 12, slow: 26, signal: 9 }, "signal");
      return base(this.label, { longEntry: [c(m, "crossAbove", s)], shortEntry: [c(m, "crossBelow", s)] });
    },
  },
  {
    id: "bb-bounce",
    get label() { return "Bollinger bounce"; },
    get description() { return "Buy on a bounce off the lower band, sell off the upper band, exit at the middle"; },
    build() {
      const lo = ind("bb", { period: 20, mult: 2 }, "lower");
      const up = ind("bb", { period: 20, mult: 2 }, "upper");
      const mid = ind("bb", { period: 20, mult: 2 }, "middle");
      return base(this.label, {
        longEntry: [c(close, "crossAbove", lo)], shortEntry: [c(close, "crossBelow", up)],
        longExit: [c(close, ">=", mid)], shortExit: [c(close, "<=", mid)],
      });
    },
  },
  {
    id: "supertrend-follow",
    get label() { return "Supertrend follow"; },
    get description() { return "Buy when price crosses above Supertrend, sell when it crosses below"; },
    build() {
      const st = ind("supertrend", { period: 10, mult: 3 });
      return base(this.label, { longEntry: [c(close, "crossAbove", st)], shortEntry: [c(close, "crossBelow", st)], stopLoss: null, takeProfit: null, sizing: { mode: "fixedLots", value: 1 } });
    },
  },
];

export function getBtPreset(id: string): BtPreset | undefined {
  return BT_PRESETS.find((p) => p.id === id);
}
