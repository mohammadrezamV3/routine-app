import { describe, expect, it } from "vitest";
import { balanceOf, closeAll, closePosition, equityOf, newPaperState, onCandle, openPosition, pnlUsd, resultOf, toEntryBody, winRate, type PaperSymbol } from "@/lib/proChart/paperTrade";

const EUR: PaperSymbol = { code: "EURUSD", category: "forex" };
const JPY: PaperSymbol = { code: "USDJPY", category: "forex" };
const GOLD: PaperSymbol = { code: "XAUUSD", category: "metals" };
const c = (time: number, o: number, h: number, l: number, cl: number) => ({ time, open: o, high: h, low: l, close: cl });

function open(sym: PaperSymbol, side: "BUY" | "SELL", price: number, sl?: number, tp?: number, lots = 1) {
  const r = openPosition(newPaperState(10000), sym, { side, lots, price, time: 100, sl, tp });
  if ("error" in r) throw new Error(r.error);
  return r.state;
}

describe("paperTrade", () => {
  it("buy and sell pnl", () => {
    expect(pnlUsd(EUR, "BUY", 1.1, 1.101, 1)).toBeCloseTo(100, 6);
    expect(pnlUsd(EUR, "SELL", 1.1, 1.101, 1)).toBeCloseTo(-100, 6);
    expect(pnlUsd(GOLD, "BUY", 2000, 2010, 0.5)).toBeCloseTo(500, 6);
  });
  it("converts JPY base-USD pairs and crosses", () => {
    expect(pnlUsd(JPY, "BUY", 150, 151, 1)).toBeCloseTo(100000 / 151, 6);
    expect(pnlUsd({ code: "EURGBP", category: "forex", quoteToUsd: 1.25 }, "BUY", 0.85, 0.851, 1)).toBeCloseTo(125, 6);
  });
  it("rejects bad orders", () => {
    const base = { side: "BUY" as const, lots: 1, price: 1.1, time: 1 };
    expect("error" in openPosition(newPaperState(1), EUR, { ...base, lots: 0 })).toBe(true);
    expect("error" in openPosition(newPaperState(1), EUR, { ...base, sl: 1.2 })).toBe(true);
    expect("error" in openPosition(newPaperState(1), EUR, { ...base, tp: 1.0 })).toBe(true);
    expect("error" in openPosition(newPaperState(1), EUR, { ...base, side: "SELL", sl: 1.0 })).toBe(true);
  });
  it("SL wins when both touched in one candle", () => {
    const st = open(EUR, "BUY", 1.1, 1.09, 1.11);
    const r = onCandle(st, EUR, c(200, 1.1, 1.12, 1.08, 1.1));
    expect(r.closed[0].reason).toBe("sl");
    expect(r.closed[0].exitPrice).toBe(1.09);
    expect(r.state.positions).toHaveLength(0);
  });
  it("TP hit", () => {
    const st = open(EUR, "SELL", 1.1, 1.11, 1.09);
    const r = onCandle(st, EUR, c(200, 1.1, 1.102, 1.088, 1.09));
    expect(r.closed[0].reason).toBe("tp");
    expect(r.closed[0].pnl).toBeCloseTo(1000, 6);
  });
  it("gap fills at open", () => {
    const st = open(EUR, "BUY", 1.1, 1.09);
    const r = onCandle(st, EUR, c(200, 1.08, 1.085, 1.075, 1.08));
    expect(r.closed[0].exitPrice).toBe(1.08);
    const st2 = open(EUR, "BUY", 1.1, undefined, 1.11);
    expect(onCandle(st2, EUR, c(200, 1.12, 1.13, 1.12, 1.125)).closed[0].exitPrice).toBe(1.12);
  });
  it("ignores the entry candle itself", () => {
    const st = open(EUR, "BUY", 1.1, 1.09);
    expect(onCandle(st, EUR, c(100, 1.1, 1.1, 1.0, 1.1)).closed).toHaveLength(0);
  });
  it("manual close, equity, win rate", () => {
    let st = open(EUR, "BUY", 1.1, 1.09);
    expect(equityOf(st, EUR, 1.101)).toBeCloseTo(10100, 6);
    st = closePosition(st, EUR, "p1", 1.101, 300);
    expect(balanceOf(st)).toBeCloseTo(10100, 6);
    expect(winRate(st)).toBe(100);
    expect(st.closed[0].reason).toBe("manual");
  });
  it("closeAll and entry body", () => {
    const st = closeAll(open(EUR, "BUY", 1.1, 1.09, 1.12), EUR, 1.105, 400);
    const body = toEntryBody(st.closed[0], "acc", "1D", "Replay");
    expect(body.result).toBe("PROFIT");
    expect(body.timeframe).toBe("1d");
    expect(body.riskAmount).toBeCloseTo(1000, 6);
    expect(resultOf(0.001)).toBe("BREAKEVEN");
  });
});
