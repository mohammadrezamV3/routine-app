import { describe, expect, it } from "vitest";
import { statsConfig, statsLines, isStatsTool } from "@/lib/proChart/drawStats";
import { spreadLabels } from "@/lib/proChart/drawRender";
import { sanitizeDrawing } from "@/lib/proChart/layoutInput";

const base = { p1: { time: 0, price: 100 }, p2: { time: 3600, price: 104 }, idx: (t: number) => t / 300, pip: 0.1, digits: 2 };

describe("drawStats", () => {
  it("defaults per tool", () => {
    expect(statsConfig("trend", undefined).mode).toBe("hidden");
    expect(statsConfig("infoline", undefined).mode).toBe("values");
    const ta = statsConfig("trendangle", undefined);
    expect(ta.mode).toBe("compact");
    expect(ta.flags).toMatchObject({ angle: true, price: false });
    expect(statsConfig("trend", { statsMode: "values", statsDist: true }).flags.dist).toBe(true);
    expect(isStatsTool("trend") && !isStatsTool("rect")).toBe(true);
  });
  it("hidden shows nothing", () => {
    expect(statsLines("hidden", statsConfig("trend", undefined).flags, base)).toEqual([]);
  });
  it("compact joins values on one line", () => {
    const f = { price: true, pct: true, bars: true, time: true, dist: false, angle: false };
    expect(statsLines("compact", f, base)).toEqual(["+4.00, +4.00%, 12 bars, 1h 0m"]);
  });
  it("values gives labelled lines, with distance and angle", () => {
    const f = { price: true, pct: false, bars: false, time: false, dist: true, angle: true };
    expect(statsLines("values", f, { ...base, angleDeg: 31.4 })).toEqual(["Price: +4.00", "Distance: 40.0 pips", "Angle: 31°"]);
  });
  it("negative moves and empty selection", () => {
    const f = { price: true, pct: true, bars: false, time: false, dist: false, angle: false };
    expect(statsLines("compact", f, { ...base, p2: { time: 3600, price: 95 } })).toEqual(["-5.00, -5.00%"]);
    expect(statsLines("values", { price: false, pct: false, bars: false, time: false, dist: false, angle: false }, base)).toEqual([]);
  });
  it("sanitizer keeps valid stats fields only", () => {
    const d = sanitizeDrawing({ id: "a", tool: "trend", points: [{ time: 1, price: 1 }, { time: 2, price: 2 }], style: { statsMode: "values", statsPct: false, statsPrice: "x" } });
    expect(d?.style).toMatchObject({ statsMode: "values", statsPct: false });
    expect(d?.style?.statsPrice).toBeUndefined();
    expect(sanitizeDrawing({ id: "a", tool: "trend", points: [{ time: 1, price: 1 }], style: { statsMode: "bad" } })?.style?.statsMode).toBeUndefined();
  });
});

describe("price label spreading (vertical)", () => {
  const h = 20;
  const tops = (ys: number[], max = 400) => spreadLabels(ys.map((y) => ({ cx: y, w: h })), 0, max, 2);
  it("keeps far labels in place", () => {
    expect(tops([100, 300])).toEqual([90, 290]);
  });
  it("pushes close labels apart without overlap and keeps order", () => {
    const t = tops([200, 207]);
    expect(t[1] - t[0]).toBeGreaterThanOrEqual(h + 2);
    expect(t[0]).toBeLessThan(t[1]);
  });
  it("clamps inside the pane at the bottom edge", () => {
    const t = tops([395, 398], 400);
    expect(t[1] + h).toBeLessThanOrEqual(400);
    expect(t[1] - t[0]).toBeGreaterThanOrEqual(h + 2);
  });
});
