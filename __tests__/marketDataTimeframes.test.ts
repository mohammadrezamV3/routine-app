import { describe, it, expect, vi } from "vitest";
import { findSymbol } from "@/lib/marketData/catalog";
import { aggregateCandles } from "@/lib/marketData/aggregate";
import { isTfSupported, nearestSupportedTf, NATIVE_TFS, planFetch, supportedTimeframes } from "@/lib/marketData/timeframes";
import { candlesVia } from "@/lib/marketData/tfFetch";
import { ttlSecondsFor } from "@/lib/marketData/server";
import { INTERVAL_GROUPS, intervalGroupsFor, legendInterval, shortTfLabel, TF_CHRONO } from "@/lib/proChart/tvFormat";
import { BASE_TIMEFRAMES, TF_SECONDS, TIMEFRAMES, type Candle } from "@/lib/marketData/types";
import type { CandleRequest, MarketProvider } from "@/lib/marketData/providers/types";

describe("timeframe catalogue", () => {
  it("lists every TradingView-style interval in chronological order with a length each", () => {
    expect([...TIMEFRAMES]).toEqual([
      "1s", "5s", "10s", "15s", "30s", "45s", "1m", "2m", "3m", "5m", "10m", "15m", "30m", "45m", "1h", "2h", "3h", "4h", "1D", "1W", "1M",
    ]);
    for (let i = 1; i < TIMEFRAMES.length; i++) expect(TF_SECONDS[TIMEFRAMES[i]]).toBeGreaterThan(TF_SECONDS[TIMEFRAMES[i - 1]]);
    expect([...BASE_TIMEFRAMES].every((t) => (TIMEFRAMES as readonly string[]).includes(t))).toBe(true);
  });
  it("menu groups cover exactly the timeframes, seconds first, and favourites ordering follows them", () => {
    expect(INTERVAL_GROUPS.map((g) => g.title)).toEqual(["SECONDS", "MINUTES", "HOURS", "DAYS"]);
    expect([...TF_CHRONO]).toEqual([...TIMEFRAMES]);
  });
  it("short and legend labels", () => {
    expect(shortTfLabel("45s")).toBe("45s");
    expect(shortTfLabel("1D")).toBe("D");
    expect(legendInterval("45s")).toBe("45S");
    expect(legendInterval("3m")).toBe("3");
    expect(legendInterval("3h")).toBe("180");
  });
  it("cache ttl: seconds like 1m", () => {
    expect(ttlSecondsFor("1s")).toBe(20);
    expect(ttlSecondsFor("45s")).toBe(20);
    expect(ttlSecondsFor("3m")).toBe(60);
  });
});

describe("planFetch", () => {
  it("native timeframes are fetched directly", () => {
    expect(planFetch("dukascopy", "10m")).toEqual({ fetchTf: "10m", factor: 1 });
    expect(planFetch("twelvedata", "45m")).toEqual({ fetchTf: "45m", factor: 1 });
    expect(planFetch("binance", "1s")).toEqual({ fetchTf: "1s", factor: 1 });
  });
  it("others aggregate from the largest native divisor", () => {
    expect(planFetch("dukascopy", "2m")).toEqual({ fetchTf: "1m", factor: 2 });
    expect(planFetch("dukascopy", "3m")).toEqual({ fetchTf: "1m", factor: 3 });
    expect(planFetch("dukascopy", "45m")).toEqual({ fetchTf: "15m", factor: 3 });
    expect(planFetch("dukascopy", "2h")).toEqual({ fetchTf: "1h", factor: 2 });
    expect(planFetch("dukascopy", "3h")).toEqual({ fetchTf: "1h", factor: 3 });
    expect(planFetch("dukascopy", "5s")).toEqual({ fetchTf: "1s", factor: 5 });
    expect(planFetch("dukascopy", "15s")).toEqual({ fetchTf: "1s", factor: 15 });
    expect(planFetch("dukascopy", "45s")).toEqual({ fetchTf: "1s", factor: 45 });
    expect(planFetch("yahoo", "10m")).toEqual({ fetchTf: "5m", factor: 2 });
    expect(planFetch("yahoo", "45m")).toEqual({ fetchTf: "15m", factor: 3 });
    expect(planFetch("binance", "10m")).toEqual({ fetchTf: "5m", factor: 2 });
    expect(planFetch("okx", "3h")).toEqual({ fetchTf: "1h", factor: 3 });
  });
  it("seconds exist only where a source has second data", () => {
    expect(planFetch("yahoo", "1s")).toBeNull();
    expect(planFetch("yahoo", "30s")).toBeNull();
    expect(planFetch("okx", "5s")).toBeNull();
    expect(planFetch("twelvedata", "15s")).toBeNull();
    expect(planFetch("dukascopy", "5s")?.fetchTf).toBe("1s");
  });
  it("every timeframe maps for a source with 1m and 1D data; native sets only contain known codes", () => {
    for (const tf of TIMEFRAMES.filter((t) => TF_SECONDS[t] >= 60)) expect(planFetch("yahoo", tf), tf).not.toBeNull();
    for (const list of Object.values(NATIVE_TFS)) for (const t of list) expect((TIMEFRAMES as readonly string[]).includes(t)).toBe(true);
  });
});

describe("supportedTimeframes", () => {
  it("forex, metals and crypto offer seconds; stocks do not", () => {
    for (const c of ["forex", "metals", "crypto", "indices", "energy", "commodities"] as const) expect(supportedTimeframes(c), c).toContain("1s");
    expect(supportedTimeframes("stocks")).not.toContain("1s");
    expect(supportedTimeframes("stocks")).not.toContain("45s");
    expect(supportedTimeframes("stocks")).toContain("45m");
    expect(supportedTimeframes("stocks")).toContain("1M");
  });
  it("helpers", () => {
    expect(isTfSupported("stocks", "5s")).toBe(false);
    expect(isTfSupported("forex", "5s")).toBe(true);
    expect(nearestSupportedTf("stocks", "5s")).toBe("1m");
    expect(nearestSupportedTf("forex", "3m")).toBe("3m");
  });
  it("interval menu hides unsupported items but keeps the active one", () => {
    const stocks = intervalGroupsFor("stocks");
    expect(stocks.map((g) => g.title)).toEqual(["MINUTES", "HOURS", "DAYS"]);
    expect(intervalGroupsFor("stocks", "5s")[0].items.map((i) => i.tf)).toEqual(["5s"]);
    expect(intervalGroupsFor("forex")[0].title).toBe("SECONDS");
    expect(intervalGroupsFor(undefined)).toBe(INTERVAL_GROUPS);
  });
});

const mk = (time: number, o: number, h: number, l: number, c: number): Candle => ({ time, open: o, high: h, low: l, close: c, volume: 1 });

describe("candlesVia aggregation", () => {
  const symbol = findSymbol("EURUSD")!;
  function fake(id: MarketProvider["id"], fine: Candle[], hasMore: boolean) {
    const seen: CandleRequest[] = [];
    const p = {
      id, name: id, supports: () => true, describe: () => ({ source: id }),
      async candles(req: CandleRequest) { seen.push(req); return { candles: fine, hasMore }; },
    } as MarketProvider;
    return { p, seen };
  }
  it("passes native timeframes straight through", async () => {
    const { p, seen } = fake("dukascopy", [mk(0, 1, 1, 1, 1)], false);
    await candlesVia(p, { symbol, tf: "5m", limit: 10 });
    expect(seen[0].tf).toBe("5m");
    expect(seen[0].limit).toBe(10);
  });
  it("3m comes from 1m: right OHLC, volume sum, bucket alignment", async () => {
    const t0 = 1796904600 - (1796904600 % 180);
    const fine = [mk(t0, 1, 2, 0.5, 1.5), mk(t0 + 60, 1.5, 3, 1, 2), mk(t0 + 120, 2, 2.5, 0.9, 1.1), mk(t0 + 180, 1.1, 1.2, 1.0, 1.15)];
    const { p, seen } = fake("dukascopy", fine, false);
    const r = await candlesVia(p, { symbol, tf: "3m", limit: 10 });
    expect(seen[0].tf).toBe("1m");
    expect(seen[0].limit).toBe(10 * 3 + 3);
    expect(r.candles).toEqual([
      { time: t0, open: 1, high: 3, low: 0.5, close: 1.1, volume: 3 },
      { time: t0 + 180, open: 1.1, high: 1.2, low: 1.0, close: 1.15, volume: 1 },
    ]);
  });
  it("drops the leading partial bucket when the window was truncated, keeps it at the start of history", async () => {
    const t0 = 1800 * 1000;
    const fine = [mk(t0 + 60, 1, 1, 1, 1), mk(t0 + 120, 1, 1, 1, 1), mk(t0 + 180, 2, 2, 2, 2), mk(t0 + 240, 2, 2, 2, 2), mk(t0 + 300, 2, 2, 2, 2)];
    const a = await candlesVia(fake("dukascopy", fine, true).p, { symbol, tf: "3m", limit: 10 });
    expect(a.candles.map((c) => c.time)).toEqual([t0 + 180]);
    expect(a.hasMore).toBe(true);
    const b = await candlesVia(fake("dukascopy", fine, false).p, { symbol, tf: "3m", limit: 10 });
    expect(b.candles.map((c) => c.time)).toEqual([t0, t0 + 180]);
    expect(b.hasMore).toBe(false);
  });
  it("trims to the requested limit and flags more history", async () => {
    const fine = Array.from({ length: 12 }, (_, i) => mk(7200 + i * 3600, 1, 1, 1, 1));
    const r = await candlesVia(fake("yahoo", fine, false).p, { symbol, tf: "3h", limit: 2 });
    expect(r.candles.length).toBe(2);
    expect(r.hasMore).toBe(true);
    expect(r.candles.every((c) => c.time % 10800 === 0)).toBe(true);
  });
  it("caps the fine request (45s from 1s) and refuses unsupported timeframes with a non-blacklisting status", async () => {
    const { p, seen } = fake("dukascopy", [], false);
    await candlesVia(p, { symbol, tf: "45s", limit: 500 });
    expect(seen[0].limit).toBe(5000);
    const y = fake("yahoo", [], false).p;
    await expect(candlesVia(y, { symbol, tf: "5s", limit: 5 })).rejects.toMatchObject({ status: 422 });
  });
  it("aggregation helper matches manual 45m bucket grid (UTC epoch aligned)", () => {
    const out = aggregateCandles([mk(2700, 1, 1, 1, 1), mk(3600, 1, 2, 1, 2)], 2700);
    expect(out.map((c) => c.time)).toEqual([2700]);
  });
});

describe("saved favourites ignore unknown timeframe codes", () => {
  it("loadFavTfs keeps only known codes, in chronological order", async () => {
    const { loadFavTfs } = await import("@/components/ProChartToolbar");
    const store = new Map<string, string>([["arion:proFavTf", JSON.stringify(["1D", "7m", "5s", "99h", 5, null, "1m"])]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: () => {}, removeItem: () => {} });
    try {
      expect(loadFavTfs()).toEqual(["5s", "1m", "1D"]);
      store.set("arion:proFavTf", "not json");
      expect(loadFavTfs()).toContain("1h");
    } finally { vi.unstubAllGlobals(); }
  });
});
