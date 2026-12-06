import { describe, expect, it } from "vitest";
import type { BtCondition, BtStrategy, Candle } from "@/lib/marketData/types";
import { computeStats, contractSizeFor, pipValueFor, runBacktest } from "@/lib/backtest/engine";
import { BT_PRESETS } from "@/lib/backtest/presets";

const META = { pip: 0.0001, digits: 5, contractSize: 100000 };
const T0 = 1_700_000_000;
const bar = (i: number, o: number, h: number, l: number, c: number): Candle => ({ time: T0 + i * 3600, open: o, high: h, low: l, close: c });

const strat = (over: Partial<BtStrategy> = {}): BtStrategy => ({
  name: "t", direction: "long", longEntry: [], shortEntry: [], longExit: [], shortExit: [],
  stopLoss: null, takeProfit: null, sizing: { mode: "fixedLots", value: 1 },
  initialBalance: 10000, commissionPerLot: 0, spreadPips: 0, ...over,
});
const closeGt = (v: number): BtCondition => ({ left: { type: "price", field: "close" }, op: ">", right: { type: "value", value: v } });
const closeLt = (v: number): BtCondition => ({ left: { type: "price", field: "close" }, op: "<", right: { type: "value", value: v } });

// کندل‌های صعودی ساده: close بار i = 1.1000 + i*0.001
const ramp = (n: number): Candle[] =>
  Array.from({ length: n }, (_, i) => {
    const o = 1.1 + i * 0.001;
    return bar(i, o, o + 0.0015, o - 0.0005, o + 0.001);
  });

describe("backtest helpers", () => {
  it("pip value and contract size", () => {
    expect(pipValueFor(META)).toBeCloseTo(10, 10);
    expect(contractSizeFor({ pip: 0.1, digits: 2 })).toBe(100);
    expect(contractSizeFor({ pip: 1, digits: 0 })).toBe(1);
    expect(contractSizeFor({ pip: 0.01, digits: 3 })).toBe(100000);
  });
});

describe("runBacktest rules", () => {
  it("enters at NEXT bar open (no lookahead) and closes at end", () => {
    const cs = ramp(8);
    // سیگنال: close > 1.1035 -> اولین بار روی بار 4 (close=1.105)? bar3 close=1.103 no, bar4 close=1.104 yes
    const r = runBacktest(cs, strat({ longEntry: [closeGt(1.1035)] }), META);
    expect(r.trades).toHaveLength(1);
    const t = r.trades[0];
    expect(t.entryTime).toBe(cs[4].time);
    expect(t.entryPrice).toBeCloseTo(cs[4].open, 10);
    expect(t.reason).toBe("end");
    expect(t.exitPrice).toBe(cs[7].close);
    expect(t.pnl).toBeCloseTo((cs[7].close - cs[4].open) * 100000, 6);
  });

  it("future candles do not change earlier decisions", () => {
    const cs = ramp(12);
    const s = strat({ longEntry: [closeGt(1.1035)], longExit: [closeGt(1.1075)] });
    const full = runBacktest(cs, s, META);
    const cut = runBacktest(cs.slice(0, 9), s, META);
    expect(full.trades[0]).toMatchObject({ entryTime: cut.trades[0].entryTime, entryPrice: cut.trades[0].entryPrice });
    // خروج شرطی: سیگنال روی بار 7 (1.108) -> خروج open بار 8
    expect(full.trades[0].reason).toBe("exit");
    expect(full.trades[0].exitTime).toBe(cs[8].time);
    expect(full.trades[0].exitPrice).toBe(cs[8].open);
  });

  it("SL first when SL and TP both hit in the same bar", () => {
    const cs = [
      bar(0, 1.1, 1.1, 1.1, 1.1),
      bar(1, 1.1, 1.1, 1.1, 1.1),
      bar(2, 1.1, 1.102, 1.098, 1.1), // هر دو سطح 20 پیپ
      bar(3, 1.1, 1.1, 1.1, 1.1),
    ];
    const r = runBacktest(cs, strat({ longEntry: [closeGt(0)], stopLoss: { mode: "pips", value: 10 }, takeProfit: { mode: "pips", value: 10 } }), META);
    expect(r.trades[0].reason).toBe("sl");
    expect(r.trades[0].exitPrice).toBeCloseTo(1.099, 10);
    expect(r.trades[0].pnl).toBeCloseTo(-100, 4); // 10 پیپ * 10$ * 1 لات
    expect(r.trades[0].pips).toBeCloseTo(-10, 6);
  });

  it("TP hit alone, and SL can trigger on the entry bar", () => {
    const tp = runBacktest(
      [bar(0, 1.1, 1.1, 1.1, 1.1), bar(1, 1.1, 1.1005, 1.0995, 1.1), bar(2, 1.1, 1.1025, 1.1, 1.102), bar(3, 1.1, 1.1, 1.1, 1.1)],
      strat({ longEntry: [closeGt(0)], stopLoss: { mode: "pips", value: 10 }, takeProfit: { mode: "pips", value: 20 } }), META);
    expect(tp.trades[0].reason).toBe("tp");
    expect(tp.trades[0].pnl).toBeCloseTo(200, 4);
    const slEntryBar = runBacktest(
      [bar(0, 1.1, 1.1, 1.1, 1.1), bar(1, 1.1, 1.1, 1.098, 1.098), bar(2, 1.1, 1.1, 1.1, 1.1)],
      strat({ longEntry: [closeGt(0)], stopLoss: { mode: "pips", value: 10 } }), META);
    expect(slEntryBar.trades[0].reason).toBe("sl");
    expect(slEntryBar.trades[0].entryTime).toBe(T0 + 3600);
    expect(slEntryBar.trades[0].exitTime).toBe(T0 + 3600);
  });

  it("gap through SL fills at open (worse)", () => {
    const cs = [bar(0, 1.1, 1.1, 1.1, 1.1), bar(1, 1.1, 1.1, 1.1, 1.1), bar(2, 1.09, 1.09, 1.089, 1.09), bar(3, 1.09, 1.09, 1.09, 1.09)];
    const r = runBacktest(cs, strat({ longEntry: [closeGt(0)], stopLoss: { mode: "pips", value: 10 } }), META);
    expect(r.trades[0].exitPrice).toBeCloseTo(1.09, 10);
  });

  it("short side mirrors", () => {
    const cs = [bar(0, 1.1, 1.1, 1.1, 1.1), bar(1, 1.1, 1.1, 1.1, 1.1), bar(2, 1.1, 1.1, 1.0975, 1.098), bar(3, 1.098, 1.098, 1.098, 1.098)];
    const r = runBacktest(cs, strat({ direction: "short", shortEntry: [closeGt(0)], takeProfit: { mode: "pips", value: 20 } }), META);
    expect(r.trades[0]).toMatchObject({ side: "short", reason: "tp" });
    expect(r.trades[0].pnl).toBeCloseTo(200, 4);
  });

  it("spread and commission reduce pnl exactly", () => {
    const cs = ramp(8);
    const base = runBacktest(cs, strat({ longEntry: [closeGt(1.1035)] }), META).trades[0];
    const costly = runBacktest(cs, strat({ longEntry: [closeGt(1.1035)], spreadPips: 2, commissionPerLot: 7 }), META).trades[0];
    expect(base.pnl - costly.pnl).toBeCloseTo(2 * 10 + 7, 6);
    expect(costly.entryPrice).toBeCloseTo(base.entryPrice + 0.0002, 10);
  });

  it("riskPercent sizing uses SL distance; falls back to 1 lot without SL", () => {
    const cs = [bar(0, 1.1, 1.1, 1.1, 1.1), bar(1, 1.1, 1.1, 1.1, 1.1), bar(2, 1.1, 1.1, 1.1, 1.1), bar(3, 1.1, 1.1, 1.1, 1.1)];
    // 1% از 10000 = 100$، SL 20 پیپ = 200$ به ازای هر لات -> 0.5 لات
    const withSl = runBacktest(cs, strat({ longEntry: [closeGt(0)], stopLoss: { mode: "pips", value: 20 }, sizing: { mode: "riskPercent", value: 1 } }), META);
    expect(withSl.trades[0].lots).toBeCloseTo(0.5, 10);
    const noSl = runBacktest(cs, strat({ longEntry: [closeGt(0)], sizing: { mode: "riskPercent", value: 1 } }), META);
    expect(noSl.trades[0].lots).toBe(1);
  });

  it("direction both reverses on opposite signal", () => {
    // قیمت بالا می‌ره بعد پایین
    const closes = [1.1, 1.11, 1.12, 1.13, 1.12, 1.1, 1.08, 1.07, 1.06];
    const cs = closes.map((c, i) => bar(i, c, c + 0.0005, c - 0.0005, c));
    const r = runBacktest(cs, strat({ direction: "both", longEntry: [closeGt(1.105)], shortEntry: [closeLt(1.105)] }), META);
    expect(r.trades.map((t) => [t.side, t.reason])).toEqual([["short", "reverse"], ["long", "reverse"], ["short", "end"]]);
    expect(r.trades[0].exitTime).toBe(r.trades[1].entryTime);
  });

  it("atr stop and rr takeprofit resolve", () => {
    const cs = ramp(40);
    const r = runBacktest(cs, strat({ longEntry: [closeGt(1.11)], stopLoss: { mode: "atr", value: 2 }, takeProfit: { mode: "rr", value: 1 } }), META);
    expect(r.trades.length).toBeGreaterThan(0);
    expect(r.trades[0].reason).toBe("tp");
  });

  it("crossAbove uses previous bar", () => {
    const closes = [1, 1, 1, 2, 2, 2];
    const cs = closes.map((c, i) => bar(i, c, c, c, c));
    const r = runBacktest(cs, strat({ longEntry: [{ left: { type: "price", field: "close" }, op: "crossAbove", right: { type: "value", value: 1.5 } }] }), META);
    expect(r.trades).toHaveLength(1);
    expect(r.trades[0].entryTime).toBe(cs[4].time); // کراس روی بار 3، ورود open بار 4
  });

  it("handles empty/short input", () => {
    expect(runBacktest([], strat(), META).stats.trades).toBe(0);
    expect(runBacktest([bar(0, 1, 1, 1, 1)], strat(), META).trades).toEqual([]);
  });
});

describe("computeStats", () => {
  const mkT = (pnl: number): any => ({ side: "long", entryTime: 0, entryPrice: 1, exitTime: 1, exitPrice: 1, lots: 1, pnl, pips: 0, reason: "exit" });
  it("math", () => {
    const pnls = [100, -50, 200, -100];
    const trades = pnls.map(mkT);
    let bal = 1000;
    const equity = [{ time: 0, value: bal }];
    const rets: number[] = [];
    pnls.forEach((p, i) => { rets.push(p / bal); bal += p; equity.push({ time: i + 1, value: bal }); });
    const s = computeStats(trades, equity, 1000, rets);
    expect(s.netProfit).toBe(150);
    expect(s.netProfitPct).toBe(15);
    expect(s.wins).toBe(2);
    expect(s.losses).toBe(2);
    expect(s.winRate).toBe(50);
    expect(s.profitFactor).toBe(2);
    expect(s.avgWin).toBe(150);
    expect(s.avgLoss).toBe(-75);
    expect(s.expectancy).toBe(37.5);
    expect(s.largestWin).toBe(200);
    expect(s.largestLoss).toBe(-100);
    // equity: 1000,1100,1050,1250,1150 -> max DD = 100 from peak 1250
    expect(s.maxDrawdown).toBe(100);
    expect(s.maxDrawdownPct).toBeCloseTo(8, 10);
    expect(s.sharpe).not.toBeNull();
  });
  it("profit factor null without losses, sharpe null with <2 trades", () => {
    const s = computeStats([mkT(10)], [{ time: 0, value: 100 }, { time: 1, value: 110 }], 100, [0.1]);
    expect(s.profitFactor).toBeNull();
    expect(s.sharpe).toBeNull();
  });
});

describe("presets", () => {
  it("all presets build and run on a synthetic wave", () => {
    const cs = Array.from({ length: 300 }, (_, i) => {
      const c = 1.1 + Math.sin(i / 8) * 0.01 + i * 0.00002;
      return bar(i, c, c + 0.0008, c - 0.0008, c + 0.0002);
    });
    for (const p of BT_PRESETS) {
      expect(p.label.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(0);
      const r = runBacktest(cs, p.build(), META);
      expect(r.stats.trades).toBe(r.trades.length);
      expect(r.equity.length).toBe(r.trades.length + 1);
    }
    expect(BT_PRESETS.some((p) => runBacktest(cs, p.build(), META).trades.length > 0)).toBe(true);
  });
});
