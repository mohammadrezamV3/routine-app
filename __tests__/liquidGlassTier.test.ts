import { describe, expect, it } from "vitest";
import { capGlassTier, selectGlassTier, DEFAULT_GLASS_TIER, GLASS_TIERS, type GlassCaps } from "@/lib/liquidGlassTier";
import { glassMapPixel } from "@/lib/liquidGlassMap";

const base: GlassCaps = { reducedTransparency: false, hasBackdropFilter: true };

describe("selectGlassTier", () => {
  it("ssr default is the cheapest tier", () => expect(DEFAULT_GLASS_TIER).toBe("static"));
  it("every device gets lite by default (desktop chromium, safari, firefox, phones, tablets)", () => {
    expect(selectGlassTier(base)).toBe("lite");
  });
  it("never auto-selects full, whatever the caps", () => {
    for (const reducedTransparency of [false, true]) for (const hasBackdropFilter of [false, true]) {
      expect(selectGlassTier({ reducedTransparency, hasBackdropFilter })).not.toBe("full");
    }
  });
  it.each([
    ["reduced transparency", { reducedTransparency: true }],
    ["no backdrop-filter", { hasBackdropFilter: false }],
  ])("%s forces static", (_n, o) => {
    expect(selectGlassTier({ ...base, ...o })).toBe("static");
  });
  it("the tier list still contains full (forced by the admin preview only)", () => {
    expect(GLASS_TIERS).toContain("full");
  });
});

describe("glassMapPixel", () => {
  const p = { w: 200, h: 100, radius: 30, bezel: 20 };
  it("center is neutral", () => expect(glassMapPixel(100, 50, p)).toEqual([128, 128]));
  it("left edge samples from the inside (R above neutral), right edge opposite", () => {
    expect(glassMapPixel(1, 50, p)[0]).toBeGreaterThan(128);
    expect(glassMapPixel(198, 50, p)[0]).toBeLessThan(128);
    expect(glassMapPixel(1, 50, p)[1]).toBe(128);
  });
  it("top edge samples downward", () => expect(glassMapPixel(100, 1, p)[1]).toBeGreaterThan(128));
  it("displacement decays toward the inside", () => {
    const e = glassMapPixel(1, 50, p)[0] - 128;
    const m = glassMapPixel(10, 50, p)[0] - 128;
    expect(e).toBeGreaterThan(m);
  });
});

describe("capGlassTier", () => {
  it("caps full to lite", () => expect(capGlassTier("full", "lite")).toBe("lite"));
  it("forced full stays full without a max", () => expect(capGlassTier("full", undefined)).toBe("full"));
  it("never raises a lower tier", () => { expect(capGlassTier("static", "lite")).toBe("static"); expect(capGlassTier("lite", "full")).toBe("lite"); });
  it("no max keeps tier", () => expect(capGlassTier("full", undefined)).toBe("full"));
});

import { bucketSize, glassFilterKey, mapDims } from "@/lib/glassFilterBuckets";
describe("glass filter buckets", () => {
  it("rounds up to 32px buckets", () => { expect(bucketSize(1)).toBe(32); expect(bucketSize(33)).toBe(64); expect(bucketSize(320)).toBe(320); });
  it("near sizes share a key", () => expect(glassFilterKey(300, 200, 22, "subtle")).toBe(glassFilterKey(310, 210, 22, "subtle")));
  it("map is capped and keeps aspect", () => { const d = mapDims(1344, 448); expect(Math.max(d.w, d.h)).toBeLessThanOrEqual(192); expect(d.w / d.h).toBeCloseTo(3, 0); });
});
