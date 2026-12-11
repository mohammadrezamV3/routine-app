import { describe, expect, it } from "vitest";
import { cylinder, estimateVelocity, fingerToRowVel, isSettled, miniRow, rubber, startRelease, stepWheel, WHEEL, type WheelState } from "@/lib/proChart/wheelPhysics";

function run(s: WheelState, n: number, maxSec = 6): { s: WheelState; t: number } {
  let t = 0;
  while (!isSettled(s) && t < maxSec) { s = stepWheel(s, 1 / 60, n); t += 1 / 60; }
  return { s, t };
}

describe("rubber", () => {
  it("is the identity inside the list and elastic beyond the ends", () => {
    expect(rubber(2.3, 10)).toBe(2.3);
    expect(rubber(-3, 10)).toBeGreaterThan(-WHEEL.rubberMax);
    expect(rubber(-3, 10)).toBeLessThan(0);
    expect(rubber(14, 10)).toBeLessThan(9 + WHEEL.rubberMax);
    expect(rubber(14, 10)).toBeGreaterThan(9);
  });
});

describe("estimateVelocity", () => {
  it("uses only the last ~100ms and reports px/ms", () => {
    const s = [{ t: 0, y: 0 }, { t: 400, y: 100 }, { t: 450, y: 110 }, { t: 500, y: 120 }];
    expect(estimateVelocity(s, 505)).toBeCloseTo(0.2, 5);
  });
  it("is zero when the finger rested before lifting or too few samples", () => {
    expect(estimateVelocity([{ t: 0, y: 0 }, { t: 50, y: 40 }], 400)).toBe(0);
    expect(estimateVelocity([{ t: 0, y: 0 }], 10)).toBe(0);
  });
  it("maps finger direction to rows: swipe up = next row", () => {
    expect(fingerToRowVel(-0.5, 48)).toBeGreaterThan(0);
    expect(fingerToRowVel(-50, 48)).toBe(WHEEL.maxVel);
  });
});

describe("release", () => {
  it("a slow release snaps to the nearest row without overshooting a row", () => {
    const { s } = run(startRelease(3.4, 0, 20), 20);
    expect(s.pos).toBeCloseTo(3, 2);
  });
  it("a fast fling coasts several rows then lands exactly on a row", () => {
    const { s, t } = run(startRelease(0, 30, 100), 100);
    expect(Math.abs(s.pos - Math.round(s.pos))).toBeLessThan(0.003);
    expect(s.pos).toBeGreaterThan(5);
    expect(t).toBeLessThan(4);
  });
  it("never leaves the list: flings past the end settle on the last row", () => {
    const { s } = run(startRelease(7, 60, 10), 10);
    expect(s.pos).toBeCloseTo(9, 2);
    const low = run(startRelease(2, -60, 10), 10);
    expect(low.s.pos).toBeCloseTo(0, 2);
  });
  it("a pulled-past-the-end release springs back to the end", () => {
    const { s } = run(startRelease(-0.4, 0, 10), 10);
    expect(s.pos).toBeCloseTo(0, 2);
  });
  it("the snap spring does not oscillate (critical damping)", () => {
    let s = startRelease(5.45, 0, 20);
    let crossings = 0;
    let prev = s.pos - 5;
    for (let i = 0; i < 120; i++) { s = stepWheel(s, 1 / 60, 20); const d = s.pos - 5; if (d * prev < 0) crossings++; prev = d; }
    expect(crossings).toBe(0);
  });
  it("a dropped frame cannot teleport the wheel", () => {
    const s = stepWheel(startRelease(0, 40, 100), 5, 100);
    expect(s.pos).toBeLessThan(3);
  });
});

describe("visuals", () => {
  it("cylinder: centre row is full size and opaque, far rows tiny and faded", () => {
    const c = cylinder(0);
    expect(c).toMatchObject({ y: 0, rot: 0, scale: 1, opacity: 1, hidden: false });
    const f = cylinder(3);
    expect(f.scale).toBeLessThan(0.5);
    expect(f.opacity).toBeGreaterThanOrEqual(0.15);
    expect(f.opacity).toBeLessThan(0.3);
    expect(Math.abs(f.rot)).toBeGreaterThan(40);
    expect(cylinder(6).hidden).toBe(true);
  });
  it("cylinder is symmetric", () => {
    expect(cylinder(-2).y).toBeCloseTo(-cylinder(2).y, 6);
    expect(cylinder(-2).rot).toBeCloseTo(-cylinder(2).rot, 6);
  });
  it("mini wheel neighbours sit at 35% opacity", () => {
    expect(miniRow(1).opacity).toBeCloseTo(0.35, 5);
    expect(miniRow(0).opacity).toBe(1);
    expect(miniRow(2).opacity).toBe(0);
  });
});
