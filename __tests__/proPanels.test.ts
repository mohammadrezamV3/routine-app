import { describe, expect, it } from "vitest";
import { detectCrossings, suggestCondition, alertsForLines } from "@/lib/proPanels/alertLogic";
import { draftToStrategy, emptyDraft, strategyToDraft, indicatorOperand, upsertStrategy, MAX_BT_STRATEGIES } from "@/lib/proPanels/btBuilder";
import { BT_PRESETS } from "@/lib/backtest/presets";
import type { PriceAlertDto } from "@/lib/marketData/types";

const al = (o: Partial<PriceAlertDto>): PriceAlertDto => ({ id: "1", symbol: "EURUSD", condition: "crossUp", price: 1.1, once: true, active: true, createdAt: "", ...o });

describe("alert crossing", () => {
  it("detects cross up/down only for current symbol and active", () => {
    expect(detectCrossings([al({})], "EURUSD", 1.09, 1.11)).toHaveLength(1);
    expect(detectCrossings([al({})], "GBPUSD", 1.09, 1.11)).toHaveLength(0);
    expect(detectCrossings([al({ active: false })], "EURUSD", 1.09, 1.11)).toHaveLength(0);
    expect(detectCrossings([al({ condition: "crossDown" })], "EURUSD", 1.11, 1.09)).toHaveLength(1);
    expect(detectCrossings([al({})], "EURUSD", null, 1.11)).toHaveLength(0);
  });
  it("above fires only when entering the zone", () => {
    const a = al({ condition: "above" });
    expect(detectCrossings([a], "EURUSD", 1.09, 1.11)).toHaveLength(1);
    expect(detectCrossings([a], "EURUSD", 1.12, 1.13)).toHaveLength(0);
  });
  it("suggests condition and lines", () => {
    expect(suggestCondition(1.2, 1.1)).toBe("crossUp");
    expect(suggestCondition(1.0, 1.1)).toBe("crossDown");
    expect(alertsForLines([al({}), al({ symbol: "X" }), al({ active: false })], "EURUSD")).toHaveLength(1);
  });
});

describe("strategy draft", () => {
  it("round-trips presets", () => {
    for (const p of BT_PRESETS) {
      const s = p.build();
      const r = draftToStrategy(strategyToDraft(s));
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value.longEntry).toEqual(s.longEntry);
        expect(r.value.shortEntry).toEqual(s.shortEntry);
        expect(r.value.stopLoss).toEqual(s.stopLoss ?? null);
        expect(r.value.sizing).toEqual(s.sizing);
      }
    }
  });
  it("validates", () => {
    const d = emptyDraft();
    d.longEntry = [];
    expect(draftToStrategy(d).ok).toBe(false);
    const d2 = emptyDraft();
    d2.longEntry[0].right = { type: "value", value: "" };
    expect(draftToStrategy(d2).ok).toBe(false);
    const d3 = emptyDraft();
    d3.sl = { mode: "none", value: "" };
    expect(draftToStrategy(d3).ok).toBe(false);
  });
  it("drops the other side by direction and keeps single-output indicator without output", () => {
    const d = emptyDraft();
    d.direction = "long";
    d.shortEntry = [{ ...d.longEntry[0] }];
    d.longEntry[0].left = indicatorOperand("rsi");
    d.longEntry[0].right = { type: "value", value: "30" };
    const r = draftToStrategy(d);
    expect(r.ok && r.value.shortEntry).toEqual([]);
    expect(r.ok && (r.value.longEntry[0].left as { output?: string }).output).toBeUndefined();
  });
  it("caps saved strategies", () => {
    const s = BT_PRESETS[0].build();
    let list = [] as ReturnType<typeof BT_PRESETS[0]["build"]>[];
    for (let i = 0; i < MAX_BT_STRATEGIES; i++) list = upsertStrategy(list, { ...s, name: "n" + i })!;
    expect(upsertStrategy(list, { ...s, name: "extra" })).toBeNull();
    expect(upsertStrategy(list, { ...s, name: "n3" })).toHaveLength(MAX_BT_STRATEGIES);
  });
});

import { indexAtTime, sliceTo, clampStart, nextCursor } from "@/lib/proPanels/replayLogic";
describe("replay logic", () => {
  const cs = Array.from({ length: 100 }, (_, i) => ({ time: 1000 + i * 60, open: 1, high: 1, low: 1, close: 1 }));
  it("finds index and slices", () => {
    expect(indexAtTime(cs, 999)).toBe(-1);
    expect(indexAtTime(cs, 1000 + 60 * 5 + 10)).toBe(5);
    expect(sliceTo(cs, 29)).toHaveLength(30);
    expect(sliceTo(cs, 999)).toHaveLength(100);
  });
  it("clamps start and cursor", () => {
    expect(clampStart(cs, 3)).toBe(19);
    expect(clampStart(cs, 500)).toBe(98);
    expect(nextCursor(98, 100, 5)).toBe(99);
  });
});
