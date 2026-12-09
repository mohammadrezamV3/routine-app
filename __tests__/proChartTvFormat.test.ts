import { describe, expect, it } from "vitest";
import { fmtAxisTick, fmtClock, fmtCrossTime, fmtPriceTv, fmtSigned, legendInterval, rangeStart, tfForRange, tzOffsetMin, utcLabel } from "@/lib/proChart/tvFormat";

const T = Date.UTC(2026, 11, 9, 8, 24, 31) / 1000; // 9 Dec 2026 08:24:31 UTC

describe("tv format", () => {
  it("price with thousands separators", () => {
    expect(fmtPriceTv(3764.64, 3)).toBe("3,764.640");
    expect(fmtPriceTv(1.0862, 5)).toBe("1.08620");
    expect(fmtPriceTv(undefined, 2)).toBe("—");
  });
  it("signed change uses typographic minus", () => {
    expect(fmtSigned(-0.715, 3)).toBe("−0.715");
    expect(fmtSigned(5.8, 3)).toBe("+5.800");
  });
  it("timezone offsets and clock", () => {
    expect(utcLabel(T, "UTC")).toBe("UTC");
    expect(utcLabel(T, "Asia/Tehran")).toBe("UTC+3:30");
    expect(tzOffsetMin(T, "America/New_York")).toBe(-300);
    expect(fmtClock(T, "Asia/Tehran")).toBe("11:54:31 UTC+3:30");
  });
  it("axis ticks and crosshair time", () => {
    expect(fmtAxisTick(T, 3, "UTC")).toBe("08:24");
    expect(fmtAxisTick(T, 2, "UTC")).toBe("9");
    expect(fmtAxisTick(T, 1, "UTC")).toBe("Dec");
    expect(fmtAxisTick(T, 0, "UTC")).toBe("2026");
    expect(fmtCrossTime(T, "5m", "UTC")).toBe("Wed 09 Dec '26  08:24");
    expect(fmtCrossTime(T, "1D", "UTC")).toBe("Wed 09 Dec '26");
  });
  it("legend interval", () => {
    expect(legendInterval("5m")).toBe("5");
    expect(legendInterval("1h")).toBe("60");
    expect(legendInterval("4h")).toBe("240");
    expect(legendInterval("1D")).toBe("1D");
    expect(legendInterval("1M")).toBe("1M");
  });
  it("ranges", () => {
    expect(rangeStart("All", T, "UTC")).toBeNull();
    expect(rangeStart("5D", T, "UTC")).toBe(T - 5 * 86400);
    expect(rangeStart("YTD", T, "UTC")).toBe(Date.UTC(2026, 0, 1) / 1000);
    expect(tfForRange("1D", "5m", T, "UTC")).toBe("5m");
    expect(tfForRange("1Y", "5m", T, "UTC")).toBe("1D");
  });
});

import { DEFAULT_CHART_SETTINGS, normalizeChartSettings } from "@/lib/proChart/chartSettings";
import { symbolIcon, symbolKind, symbolName } from "@/lib/proChart/symbolMeta";
import { tr } from "@/lib/proChart/en";

describe("terminal english shim and TV defaults", () => {
  it("tr always returns english", () => { expect(tr("سلام", "Hello")).toBe("Hello"); });
  it("default candles use the TradingView palette and old defaults migrate", () => {
    expect(DEFAULT_CHART_SETTINGS.candle.upBody).toBe("#089981");
    expect(DEFAULT_CHART_SETTINGS.candle.downBody).toBe("#F23645");
    const n = normalizeChartSettings({ candle: { upBody: "#26a69a", downBody: "#ef5350", upWick: "#123456" }, canvas: { fontSize: 11 } });
    expect(n.candle.upBody).toBe("#089981");
    expect(n.candle.downBody).toBe("#F23645");
    expect(n.candle.upWick).toBe("#123456");
    expect(n.canvas.fontSize).toBe(12);
  });
  it("symbol names and icons", () => {
    (globalThis as unknown as { document: unknown }).document = { documentElement: { lang: "fa" } };
    expect(symbolName("EURUSD")).toBe("Euro / U.S. Dollar");
    expect(symbolName("BTCUSD")).toBe("Bitcoin / U.S. Dollar");
    expect(symbolName("XAUUSD")).toBe("Gold / U.S. Dollar");
    delete (globalThis as unknown as { document?: unknown }).document;
    expect(symbolKind("forex")).toBe("Forex");
    expect(symbolIcon("EURUSD").kind).toBe("pair");
    expect(symbolIcon("XAUUSD")).toMatchObject({ kind: "single", text: "Au" });
  });
});
