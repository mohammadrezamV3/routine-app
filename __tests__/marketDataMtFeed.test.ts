import { describe, expect, it } from "vitest";
import { isAlignedBarTime, normalizeFeedBars, normalizeFeedQuotes } from "@/lib/marketData/feedValidate";
import { providerOrder } from "@/lib/marketData/routing";
import { NATIVE_TFS } from "@/lib/marketData/timeframes";

const NOW = 1_800_000_000 - (1_800_000_000 % 86400) + 3 * 3600; // within a day, hour aligned
const bar = (o: Record<string, unknown> = {}) => ({ s: "EURUSD", tf: "1m", t: NOW - 600, o: 1.1, h: 1.2, l: 1.0, c: 1.15, v: 10, ...o });

describe("normalizeFeedBars", () => {
  it("accepts a valid bar", () => {
    const r = normalizeFeedBars([bar()], NOW);
    expect(r.bars).toHaveLength(1);
    expect(r.rejected).toBe(0);
  });
  it("repairs high/low instead of rejecting", () => {
    const r = normalizeFeedBars([bar({ h: 1.12, l: 1.11, o: 1.1, c: 1.15 })], NOW);
    expect(r.bars[0].h).toBe(1.15);
    expect(r.bars[0].l).toBe(1.1);
  });
  it("rejects unknown, crypto, bad tf, non-positive, NaN, future, misaligned", () => {
    const list = [bar({ s: "NOPE" }), bar({ s: "BTCUSD" }), bar({ tf: "2m" }), bar({ o: 0 }), bar({ c: "x" }), bar({ t: NOW + 3600 }), bar({ t: NOW - 601 })];
    const r = normalizeFeedBars(list, NOW);
    expect(r.bars).toHaveLength(0);
    expect(r.rejected).toBe(list.length);
  });
  it("caps at 6000 bars and dedupes same key", () => {
    const many = Array.from({ length: 7000 }, (_, i) => bar({ t: NOW - 60 * (i + 10) }));
    expect(normalizeFeedBars(many, NOW).bars.length).toBe(6000);
    expect(normalizeFeedBars([bar(), bar({ c: 1.12 })], NOW).bars).toHaveLength(1);
  });
  it("non-array input is empty", () => {
    expect(normalizeFeedBars("x", NOW)).toEqual({ bars: [], rejected: 0 });
  });
});

describe("alignment", () => {
  const monday = Date.UTC(2026, 11, 7) / 1000;
  it("intraday needs multiples of the timeframe", () => {
    expect(isAlignedBarTime("5m", monday + 300)).toBe(true);
    expect(isAlignedBarTime("5m", monday + 301)).toBe(false);
    expect(isAlignedBarTime("1h", monday + 3600)).toBe(true);
    expect(isAlignedBarTime("4h", monday + 14400)).toBe(true);
    expect(isAlignedBarTime("4h", monday + 7200)).toBe(false);
  });
  it("1D midnight, 1W Monday, 1M first day", () => {
    expect(isAlignedBarTime("1D", monday)).toBe(true);
    expect(isAlignedBarTime("1D", monday + 3600)).toBe(false);
    expect(isAlignedBarTime("1W", monday)).toBe(true);
    expect(isAlignedBarTime("1W", monday + 86400)).toBe(false);
    expect(isAlignedBarTime("1M", Date.UTC(2026, 11, 1) / 1000)).toBe(true);
    expect(isAlignedBarTime("1M", Date.UTC(2026, 11, 2) / 1000)).toBe(false);
  });
});

describe("normalizeFeedQuotes", () => {
  it("validates and keeps the newest per symbol", () => {
    const r = normalizeFeedQuotes([
      { s: "EURUSD", b: 1.1, a: 1.1002, t: NOW - 10 },
      { s: "EURUSD", b: 1.2, a: 1.2002, t: NOW - 5 },
      { s: "EURUSD", b: 1.3, a: 1.2, t: NOW },
      { s: "BTCUSD", b: 1, a: 2, t: NOW },
      { s: "XAUUSD", b: 2000, a: 2000.5, t: NOW + 3600 },
    ], NOW);
    expect(r.quotes).toEqual([{ symbol: "EURUSD", bid: 1.2, ask: 1.2002, time: NOW - 5 }]);
    expect(r.rejected).toBe(3);
  });
});

describe("routing and timeframes", () => {
  const env = { oanda: true, twelvedata: true };
  it("mtfeed is first for every non-crypto category and purpose", () => {
    for (const cat of ["forex", "metals", "energy", "commodities", "indices", "stocks"] as const) {
      expect(providerOrder(cat, env)[0]).toBe("mtfeed");
      expect(providerOrder(cat, env, "quotes")[0]).toBe("mtfeed");
    }
    expect(providerOrder("crypto", env)).toEqual(["binance", "yahoo"]);
  });
  it("can be forced", () => {
    expect(providerOrder("forex", { ...env, forced: "mtfeed" })).toEqual(["mtfeed", "yahoo"]);
  });
  it("has no native 4h (aggregated from 1h)", () => {
    expect(NATIVE_TFS.mtfeed).toEqual(["1m", "5m", "15m", "30m", "1h", "1D", "1W", "1M"]);
  });
});
