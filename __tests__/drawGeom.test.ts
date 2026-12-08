import { describe, expect, it } from "vitest";
import {
  applyHandleDrag, buildShapes, distToSeg, extendSeg, fibExtPrice, fibPrice, hitShapes, indexToTime, makeDrawing,
  measureInfo, positionInfo, simplifyRDP, snapOHLC, timeToIndex, handlesFor, type Ctx,
} from "@/lib/proChart/drawGeom";
import { DrawingStore } from "@/lib/proChart/drawStore";
import { parseLayoutData, sanitizeDrawings } from "@/lib/proChart/layoutInput";

const times = [1000, 1060, 1120, 1180, 1240];
const ctx: Ctx = {
  m: { x: (t) => (timeToIndex(times, 60, t)) * 10, y: (p) => 500 - p * 10 },
  b: { w: 800, h: 500 }, digits: 2, pip: 0.1, idx: (t) => timeToIndex(times, 60, t), tfSec: 60,
};

describe("time index", () => {
  it("interpolates and extrapolates", () => {
    expect(timeToIndex(times, 60, 1090)).toBeCloseTo(1.5);
    expect(timeToIndex(times, 60, 1300)).toBeCloseTo(5);
    expect(timeToIndex(times, 60, 940)).toBeCloseTo(-1);
  });
  it("round trips", () => {
    for (const t of [940, 1000, 1090, 1240, 1400]) expect(indexToTime(times, 60, timeToIndex(times, 60, t))).toBe(t);
  });
});

describe("fib", () => {
  it("retracement 0 at end, 1 at start", () => {
    expect(fibPrice(10, 20, 0)).toBe(20);
    expect(fibPrice(10, 20, 1)).toBe(10);
    expect(fibPrice(10, 20, 0.5)).toBe(15);
  });
  it("extension projects from p3", () => {
    expect(fibExtPrice(10, 20, 15, 1)).toBe(25);
    expect(fibExtPrice(10, 20, 15, 1.618)).toBeCloseTo(31.18);
  });
});

describe("hit test", () => {
  it("segment distance", () => {
    expect(distToSeg({ x: 5, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
  });
  it("trend line hit", () => {
    const d = makeDrawing("trend", [{ time: 1000, price: 10 }, { time: 1240, price: 30 }], "a");
    const sh = buildShapes(d, ctx);
    expect(hitShapes(sh, { x: 20, y: 100 }, 6)).toBe(false);
    expect(hitShapes(sh, { x: 20, y: 300 }, 6)).toBe(true);
  });
  it("rect interior hit", () => {
    const d = makeDrawing("rect", [{ time: 1000, price: 10 }, { time: 1240, price: 30 }], "r");
    expect(hitShapes(buildShapes(d, ctx), { x: 20, y: 300 }, 4)).toBe(true);
    expect(hitShapes(buildShapes(d, ctx), { x: 700, y: 10 }, 4)).toBe(false);
  });
  it("ray extends forward only", () => {
    const [s, e] = extendSeg({ x: 0, y: 0 }, { x: 10, y: 0 }, "fwd", 100);
    expect(s.x).toBe(0); expect(e.x).toBe(100);
    const [s2] = extendSeg({ x: 0, y: 0 }, { x: 10, y: 0 }, "both", 100);
    expect(s2.x).toBe(-100);
  });
});

describe("position and measure", () => {
  it("auto stop gives 2R", () => {
    const d = makeDrawing("long", [{ time: 1000, price: 10 }, { time: 1120, price: 12 }], "p");
    expect(d.points[2].price).toBe(9);
    const i = positionInfo(d.points, 0.1);
    expect(i.rr).toBe(2);
    expect(i.tpPips).toBeCloseTo(20);
  });
  it("short mirrors", () => {
    const d = makeDrawing("short", [{ time: 1000, price: 10 }, { time: 1120, price: 8 }], "p");
    expect(d.points[2].price).toBe(11);
  });
  it("measure", () => {
    const m = measureInfo({ time: 1000, price: 10 }, { time: 1180, price: 11 }, ctx);
    expect(m.bars).toBe(3); expect(m.pct).toBeCloseTo(10); expect(m.pips).toBeCloseTo(10);
  });
});

describe("handles", () => {
  it("hline only moves price", () => {
    const d = makeDrawing("hline", [{ time: 1000, price: 10 }], "h");
    expect(applyHandleDrag(d, 0, { time: 5000, price: 12 }).points[0]).toEqual({ time: 1000, price: 12 });
    expect(handlesFor(d, ctx)).toHaveLength(1);
  });
  it("position tp keeps sl time synced", () => {
    const d = makeDrawing("long", [{ time: 1000, price: 10 }, { time: 1120, price: 12 }], "p");
    const n = applyHandleDrag(d, 1, { time: 1240, price: 13 });
    expect(n.points[2].time).toBe(1240);
  });
});

describe("misc", () => {
  it("rdp keeps ends", () => {
    const idx = simplifyRDP([{ x: 0, y: 0 }, { x: 5, y: 0.1 }, { x: 10, y: 0 }], 1);
    expect(idx).toEqual([0, 2]);
  });
  it("snap picks nearest OHLC", () => {
    const y = (p: number) => 500 - p * 10;
    expect(snapOHLC({ time: 1, open: 10, high: 14, low: 9, close: 12 }, y(13.8), y)).toBe(14);
    expect(snapOHLC({ time: 1, open: 10, high: 14, low: 9, close: 12 }, y(20), y, 5)).toBeNull();
  });
});

describe("store", () => {
  it("undo redo and drag tx", () => {
    const s = new DrawingStore();
    const d = makeDrawing("trend", [{ time: 1, price: 1 }, { time: 2, price: 2 }], "a");
    s.add(d);
    expect(s.items).toHaveLength(1);
    s.beginTx(); s.live([{ ...d, hidden: true }]); s.live([{ ...d, hidden: true, locked: true }]); s.endTx();
    expect(s.items[0].locked).toBe(true);
    s.undo();
    expect(s.items[0].hidden).toBeUndefined();
    s.undo();
    expect(s.items).toHaveLength(0);
    s.redo(); s.redo();
    expect(s.items[0].locked).toBe(true);
  });
  it("clear and clone", () => {
    const s = new DrawingStore();
    s.add(makeDrawing("hline", [{ time: 1, price: 1 }], "a"));
    s.clone("a", "b", 10, 1);
    expect(s.items).toHaveLength(2);
    s.clear();
    expect(s.items).toHaveLength(0);
    s.undo();
    expect(s.items).toHaveLength(2);
  });
});

describe("layout input", () => {
  it("drops bad drawings and caps count", () => {
    const ok = makeDrawing("trend", [{ time: 1, price: 1 }, { time: 2, price: 2 }], "a");
    expect(sanitizeDrawings([ok, { id: "x", tool: "nope", points: [] }, null])).toHaveLength(1);
    const many = Array.from({ length: 501 }, (_, i) => ({ ...ok, id: `i${i}` }));
    expect(parseLayoutData({ drawings: many })).toEqual({ ok: false, error: "too_many" });
    expect(parseLayoutData({ drawings: [ok] }).ok).toBe(true);
  });
});
