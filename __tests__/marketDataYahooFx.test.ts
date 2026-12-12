import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { findSymbol } from "@/lib/marketData/catalog";
import { yahooFxFuture } from "@/lib/marketData/symbolMap";
import { disabledProviders, providerOrder } from "@/lib/marketData/routing";
import { YAHOO_FX_SOURCE, appendSpotTail, futuresClearlyBetter, applyShifts, carryShifts, invertCandles, yahooFxProvider } from "@/lib/marketData/providers/yahooFx";
import { NATIVE_TFS, planFetch, supportedTimeframes } from "@/lib/marketData/timeframes";
import { chainFor, getCandles, __resetMarketCaches } from "@/lib/marketData/server";
import { isStairStep } from "@/lib/marketData/quality";

const sym = (c: string) => findSymbol(c)!;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const minute = () => Math.floor(Date.now() / 60_000) * 60;

describe("yahoo fx futures: mapping", () => {
  it("maps the majors and USDMXN; inverted only for USDxxx", () => {
    expect(yahooFxFuture(sym("EURUSD"))).toEqual({ future: "6E=F", invert: false });
    expect(yahooFxFuture(sym("GBPUSD"))).toEqual({ future: "6B=F", invert: false });
    expect(yahooFxFuture(sym("AUDUSD"))).toEqual({ future: "6A=F", invert: false });
    expect(yahooFxFuture(sym("NZDUSD"))).toEqual({ future: "6N=F", invert: false });
    expect(yahooFxFuture(sym("USDJPY"))).toEqual({ future: "6J=F", invert: true });
    expect(yahooFxFuture(sym("USDCAD"))).toEqual({ future: "6C=F", invert: true });
    expect(yahooFxFuture(sym("USDCHF"))).toEqual({ future: "6S=F", invert: true });
    expect(yahooFxFuture(sym("USDMXN"))).toEqual({ future: "6M=F", invert: true });
  });
  it("no mapping for crosses, metals, crypto", () => {
    for (const c of ["EURGBP", "EURJPY", "GBPJPY", "XAUUSD", "BTCUSD", "US500"]) expect(yahooFxFuture(sym(c)), c).toBeNull();
    expect(yahooFxProvider.supports(sym("EURUSD"))).toBe(true);
    expect(yahooFxProvider.supports(sym("EURGBP"))).toBe(false);
  });
  it("describes honestly as a CME futures proxy", () => {
    expect(yahooFxProvider.describe(sym("EURUSD"))).toMatchObject({ source: YAHOO_FX_SOURCE, sourceSymbol: "Yahoo · CME futures 6E=F", isProxy: true, note: "Futures data adjusted to spot" });
    expect(yahooFxProvider.describe(sym("USDJPY")).sourceSymbol).toContain("(inverted)");
    expect(yahooFxProvider.spotBasis).toBeUndefined(); // adjusts itself, the server basis machinery must not touch it
    expect(yahooFxProvider.windowed).toBe(true);
  });
});

describe("yahoo fx futures: OHLC inversion", () => {
  it("open'=1/open, close'=1/close, high'=1/low, low'=1/high, volume kept", () => {
    const [c] = invertCandles([{ time: 1, open: 0.006, high: 0.0065, low: 0.0055, close: 0.0062, volume: 7 }]);
    expect(c.open).toBeCloseTo(1 / 0.006, 9);
    expect(c.close).toBeCloseTo(1 / 0.0062, 9);
    expect(c.high).toBeCloseTo(1 / 0.0055, 9);
    expect(c.low).toBeCloseTo(1 / 0.0065, 9);
    expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close));
    expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close));
    expect(c.volume).toBe(7);
  });
  it("drops non-positive bars and omits volume when absent", () => {
    const out = invertCandles([{ time: 1, open: 0, high: 1, low: 0, close: 1 }, { time: 2, open: 2, high: 2, low: 1, close: 1 }]);
    expect(out.length).toBe(1);
    expect(out[0]).toEqual({ time: 2, open: 0.5, high: 1, low: 0.5, close: 1 });
  });
});

describe("yahoo fx futures: roll and carry alignment (carryShifts)", () => {
  // spot walks slowly with tick noise; the futures contract rolls (+44 pips of forward points) at bar 60
  const N = 120;
  const spot = Array.from({ length: N }, (_, i) => { const c = 1.08 + i * 0.00001 + (i % 2 ? 0.00008 : -0.00008); return { time: 1000 + i * 60, open: c, high: c + 0.0001, low: c - 0.0001, close: c }; });
  const fut = spot.map((c, i) => { const f = i < 60 ? 0.0001 : 0.0045; return { ...c, open: c.open + f, high: c.high + f, low: c.low + f, close: c.close + f }; });
  it("removes the roll step: the aligned series sits on the spot level on both sides of the roll", () => {
    const sh = carryShifts(fut, spot)!;
    expect(sh).not.toBeNull();
    expect(sh[N - 1]).toBeCloseTo(-0.0045, 4); // new contract is 45 pips rich
    expect(sh[10]).toBeCloseTo(-0.0001, 4); // old contract only 1 pip rich
    const adj = applyShifts(fut, sh);
    for (const i of [10, 40, 59, 61, 100]) expect(Math.abs(adj[i].close - spot[i].close)).toBeLessThan(0.00003);
    expect(Math.abs(adj[59].close - adj[61].close)).toBeLessThan(0.0002); // no 44 pip step any more
    // bar shape (high/low around close) is preserved
    expect(adj[10].high - adj[10].low).toBeCloseTo(fut[10].high - fut[10].low, 9);
  });
  it("returns null with too few common bars, empty input or absurd differences", () => {
    expect(carryShifts([], spot)).toBeNull();
    expect(carryShifts(fut.slice(0, 5), spot.slice(0, 5))).toBeNull();
    expect(carryShifts(fut, spot.map((c) => ({ ...c, time: c.time + 7 })))).toBeNull(); // no common times
    expect(carryShifts(fut.map((c) => ({ ...c, close: c.close + 0.2 })), spot)).toBeNull(); // 18% off: wrong contract
  });
  it("bars without a spot twin take the previous known shift", () => {
    const sparse = spot.filter((_, i) => i % 2 === 0);
    const sh = carryShifts(fut, sparse)!;
    expect(sh.length).toBe(N);
    expect(sh[11]).toBeCloseTo(sh[10], 9);
  });
});

describe("yahoo fx futures: routing, timeframes, basis rules", () => {
  const env = { oanda: true, twelvedata: true };
  it("forex candles: ... Kraken -> yahoofx -> Yahoo; quotes and other categories unchanged", () => {
    expect(providerOrder("forex", env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "kraken", "yahoofx", "yahoo"]);
    expect(providerOrder("forex", { oanda: false, twelvedata: false })).toEqual(["mtfeed", "dukascopy", "kraken", "yahoofx", "yahoo"]);
    expect(providerOrder("forex", env, "quotes")).not.toContain("yahoofx");
    expect(providerOrder("metals", env)).not.toContain("yahoofx");
    expect(providerOrder("crypto", env)).not.toContain("yahoofx");
    expect(providerOrder("forex", { ...env, forced: "yahoofx" })).toEqual(["yahoofx", "yahoo"]);
  });
  it("chainFor: only mapped pairs get yahoofx", () => {
    const e = {} as unknown as NodeJS.ProcessEnv;
    expect(chainFor(sym("EURUSD"), e).map((p) => p.id)).toEqual(["dukascopy", "kraken", "yahoofx", "yahoo"]);
    expect(chainFor(sym("USDJPY"), e).map((p) => p.id)).toEqual(["dukascopy", "yahoofx", "yahoo"]);
    expect(chainFor(sym("EURGBP"), e).map((p) => p.id)).toEqual(["dukascopy", "yahoo"]);
  });
  it("MARKET_DATA_DISABLE removes sources from every chain but never Yahoo", () => {
    const e = { MARKET_DATA_DISABLE: "Dukascopy, kraken,swissquote,yahoo" } as unknown as NodeJS.ProcessEnv;
    expect([...disabledProviders(e)].sort()).toEqual(["dukascopy", "kraken", "swissquote"]);
    expect(chainFor(sym("EURUSD"), e).map((p) => p.id)).toEqual(["yahoofx", "yahoo"]);
    expect(chainFor(sym("EURUSD"), e, "quotes").map((p) => p.id)).toEqual(["yahoo"]);
    expect(disabledProviders({}).size).toBe(0);
  });
  it("sub-daily only: 1m..1h native, the rest aggregated, 1D/1W/1M left to spot Yahoo", () => {
    expect(NATIVE_TFS.yahoofx).toEqual(["1m", "5m", "15m", "30m", "1h"]);
    expect(planFetch("yahoofx", "2m")).toEqual({ fetchTf: "1m", factor: 2 });
    expect(planFetch("yahoofx", "4h")).toEqual({ fetchTf: "1h", factor: 4 });
    expect(planFetch("yahoofx", "1D")).toBeNull();
    expect(planFetch("yahoofx", "1W")).toBeNull();
    expect(planFetch("yahoofx", "1M")).toBeNull();
    expect(planFetch("yahoofx", "30s")).toBeNull();
    expect(supportedTimeframes("forex")).toContain("1D");
  });
});

describe("yahoo fx futures: spot tail append", () => {
  it("appends only real spot bars after the last futures bar", () => {
    const fut = [{ time: 60, open: 1, high: 1.1, low: 0.9, close: 1 }, { time: 120, open: 1, high: 1.1, low: 0.9, close: 1.05 }];
    const spot = [60, 120, 180, 240].map((t) => ({ time: t, open: 1, high: 1, low: 1, close: 1, volume: 3 }));
    const out = appendSpotTail(fut, spot);
    expect(out.map((c) => c.time)).toEqual([60, 120, 180, 240]);
    expect(out[2]).toEqual({ time: 180, open: 1, high: 1, low: 1, close: 1 });
    expect(appendSpotTail(fut, spot.slice(0, 2))).toBe(fut);
  });
});

describe("yahoo fx futures through the server chain (mocked fetch)", () => {
  const saved = { ...process.env };
  const calls: string[] = [];
  let handler: (url: string) => Response;
  /** Yahoo chart payload: n 1m bars ending at `from`; close(i) from the function, high/low = +-0.01% unless flat */
  const chart = (n: number, from: number, close: (i: number) => number, flat = false) => ({
    chart: { result: [{
      meta: { regularMarketPrice: close(n - 1), regularMarketTime: from },
      timestamp: Array.from({ length: n }, (_, i) => from - (n - 1 - i) * 60),
      indicators: { quote: [{
        open: Array.from({ length: n }, (_, i) => close(i)),
        high: Array.from({ length: n }, (_, i) => close(i) * (flat ? 1 : 1.0001)),
        low: Array.from({ length: n }, (_, i) => close(i) * (flat ? 1 : 0.9999)),
        close: Array.from({ length: n }, (_, i) => close(i)),
        volume: Array(n).fill(5),
      }] },
    }] },
  });
  const isSpot = (url: string, code: string) => url.includes(`/${code}%3DX`);
  const DELAY = 10; // CME data at Yahoo is about 10 minutes late
  const EMPTY = { chart: { result: [{ meta: {}, timestamp: [], indicators: { quote: [{}] } }] } };

  beforeEach(() => {
    calls.length = 0;
    __resetMarketCaches();
    delete process.env.OANDA_API_TOKEN;
    delete process.env.TWELVEDATA_API_KEY;
    delete process.env.MARKET_DATA_PROVIDER;
    process.env.MARKET_DATA_DISABLE = "dukascopy,kraken,swissquote"; // production-like: only Yahoo reachable
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => { const url = String(input); calls.push(url); return handler(url); }));
  });
  afterEach(() => { vi.unstubAllGlobals(); process.env = { ...saved }; __resetMarketCaches(); });

  it("EURUSD 1m: futures bars are lifted to the Yahoo spot level, then real spot bars fill the 10 minute delay", async () => {
    const m = minute();
    const spot = (i: number) => 1.0784 + Math.floor(i / 3) * 0.00002; // repeated closes stay flat after parsing
    // futures = spot + 0.0038 forward points, 10 minutes late (index shifted)
    handler = (url) => url.includes("/6E%3DF") ? json(chart(100 - DELAY, m - DELAY * 60, (i) => spot(i) + 0.0038)) : isSpot(url, "EURUSD") ? json(chart(100, m, spot, true)) : json({}, 500);
    const r = await getCandles("EURUSD", "1m");
    expect(r).toMatchObject({ source: YAHOO_FX_SOURCE, isProxy: true, adjusted: "spot-basis", note: "Futures data adjusted to spot", sourceSymbol: "Yahoo · CME futures 6E=F" });
    expect(r.basis).toBeUndefined();
    const at = (t: number) => r.candles.find((c) => c.time === t)!;
    const t1 = m - DELAY * 60 - 60 * 20; // a futures bar well inside the page
    expect(at(t1).close).toBeCloseTo(spot(100 - 1 - DELAY - 20), 5);
    expect(at(t1).high).toBeGreaterThan(at(t1).low); // real range kept
    expect(r.candles[r.candles.length - 1].time).toBe(m); // live edge reaches now through spot bars
    expect(r.candles.length).toBe(100);
  });

  it("USDJPY 1m: 6J=F is inverted into pair terms before it is aligned to spot", async () => {
    const m = minute();
    handler = (url) => url.includes("/6J%3DF") ? json(chart(90, m - 600, () => 0.006244)) : isSpot(url, "USDJPY") ? json(chart(100, m, (i) => 161.4 + Math.floor(i / 3) * 0.002, true)) : json({}, 500);
    const r = await getCandles("USDJPY", "1m");
    expect(r.source).toBe(YAHOO_FX_SOURCE);
    const c = r.candles[20];
    expect(c.close).toBeGreaterThan(161.3);
    expect(c.close).toBeLessThan(161.5); // 1/0.006244 = 160.15 would be 1.25 off without the alignment
    expect(c.high).toBeGreaterThan(c.low);
  });

  it("tail: only the last bars, aligned the same way", async () => {
    const m = minute();
    handler = (url) => url.includes("/6E%3DF") ? json(chart(100, m - 600, () => 1.0822)) : isSpot(url, "EURUSD") ? json(chart(110, m, () => 1.0784, true)) : json({}, 500);
    const r = await getCandles("EURUSD", "1m", undefined, { tail: true });
    expect(r.source).toBe(YAHOO_FX_SOURCE);
    expect(r.candles.length).toBe(3);
    for (const c of r.candles) expect(c.close).toBeCloseTo(1.0784, 4);
  });

  it("without a spot reference the unadjusted futures are never served", async () => {
    const m = minute();
    handler = (url) => url.includes("/6E%3DF") ? json(chart(100, m - 600, () => 1.0822)) : json({}, 500);
    const r = await getCandles("EURUSD", "1m").catch(() => null);
    expect(r?.source).not.toBe(YAHOO_FX_SOURCE);
  });

  it("a mostly flat futures page (stair-step) falls through to plain Yahoo spot", async () => {
    const m = minute();
    handler = (url) => url.includes("/6E%3DF") ? json(chart(60, m - 600, () => 1.0822, true)) : isSpot(url, "EURUSD") ? json(chart(60, m, () => 1.0784, true)) : json({}, 500);
    const r = await getCandles("EURUSD", "1m");
    expect(r.source).toBe("Yahoo Finance");
  });

  it("an older page outside the futures window (empty) falls to Yahoo spot instead of failing", async () => {
    const m = minute();
    const to = m - 40 * 86400;
    handler = (url) => url.includes("/6E%3DF") ? json(EMPTY) : json(chart(100, to, () => 1.07));
    const r = await getCandles("EURUSD", "5m", to);
    expect(r.source).toBe("Yahoo Finance");
    expect(r.candles.length).toBeGreaterThan(0);
  });

  it("1D never uses the futures source", async () => {
    const m = minute();
    handler = () => json(chart(5, m, () => 1.0784));
    const r = await getCandles("EURUSD", "1D");
    expect(r.source).toBe("Yahoo Finance");
    expect(calls.some((c) => c.includes("6E%3DF"))).toBe(false);
  });

  it("choice: spot with real ranges (not flatter than futures) is returned as plain Yahoo, honestly labelled", async () => {
    const m = minute();
    handler = (url) => url.includes("/6E%3DF") ? json(chart(100, m - 600, () => 1.0822)) : isSpot(url, "EURUSD") ? json(chart(100, m, () => 1.0784)) : json({}, 500);
    const r = await getCandles("EURUSD", "1m");
    expect(r.source).toBe("Yahoo Finance");
    expect(r.adjusted).toBeUndefined();
    expect(r.note).not.toMatch(/Futures data adjusted/);
    expect(r.candles[r.candles.length - 1].close).toBeCloseTo(1.0784, 4); // spot level, no futures shift
  });
});

describe("yahoo fx futures: series choice (futuresClearlyBetter)", () => {
  const mk = (flatEvery: number, n = 60) => Array.from({ length: n }, (_, i) => ({ time: i * 60, open: 1, high: i % flatEvery === 0 ? 1 : 1.0002, low: 1, close: 1 }));
  it("futures win only when at least 5 points flatter on the common range", () => {
    expect(futuresClearlyBetter(mk(1000), mk(2))).toBe(true); // ~2% vs 50% flat
    expect(futuresClearlyBetter(mk(2), mk(2))).toBe(false); // equal
    expect(futuresClearlyBetter(mk(2), mk(1000))).toBe(false); // futures flatter = worse
    // 11.4 vs 8.2 (GBPUSD 1m measurement) -> spot
    const flatShare = (pct: number) => Array.from({ length: 100 }, (_, i) => ({ time: i * 60, open: 1, high: i < pct ? 1 : 1.0002, low: 1, close: 1 }));
    expect(futuresClearlyBetter(flatShare(11), flatShare(8))).toBe(false);
    expect(futuresClearlyBetter(flatShare(3), flatShare(38))).toBe(true);
    expect(futuresClearlyBetter(flatShare(3), flatShare(8))).toBe(false); // only 5 points better is not "clearly": needs strictly more than 5
  });
  it("too few common bars defaults to futures", () => {
    expect(futuresClearlyBetter(mk(2, 10), mk(2, 10))).toBe(true);
  });
});
