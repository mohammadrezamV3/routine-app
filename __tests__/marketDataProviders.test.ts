import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { findSymbol, MARKET_SYMBOLS } from "@/lib/marketData/catalog";
import { binanceSymbol, oandaInstrument, swissquotePair } from "@/lib/marketData/symbolMap";
import { providerOrder } from "@/lib/marketData/routing";
import {
  oandaCandlesUrl, oandaHost, oandaPriceMode, parseOandaCandles, parseOandaPricing, parseOandaTime, quoteFromOandaDaily, snapOandaTime,
} from "@/lib/marketData/providers/oanda";
import { binanceBase, binanceKlinesUrl, parseBinanceKlines, parseBinanceTickers } from "@/lib/marketData/providers/binance";
import { describeYahoo, quotesFromSpark } from "@/lib/marketData/providers/yahoo";
import { parseSwissquote, makeSwissquoteProvider, swissquoteUrl } from "@/lib/marketData/providers/swissquote";
import { applySpotToLastCandle } from "@/lib/marketData/aggregate";
import { cachedBasis, medianOf, rawBasis, roundBasis, shiftCandles, smoothBasis, spotFresh, updateBasis } from "@/lib/marketData/spotBasis";
import { TokenBucket, UpstreamBusyError, UpstreamGate } from "@/lib/marketData/upstream";
import { DownTracker, providerHealth } from "@/lib/marketData/health";
import { etagMatches, liveEtag } from "@/lib/marketData/liveEtag";
import { parseChartParam, parseQuoteParam } from "@/lib/marketData/live";
import { __resetMarketCaches, chainFor, getCandles, getQuotes, historyCacheControl, historyTtlSeconds } from "@/lib/marketData/server";
import type { CandlesResponse, MarketQuote } from "@/lib/marketData/types";

const sym = (c: string) => findSymbol(c)!;

// ── OANDA: فیکسچر ضبط‌شده‌ی ساختار پاسخ v20 (bid، کندل ناقص آخر، زمان نانوثانیه‌ای) ──────────
const OANDA_M5 = {
  instrument: "XAU_USD", granularity: "M5",
  candles: [
    { complete: true, volume: 412, time: "2026-12-07T14:00:00.000000000Z", bid: { o: "3764.250", h: "3765.100", l: "3763.800", c: "3764.900" } },
    { complete: true, volume: 388, time: "2026-12-07T14:05:00.000000000Z", bid: { o: "3764.900", h: "3766.400", l: "3764.700", c: "3766.100" } },
    { complete: false, volume: 57, time: "2026-12-07T14:10:00.000000000Z", bid: { o: "3766.100", h: "3766.300", l: "3764.600", c: "3764.700" } },
  ],
};
const OANDA_DAILY = (open1: string, open2: string) => ({
  instrument: "EUR_USD", granularity: "D",
  candles: [
    { complete: true, volume: 100, time: open1, bid: { o: "1.0800", h: "1.0900", l: "1.0780", c: "1.0871" } },
    { complete: false, volume: 40, time: open2, bid: { o: "1.0871", h: "1.0880", l: "1.0850", c: "1.0866" } },
  ],
});

describe("oanda parsing", () => {
  it("parses nanosecond RFC3339 and unix times", () => {
    expect(parseOandaTime("2026-12-07T14:05:00.000000000Z")).toBe(Date.UTC(2026, 11, 7, 14, 5) / 1000);
    expect(parseOandaTime("1796652300.000000000")).toBe(1796652300);
    expect(parseOandaTime(1796652300)).toBe(1796652300);
    expect(parseOandaTime("junk")).toBeNaN();
  });
  it("uses bid prices, keeps the in-progress candle as the live bar, includes tick volume", () => {
    const c = parseOandaCandles(OANDA_M5, "5m");
    expect(c.length).toBe(3);
    expect(c[0]).toMatchObject({ open: 3764.25, high: 3765.1, low: 3763.8, close: 3764.9, volume: 412 });
    expect(c[2].close).toBe(3764.7); // complete:false هم میاد
    expect(c[1].time - c[0].time).toBe(300);
    // mid/ask فقط وقتی خواسته بشه و فیلدش باشه
    expect(parseOandaCandles(OANDA_M5, "5m", "M")).toEqual([]);
  });
  it("drops junk rows and dedups", () => {
    const c = parseOandaCandles({ candles: [{ time: "x", bid: { o: "1", h: "1", l: "1", c: "1" } }, { time: "2026-12-07T14:00:00Z", bid: { o: "0", h: "1", l: "1", c: "1" } }, { time: "2026-12-07T14:00:00Z", bid: { o: "1", h: "2", l: "1", c: "2" } }, { time: "2026-12-07T14:00:00Z", bid: { o: "1", h: "3", l: "1", c: "3" } }] }, "1m");
    expect(c.length).toBe(1);
    expect(c[0].close).toBe(3);
    expect(parseOandaCandles(null, "1m")).toEqual([]);
  });
  it("snaps D/W/M bars (17:00 New York open) to the UTC midnight of the trading date, in winter and summer", () => {
    // زمستان: باز شدن 22:00 UTC روز قبل → تاریخ معاملاتی روز بعد
    const winter = parseOandaCandles(OANDA_DAILY("2026-12-07T22:00:00.000000000Z", "2026-12-08T22:00:00.000000000Z"), "1D");
    expect(winter.map((c) => new Date(c.time * 1000).toISOString().slice(0, 10))).toEqual(["2026-12-08", "2026-12-09"]);
    // تابستان (DST): 21:00 UTC
    const summer = parseOandaCandles(OANDA_DAILY("2026-07-06T21:00:00.000000000Z", "2026-07-07T21:00:00.000000000Z"), "1D");
    expect(summer.map((c) => new Date(c.time * 1000).toISOString().slice(0, 10))).toEqual(["2026-07-07", "2026-07-08"]);
    expect(winter.every((c) => c.time % 86400 === 0)).toBe(true);
    // هفتگی: شروع جمعه 22:00 یا یکشنبه 22:00 → همان دوشنبه
    const fri = Date.UTC(2026, 11, 4, 22) / 1000, sun = Date.UTC(2026, 11, 6, 22) / 1000;
    const monday = Date.UTC(2026, 11, 7) / 1000;
    expect(snapOandaTime("1W", fri)).toBe(monday);
    expect(snapOandaTime("1W", sun)).toBe(monday);
    // ماهانه: روز اول ماه
    expect(snapOandaTime("1M", Date.UTC(2026, 10, 30, 22) / 1000)).toBe(Date.UTC(2026, 11, 1) / 1000);
    expect(snapOandaTime("1M", Date.UTC(2026, 11, 1, 22) / 1000)).toBe(Date.UTC(2026, 11, 1) / 1000);
    // درون‌روزی دست نمی‌خوره
    expect(snapOandaTime("4h", 1796652300)).toBe(1796652300);
  });
  it("builds candle URLs with alignment, price and end-time pagination", () => {
    const u = new URL(oandaCandlesUrl(oandaHost(undefined), "XAU_USD", "5m", { count: 500, price: "B" }));
    expect(u.origin).toBe("https://api-fxpractice.oanda.com");
    expect(u.pathname).toBe("/v3/instruments/XAU_USD/candles");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ granularity: "M5", price: "B", count: "500", alignmentTimezone: "America/New_York", dailyAlignment: "17" });
    expect(u.searchParams.has("to")).toBe(false);
    const p = new URL(oandaCandlesUrl(oandaHost("live"), "EUR_USD", "1D", { count: 9999, to: 1796652300, price: "B" }));
    expect(p.origin).toBe("https://api-fxtrade.oanda.com");
    expect(p.searchParams.get("count")).toBe("5000");
    expect(p.searchParams.get("granularity")).toBe("D");
    expect(Date.parse(p.searchParams.get("to")!) / 1000).toBe(1796652301);
    expect(oandaPriceMode("m")).toBe("M");
    expect(oandaPriceMode(undefined)).toBe("B");
  });
  it("quotes from two daily candles and from the pricing endpoint", () => {
    const d = parseOandaCandles(OANDA_DAILY("2026-12-07T22:00:00Z", "2026-12-08T22:00:00Z"), "1D");
    const q = quoteFromOandaDaily("EURUSD", d, 5)!;
    expect(q.price).toBe(1.0866);
    expect(q.change).toBeCloseTo(-0.0005, 5);
    expect(q.changePct).toBeCloseTo((-0.0005 / 1.0871) * 100, 4);
    expect(quoteFromOandaDaily("EURUSD", [], 5)).toBeNull();
    const prices = parseOandaPricing({ prices: [{ instrument: "EUR_USD", bids: [{ price: "1.08660" }], asks: [{ price: "1.08670" }] }, { instrument: "BAD", bids: [] }] });
    expect(prices.get("EUR_USD")).toBe(1.0866);
    expect(prices.has("BAD")).toBe(false);
  });
});

describe("symbol mapping", () => {
  it("maps catalog codes to OANDA instruments without changing our codes", () => {
    const m: Record<string, string> = { XAUUSD: "XAU_USD", XAGUSD: "XAG_USD", EURUSD: "EUR_USD", USDJPY: "USD_JPY", US30: "US30_USD", NAS100: "NAS100_USD", US500: "SPX500_USD", GER40: "DE30_EUR", UK100: "UK100_GBP", USOIL: "WTICO_USD", UKOIL: "BCO_USD", NGAS: "NATGAS_USD" };
    for (const [code, inst] of Object.entries(m)) expect(oandaInstrument(sym(code)), code).toBe(inst);
    for (const code of ["DXY", "KOSPI", "AAPL", "BTCUSD", "USDBRL", "USDVND", "HEATOIL"]) expect(oandaInstrument(sym(code)), code).toBeNull();
  });
  it("every mapped instrument is well-formed and unique", () => {
    const seen = new Set<string>();
    for (const s of MARKET_SYMBOLS) {
      const i = oandaInstrument(s);
      if (!i) continue;
      expect(i).toMatch(/^[A-Z0-9]+_[A-Z]{3}$/);
      expect(seen.has(i), i).toBe(false);
      seen.add(i);
    }
    expect(seen.size).toBeGreaterThan(60);
  });
  it("maps crypto to Binance USDT pairs and leaves delisted ones to Yahoo", () => {
    expect(binanceSymbol(sym("BTCUSD"))).toBe("BTCUSDT");
    expect(binanceSymbol(sym("SHIBUSD"))).toBe("SHIBUSDT");
    for (const c of ["TONUSD", "XMRUSD", "MKRUSD", "EURUSD", "XAUUSD"]) expect(binanceSymbol(sym(c)), c).toBeNull();
  });
});

describe("routing", () => {
  const env = { oanda: true, twelvedata: true };
  it("forex candles: OANDA → Dukascopy → Twelve Data → Kraken → Yahoo (no perps)", () => {
    expect(providerOrder("forex", env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "kraken", "yahoofx", "yahoo"]);
    expect(providerOrder("forex", { oanda: false, twelvedata: false })).toEqual(["mtfeed", "dukascopy", "kraken", "yahoofx", "yahoo"]);
  });
  it("metals/energy/commodities: OANDA → Dukascopy → Twelve Data → OKX → Hyperliquid → Gate → Yahoo", () => {
    for (const cat of ["metals", "energy", "commodities"] as const) expect(providerOrder(cat, env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "okx", "hyperliquid", "gate", "yahoo"]);
    expect(providerOrder("metals", { oanda: true, twelvedata: false })).toEqual(["mtfeed", "oanda", "dukascopy", "okx", "hyperliquid", "gate", "yahoo"]);
    expect(providerOrder("metals", { oanda: false, twelvedata: false })).toEqual(["mtfeed", "dukascopy", "okx", "hyperliquid", "gate", "yahoo"]);
  });
  it("indices: OANDA → Dukascopy → Twelve Data → Hyperliquid → OKX → Gate → Yahoo", () => {
    expect(providerOrder("indices", env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "hyperliquid", "okx", "gate", "yahoo"]);
  });
  it("crypto: Binance → Yahoo; stocks: Twelve Data → Hyperliquid → OKX → Gate → Yahoo", () => {
    expect(providerOrder("crypto", env)).toEqual(["binance", "yahoo"]);
    expect(providerOrder("stocks", env)).toEqual(["mtfeed", "twelvedata", "hyperliquid", "okx", "gate", "yahoo"]);
    expect(providerOrder("stocks", { oanda: false, twelvedata: false })).toEqual(["mtfeed", "hyperliquid", "okx", "gate", "yahoo"]);
  });
  it("quotes never use perps", () => {
    for (const cat of ["metals", "energy", "indices", "stocks"] as const) expect(providerOrder(cat, env, "quotes")).not.toEqual(expect.arrayContaining(["okx"]));
    expect(providerOrder("stocks", env, "quotes")).toEqual(["mtfeed", "oanda", "twelvedata", "yahoo"]);
  });
  it("MARKET_DATA_PROVIDER forces the first provider (yahoo always last)", () => {
    expect(providerOrder("forex", { ...env, forced: "yahoo" })).toEqual(["yahoo"]);
    expect(providerOrder("forex", { ...env, forced: "twelvedata" })).toEqual(["twelvedata", "yahoo"]);
    expect(providerOrder("forex", { oanda: false, twelvedata: false, forced: "twelvedata" })).toEqual(["yahoo"]);
  });
  it("quotes of forex/metals: OANDA → Swissquote → Twelve Data → Yahoo; candles never include Swissquote", () => {
    expect(providerOrder("forex", env, "quotes")).toEqual(["mtfeed", "oanda", "swissquote", "twelvedata", "yahoo"]);
    expect(providerOrder("metals", { oanda: false, twelvedata: false }, "quotes")).toEqual(["mtfeed", "swissquote", "yahoo"]);
    expect(providerOrder("forex", env, "candles")).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "kraken", "yahoofx", "yahoo"]);
    expect(providerOrder("forex", env, "quotes")).not.toContain("dukascopy");
    expect(providerOrder("stocks", env, "candles")).not.toContain("dukascopy");
    expect(providerOrder("crypto", env, "candles")).not.toContain("dukascopy");
    expect(providerOrder("forex", env, "quotes")).not.toContain("kraken");
    expect(providerOrder("indices", env, "quotes")).toEqual(["mtfeed", "oanda", "twelvedata", "yahoo"]);
    expect(providerOrder("crypto", env, "quotes")).toEqual(["binance", "yahoo"]);
    expect(providerOrder("forex", { ...env, forced: "swissquote" }, "quotes")).toEqual(["swissquote", "yahoo"]);
    expect(providerOrder("forex", { ...env, forced: "swissquote" }, "candles")).toEqual(["yahoo"]);
    expect(providerOrder("metals", { ...env, forced: "okx" })).toEqual(["okx", "yahoo"]);
  });
  it("chainFor(quotes) only keeps Swissquote for symbols it has", () => {
    const e = {} as unknown as NodeJS.ProcessEnv;
    expect(chainFor(sym("XAUUSD"), e, "quotes").map((p) => p.id)).toEqual(["swissquote", "yahoo"]);
    expect(chainFor(sym("XAUUSD"), e).map((p) => p.id)).toEqual(["dukascopy", "okx", "hyperliquid", "gate", "yahoo"]);
    expect(chainFor(sym("EURUSD"), e, "quotes").map((p) => p.id)).toEqual(["swissquote", "yahoo"]);
    expect(chainFor(sym("USDINR"), e, "quotes").map((p) => p.id)).toEqual(["yahoo"]);
    expect(chainFor(sym("USOIL"), e, "quotes").map((p) => p.id)).toEqual(["yahoo"]);
  });
  it("chainFor only keeps providers that know the symbol", () => {
    const e = { OANDA_API_TOKEN: "t" } as unknown as NodeJS.ProcessEnv;
    expect(chainFor(sym("XAUUSD"), e).map((p) => p.id)).toEqual(["oanda", "dukascopy", "okx", "hyperliquid", "gate", "yahoo"]);
    expect(chainFor(sym("USOIL"), e).map((p) => p.id)).toEqual(["oanda", "dukascopy", "okx", "hyperliquid", "gate", "yahoo"]);
    expect(chainFor(sym("US500"), e).map((p) => p.id)).toEqual(["oanda", "dukascopy", "hyperliquid", "okx", "yahoo"]);
    expect(chainFor(sym("NAS100"), e).map((p) => p.id)).toEqual(["oanda", "dukascopy", "hyperliquid", "okx", "gate", "yahoo"]);
    expect(chainFor(sym("XPTUSD"), e).map((p) => p.id)).toEqual(["oanda", "okx", "hyperliquid", "gate", "yahoo"]); // Dukascopy پلاتین نداره
    expect(chainFor(sym("HEATOIL"), e).map((p) => p.id)).toEqual(["hyperliquid", "yahoo"]);
    expect(chainFor(sym("EURUSD"), e).map((p) => p.id)).toEqual(["oanda", "dukascopy", "kraken", "yahoofx", "yahoo"]);
    expect(chainFor(sym("USDJPY"), e).map((p) => p.id)).toEqual(["oanda", "dukascopy", "yahoofx", "yahoo"]); // کراکن فقط EURUSD و GBPUSD
    expect(chainFor(sym("USDBRL"), e).map((p) => p.id)).toEqual(["yahoo"]);
    expect(chainFor(sym("BTCUSD"), e).map((p) => p.id)).toEqual(["binance", "yahoo"]);
    expect(chainFor(sym("TONUSD"), e).map((p) => p.id)).toEqual(["yahoo"]);
    expect(chainFor(sym("AAPL"), e).map((p) => p.id)).toEqual(["hyperliquid", "okx", "gate", "yahoo"]);
    expect(chainFor(sym("SNAP"), e).map((p) => p.id)).toEqual(["hyperliquid", "yahoo"]);
    expect(chainFor(sym("KOSPI"), e).map((p) => p.id)).toEqual(["yahoo"]);
  });
});

describe("binance parsing", () => {
  const KL = [[1796804940000, "48008.18", "48076.15", "48008.18", "48062.16", "10.1252", 1796804999999, "486493.5", 3598, "4.6", "223252", "0"], [1796805000000, "48062.16", "48125.00", "48062.15", "48120.12", "11.38221", 1796805059999, "5", 1, "1", "1", "0"], ["bad"]];
  it("parses klines (ms → s, OHLCV)", () => {
    const c = parseBinanceKlines(KL);
    expect(c.length).toBe(2);
    expect(c[0]).toEqual({ time: 1796804940, open: 48008.18, high: 48076.15, low: 48008.18, close: 48062.16, volume: 10.1252 });
    expect(c[1].time - c[0].time).toBe(60);
    expect(parseBinanceKlines({})).toEqual([]);
  });
  it("builds URLs (limit cap, endTime ms) and validates the base", () => {
    const u = new URL(binanceKlinesUrl("https://data-api.binance.vision", "BTCUSDT", "1D", { limit: 5000, to: 1796805000 }));
    expect(u.pathname).toBe("/api/v3/klines");
    expect(Object.fromEntries(u.searchParams)).toEqual({ symbol: "BTCUSDT", interval: "1d", limit: "1000", endTime: "1796805000000" });
    expect(binanceBase(undefined)).toBe("https://data-api.binance.vision");
    expect(binanceBase("https://api.binance.com/")).toBe("https://api.binance.com");
    expect(binanceBase("http://evil")).toBe("https://data-api.binance.vision");
  });
  it("parses the batched 24hr ticker", () => {
    const by = new Map([["BTCUSDT", sym("BTCUSD")], ["ETHUSDT", sym("ETHUSD")]]);
    const q = parseBinanceTickers([{ symbol: "BTCUSDT", lastPrice: "48120.12000000", priceChange: "677.83", priceChangePercent: "1.429" }, { symbol: "ETHUSDT", lastPrice: "x" }, { symbol: "NOPE", lastPrice: "1" }], by);
    expect(q.length).toBe(1);
    expect(q[0]).toMatchObject({ code: "BTCUSD", price: 48120.12, change: 677.83, changePct: 1.429 });
  });
});

describe("yahoo labelling and spark", () => {
  it("flags futures as a proxy only when a spot/CFD instrument exists", () => {
    const gold = describeYahoo(sym("XAUUSD"));
    expect(gold).toMatchObject({ source: "Yahoo Finance", sourceSymbol: "Yahoo · COMEX futures GC=F", isProxy: true, note: "Futures proxy — differs from spot" });
    expect(describeYahoo(sym("USOIL")).isProxy).toBe(true);
    expect(describeYahoo(sym("US30")).isProxy).toBe(true);
    expect(describeYahoo(sym("COCOA")).isProxy).toBeUndefined(); // OANDA کاکائو نداره
    expect(describeYahoo(sym("AAPL")).isProxy).toBeUndefined();
    expect(describeYahoo(sym("EURUSD")).note).toMatch(/Tick-sampled/);
  });
  it("parses the batched spark response", () => {
    const json = { "EURUSD=X": { close: [1.0844, 1.0813, null, 1.0871, 1.0866], fulldayPrice: 1.0866 }, "GC=F": { close: [3783.3, 3788.1] } };
    const q = quotesFromSpark(json, [sym("EURUSD"), sym("XAUUSD"), sym("GBPUSD")]);
    expect(q.map((x) => x.code)).toEqual(["EURUSD", "XAUUSD"]);
    expect(q[0].price).toBe(1.0866);
    expect(q[0].change).toBeCloseTo(-0.0005, 5);
    expect(q[1].change).toBeCloseTo(4.8, 5);
  });
});

describe("token bucket and upstream gate", () => {
  it("refills over time and reports the wait", () => {
    let t = 0;
    const b = new TokenBucket(2, 3, () => t);
    expect([b.tryTake(), b.tryTake(), b.tryTake()]).toEqual([0, 0, 0]);
    expect(b.tryTake()).toBe(500); // نیم ثانیه تا یک توکن
    t = 500;
    expect(b.tryTake()).toBe(0);
    t = 100_000;
    expect([b.tryTake(), b.tryTake(), b.tryTake(), b.tryTake() > 0]).toEqual([0, 0, 0, true]); // سقف burst
  });
  it("caps concurrency and sheds with BUSY when the wait is too long", async () => {
    const gate = new UpstreamGate("t", { ratePerSec: 1000, burst: 1000, concurrency: 2, maxWaitMs: 40 });
    let active = 0, peak = 0;
    const release: (() => void)[] = [];
    const job = () => gate.run(async () => { active++; peak = Math.max(peak, active); await new Promise<void>((r) => release.push(r)); active--; return 1; });
    const a = job(), b = job();
    const c = job(); // سوم: ظرفیت پر، 40ms صبر و BUSY
    await expect(c).rejects.toBeInstanceOf(UpstreamBusyError);
    expect(peak).toBe(2);
    release.forEach((r) => r());
    await Promise.all([a, b]);
    expect(gate.inFlight).toBe(0);
    expect(await gate.run(async () => 7)).toBe(7);
  });
  it("hands a freed slot to a queued job", async () => {
    const gate = new UpstreamGate("t2", { ratePerSec: 1000, burst: 1000, concurrency: 1, maxWaitMs: 1000 });
    const order: number[] = [];
    let free!: () => void;
    const first = gate.run(async () => { await new Promise<void>((r) => (free = r)); order.push(1); });
    const second = gate.run(async () => { order.push(2); });
    await new Promise((r) => setTimeout(r, 10));
    expect(gate.queued).toBe(1);
    free();
    await Promise.all([first, second]);
    expect(order).toEqual([1, 2]);
    expect(gate.inFlight).toBe(0);
  });
  it("rate limit sheds when the bucket is empty and the wait exceeds the cap", async () => {
    const gate = new UpstreamGate("t3", { ratePerSec: 0.1, burst: 1, concurrency: 5, maxWaitMs: 50 });
    await gate.run(async () => 1);
    await expect(gate.run(async () => 2)).rejects.toBeInstanceOf(UpstreamBusyError);
  });
  it("DownTracker expires and is bounded", () => {
    let t = 0;
    const d = new DownTracker(() => t);
    d.markDown("a", 1000);
    expect(d.isDown("a")).toBe(true);
    t = 1001;
    expect(d.isDown("a")).toBe(false);
    for (let i = 0; i < 700; i++) d.markDown(`k${i}`, 1e9);
    expect(d.isDown("k0")).toBe(false); // سقف 500
    expect(d.isDown("k699")).toBe(true);
  });
});

describe("live endpoint helpers", () => {
  const cr = (over: Partial<CandlesResponse> = {}): CandlesResponse => ({ symbol: "XAUUSD", tf: "5m", candles: [{ time: 1, open: 1, high: 2, low: 1, close: 2 }], hasMore: false, source: "OANDA", at: 1, ...over });
  const q = (over: Partial<MarketQuote> = {}): MarketQuote => ({ code: "EURUSD", price: 1.08, change: 0.01, changePct: 0.5, at: 1, ...over });
  it("ETag ignores timestamps but changes with data", () => {
    const a = liveEtag(cr({ at: 1 }), [q({ at: 1 })]);
    expect(liveEtag(cr({ at: 999 }), [q({ at: 999 })])).toBe(a);
    expect(liveEtag(cr({ candles: [{ time: 1, open: 1, high: 2, low: 1, close: 2.5 }] }), [q()])).not.toBe(a);
    expect(liveEtag(cr(), [q({ price: 1.09 })])).not.toBe(a);
    expect(liveEtag(cr({ source: "Yahoo Finance" }), [q()])).not.toBe(a);
    expect(a).toMatch(/^W\/"[\w-]{22}"$/);
  });
  it("If-None-Match matching (weak, lists, star)", () => {
    const e = liveEtag(cr(), null);
    expect(etagMatches(e, e)).toBe(true);
    expect(etagMatches(`"x", ${e}`, e)).toBe(true);
    expect(etagMatches(e.replace("W/", ""), e)).toBe(true);
    expect(etagMatches("*", e)).toBe(true);
    expect(etagMatches('W/"other"', e)).toBe(false);
    expect(etagMatches(null, e)).toBe(false);
  });
  it("parses c and q params", () => {
    expect(parseChartParam("xauusd:5m")).toEqual({ code: "XAUUSD", tf: "5m" });
    expect(parseChartParam("XAUUSD:7m")).toBeNull();
    expect(parseChartParam("NOPE:1h")).toBeNull();
    expect(parseChartParam(null)).toBeNull();
    expect(parseQuoteParam("EURUSD, eurusd,GBPUSD,NOPE,")).toEqual(["EURUSD", "GBPUSD"]);
    expect(parseQuoteParam(Array.from({ length: 150 }, () => "EURUSD,GBPUSD,XAUUSD,BTCUSD").join(",")).length).toBe(4);
  });
  it("history cache policy: tail/initial never, old pages short, htf longer", () => {
    const now = 1_800_000_000;
    expect(historyCacheControl("5m", undefined, false, now)).toBe("private, no-store");
    expect(historyCacheControl("5m", now - 100, false, now)).toBe("private, no-store");
    expect(historyCacheControl("5m", now - 86400, true, now)).toBe("private, no-store");
    expect(historyCacheControl("5m", now - 86400, false, now)).toBe("private, max-age=60");
    expect(historyCacheControl("1D", now - 86400 * 30, false, now)).toBe("private, max-age=300");
    expect(historyTtlSeconds("1h", now - 86400, now)).toBe(60);
    expect(historyTtlSeconds("1D", now - 86400 * 30, now)).toBe(600);
    expect(historyTtlSeconds("1m", undefined, now)).toBe(20);
  });
});

// ── سرور با fetch ساختگی: مسیریابی، جایگزین، برچسب منبع، دسته‌ای‌کردن و حذف تکرار ──────────
describe("server routing with a stubbed upstream", () => {
  const saved = { ...process.env };
  const calls: { url: string; auth?: string }[] = [];
  let handler: (url: string) => Response | Promise<Response>;
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

  beforeEach(() => {
    calls.length = 0;
    __resetMarketCaches();
    providerHealth.markDown("dukascopy", 600_000); // این بلاک زنجیره‌های قبلی رو می‌سنجه؛ Dukascopy تو dukascopy test جدا پوشش داده می‌شه
    process.env.OANDA_API_TOKEN = "TEST_TOKEN";
    process.env.OANDA_ENV = "practice";
    delete process.env.OANDA_ACCOUNT_ID;
    delete process.env.MARKET_DATA_PROVIDER;
    delete process.env.TWELVEDATA_API_KEY;
    vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
      return handler(url);
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); process.env = { ...saved }; __resetMarketCaches(); });

  it("gold on OANDA: bearer token, bid candles, honest source labels, no proxy flag", async () => {
    handler = () => json(OANDA_M5);
    const r = await getCandles("XAUUSD", "5m");
    expect(calls.length).toBe(1);
    expect(calls[0].url).toContain("api-fxpractice.oanda.com/v3/instruments/XAU_USD/candles");
    expect(calls[0].url).toContain("price=B");
    expect(calls[0].auth).toBe("Bearer TEST_TOKEN");
    expect(r).toMatchObject({ source: "OANDA", sourceSymbol: "OANDA XAU_USD" });
    expect(r.isProxy).toBeUndefined();
    expect(r.candles.length).toBe(3);
    expect(JSON.stringify(r)).not.toContain("TEST_TOKEN");
  });

  it("falls back to Yahoo futures with the proxy note when OANDA fails", async () => {
    const yahoo = { chart: { result: [{ meta: {}, timestamp: [1796652000, 1796652300], indicators: { quote: [{ open: [3780, 3781], high: [3782, 3783], low: [3779, 3780], close: [3781, 3782], volume: [1, 1] }] } }] } };
    handler = (url) => (url.includes("oanda") ? json({ errorMessage: "x" }, 401) : json(yahoo));
    const r = await getCandles("XAUUSD", "5m");
    expect(r.source).toBe("Yahoo Finance");
    expect(r).toMatchObject({ sourceSymbol: "Yahoo · COMEX futures GC=F", isProxy: true, note: "Futures proxy — differs from spot" });
    expect(calls.some((c) => c.url.includes("oanda"))).toBe(true);
    // 401 توکن خراب = منبع چند دقیقه کنار گذاشته می‌شه، درخواست بعدی دیگه به OANDA نمی‌ره
    calls.length = 0;
    await getCandles("XAUUSD", "15m");
    expect(calls.some((c) => c.url.includes("oanda"))).toBe(false);
  });

  it("without a token metals use the keyless OKX perpetual first (labelled proxy), Yahoo only if it fails", async () => {
    delete process.env.OANDA_API_TOKEN;
    __resetMarketCaches(); providerHealth.markDown("dukascopy", 600_000);
    const yahoo = { chart: { result: [{ meta: {}, timestamp: [1796652000], indicators: { quote: [{ open: [3780], high: [3782], low: [3779], close: [3781], volume: [1] }] } }] } };
    handler = (url) => (url.includes("okx.com") ? json({ code: "0", data: [["1796652000000", "3780", "3782", "3779", "3781", "10", "1", "1", "1"]] }) : json(yahoo));
    const r = await getCandles("XAUUSD", "1h", undefined, { tail: true });
    expect(calls.filter((c) => !c.url.includes("swissquote")).every((c) => c.url.includes("okx.com/api/v5/market/candles?instId=XAU-USDT-SWAP&bar=1H"))).toBe(true);
    expect(r).toMatchObject({ source: "OKX", sourceSymbol: "OKX XAU-USDT-SWAP", isProxy: true });
    // OKX خراب → Hyperliquid → ... → Yahoo
    __resetMarketCaches(); providerHealth.markDown("dukascopy", 600_000); calls.length = 0;
    handler = (url) => (url.includes("okx.com") || url.includes("hyperliquid") || url.includes("gateio") ? json({}, 500) : json(yahoo));
    const r2 = await getCandles("XAUUSD", "1h", undefined, { tail: true });
    expect(r2.source).toBe("Yahoo Finance");
  });

  it("crypto comes from Binance with real OHLCV and merges identical concurrent requests", async () => {
    handler = () => json([[1796804940000, "48008.18", "48076.15", "48008.18", "48062.16", "10.1", 0, "0", 1, "0", "0", "0"]]);
    const rs = await Promise.all(Array.from({ length: 6 }, () => getCandles("BTCUSD", "1m")));
    expect(calls.length).toBe(1);
    expect(calls[0].url).toContain("data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1m");
    expect(rs[0]).toMatchObject({ source: "Binance", sourceSymbol: "Binance BTCUSDT" });
    // کش: دوباره نمی‌ره
    await getCandles("BTCUSD", "1m");
    expect(calls.length).toBe(1);
  });

  it("older history pages never fall back to another provider (different bar grids)", async () => {
    handler = (url) => (url.includes("oanda") ? json({}, 500) : json({ chart: { result: [] } }));
    await expect(getCandles("XAUUSD", "1h", Math.floor(Date.now() / 1000) - 86400 * 5)).rejects.toThrow();
    expect(calls.every((c) => c.url.includes("oanda"))).toBe(true);
  });

  it("empty primary answer on the initial load falls back instead of showing an empty chart", async () => {
    handler = (url) => (url.includes("binance") ? json([]) : json({ chart: { result: [{ meta: {}, timestamp: [1796652000], indicators: { quote: [{ open: [1], high: [2], low: [1], close: [2], volume: [1] }] } }] } }));
    const r = await getCandles("ETHUSD", "1h");
    expect(r.source).toBe("Yahoo Finance");
  });

  it("quotes are batched per provider, shared across overlapping watchlists and cached per symbol", async () => {
    handler = (url) => {
      if (url.includes("binance")) return json([{ symbol: "BTCUSDT", lastPrice: "48120.12", priceChange: "10", priceChangePercent: "0.02" }, { symbol: "ETHUSDT", lastPrice: "1437.13", priceChange: "1", priceChangePercent: "0.07" }]);
      if (url.includes("spark")) return json({ "EURUSD=X": { close: [1.08, 1.09, 1.1], fulldayPrice: 1.1 }, "GBPUSD=X": { close: [1.2, 1.3], fulldayPrice: 1.3 } });
      return json({}, 404);
    };
    // OANDA بدون حساب: هر نماد یک درخواست کندل روزانه؛ اینجا همه 404 تا به یاهو برن
    const [a, b] = await Promise.all([
      getQuotes(["BTCUSD", "ETHUSD", "EURUSD"]),
      getQuotes(["ETHUSD", "EURUSD", "GBPUSD"]),
    ]);
    const binanceCalls = calls.filter((c) => c.url.includes("binance"));
    expect(binanceCalls.length).toBe(1); // یک 24hr گروهی برای هر دو واچ‌لیست
    expect(binanceCalls[0].url).toContain("ticker/24hr");
    expect(a.map((q) => q.code)).toEqual(["BTCUSD", "ETHUSD", "EURUSD"]);
    expect(b.map((q) => q.code)).toEqual(["ETHUSD", "EURUSD", "GBPUSD"]);
    expect(a[0]).toMatchObject({ source: "Binance", sourceSymbol: "Binance BTCUSDT" });
    expect(a[2].source).toBe("Yahoo Finance");
    // EURUSD مشترکه و فقط یک بار می‌ره؛ GBPUSD که فقط در واچ‌لیست دوم بود یک spark جدا (بدون EURUSD) می‌گیره
    const sparks = calls.filter((c) => c.url.includes("spark"));
    expect(sparks.length).toBe(2);
    expect(sparks.filter((c) => decodeURIComponent(c.url).includes("EURUSD=X")).length).toBe(1);
    // کش 2 ثانیه‌ای: درخواست بعدی هیچ درخواست بیرونی نمی‌سازه
    const before = calls.length;
    await getQuotes(["BTCUSD", "EURUSD"]);
    expect(calls.length).toBe(before);
  });

  it("one failing provider does not lose the other symbols", async () => {
    handler = (url) => (url.includes("binance") ? json({}, 500) : url.includes("spark") ? json({ "BTC-USD": { close: [1, 2], fulldayPrice: 2 } }) : json({}, 404));
    const q = await getQuotes(["BTCUSD"]);
    expect(q.length).toBe(1);
    expect(q[0].source).toBe("Yahoo Finance");
  });
});

// ── Swissquote: فید عمومی اسپات (فیکسچر ضبط‌شده‌ی ساختار پاسخ) ──────────────────
const SQ_XAU = [
  { topo: { platform: "SwissquoteCapitalMarkets", server: "Live7" }, spreadProfilePrices: [
    { spreadProfile: "premium", bid: 3776.441, ask: 3777.099 }, { spreadProfile: "prime", bid: 3776.451, ask: 3777.089 }, { spreadProfile: "elite", bid: 3776.5, ask: 3777.0 },
  ], ts: 1796820384476 },
  { topo: { platform: "AT", server: "AT" }, spreadProfilePrices: [{ spreadProfile: "prime", bid: 3776.4, ask: 3777.1 }], ts: 1796820384476 },
];

describe("swissquote parsing and mapping", () => {
  it("picks the prime profile and exposes bid/ask", () => {
    expect(parseSwissquote(SQ_XAU)).toEqual({ bid: 3776.451, ask: 3777.089, ts: 1796820384476 });
  });
  it("falls back to the first valid profile when there is no prime", () => {
    const j = [{ spreadProfilePrices: [{ spreadProfile: "standard", bid: "1.0874", ask: "1.0876" }, { spreadProfile: "premium", bid: 1.08, ask: 1.09 }] }];
    expect(parseSwissquote(j)).toMatchObject({ bid: 1.0874, ask: 1.0876 });
  });
  it("skips broken profiles and platforms", () => {
    const j = [{ spreadProfilePrices: [{ spreadProfile: "prime", bid: -1, ask: 2 }, { spreadProfile: "prime", bid: 2, ask: 1 }] }, { nope: 1 }, null, { spreadProfilePrices: [{ spreadProfile: "premium", bid: 5, ask: 5.1 }] }];
    expect(parseSwissquote(j)).toMatchObject({ bid: 5, ask: 5.1 });
  });
  it("bad payloads give null", () => {
    for (const bad of [null, undefined, [], {}, "x", 5, [{}], [{ spreadProfilePrices: [] }], [{ spreadProfilePrices: [{ bid: "a", ask: "b" }] }]]) expect(parseSwissquote(bad)).toBeNull();
  });
  it("maps FX and precious metals only; skips what the feed lacks", () => {
    expect(swissquotePair(sym("XAUUSD"))).toBe("XAU/USD");
    expect(swissquotePair(sym("XPDUSD"))).toBe("XPD/USD");
    expect(swissquotePair(sym("EURUSD"))).toBe("EUR/USD");
    expect(swissquotePair(sym("GBPJPY"))).toBe("GBP/JPY");
    expect(swissquotePair(sym("GBPTRY"))).toBe("GBP/TRY");
    for (const c of ["USDINR", "USDTHB", "USDSAR", "USDBRL", "BTCUSD", "USOIL", "US30", "COPPER", "AAPL"]) expect(swissquotePair(sym(c))).toBeNull();
    expect(swissquoteUrl("XAU/USD")).toBe("https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD");
  });
});

describe("applySpotToLastCandle", () => {
  const t0 = 1796820300;
  const cs = [{ time: t0 - 300, open: 1, high: 1.1, low: 0.9, close: 1.05 }, { time: t0, open: 1.05, high: 1.06, low: 1.04, close: 1.055 }];
  it("updates close and extends high/low of the forming candle", () => {
    const r = applySpotToLastCandle(cs, "5m", 1.07, t0 + 30, 5);
    expect(r[1]).toMatchObject({ close: 1.07, high: 1.07, low: 1.04, open: 1.05 });
    expect(applySpotToLastCandle(cs, "5m", 1.035, t0 + 30, 5)[1]).toMatchObject({ close: 1.035, low: 1.035, high: 1.06 });
    expect(cs[1].close).toBe(1.055); // ورودی دست نخورده
  });
  it("ignores a closed candle, a mismatched price and junk", () => {
    expect(applySpotToLastCandle(cs, "5m", 1.07, t0 + 400, 5)).toBe(cs);
    expect(applySpotToLastCandle(cs, "5m", 1.2, t0 + 30, 5)).toBe(cs);
    expect(applySpotToLastCandle(cs, "5m", NaN, t0 + 30, 5)).toBe(cs);
    expect(applySpotToLastCandle([], "5m", 1, t0, 5)).toEqual([]);
  });
});

describe("swissquote provider and routing with a stubbed upstream", () => {
  const saved = { ...process.env };
  const calls: string[] = [];
  let handler: (url: string) => Response | Promise<Response>;
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
  const SQ_EUR = [{ spreadProfilePrices: [{ spreadProfile: "prime", bid: 1.08743, ask: 1.08752 }], ts: 1 }];

  beforeEach(() => {
    calls.length = 0;
    __resetMarketCaches();
    providerHealth.markDown("dukascopy", 600_000); // این بلاک زنجیره‌های قبلی رو می‌سنجه؛ Dukascopy تو dukascopy test جدا پوشش داده می‌شه
    delete process.env.OANDA_API_TOKEN;
    delete process.env.TWELVEDATA_API_KEY;
    delete process.env.MARKET_DATA_PROVIDER;
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => { const url = String(input); calls.push(url); return handler(url); }));
  });
  afterEach(() => { vi.unstubAllGlobals(); process.env = { ...saved }; __resetMarketCaches(); });

  it("provider.quotes: bid as price, bid/ask exposed, daily change from the percent source, cached and merged", async () => {
    handler = () => json(SQ_XAU);
    const p = makeSwissquoteProvider(async (syms) => new Map(syms.map((s) => [s.code, 1] as const)));
    const [a, b] = await Promise.all([p.quotes!([sym("XAUUSD"), sym("USDINR")]), p.quotes!([sym("XAUUSD")])]);
    expect(calls.length).toBe(1); // هم‌زمان یکی شد، USDINR فید نداره
    expect(a.length).toBe(1);
    expect(a[0]).toMatchObject({ code: "XAUUSD", price: 3776.451, bid: 3776.451, ask: 3777.089, changePct: 1 });
    expect(a[0].change).toBeCloseTo(3776.451 - 3776.451 / 1.01, 1);
    expect(b[0].bid).toBe(3776.451);
    await p.quotes!([sym("XAUUSD")]);
    expect(calls.length).toBe(1); // کش 2 ثانیه‌ای
    await expect(p.candles({ symbol: sym("XAUUSD"), tf: "5m", limit: 1 })).rejects.toThrow();
  });

  it("provider.quotes survives http errors and empty feeds (no throw, no quote)", async () => {
    const p = makeSwissquoteProvider(async () => new Map());
    handler = () => json({}, 500);
    expect(await p.quotes!([sym("EURUSD")])).toEqual([]);
    __resetMarketCaches();
    const p2 = makeSwissquoteProvider(async () => new Map());
    handler = () => json([]);
    expect(await p2.quotes!([sym("GBPUSD")])).toEqual([]);
  });

  it("getQuotes without OANDA: Swissquote answers spot gold/FX with bid/ask and source label", async () => {
    handler = (url) => (url.includes("XAU/USD") ? json(SQ_XAU) : url.includes("EUR/USD") ? json(SQ_EUR) : json({}, 404));
    const q = await getQuotes(["XAUUSD", "EURUSD"]);
    expect(q.map((x) => x.code)).toEqual(["XAUUSD", "EURUSD"]);
    expect(q[0]).toMatchObject({ source: "Swissquote", sourceSymbol: "Swissquote XAU/USD", price: 3776.451, bid: 3776.451, ask: 3777.089 });
    expect(q[0].isProxy).toBeUndefined();
    expect(q[1]).toMatchObject({ source: "Swissquote", bid: 1.08743, ask: 1.08752 });
  });

  it("OANDA (when configured) wins over Swissquote for quotes", async () => {
    process.env.OANDA_API_TOKEN = "T";
    handler = (url) => (url.includes("oanda") ? json({ instrument: "EUR_USD", granularity: "D", candles: [{ complete: true, volume: 1, time: "2026-12-06T22:00:00.000000000Z", bid: { o: "1", h: "1", l: "1", c: "1.0800" } }, { complete: false, volume: 1, time: "2026-12-07T22:00:00.000000000Z", bid: { o: "1", h: "1", l: "1", c: "1.0850" } }] }) : json(SQ_EUR));
    const q = await getQuotes(["EURUSD"]);
    expect(q[0].source).toBe("OANDA");
    expect(calls.some((c) => c.includes("swissquote"))).toBe(false);
  });

  it("Swissquote failure falls through to Yahoo", async () => {
    handler = (url) => (url.includes("swissquote") ? json({}, 503) : json({ "EURUSD=X": { close: [1.08, 1.09], fulldayPrice: 1.09 } }));
    const q = await getQuotes(["EURUSD"]);
    expect(q[0].source).toBe("Yahoo Finance");
  });

  const yahooFx = (t: number) => ({ chart: { result: [{ meta: {}, timestamp: [t - 300, t], indicators: { quote: [{ open: [1.08, 1.0874], high: [1.0880, 1.0876], low: [1.0870, 1.0872], close: [1.0874, 1.0875], volume: [1, 1] }] } }] } });

  it("live tail: Yahoo spot FX is shifted to the Swissquote bid and the forming candle takes it", async () => {
    process.env.MARKET_DATA_DISABLE = "yahoofx"; // plain Yahoo spot behaviour
    const t = Math.floor(Date.now() / 300_000) * 300;
    handler = (url) => (url.includes("swissquote") ? json(SQ_EUR) : json(yahooFx(t)));
    const r = await getCandles("EURUSD", "5m", undefined, { tail: true });
    const last = r.candles[r.candles.length - 1];
    expect(last.close).toBe(1.08743);
    expect(last.low).toBe(1.08713); // کل سری با basis (bid منهای آخرین قیمت یاهو) شیفت می‌خوره
    expect(r).toMatchObject({ bid: 1.08743, ask: 1.08752, source: "Yahoo Finance" });
  });

  const yahooGold = (t: number, extra: Record<string, unknown> = {}) => json({ chart: { result: [{ meta: {}, timestamp: [t - 300, t], indicators: { quote: [{ open: [3788, 3790], high: [3791, 3792], low: [3787, 3789], close: [3790, 3791], volume: [5, 7] }] } }] } });
  const SQ_BID = 3776.451;
  const sqFresh = () => SQ_XAU.map((x) => ({ ...x, ts: Date.now() }));

  it("live tail: futures proxy gold is shifted by the rounded spot basis and the forming close is not forced to the bid", async () => {
    const t = Math.floor(Date.now() / 300_000) * 300;
    handler = (url) => (url.includes("swissquote") ? json(sqFresh()) : yahooGold(t));
    const r = await getCandles("XAUUSD", "5m", undefined, { tail: true });
    const basis = SQ_BID - 3791;
    expect(r.isProxy).toBe(true);
    expect(r.adjusted).toBe("spot-basis");
    expect(r.note).toBe("Futures data adjusted to spot");
    expect(r.candles[0].open).toBeCloseTo(3788 + basis, 2);
    expect(r.candles[0].close).toBeCloseTo(3790 + basis, 2);
    expect(r.candles[0].volume).toBe(5);
    const last = r.candles[1];
    expect(r.basis).toBe(-14.55);
    expect(last.close).toBeCloseTo(3791 + r.basis!, 2);
    expect(last.high).toBeGreaterThanOrEqual(last.close);
    expect(r.bid).toBe(SQ_BID);
  });

  it("paging uses the same current basis so history stitches with the live tail", async () => {
    const t = Math.floor(Date.now() / 300_000) * 300;
    handler = (url) => (url.includes("swissquote") ? json(sqFresh()) : yahooGold(t));
    const tail = await getCandles("XAUUSD", "5m", undefined, { tail: true });
    const hist = await getCandles("XAUUSD", "5m");
    const older = await getCandles("XAUUSD", "5m", t + 1);
    expect(hist.adjusted).toBe("spot-basis");
    expect(older.adjusted).toBe("spot-basis");
    // کندل مشترک: همون basis => OHLC برابر
    expect(hist.candles[0]).toEqual(tail.candles[0]);
    expect(older.candles[0].open).toBe(tail.candles[0].open);
    expect(hist.basis).toBe(tail.basis);
    expect(hist.candles[hist.candles.length - 1].close).toBeCloseTo(tail.candles[1].close, 6);
    // کش خام تعدیل نمی‌شه و دوباره‌خونی همون جواب رو می‌ده
    const again = await getCandles("XAUUSD", "5m");
    expect(again.candles).toEqual(hist.candles);
  });

  it("without Swissquote spot the futures candles stay exactly as before", async () => {
    const t = Math.floor(Date.now() / 300_000) * 300;
    handler = (url) => (url.includes("swissquote") ? json({}, 503) : yahooGold(t));
    const r = await getCandles("XAUUSD", "5m", undefined, { tail: true });
    expect(r.isProxy).toBe(true);
    expect(r.adjusted).toBeUndefined();
    expect(r.candles[1].close).toBe(3791);
    expect(r.note).toBe("Futures proxy — differs from spot");
    const h = await getCandles("XAUUSD", "5m");
    expect(h.adjusted).toBeUndefined();
    expect(h.candles[1].close).toBe(3791);
  });

  it("a stale Swissquote timestamp (older than 10s) disables the adjustment", async () => {
    const t = Math.floor(Date.now() / 300_000) * 300;
    handler = (url) => (url.includes("swissquote") ? json(SQ_XAU) : yahooGold(t)); // ts ثابت قدیمی
    const r = await getCandles("XAUUSD", "5m", undefined, { tail: true });
    expect(r.adjusted).toBeUndefined();
    expect(r.candles[1].close).toBe(3791);
  });

  it("energy and indices are never basis-adjusted", async () => {
    const t = Math.floor(Date.now() / 300_000) * 300;
    handler = (url) => (url.includes("swissquote") ? json(SQ_XAU) : yahooGold(t));
    const r = await getCandles("USOIL", "5m", undefined, { tail: true });
    expect(r.adjusted).toBeUndefined();
  });

  it("live tail from OANDA is untouched by Swissquote", async () => {
    process.env.OANDA_API_TOKEN = "T";
    handler = (url) => (url.includes("oanda") ? json(OANDA_M5) : json(SQ_XAU));
    const r = await getCandles("XAUUSD", "5m", undefined, { tail: true });
    expect(r.source).toBe("OANDA");
    expect(r.bid).toBeUndefined();
    expect(calls.some((c) => c.includes("swissquote"))).toBe(false);
  });
});

describe("spot basis math", () => {
  beforeEach(() => __resetMarketCaches());
  it("rawBasis = spot - futures, junk and absurd gaps rejected", () => {
    expect(rawBasis(3776.45, 3796.45)).toBeCloseTo(-20, 6);
    expect(rawBasis(NaN, 3796)).toBeNull();
    expect(rawBasis(3776, 0)).toBeNull();
    expect(rawBasis(3776, 4000)).toBeNull(); // > 2%
  });
  it("EMA smooths: first sample taken as is, later ones move a fraction", () => {
    expect(smoothBasis(null, -20)).toBe(-20);
    expect(smoothBasis(-20, -10, 0.5)).toBe(-15);
    const t0 = 1_000_000;
    expect(updateBasis("XAUUSD", 3776, 3796, t0)).toBeCloseTo(-20, 6);
    // کمتر از 5 ثانیه = نمونه‌ی تازه وارد نمی‌شه
    expect(updateBasis("XAUUSD", 3776, 3786, t0 + 2000)).toBeCloseTo(-20, 6);
    const b2 = updateBasis("XAUUSD", 3776, 3786, t0 + 6000)!; // raw -10، tau 10 دقیقه = حرکت خیلی کم
    expect(b2).toBeGreaterThan(-20);
    expect(b2).toBeLessThan(-19.8);
    // کهنه شد (بیش از 15 دقیقه) = از نو
    expect(updateBasis("XAUUSD", 3776, 3786, t0 + 2_000_000)).toBeCloseTo(-10, 6);
  });
  it("noisy samples over 60s barely move the basis", () => {
    const t0 = 5_000_000;
    updateBasis("XAUUSD", 3776, 3796, t0); // basis -20
    let last = -20;
    for (let i = 1; i <= 20; i++) {
      const noise = i % 2 ? 2 : -2; // +-2 دلار نوسان
      last = updateBasis("XAUUSD", 3776, 3796 + noise, t0 + i * 3000)!;
    }
    expect(Math.abs(last + 20)).toBeLessThan(0.3);
  });
  it("median rejects an outlier, roundBasis rounds to tick", () => {
    expect(medianOf([5, 1, 3])).toBe(3);
    expect(medianOf([1, 2, 3, 4])).toBe(2.5);
    expect(roundBasis(-19.8765, 2)).toBe(-19.88);
    expect(roundBasis(-19.8765, 0)).toBe(-20);
  });
  it("basis cache lives about 60 seconds", () => {
    const now = Date.now();
    updateBasis("XAGUSD", 40, 40.4, now);
    expect(cachedBasis("XAGUSD", now + 30_000)).toBeCloseTo(-0.4, 6);
    expect(cachedBasis("XAGUSD", now + 70_000)).toBeNull();
  });
  it("shiftCandles adds basis to OHLC, keeps volume, does not mutate", () => {
    const cs = [{ time: 1, open: 10, high: 12, low: 9, close: 11, volume: 4 }];
    const r = shiftCandles(cs, -2.5, 2);
    expect(r[0]).toEqual({ time: 1, open: 7.5, high: 9.5, low: 6.5, close: 8.5, volume: 4 });
    expect(cs[0].open).toBe(10);
    expect(shiftCandles(cs, 0, 2)).toBe(cs);
  });
  it("spotFresh: within 10s fresh, older stale, tiny ts treated fresh", () => {
    const now = 1_800_000_000_000;
    expect(spotFresh(now - 5000, now)).toBe(true);
    expect(spotFresh(now - 20_000, now)).toBe(false);
    expect(spotFresh(1, now)).toBe(true);
  });
});
