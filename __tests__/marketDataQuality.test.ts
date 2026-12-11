import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flatFraction, fullyFlatFraction, isStairStep, rangeFraction } from "@/lib/marketData/quality";
import { failureSummaryFor } from "@/lib/marketData/healthSummary";
import { clearFailures, recentFailures, recordFailure } from "@/lib/marketData/failureLog";
import { __resetMarketCaches, getCandles } from "@/lib/marketData/server";
import type { Candle } from "@/lib/marketData/types";

const bars = (n: number, flat: number, t0 = 1_700_000_000): Candle[] =>
  Array.from({ length: n }, (_, i) => {
    const p = 1.08 + i * 0.00001;
    return i < flat ? { time: t0 + i * 60, open: p, high: p, low: p, close: p } : { time: t0 + i * 60, open: p, high: p + 0.0002, low: p - 0.0002, close: p + 0.0001 };
  });

describe("candle quality", () => {
  it("computes fractions", () => {
    const c = bars(10, 7);
    expect(flatFraction(c)).toBeCloseTo(0.7);
    expect(rangeFraction(c)).toBeCloseTo(0.3);
    expect(fullyFlatFraction(c)).toBeCloseTo(0.7);
    expect(flatFraction([])).toBe(0);
  });
  it("flags stair-step only for forex/metals below 1h with enough bars", () => {
    expect(isStairStep(bars(60, 50), "forex", "1m")).toBe(true);
    expect(isStairStep(bars(60, 50), "metals", "15m")).toBe(true);
    expect(isStairStep(bars(60, 20), "forex", "1m")).toBe(false);
    expect(isStairStep(bars(60, 50), "forex", "1h")).toBe(false);
    expect(isStairStep(bars(60, 50), "crypto", "1m")).toBe(false);
    expect(isStairStep(bars(3, 3), "forex", "1m")).toBe(false); // live tail is never judged
  });
});

describe("failure ring", () => {
  it("keeps the newest 50, newest first", () => {
    clearFailures();
    for (let i = 0; i < 60; i++) recordFailure({ provider: "x", symbol: "S", tf: "1m", status: 429, reason: `r${i}` });
    const r = recentFailures();
    expect(r).toHaveLength(50);
    expect(r[0].reason).toBe("r59");
  });
});

describe("health summary", () => {
  it("explains a blocked Dukascopy and Swissquote", () => {
    const s = failureSummaryFor(
      [{ provider: "dukascopy", ok: false, quality: null }, { provider: "swissquote", ok: false, quality: null }],
      [{ symbol: "EURUSD", tf: "1m", ok: true, source: "Kraken", quality: { stairStep: false } }],
    );
    expect(s).toEqual(["dukascopy_down:Kraken", "swissquote_down"]);
    expect(failureSummaryFor([{ provider: "dukascopy", ok: true, quality: null }], [{ symbol: "EURUSD", tf: "1m", ok: true, source: "Dukascopy", quality: { stairStep: false } }])).toEqual(["all_ok"]);
    expect(failureSummaryFor([], [{ symbol: "EURUSD", tf: "1m", ok: true, source: "Yahoo Finance", quality: { stairStep: true } }])).toContain("chain_stair");
  });
});

describe("chain skips stair-step sources", () => {
  const saved = { ...process.env };
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
  const minute = () => Math.floor(Date.now() / 60_000) * 60;
  const n = 60;
  const krakenRows = (flat: boolean) => Array.from({ length: n }, (_, i) => {
    const t = minute() - (n - 1 - i) * 60;
    const c = 1.086 + (i % 3) * 0.00002;
    return flat ? [t, c.toFixed(5), c.toFixed(5), c.toFixed(5), c.toFixed(5), "1", "1", 1] : [t, c.toFixed(5), (c + 0.00003).toFixed(5), (c - 0.00003).toFixed(5), (c + 0.00001).toFixed(5), "1", "1", 9];
  });
  const yahoo = (flat: boolean) => ({ chart: { result: [{ meta: {}, timestamp: Array.from({ length: n }, (_, i) => minute() - (n - 1 - i) * 60), indicators: { quote: [{
    open: Array(n).fill(1.09), high: Array(n).fill(flat ? 1.09 : 1.0902), low: Array(n).fill(flat ? 1.09 : 1.0898), close: Array(n).fill(1.09), volume: Array(n).fill(1) }] } }] } });
  let kFlat = true;
  let yFlat = false;

  beforeEach(() => {
    __resetMarketCaches();
    clearFailures();
    delete process.env.OANDA_API_TOKEN;
    delete process.env.TWELVEDATA_API_KEY;
    process.env.MARKET_DATA_PROVIDER = "kraken";
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("kraken")) return json({ error: [], result: { ZEURZUSD: krakenRows(kFlat), last: 1 } });
      if (url.includes("swissquote")) return json([], 500);
      return json(yahoo(yFlat));
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); process.env = { ...saved }; __resetMarketCaches(); });

  it("a mostly flat first source is logged and the next provider is used", async () => {
    kFlat = true; yFlat = false;
    const r = await getCandles("EURUSD", "1m");
    expect(r.source).toBe("Yahoo Finance");
    expect(recentFailures().some((f) => f.provider === "kraken" && /flat bars/.test(f.reason))).toBe(true);
  });

  it("stair-step data is still shown as a last resort", async () => {
    kFlat = true; yFlat = true;
    const r = await getCandles("EURUSD", "1m");
    expect(r.candles.length).toBeGreaterThan(0);
    expect(r.source).toBe("Yahoo Finance");
  });

  it("healthy first source is kept", async () => {
    kFlat = false; yFlat = false;
    const r = await getCandles("EURUSD", "1m");
    expect(r.source).toBe("Kraken");
    expect(recentFailures().length).toBe(0);
  });
});
