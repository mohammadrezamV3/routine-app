import { describe, expect, it } from "vitest";
import { boxUsable, chooseMode, flipDelta, flipTransform, radiusCompensation } from "@/lib/sharedExpand";

const src = { left: 100, top: 50, width: 300, height: 150 };
const full = { left: 0, top: 0, width: 1200, height: 800 };

describe("flipDelta", () => {
  it("stretch ltr anchors on the top-left corner", () => {
    const d = flipDelta(src, full, { mode: "stretch", rtl: false });
    expect(d).toEqual({ dx: 100, dy: 50, sx: 0.25, sy: 150 / 800, origin: "0 0" });
  });
  it("stretch rtl anchors on the top-right corner", () => {
    const d = flipDelta(src, full, { mode: "stretch", rtl: true });
    expect(d.origin).toBe("100% 0");
    expect(d.dx).toBe(400 - 1200);
    expect(d.dy).toBe(50);
    expect(d.sx).toBe(0.25);
  });
  it("applying the delta puts the origin corner on the source corner", () => {
    for (const rtl of [false, true]) {
      const d = flipDelta(src, full, { rtl });
      const originX = rtl ? full.left + full.width : full.left;
      const mapped = originX + d.dx; // the origin point is fixed by scale, only translated
      expect(mapped).toBe(rtl ? src.left + src.width : src.left);
    }
  });
  it("fit scales uniformly around the center", () => {
    const d = flipDelta({ left: 10, top: 10, width: 100, height: 40 }, { left: 0, top: 0, width: 400, height: 100 }, { mode: "fit" });
    expect(d.sx).toBe(d.sy);
    expect(d.sx).toBe(0.25);
    expect(d.origin).toBe("50% 50%");
    expect(d.dx).toBe(60 - 200);
    expect(d.dy).toBe(30 - 50);
  });
  it("never divides by zero", () => {
    const d = flipDelta(src, { left: 0, top: 0, width: 0, height: 0 });
    expect(Number.isFinite(d.sx) && Number.isFinite(d.sy)).toBe(true);
  });
});

describe("helpers", () => {
  it("flipTransform formats translate and scale", () => {
    expect(flipTransform({ dx: 1.23456, dy: -2, sx: 0.5, sy: 0.25, origin: "0 0" })).toBe("translate(1.235px, -2px) scale(0.5, 0.25)");
  });
  it("radiusCompensation inverts the scale per axis", () => {
    expect(radiusCompensation(24, 0.25, 0.5)).toBe("96px / 48px");
  });
  it("boxUsable rejects empty and offscreen boxes", () => {
    expect(boxUsable(null, 1000, 800)).toBe(false);
    expect(boxUsable({ left: 0, top: 0, width: 0, height: 10 }, 1000, 800)).toBe(false);
    expect(boxUsable({ left: 0, top: 900, width: 50, height: 50 }, 1000, 800)).toBe(false);
    expect(boxUsable({ left: -80, top: 10, width: 50, height: 50 }, 1000, 800)).toBe(false);
    expect(boxUsable({ left: -20, top: 10, width: 50, height: 50 }, 1000, 800)).toBe(true);
  });
  it("chooseMode picks none, fade or flip", () => {
    const base = { reduced: false, weak: false, canAnimate: true, source: src, vw: 1000, vh: 800 };
    expect(chooseMode(base)).toBe("flip");
    expect(chooseMode({ ...base, reduced: true })).toBe("none");
    expect(chooseMode({ ...base, canAnimate: false })).toBe("none");
    expect(chooseMode({ ...base, weak: true })).toBe("fade");
    expect(chooseMode({ ...base, source: null })).toBe("fade");
    expect(chooseMode({ ...base, source: { left: 0, top: 5000, width: 10, height: 10 } })).toBe("fade");
  });
});
