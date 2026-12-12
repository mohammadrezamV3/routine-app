import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { findSymbol } from "@/lib/marketData/catalog";
import { krakenPair } from "@/lib/marketData/symbolMap";
import { providerOrder } from "@/lib/marketData/routing";
import { KRAKEN_INTERVAL, KRAKEN_NOTE, krakenProvider, krakenUrl, parseKrakenOhlc } from "@/lib/marketData/providers/kraken";
import { BASIS_HOLD_MS, adjustedNote, basisEligible, basisKey, basisMaxFraction, clearBasis, heldBasis, isBasisSymbol, rawBasis, updateBasis } from "@/lib/marketData/spotBasis";
import { chainFor, __resetMarketCaches, getCandles } from "@/lib/marketData/server";
import { NATIVE_TFS, planFetch } from "@/lib/marketData/timeframes";
import { nativeInterval, ProviderError } from "@/lib/marketData/providers/types";

const sym = (c: string) => findSymbol(c)!;

const KR = {
  error: [],
  result: {
    ZEURZUSD: [
      [1796855760, "1.08872", "1.08876", "1.08871", "1.08876", "1.08873", "7143.49", 74],
      [1796855700, "1.08873", "1.08874", "1.08872", "1.08873", "1.08873", "12856.87", 50],
      [1796855700, "1.08873", "1.08874", "1.08872", "1.08873", "1.08873", "12856.87", 50], // تکراری
      [1796855820, "1.08876", "1.08876", "1.08876", "1.08876", "0.00000", "0.0", 0], // کندل در حال شکل‌گیری بدون معامله
      [1796855880, "x", "1", "1", "1", "1", "1", 1], // خراب
    ],
    last: 1796855760,
  },
};

describe("kraken parsing, mapping and urls", () => {
  it("sorts ascending, dedupes, drops junk rows, ignores the `last` key, volume only when positive", () => {
    const c = parseKrakenOhlc(KR);
    expect(c.map((x) => x.time)).toEqual([1796855700, 1796855760, 1796855820]);
    expect(c[0]).toEqual({ time: 1796855700, open: 1.08873, high: 1.08874, low: 1.08872, close: 1.08873, volume: 12856.87 });
    expect(c[2].volume).toBeUndefined();
  });
  it("reads any result key and tolerates garbage", () => {
    expect(parseKrakenOhlc({ result: { XXBTZUSD: KR.result.ZEURZUSD } }).length).toBe(3);
    expect(parseKrakenOhlc(null)).toEqual([]);
    expect(parseKrakenOhlc({ result: { last: 1 } })).toEqual([]);
    expect(parseKrakenOhlc({ result: { A: "x" } })).toEqual([]);
  });
  it("maps only EURUSD and GBPUSD", () => {
    expect(krakenPair(sym("EURUSD"))).toBe("EURUSD");
    expect(krakenPair(sym("GBPUSD"))).toBe("GBPUSD");
    for (const c of ["AUDUSD", "NZDUSD", "USDJPY", "EURGBP", "XAUUSD", "BTCUSD"]) expect(krakenPair(sym(c))).toBeNull();
    expect(krakenProvider.supports(sym("EURUSD"))).toBe(true);
    expect(krakenProvider.supports(sym("AUDUSD"))).toBe(false);
  });
  it("is native on 1m..4h only; the rest aggregates from a native timeframe and daily+ is not served", () => {
    expect(NATIVE_TFS.kraken).toEqual(["1m", "5m", "15m", "30m", "1h", "4h"]);
    for (const t of NATIVE_TFS.kraken) expect(KRAKEN_INTERVAL[t], t).toBeDefined();
    expect(planFetch("kraken", "2m")).toEqual({ fetchTf: "1m", factor: 2 });
    expect(planFetch("kraken", "10m")).toEqual({ fetchTf: "5m", factor: 2 });
    expect(planFetch("kraken", "45m")).toEqual({ fetchTf: "15m", factor: 3 });
    expect(planFetch("kraken", "3h")).toEqual({ fetchTf: "1h", factor: 3 });
    expect(planFetch("kraken", "30s")).toBeNull();
    expect(planFetch("kraken", "1D")).toBeNull();
    expect(() => nativeInterval(KRAKEN_INTERVAL, "2m")).toThrow(ProviderError);
    expect(KRAKEN_INTERVAL["4h"]).toBe(240);
    expect(krakenUrl("EURUSD", 1)).toBe("https://api.kraken.com/0/public/OHLC?pair=EURUSD&interval=1");
    expect(krakenUrl("GBPUSD", 5, 1796855000.7)).toBe("https://api.kraken.com/0/public/OHLC?pair=GBPUSD&interval=5&since=1796855000");
  });
  it("is spotBasis + windowed and describes honestly", () => {
    expect(krakenProvider.spotBasis).toBe(true);
    expect(krakenProvider.windowed).toBe(true);
    expect(krakenProvider.describe(sym("EURUSD"))).toMatchObject({ source: "Kraken", sourceSymbol: "Kraken EURUSD", isProxy: true, note: KRAKEN_NOTE });
  });
});

describe("kraken routing", () => {
  const env = { oanda: true, twelvedata: true };
  it("forex candles: OANDA → Dukascopy → Twelve Data → Kraken → Yahoo; quotes unchanged", () => {
    expect(providerOrder("forex", env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "kraken", "yahoofx", "yahoo"]);
    expect(providerOrder("forex", env, "quotes")).toEqual(["mtfeed", "oanda", "swissquote", "twelvedata", "yahoo"]);
    expect(providerOrder("forex", { ...env, forced: "kraken" })).toEqual(["kraken", "yahoo"]);
    expect(providerOrder("metals", env)).not.toContain("kraken");
    expect(providerOrder("crypto", env)).not.toContain("kraken");
  });
  it("chainFor skips Kraken for other pairs", () => {
    const e = {} as unknown as NodeJS.ProcessEnv;
    expect(chainFor(sym("EURUSD"), e).map((p) => p.id)).toEqual(["dukascopy", "kraken", "yahoofx", "yahoo"]);
    expect(chainFor(sym("GBPUSD"), e).map((p) => p.id)).toEqual(["dukascopy", "kraken", "yahoofx", "yahoo"]);
    expect(chainFor(sym("AUDUSD"), e).map((p) => p.id)).toEqual(["dukascopy", "yahoofx", "yahoo"]);
    expect(chainFor(sym("EURUSD"), e, "quotes").map((p) => p.id)).toEqual(["swissquote", "yahoo"]);
  });
});

describe("forex basis math", () => {
  beforeEach(() => clearBasis());
  it("forex is a basis symbol; eligibility by source", () => {
    expect(isBasisSymbol(sym("EURUSD"))).toBe(true);
    expect(isBasisSymbol(sym("XAUUSD"))).toBe(true);
    expect(isBasisSymbol(sym("USOIL"))).toBe(false);
    expect(basisEligible(sym("EURUSD"), "Yahoo Finance", undefined)).toBe(true);
    expect(basisEligible(sym("EURUSD"), "Kraken", true)).toBe(true);
    expect(basisEligible(sym("EURUSD"), "OANDA", undefined)).toBe(false);
    expect(basisEligible(sym("EURUSD"), "Twelve Data", undefined)).toBe(false);
    expect(basisEligible(sym("XAUUSD"), "Yahoo Finance", true)).toBe(true);
    expect(basisEligible(sym("XAUUSD"), "OANDA", undefined)).toBe(false);
    expect(basisEligible(sym("USOIL"), "OKX", true)).toBe(false);
  });
  it("forex cap is tighter (0.5%) than the default (2%)", () => {
    expect(basisMaxFraction("forex")).toBe(0.005);
    expect(basisMaxFraction("metals")).toBe(0.02);
    expect(rawBasis(1.0890, 1.0895, basisMaxFraction("forex"))).toBeCloseTo(-0.0005, 8);
    expect(rawBasis(1.0890, 1.1, basisMaxFraction("forex"))).toBeNull();
    expect(rawBasis(1.0890, 1.1)).not.toBeNull();
  });
  it("notes and keys", () => {
    expect(adjustedNote("Yahoo Finance", "forex")).toBe("Adjusted to spot bid");
    expect(adjustedNote("Kraken", "forex")).toBe("Adjusted to spot bid");
    expect(adjustedNote("OKX", "metals")).toBe("Perpetual data adjusted to spot");
    expect(basisKey("EURUSD", "Kraken")).not.toBe(basisKey("EURUSD", "Yahoo Finance"));
  });
  it("last basis is held for 6 hours after the last update, then dropped", () => {
    const t = 1_700_000_000_000;
    updateBasis("K", 1.0890, 1.0895, t, 0.005);
    expect(heldBasis("K", t + 60_000)).toBeCloseTo(-0.0005, 8);
    expect(heldBasis("K", t + BASIS_HOLD_MS)).toBeCloseTo(-0.0005, 8);
    expect(heldBasis("K", t + BASIS_HOLD_MS + 1)).toBeNull();
    expect(heldBasis("nope", t)).toBeNull();
  });
});

// ── سرور با fetch ساختگی ──────────────────────────────────────────────
describe("forex and metals through the server chain", () => {
  const saved = { ...process.env };
  const calls: string[] = [];
  let handler: (url: string) => Response;
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
  const SQ = (bid: number, ts = Date.now()) => [{ spreadProfilePrices: [{ spreadProfile: "prime", bid, ask: bid + 0.00008 }], ts }];
  const minute = () => Math.floor(Date.now() / 60_000) * 60;
  /** کراکن: n کندل 1 دقیقه‌ای که آخرین‌شون کندل در حال شکل‌گیری‌ه؛ قیمت‌ها حدود 1.0860 */
  const krakenRows = (n: number, from: number, px = 1.0860) =>
    Array.from({ length: n }, (_, i) => {
      const t = from - (n - 1 - i) * 60;
      const c = px + (i % 3) * 0.00002;
      return [t, c.toFixed(5), (c + 0.00003).toFixed(5), (c - 0.00003).toFixed(5), (c + 0.00001).toFixed(5), "1", "100", 40];
    });
  const kraken = (rows: unknown[]) => json({ error: [], result: { ZEURZUSD: rows, last: 1 } });
  const yahooFx = (n: number, from: number, px = 1.0905) => ({
    chart: { result: [{ meta: {}, timestamp: Array.from({ length: n }, (_, i) => from - (n - 1 - i) * 60), indicators: { quote: [{
      open: Array(n).fill(px), high: Array(n).fill(px + 0.0001), low: Array(n).fill(px - 0.0001), close: Array(n).fill(px), volume: Array(n).fill(1) }] } }] },
  });

  beforeEach(() => {
    calls.length = 0;
    __resetMarketCaches();
    delete process.env.OANDA_API_TOKEN;
    delete process.env.TWELVEDATA_API_KEY;
    delete process.env.MARKET_DATA_PROVIDER; // هر تست منبع اول خودش رو اجبار می‌کنه (Dukascopy اینجا موضوع نیست)
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => { const url = String(input); calls.push(url); return handler(url); }));
  });
  afterEach(() => { vi.unstubAllGlobals(); process.env = { ...saved }; __resetMarketCaches(); });

  it("EURUSD 1m tail comes from Kraken, shifted to the Swissquote bid; no jump between the last two candles", async () => {
    process.env.MARKET_DATA_PROVIDER = "kraken";
    const m = minute();
    handler = (url) => url.includes("swissquote") ? json(SQ(1.0890)) : url.includes("kraken") ? kraken(krakenRows(4, m)) : json({}, 500);
    const r = await getCandles("EURUSD", "1m", undefined, { tail: true });
    expect(r).toMatchObject({ source: "Kraken", isProxy: true, adjusted: "spot-basis", note: "Adjusted to spot bid", bid: 1.089 });
    const last = r.candles[r.candles.length - 1];
    const prev = r.candles[r.candles.length - 2];
    expect(last.close).toBe(1.089);
    // قبل از تعدیل کراکن حدود 30 پیپ پایین‌تر بود؛ حالا کندل‌ها هم‌سطح bid ان
    expect(Math.abs(last.open - prev.close)).toBeLessThan(0.0002);
    expect(prev.close).toBeGreaterThan(1.0885);
    expect(calls.some((c) => c.includes("api.kraken.com/0/public/OHLC?pair=EURUSD&interval=1&since="))).toBe(true);
  });

  it("Yahoo forex (AUDUSD) is shifted as a whole series by the slow basis (no pinning to the bid)", async () => {
    process.env.MARKET_DATA_PROVIDER = "yahoo";
    const m = minute();
    handler = (url) => url.includes("swissquote") ? json(SQ(0.6600)) : json(yahooFx(4, m, 0.6606));
    const r = await getCandles("AUDUSD", "1m", undefined, { tail: true });
    expect(r).toMatchObject({ source: "Yahoo Finance", isProxy: true, adjusted: "spot-basis", note: "Adjusted to spot bid" });
    expect(r.candles.length).toBe(3);
    expect(r.candles[0].close).toBeCloseTo(0.6600, 5);
    expect(r.candles[1].close).toBeCloseTo(0.6600, 5);
    expect(r.candles[2].close).toBe(0.66); // basis اولین نمونه = دقیقا اختلاف همین لحظه
    expect(r.basis).toBeCloseTo(-0.0006, 5);
  });

  it("Dukascopy forex is real spot: no basis even though Swissquote is live", async () => {
    handler = (url) => url.includes("swissquote") ? json(SQ(1.0890)) : json({}, 500);
    const r = await getCandles("EURUSD", "1m", undefined, { tail: true }).catch(() => null);
    // فید ساختگی Dukascopy خرابه و زنجیره به کراکن/یاهو می‌ره؛ مهم اینه هیچ‌وقت منبع Dukascopy با basis برنمی‌گرده
    expect(r?.source).not.toBe("Dukascopy");
    expect(calls.some((c) => c.includes("dukascopy"))).toBe(true);
  });

  it("OANDA forex stays untouched (already bid)", async () => {
    process.env.OANDA_API_TOKEN = "T";
    handler = (url) => url.includes("oanda") ? json({ instrument: "EUR_USD", granularity: "M1", candles: [{ complete: true, volume: 1, time: new Date(minute() * 1000 - 60_000).toISOString().replace("Z", "000Z"), bid: { o: "1.0800", h: "1.0801", l: "1.0799", c: "1.0800" } }] }) : json(SQ(1.0890));
    const r = await getCandles("EURUSD", "1m", undefined, { tail: true });
    expect(r.source).toBe("OANDA");
    expect(r.adjusted).toBeUndefined();
    expect(calls.some((c) => c.includes("swissquote"))).toBe(false);
  });

  it("stale spot after a live one: basis is held, series stays shifted, last candle is not pinned to the stale bid", async () => {
    process.env.MARKET_DATA_PROVIDER = "kraken";
    const m = minute();
    let spotNow: unknown = SQ(1.0890);
    let px = 1.0860;
    handler = (url) => url.includes("swissquote") ? json(spotNow) : url.includes("kraken") ? kraken(krakenRows(4, m, px)) : json({}, 500);
    const live = await getCandles("EURUSD", "1m", undefined, { tail: true });
    const liveLast = live.candles[live.candles.length - 1];
    expect(liveLast.close).toBe(1.089);
    // وقفه‌ی روزانه: فید 30 ثانیه عقبه (کهنه) و کش‌ها می‌گذرن
    __resetMarketCaches(false);
    spotNow = SQ(1.0890, Date.now() - 30_000);
    px = 1.0862; // کراکن 2 پیپ بالا رفته؛ سری هم باید با همون basis بالا بره، نه به bid کهنه بچسبه
    const held = await getCandles("EURUSD", "1m", undefined, { tail: true });
    expect(held).toMatchObject({ source: "Kraken", adjusted: "spot-basis", note: "Adjusted to spot bid" });
    const hl = held.candles[held.candles.length - 1];
    expect(hl.close).not.toBe(1.089); // به bid کهنه سنجاق نشد
    expect(hl.close).toBeCloseTo(1.0892, 4); // basis قبلی (حدود +0.0029) روی 1.08621
    expect(hl.close - liveLast.close).toBeGreaterThan(0.00015);
  });

  it("gold with a stale spot keeps the last basis and the perpetual note does not flip back", async () => {
    process.env.MARKET_DATA_PROVIDER = "okx";
    const m5 = Math.floor(Date.now() / 300_000) * 300;
    const okx = (ts: number) => json({ code: "0", data: [[String(ts * 1000), "3790", "3792", "3789", "3791", "5", "1", "1", "0"], [String((ts - 300) * 1000), "3788", "3791", "3787", "3790", "7", "1", "1", "1"]] });
    const sqGold = (bid: number, ts: number) => [{ spreadProfilePrices: [{ spreadProfile: "prime", bid, ask: bid + 0.4 }], ts }];
    let spotNow: unknown = sqGold(3776.45, Date.now());
    handler = (url) => url.includes("swissquote") ? json(spotNow) : okx(m5);
    const a = await getCandles("XAUUSD", "5m", undefined, { tail: true });
    expect(a.adjusted).toBe("spot-basis");
    __resetMarketCaches(false);
    spotNow = sqGold(3776.45, Date.now() - 3600_000);
    const b = await getCandles("XAUUSD", "5m", undefined, { tail: true });
    expect(b.adjusted).toBe("spot-basis");
    expect(b.note).toBe("Perpetual data adjusted to spot");
    expect(b.candles[0].close).toBeCloseTo(a.candles[0].close, 2);
    expect(b.candles[1].close).toBeCloseTo(3791 + (3776.45 - 3791), 2);
  });

  it("no basis ever learned and spot stale: series stays raw (no invented shift)", async () => {
    process.env.MARKET_DATA_PROVIDER = "kraken";
    const m = minute();
    handler = (url) => url.includes("swissquote") ? json(SQ(1.0890, Date.now() - 60_000)) : url.includes("kraken") ? kraken(krakenRows(3, m)) : json({}, 500);
    const r = await getCandles("EURUSD", "1m", undefined, { tail: true });
    expect(r.adjusted).toBeUndefined();
    expect(r.note).toBe(KRAKEN_NOTE);
  });

  it("history: first page from Kraken (shifted), pages beyond its window fall back to Yahoo with the same level", async () => {
    process.env.MARKET_DATA_PROVIDER = "kraken";
    const m = minute();
    const oldest = m - 719 * 60;
    handler = (url) => {
      if (url.includes("swissquote")) return json(SQ(1.0890));
      if (url.includes("kraken")) return kraken(krakenRows(720, m));
      if (url.includes("yahoo")) {
        const u = new URL(url);
        const end = Number(u.searchParams.get("period2"));
        return json(yahooFx(500, end, 1.0905));
      }
      return json({}, 500);
    };
    const p1 = await getCandles("EURUSD", "1m");
    expect(p1.source).toBe("Kraken");
    expect(p1.candles.length).toBe(500);
    expect(p1.hasMore).toBe(true);
    expect(p1.adjusted).toBe("spot-basis");
    expect(p1.candles[p1.candles.length - 1].close).toBe(1.089);
    const p2 = await getCandles("EURUSD", "1m", p1.candles[0].time - 1);
    expect(p2.source).toBe("Kraken");
    expect(p2.candles.length).toBe(220);
    expect(p2.candles[p2.candles.length - 1].time).toBeLessThan(p1.candles[0].time);
    expect(p2.hasMore).toBe(true);
    // پنجره‌ی کراکن تموم شد: یاهو، با basis خودش به همون سطح bid
    const p3 = await getCandles("EURUSD", "1m", oldest - 1);
    expect(p3.source).toBe("Yahoo Finance");
    expect(p3.candles.length).toBeGreaterThan(0);
    expect(p3.adjusted).toBe("spot-basis");
    expect(Math.abs(p3.candles[p3.candles.length - 1].close - p1.candles[0].close)).toBeLessThan(0.0003);
  });

  it("history page falls back to Yahoo when Kraken errors, and Kraken is not marked down by an empty out-of-window page", async () => {
    process.env.MARKET_DATA_PROVIDER = "kraken";
    const m = minute();
    handler = (url) => url.includes("swissquote") ? json(SQ(1.0890)) : url.includes("kraken") ? json({ error: ["EGeneral:Internal error"], result: {} }) : json(yahooFx(300, m - 3600, 1.0905));
    const p = await getCandles("EURUSD", "1h", m - 7200);
    expect(p.source).toBe("Yahoo Finance");
    expect(p.candles.length).toBeGreaterThan(0);
  });

  it("2m is aggregated from Kraken 1m candles (non-native timeframe)", async () => {
    process.env.MARKET_DATA_PROVIDER = "kraken";
    const m = minute();
    handler = (url) => url.includes("swissquote") ? json(SQ(1.0890)) : url.includes("kraken") ? kraken(krakenRows(40, m)) : json({}, 500);
    const r = await getCandles("EURUSD", "2m");
    expect(r.source).toBe("Kraken");
    expect(r.candles.length).toBeGreaterThan(10);
    for (const c of r.candles) expect(c.time % 120).toBe(0);
    expect(calls.some((c) => /interval=1(&|$)/.test(c))).toBe(true);
  });

  it("daily and higher never touch Kraken", async () => {
    process.env.MARKET_DATA_PROVIDER = "kraken";
    handler = (url) => url.includes("swissquote") ? json(SQ(1.0890)) : url.includes("kraken") ? kraken([]) : json(yahooFx(5, minute() - 86400 * 2, 1.0905));
    const r = await getCandles("EURUSD", "1D");
    expect(r.source).toBe("Yahoo Finance");
    expect(calls.some((c) => c.includes("kraken"))).toBe(false);
  });
});
