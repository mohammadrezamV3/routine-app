import { describe, expect, it } from "vitest";
import { isChartPath } from "@/lib/chartScreen";

describe("isChartPath", () => {
  it("only matches the chart page", () => {
    expect(isChartPath("/trade/chart")).toBe(true);
    expect(isChartPath("/trade/chart/")).toBe(true);
    expect(isChartPath("/trade/chart?symbol=XAUUSD")).toBe(true);
  });
  it("ignores other pages", () => {
    expect(isChartPath("/trade")).toBe(false);
    expect(isChartPath("/trade/chart/x")).toBe(false);
    expect(isChartPath("/dashboard")).toBe(false);
    expect(isChartPath(null)).toBe(false);
  });
});
