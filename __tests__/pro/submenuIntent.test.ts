import { describe, it, expect } from "vitest";
import { closeDelay, inSafeTriangle, nearEdge, SUB_CLOSE_DELAY, SUB_GRACE_DELAY } from "@/lib/proChart/submenuIntent";

const sub = { left: 200, top: 100, right: 400, bottom: 300 };

describe("submenu intent", () => {
  it("finds the facing edge", () => {
    expect(nearEdge({ x: 150, y: 120 }, sub)).toBe("left");
    expect(nearEdge({ x: 450, y: 120 }, sub)).toBe("right");
    expect(nearEdge({ x: 300, y: 50 }, sub)).toBeNull();
  });
  it("keeps the pointer safe while heading diagonally into the submenu", () => {
    const origin = { x: 190, y: 110 };
    expect(inSafeTriangle({ x: 195, y: 115 }, origin, sub)).toBe(true);
    expect(inSafeTriangle({ x: 199, y: 250 }, origin, sub)).toBe(true);
  });
  it("is not safe when moving away or along the parent column", () => {
    const origin = { x: 190, y: 110 };
    expect(inSafeTriangle({ x: 100, y: 110 }, origin, sub)).toBe(false);
    expect(inSafeTriangle({ x: 150, y: 400 }, origin, sub)).toBe(false);
    expect(inSafeTriangle({ x: 190, y: 20 }, origin, sub)).toBe(false);
  });
  it("mirrors for a submenu opening to the left", () => {
    const left = { left: 0, top: 100, right: 100, bottom: 200 };
    expect(inSafeTriangle({ x: 105, y: 140 }, { x: 110, y: 130 }, left)).toBe(true);
    expect(inSafeTriangle({ x: 140, y: 140 }, { x: 110, y: 130 }, left)).toBe(false);
  });
  it("closes after 150ms normally and waits longer inside the triangle", () => {
    const origin = { x: 190, y: 110 };
    expect(closeDelay({ x: 100, y: 400 }, origin, sub)).toBe(SUB_CLOSE_DELAY);
    expect(closeDelay({ x: 196, y: 120 }, origin, sub)).toBe(SUB_GRACE_DELAY);
    expect(closeDelay(null, null, null)).toBe(SUB_CLOSE_DELAY);
    expect(SUB_CLOSE_DELAY).toBe(150);
  });
});
