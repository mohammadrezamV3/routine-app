import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { findSymbol, MARKET_SYMBOLS } from "@/lib/marketData/catalog";
import { gateContract, hyperliquidCoin, okxSwap } from "@/lib/marketData/symbolMap";
import { OKX_BAR, okxCandlesUrl, okxProvider, parseOkxCandles } from "@/lib/marketData/providers/okx";
import { HL_INTERVAL, hyperliquidProvider, hyperliquidRange, parseHyperliquidCandles } from "@/lib/marketData/providers/hyperliquid";
import { GATE_INTERVAL, gateProvider, gateUrl, parseGateCandles } from "@/lib/marketData/providers/gate";
import { adjustedNote } from "@/lib/marketData/spotBasis";
import { BASE_TIMEFRAMES as TIMEFRAMES } from "@/lib/marketData/types";
import { providerHealth } from "@/lib/marketData/health";
import { __resetMarketCaches, getCandles } from "@/lib/marketData/server";

const sym = (c: string) => findSymbol(c)!;

// فیکسچر OKX (تازه‌ترین اول، ردیف آخر = confirm؛ یکی ناتاییدشده وسط، یکی تکراری، یکی خراب)
const OKX_ROWS = {
  code: "0", msg: "",
  data: [
    ["1796820600000", "3782.1", "3783.0", "3781.5", "3782.8", "120", "1.2", "1", "0"], // کندل در حال شکل‌گیری (آخر) می‌مونه
    ["1796820300000", "3781.0", "3782.5", "3780.9", "3782.1", "300", "3", "1", "0"], // ناتاییدشده و آخر نیست => حذف
    ["1796820000000", "3780.0", "3781.4", "3779.9", "3781.0", "200", "2", "1", "1"],
    ["1796820000000", "3780.0", "3781.4", "3779.9", "3781.0", "200", "2", "1", "1"], // تکراری
    ["1796819700000", "x", "3781.4", "3779.9", "3781.0", "200", "2", "1", "1"], // خراب
    ["1796819400000", "3779.0", "3780.5", "3778.8", "3780.0", "0", "0", "0", "1"], // حجم صفر => بدون volume
  ],
};

describe("okx parsing and urls", () => {
  it("sorts ascending, dedupes, drops non-finite and unconfirmed non-last bars", () => {
    const c = parseOkxCandles(OKX_ROWS);
    expect(c.map((x) => x.time)).toEqual([1796819400, 1796820000, 1796820600].filter((t) => t !== 1796820300));
    expect(c[0]).toEqual({ time: 1796819400, open: 3779, high: 3780.5, low: 3778.8, close: 3780 });
    expect(c[1].volume).toBe(200);
    expect(c[2].close).toBe(3782.8);
  });
  it("tolerates garbage", () => {
    expect(parseOkxCandles(null)).toEqual([]);
    expect(parseOkxCandles({ data: "x" })).toEqual([]);
    expect(parseOkxCandles({ data: [null, 5, []] })).toEqual([]);
  });
  it("uses UTC variants for D/W/M and builds recent/history urls with caps", () => {
    expect(OKX_BAR["1D"]).toBe("1Dutc");
    expect(OKX_BAR["1W"]).toBe("1Wutc");
    expect(OKX_BAR["1M"]).toBe("1Mutc");
    expect(OKX_BAR["1h"]).toBe("1H");
    expect(okxCandlesUrl("recent", "XAU-USDT-SWAP", "5m", { limit: 900 })).toBe("https://www.okx.com/api/v5/market/candles?instId=XAU-USDT-SWAP&bar=5m&limit=300");
    expect(okxCandlesUrl("history", "XAU-USDT-SWAP", "1m", { limit: 900, afterMs: 1796820000000 })).toBe("https://www.okx.com/api/v5/market/history-candles?instId=XAU-USDT-SWAP&bar=1m&limit=100&after=1796820000000");
    for (const tf of TIMEFRAMES) expect(OKX_BAR[tf], tf).toBeTruthy();
  });
});

describe("hyperliquid parsing and range", () => {
  const rows = [
    { t: 1796820300000, T: 1796820599999, s: "xyz:GOLD", i: "5m", o: "3781.0", c: "3782.1", h: "3782.5", l: "3780.9", v: "12.5", n: 40 },
    { t: 1796820000000, T: 1796820299999, s: "xyz:GOLD", i: "5m", o: "3780.0", c: "3781.0", h: "3781.4", l: "3779.9", v: "0", n: 0 },
    { t: 1796820000000, T: 1796820299999, s: "xyz:GOLD", i: "5m", o: "3780.0", c: "3781.0", h: "3781.4", l: "3779.9", v: "0", n: 0 },
    { t: 1796819700000, o: "NaN", c: "1", h: "1", l: "1", v: "1" },
  ];
  it("sorts ascending, dedupes by time, drops invalid and zero volume", () => {
    const c = parseHyperliquidCandles(rows);
    expect(c.map((x) => x.time)).toEqual([1796820000, 1796820300]);
    expect(c[0].volume).toBeUndefined();
    expect(c[1]).toEqual({ time: 1796820300, open: 3781, high: 3782.5, low: 3780.9, close: 3782.1, volume: 12.5 });
    expect(parseHyperliquidCandles({})).toEqual([]);
  });
  it("range ends just before `to` and spans enough bars", () => {
    const r = hyperliquidRange("5m", 500, 1796820000, 1796830000000);
    expect(r.endTime).toBe(1796820000 * 1000 - 1);
    expect(r.endTime - r.startTime).toBeGreaterThanOrEqual(502 * 300_000);
    const now = hyperliquidRange("1h", 3, undefined, 1796830000000);
    expect(now.endTime).toBe(1796830000000);
    for (const tf of TIMEFRAMES) expect(HL_INTERVAL[tf], tf).toBeTruthy();
    expect(HL_INTERVAL["1D"]).toBe("1d");
  });
});

describe("gate parsing and urls", () => {
  it("parses string OHLC, sorts and dedupes", () => {
    const c = parseGateCandles([
      { t: 1796821200, o: "89.6", h: "89.81", l: "89.54", c: "89.63", v: 516262 },
      { t: 1796817600, o: "89.38", h: "89.65", l: "89.26", c: "89.61", v: 0 },
      { t: 1796817600, o: "89.38", h: "89.65", l: "89.26", c: "89.61", v: 0 },
      { t: 1796814000, o: "0", h: "0", l: "0", c: "0", v: 0 },
    ]);
    expect(c.map((x) => x.time)).toEqual([1796817600, 1796821200]);
    expect(c[0].volume).toBeUndefined();
    expect(c[1].volume).toBe(516262);
  });
  it("recent uses limit, older uses from/to (never both) and 1M is unsupported natively", () => {
    const recent = new URL(gateUrl("XAU_USDT", "5m", { limit: 500 }));
    expect(recent.searchParams.get("limit")).toBe("500");
    expect(recent.searchParams.has("from")).toBe(false);
    const old = new URL(gateUrl("XAU_USDT", "1h", { limit: 100, to: 1796820000 }));
    expect(old.searchParams.has("limit")).toBe(false);
    expect(old.searchParams.get("to")).toBe(String(1796820000 - 1));
    expect(Number(old.searchParams.get("from"))).toBeLessThan(1796820000 - 100 * 3600);
    expect(GATE_INTERVAL["1W"]).toBe("7d");
    expect(GATE_INTERVAL["1M"]).toBeUndefined();
  });
});

describe("perp symbol maps", () => {
  it("maps metals, energy, indices on each provider", () => {
    expect([okxSwap(sym("XAUUSD")), hyperliquidCoin(sym("XAUUSD")), gateContract(sym("XAUUSD"))]).toEqual(["XAU-USDT-SWAP", "xyz:GOLD", "XAU_USDT"]);
    expect([okxSwap(sym("XAGUSD")), hyperliquidCoin(sym("XAGUSD")), gateContract(sym("XAGUSD"))]).toEqual(["XAG-USDT-SWAP", "xyz:SILVER", "XAG_USDT"]);
    expect([okxSwap(sym("USOIL")), hyperliquidCoin(sym("USOIL")), gateContract(sym("USOIL"))]).toEqual(["CL-USDT-SWAP", "xyz:CL", "CL_USDT"]);
    expect(hyperliquidCoin(sym("UKOIL"))).toBe("xyz:BRENTOIL");
    expect(okxSwap(sym("US500"))).toBe("US500-USDT-SWAP");
    expect(hyperliquidCoin(sym("US500"))).toBe("xyz:SP500");
    expect([okxSwap(sym("NAS100")), hyperliquidCoin(sym("NAS100")), gateContract(sym("NAS100"))]).toEqual(["US100-USDT-SWAP", "xyz:XYZ100", "NAS100_USDT"]);
    expect(okxSwap(sym("AAPL"))).toBe("AAPL-USDT-SWAP");
    expect(hyperliquidCoin(sym("TSLA"))).toBe("xyz:TSLA");
    expect(gateContract(sym("NVDA"))).toBe("NVDA_USDT");
  });
  it("never maps forex, crypto or unverified instruments (Gate SPX is a meme coin, not the index)", () => {
    for (const c of ["EURUSD", "BTCUSD", "USDJPY"]) expect([okxSwap(sym(c)), hyperliquidCoin(sym(c)), gateContract(sym(c))], c).toEqual([null, null, null]);
    expect(gateContract(sym("US500"))).toBeNull();
    expect(gateContract(sym("US30"))).toBeNull();
    // سهامی که قیمتش با یاهو نخوند (CVX روی OKX/Gate) یا ابهام نام داره
    expect(okxSwap(sym("CVX"))).toBeNull();
    expect(gateContract(sym("F"))).toBeNull();
    expect(gateContract(sym("T"))).toBeNull();
    expect(hyperliquidCoin(sym("CVX"))).toBe("xyz:CVX");
  });
  it("all mapped catalog codes exist and are never crypto/forex", () => {
    const mapped = MARKET_SYMBOLS.filter((s) => okxSwap(s) || hyperliquidCoin(s) || gateContract(s));
    expect(mapped.length).toBeGreaterThan(60);
    expect(mapped.every((s) => s.category !== "forex" && s.category !== "crypto")).toBe(true);
  });
  it("providers are marked spotBasis and describe honestly", () => {
    for (const p of [okxProvider, hyperliquidProvider, gateProvider]) expect(p.spotBasis).toBe(true);
    expect(okxProvider.describe(sym("XAUUSD"))).toMatchObject({ source: "OKX", sourceSymbol: "OKX XAU-USDT-SWAP", isProxy: true, note: "Perpetual swap — differs from spot" });
    expect(hyperliquidProvider.describe(sym("US500"))).toMatchObject({ source: "Hyperliquid", isProxy: true, note: "Perpetual swap price" });
    expect(gateProvider.describe(sym("COPPER"))).toMatchObject({ source: "Gate.io", isProxy: true, note: "Perpetual swap price" });
    expect(adjustedNote("OKX")).toBe("Perpetual data adjusted to spot");
    expect(adjustedNote("Yahoo Finance")).toBe("Futures data adjusted to spot");
  });
});

// ── سرور با fetch ساختگی ──────────────────────────────────────────────
describe("perps through the server chain", () => {
  const saved = { ...process.env };
  const calls: { url: string; body?: string }[] = [];
  let handler: (url: string, body?: string) => Response;
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
  const SQ = (bid: number) => [{ spreadProfilePrices: [{ spreadProfile: "prime", bid, ask: bid + 0.4 }], ts: Date.now() }];

  beforeEach(() => {
    calls.length = 0;
    __resetMarketCaches();
    providerHealth.markDown("dukascopy", 600_000); // اینجا زنجیره‌ی پرپچوال سنجیده می‌شه؛ Dukascopy تو تست خودش
    delete process.env.OANDA_API_TOKEN;
    delete process.env.TWELVEDATA_API_KEY;
    delete process.env.MARKET_DATA_PROVIDER;
    vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? init.body : undefined;
      calls.push({ url, body });
      return handler(url, body);
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); process.env = { ...saved }; __resetMarketCaches(); });

  it("gold from OKX is shifted to Swissquote spot by a basis (forming close is not forced to the bid)", async () => {
    const t = Math.floor(Date.now() / 300_000) * 300;
    handler = (url) => url.includes("swissquote") ? json(SQ(3776.45))
      : json({ code: "0", data: [[String((t) * 1000), "3790", "3792", "3789", "3791", "5", "1", "1", "0"], [String((t - 300) * 1000), "3788", "3791", "3787", "3790", "7", "1", "1", "1"]] });
    const r = await getCandles("XAUUSD", "5m", undefined, { tail: true });
    expect(r).toMatchObject({ source: "OKX", isProxy: true, adjusted: "spot-basis", note: "Perpetual data adjusted to spot", bid: 3776.45 });
    expect(r.basis).toBeCloseTo(-14.55, 2);
    expect(r.candles[1].close).toBeCloseTo(3776.45, 2);
    expect(r.candles[0].close).toBeCloseTo(3790 + (3776.45 - 3791), 2);
    expect(calls.some((c) => c.url.includes("okx.com/api/v5/market/candles?instId=XAU-USDT-SWAP&bar=5m&limit=3"))).toBe(true);
  });

  it("history (first page) pages OKX in 300-bar chunks and older pages stay on the same source", async () => {
    const base = Math.floor(Date.now() / 300_000) * 300;
    handler = (url) => {
      if (url.includes("swissquote")) return json({}, 503);
      const u = new URL(url);
      const after = u.searchParams.get("after");
      const hi = after ? Number(after) / 1000 - 300 : base;
      const n = Number(u.searchParams.get("limit"));
      const data = Array.from({ length: n }, (_, i) => { const ts = (hi - i * 300) * 1000; return [String(ts), "100", "101", "99", "100.5", "1", "1", "1", "1"]; });
      return json({ code: "0", data });
    };
    const r = await getCandles("USOIL", "5m");
    expect(r.source).toBe("OKX");
    expect(r.candles.length).toBe(500);
    expect(r.hasMore).toBe(true);
    expect(r.adjusted).toBeUndefined(); // انرژی: basis نداره
    expect(r.note).toBe("Perpetual swap price");
    expect(calls.filter((c) => c.url.includes("okx.com")).length).toBe(2);
    const times = r.candles.map((c) => c.time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    // صفحه‌ی قدیمی‌تر: فقط همان منبع، بدون fallback
    calls.length = 0;
    handler = () => json({}, 500);
    await expect(getCandles("USOIL", "5m", base - 86400)).rejects.toThrow();
    expect(calls.every((c) => c.url.includes("okx.com"))).toBe(true);
  });

  it("falls back OKX → Hyperliquid for an index and posts the candleSnapshot body", async () => {
    const t = Math.floor(Date.now() / 3_600_000) * 3600;
    handler = (url) => url.includes("okx.com") ? json({}, 500)
      : json([{ t: (t - 3600) * 1000, T: t * 1000 - 1, o: "7200", c: "7210", h: "7215", l: "7195", v: "3", n: 1 }, { t: t * 1000, T: (t + 3600) * 1000 - 1, o: "7210", c: "7220", h: "7222", l: "7205", v: "1", n: 1 }]);
    const r = await getCandles("US500", "1h", undefined, { tail: true });
    // US500 زنجیره: hyperliquid → okx → ...
    expect(r).toMatchObject({ source: "Hyperliquid", sourceSymbol: "Hyperliquid xyz:SP500", isProxy: true, note: "Perpetual swap price" });
    expect(r.adjusted).toBeUndefined();
    const hl = calls.find((c) => c.url.includes("hyperliquid"))!;
    expect(JSON.parse(hl.body!)).toMatchObject({ type: "candleSnapshot", req: { coin: "xyz:SP500", interval: "1h" } });
  });

  it("OKX → Hyperliquid → Gate → Yahoo order for copper when everything above fails except Gate", async () => {
    const t = Math.floor(Date.now() / 3_600_000) * 3600;
    handler = (url) => url.includes("gateio") ? json([{ t: t - 3600, o: "5.6", h: "5.7", l: "5.5", c: "5.65", v: 10 }, { t, o: "5.65", h: "5.7", l: "5.6", c: "5.66", v: 5 }]) : json({}, 500);
    const r = await getCandles("COPPER", "1h", undefined, { tail: true });
    expect(r.source).toBe("Gate.io");
    expect(calls.map((c) => c.url).filter((u) => !u.includes("swissquote")).map((u) => (u.includes("okx") ? "okx" : u.includes("hyperliquid") ? "hl" : u.includes("gateio") ? "gate" : "other")).slice(0, 3)).toEqual(["okx", "hl", "gate"]);
    expect(calls.find((c) => c.url.includes("gateio"))!.url).toContain("contract=XCU_USDT");
  });

  it("OKX provider converts rows into the requested size", async () => {
    handler = () => json({ code: "0", data: [["1796820000000", "1", "2", "1", "2", "1", "1", "1", "1"]] });
    const res = await okxProvider.candles({ symbol: sym("XAUUSD"), tf: "1D", limit: 1 });
    expect(res.candles.length).toBe(1);
    expect(calls[0].url).toContain("bar=1Dutc");
  });
});
