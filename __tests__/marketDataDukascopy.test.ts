import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { findSymbol, MARKET_SYMBOLS } from "@/lib/marketData/catalog";
import { dukascopyInstrument } from "@/lib/marketData/symbolMap";
import { providerOrder } from "@/lib/marketData/routing";
import {
  DUKASCOPY_FORMING_SOURCE, DUKASCOPY_INTERVAL, dukascopyProvider, dukascopyUrl, mergeForming, parseDukascopyCandles, parseDukascopyJsonp,
} from "@/lib/marketData/providers/dukascopy";
import { providerHealth } from "@/lib/marketData/health";
import { __resetMarketCaches, chainFor, getCandles } from "@/lib/marketData/server";
import { TF_SECONDS, TIMEFRAMES } from "@/lib/marketData/types";
import { NATIVE_TFS } from "@/lib/marketData/timeframes";

const sym = (c: string) => findSymbol(c)!;

describe("dukascopy jsonp and rows", () => {
  it("strips the callback and parses rows (ms to s, ascending, unique)", () => {
    const rows = parseDukascopyJsonp('_cb([[1796900820000,1.08716,1.08717,1.08696,1.087,216.95],[1796900760000,1.08725,1.08728,1.08712,1.08717,495.79],[1796900760000,1.08725,1.08728,1.08712,1.08717,495.79]]);')!;
    const c = parseDukascopyCandles(rows);
    expect(c.map((x) => x.time)).toEqual([1796900760, 1796900820]);
    expect(c[0]).toEqual({ time: 1796900760, open: 1.08725, high: 1.08728, low: 1.08712, close: 1.08717, volume: 495.79 });
  });
  it("rejects non-jsonp, error objects and bad json; [null] is just empty", () => {
    expect(parseDukascopyJsonp('{"error": "Too Many Requests (Bot blocked)"}')).toBeNull();
    expect(parseDukascopyJsonp("<html>x</html>")).toBeNull();
    expect(parseDukascopyJsonp("_cb([[1,2)")).toBeNull();
    expect(parseDukascopyJsonp("_cb({})")).toBeNull();
    expect(parseDukascopyJsonp("alert(1);foo(2)")).toBeNull();
    expect(parseDukascopyCandles(parseDukascopyJsonp("_cb([null]);")!)).toEqual([]);
    expect(parseDukascopyJsonp("_cb([]);")).toEqual([]);
  });
  it("drops invalid rows and omits zero volume", () => {
    const c = parseDukascopyCandles([
      [1000000, 1, 2, 0.5, 1.5, 0], [2000000, "x", 2, 1, 1, 1], [3000000, 1, 0.5, 2, 1, 1], [4000000, -1, 2, 1, 1, 1], [5000000, 1, 2], "junk", null, [0, 1, 2, 1, 1, 1],
    ]);
    expect(c).toEqual([{ time: 1000, open: 1, high: 2, low: 0.5, close: 1.5 }]);
  });
});

describe("dukascopy intervals and url", () => {
  it("maps exactly the natively served timeframes (the rest are aggregated server side)", () => {
    expect(DUKASCOPY_INTERVAL).toEqual({
      "1s": "1SEC", "10s": "10SEC", "30s": "30SEC", "1m": "1MIN", "5m": "5MIN", "10m": "10MIN", "15m": "15MIN", "30m": "30MIN",
      "1h": "1HOUR", "4h": "4HOUR", "1D": "1DAY", "1W": "1WEEK", "1M": "1MONTH",
    });
    expect(Object.keys(DUKASCOPY_INTERVAL).sort()).toEqual([...NATIVE_TFS.dukascopy].sort());
  });
  it("forming bars come from a strictly finer timeframe (1m has none)", () => {
    expect(DUKASCOPY_FORMING_SOURCE["1m"]).toBeUndefined();
    for (const tf of TIMEFRAMES) { const f = DUKASCOPY_FORMING_SOURCE[tf]; if (f) expect(TF_SECONDS[f]).toBeLessThan(TF_SECONDS[tf]); }
  });
  it("builds a BID url with the exclusive timestamp and a capped limit", () => {
    const u = new URL(dukascopyUrl("EUR/USD", "1h", { limit: 999999, timestampMs: 1796896800000 }));
    expect(u.origin + u.pathname).toBe("https://freeserv.dukascopy.com/2.0/");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      path: "chart/json3", instrument: "EUR/USD", offer_side: "B", interval: "1HOUR", time_direction: "P", timestamp: "1796896800000", jsonp: "_cb", limit: "5000",
    });
  });
});

describe("dukascopy symbol mapping", () => {
  it("maps forex pairs, metals, indices and energy that were verified", () => {
    expect(dukascopyInstrument(sym("EURUSD"))).toBe("EUR/USD");
    expect(dukascopyInstrument(sym("USDJPY"))).toBe("USD/JPY");
    expect(dukascopyInstrument(sym("XAUUSD"))).toBe("XAU/USD");
    expect(dukascopyInstrument(sym("XAGUSD"))).toBe("XAG/USD");
    expect(dukascopyInstrument(sym("US500"))).toBe("USA500.IDX/USD");
    expect(dukascopyInstrument(sym("NAS100"))).toBe("USATECH.IDX/USD");
    expect(dukascopyInstrument(sym("US30"))).toBe("USA30.IDX/USD");
    expect(dukascopyInstrument(sym("GER40"))).toBe("DEU.IDX/EUR");
    expect(dukascopyInstrument(sym("USOIL"))).toBe("LIGHT.CMD/USD");
    expect(dukascopyInstrument(sym("UKOIL"))).toBe("BRENT.CMD/USD");
    expect(dukascopyInstrument(sym("NGAS"))).toBe("GAS.CMD/USD");
  });
  it("leaves unverified symbols to the old chain", () => {
    for (const c of ["USDINR", "USDBRL", "USDKRW", "USDVND", "XPTUSD", "XPDUSD", "US2000", "HEATOIL", "SUGAR", "WHEAT", "ALUMINUM", "BTCUSD", "AAPL"]) {
      expect(dukascopyInstrument(sym(c)), c).toBeNull();
    }
  });
  it("every mapped symbol resolves to a base/quote style instrument name", () => {
    let n = 0;
    for (const s of MARKET_SYMBOLS) {
      const i = dukascopyInstrument(s);
      if (!i) continue;
      n++;
      expect(i).toMatch(/^[A-Za-z0-9.]+\/[A-Z]{3}$/);
    }
    expect(n).toBeGreaterThan(70);
  });
});

describe("dukascopy routing", () => {
  const env = { oanda: true, twelvedata: true };
  it("candles: Dukascopy right after OANDA and before Twelve Data / perps / Yahoo", () => {
    expect(providerOrder("forex", env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "kraken", "yahoofx", "yahoo"]);
    expect(providerOrder("metals", env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "okx", "hyperliquid", "gate", "yahoo"]);
    expect(providerOrder("energy", env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "okx", "hyperliquid", "gate", "yahoo"]);
    expect(providerOrder("indices", env)).toEqual(["mtfeed", "oanda", "dukascopy", "twelvedata", "hyperliquid", "okx", "gate", "yahoo"]);
    expect(providerOrder("forex", { oanda: false, twelvedata: false })).toEqual(["mtfeed", "dukascopy", "kraken", "yahoofx", "yahoo"]);
  });
  it("never used for quotes, crypto or stocks", () => {
    expect(providerOrder("forex", env, "quotes")).toEqual(["mtfeed", "oanda", "swissquote", "twelvedata", "yahoo"]);
    expect(providerOrder("crypto", env)).toEqual(["binance", "yahoo"]);
    expect(providerOrder("stocks", env)).toEqual(["mtfeed", "twelvedata", "hyperliquid", "okx", "gate", "yahoo"]);
  });
  it("chainFor keeps it only for mapped symbols", () => {
    const e = {} as unknown as NodeJS.ProcessEnv;
    expect(chainFor(sym("EURUSD"), e).map((p) => p.id)).toEqual(["dukascopy", "kraken", "yahoofx", "yahoo"]); // کراکن فقط EURUSD و GBPUSD
    expect(chainFor(sym("XAUUSD"), e).map((p) => p.id)).toEqual(["dukascopy", "okx", "hyperliquid", "gate", "yahoo"]);
    expect(chainFor(sym("XPTUSD"), e).map((p) => p.id)).toEqual(["okx", "hyperliquid", "gate", "yahoo"]);
    expect(chainFor(sym("USDINR"), e).map((p) => p.id)).toEqual(["yahoo"]);
    expect(chainFor(sym("EURUSD"), e, "quotes").map((p) => p.id)).toEqual(["swissquote", "yahoo"]);
  });
  it("is a real spot source: not proxy, no spot basis", () => {
    expect(dukascopyProvider.spotBasis).toBeFalsy();
    expect(dukascopyProvider.describe(sym("EURUSD"))).toMatchObject({ source: "Dukascopy", isProxy: false });
  });
});

describe("mergeForming", () => {
  const bar = (time: number, o: number, h: number, l: number, c: number, volume = 1) => ({ time, open: o, high: h, low: l, close: c, volume });
  it("appends buckets after the last real bar built from finer bars", () => {
    const base = [bar(0, 1, 2, 1, 2), bar(3600, 2, 3, 2, 3)];
    const fine = [bar(3600, 2, 3, 2, 3), bar(7200, 3, 4, 3, 3.5), bar(7260, 3.5, 5, 3.4, 4.5), bar(7320, 4.5, 4.6, 4, 4.2)];
    const out = mergeForming(base, fine, "1h", 3600);
    expect(out.length).toBe(3);
    expect(out[2]).toEqual({ time: 7200, open: 3, high: 5, low: 3, close: 4.2, volume: 3 });
    expect(out[1]).toBe(base[1]);
  });
  it("does nothing when the market is closed (no finer bars after the last real bar)", () => {
    const base = [bar(3600, 2, 3, 2, 3)];
    expect(mergeForming(base, [bar(3600, 2, 3, 2, 3)], "1h", 0)).toEqual(base);
    expect(mergeForming(base, [], "1h", 0)).toBe(base);
  });
  it("ignores finer bars older than sinceSec", () => {
    const out = mergeForming([bar(0, 1, 1, 1, 1)], [bar(3600, 2, 2, 2, 2), bar(10800, 5, 5, 5, 5)], "1h", 7200);
    expect(out.map((c) => c.time)).toEqual([0, 10800]);
  });
});

// ── fetch ساختگی ──
describe("dukascopy provider and server with a stubbed upstream", () => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const text = (b: string, status = 200) => new Response(b, { status });
  let handler: (u: URL) => Response;
  const row = (t: number, base: number) => `[${t * 1000},${base},${base + 0.0005},${base - 0.0005},${base + 0.0002},10]`;

  beforeEach(() => {
    calls.length = 0;
    __resetMarketCaches();
    delete process.env.OANDA_API_TOKEN;
    delete process.env.TWELVEDATA_API_KEY;
    delete process.env.MARKET_DATA_PROVIDER;
    delete process.env.MARKET_DATA_DISABLE;
    vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
      if (url.includes("swissquote")) return new Response("[]", { status: 503 });
      return handler(new URL(url));
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); __resetMarketCaches(); });

  it("sends Referer + User-Agent, pages with the exclusive timestamp and reports hasMore", async () => {
    const to = 1796896800;
    handler = (u) => {
      const ts = Number(u.searchParams.get("timestamp")) / 1000;
      const n = Number(u.searchParams.get("limit"));
      const rows = Array.from({ length: n }, (_, i) => row(ts - 3600 * (i + 1), 1.08)).join(",");
      return text(`_cb([${rows}]);`);
    };
    const r = await dukascopyProvider.candles({ symbol: sym("EURUSD"), tf: "1h", to, limit: 4 });
    expect(r.candles.map((c) => c.time)).toEqual([to - 4 * 3600, to - 3 * 3600, to - 2 * 3600, to - 3600]);
    expect(r.hasMore).toBe(true);
    expect(calls.length).toBe(1); // صفحه‌ی قدیمی‌تر کندل در حال شکل‌گیری نمی‌خواد
    const h = calls[0].headers;
    expect(h["Referer"]).toContain("freeserv.dukascopy.com");
    expect(h["User-Agent"]).toBeTruthy();
    expect(new URL(calls[0].url).searchParams.get("timestamp")).toBe(String(to * 1000));
  });

  it("short page means no more history", async () => {
    handler = () => text(`_cb([${row(1796893200, 1.08)}]);`);
    const r = await dukascopyProvider.candles({ symbol: sym("EURUSD"), tf: "1h", to: 1796896800, limit: 10 });
    expect(r.hasMore).toBe(false);
  });

  it("latest page adds a forming bar from 1m data and a failing finer request does not break it", async () => {
    const now = Math.floor(Date.now() / 1000);
    const hour = Math.floor(now / 3600) * 3600;
    handler = (u) => {
      if (u.searchParams.get("interval") === "1HOUR") return text(`_cb([${row(hour - 3600, 1.08)},${row(hour - 7200, 1.07)}]);`);
      return text(`_cb([${row(hour + 60, 1.09)},${row(hour, 1.085)}]);`);
    };
    const r = await dukascopyProvider.candles({ symbol: sym("EURUSD"), tf: "1h", limit: 500 });
    expect(r.candles.map((c) => c.time)).toEqual([hour - 7200, hour - 3600, hour]);
    expect(r.candles[2].open).toBe(1.085);
    // خطای درخواست ریزتر: فقط بدون کندل در حال شکل‌گیری
    handler = (u) => (u.searchParams.get("interval") === "1HOUR" ? text(`_cb([${row(hour - 3600, 1.08)}]);`) : text("{}", 500));
    const r2 = await dukascopyProvider.candles({ symbol: sym("EURUSD"), tf: "1h", limit: 500 });
    expect(r2.candles.map((c) => c.time)).toEqual([hour - 3600]);
  });

  it("retries once on a transient failure (timeout style error or 5xx) before giving up", async () => {
    let n = 0;
    handler = () => (++n === 1 ? text("{}", 503) : text(`_cb([${row(1796896740, 1.08)}]);`));
    const r = await dukascopyProvider.candles({ symbol: sym("EURUSD"), tf: "1h", to: 1796896800, limit: 5 });
    expect(r.candles.length).toBe(1);
    expect(n).toBe(2);
    // 429 (bot block) is not retried
    n = 0;
    handler = () => { n++; return text("{}", 429); };
    await expect(dukascopyProvider.candles({ symbol: sym("EURUSD"), tf: "1h", to: 1796896800, limit: 5 })).rejects.toMatchObject({ status: 429 });
    expect(n).toBe(1);
  });

  it("server: a first-try Dukascopy failure is retried and sub-hour FX does not fall to Yahoo", async () => {
    const m = Math.floor(Date.now() / 60_000) * 60;
    let n = 0;
    handler = (u) => {
      if (u.hostname.includes("dukascopy")) return ++n === 1 ? text("{}", 502) : text(`_cb([${row(m - 60, 1.0871)},${row(m - 120, 1.0872)}]);`);
      throw new Error("yahoo must not be called");
    };
    const r = await getCandles("EURUSD", "1m");
    expect(r.source).toBe("Dukascopy");
    expect(calls.some((c) => c.url.includes("yahoo"))).toBe(false);
  });

  it("server: an empty Dukascopy page does not blacklist the symbol for an hour", async () => {
    process.env.MARKET_DATA_DISABLE = "yahoofx"; // these tests are about the plain Yahoo spot fallback
    const m = Math.floor(Date.now() / 60_000) * 60;
    const yahoo = { chart: { result: [{ meta: {}, timestamp: [m - 60], indicators: { quote: [{ open: [1.08], high: [1.09], low: [1.07], close: [1.085], volume: [1] }] } }] } };
    handler = (u) => (u.hostname.includes("dukascopy") ? text("_cb([null]);") : new Response(JSON.stringify(yahoo), { status: 200 }));
    expect((await getCandles("EURUSD", "1m")).source).toBe("Yahoo Finance");
    expect(providerHealth.isDown("dukascopy|EURUSD")).toBe(true); // کوتاه‌مدت
    providerHealth.clear();
    handler = () => text(`_cb([${row(m - 60, 1.0871)}]);`);
    __resetMarketCaches();
    expect((await getCandles("EURUSD", "1m")).source).toBe("Dukascopy");
  });

  it("server: a derived timeframe (3m) is aggregated from native 1m Dukascopy bars", async () => {
    const m = Math.floor(Date.now() / 180_000) * 180;
    handler = (u) => {
      expect(u.searchParams.get("interval")).toBe("1MIN");
      return text(`_cb([${[5, 4, 3, 2, 1].map((i) => row(m - 60 * i, 1.08 + i / 1000)).join(",")}]);`);
    };
    const r = await getCandles("EURUSD", "3m");
    expect(r.source).toBe("Dukascopy");
    expect(r.candles.every((c) => c.time % 180 === 0)).toBe(true);
  });

  it("bot block (429) and garbage bodies raise provider errors", async () => {
    handler = () => text('{"error": "Too Many Requests (Bot blocked)"}', 429);
    await expect(dukascopyProvider.candles({ symbol: sym("EURUSD"), tf: "1m", limit: 3 })).rejects.toMatchObject({ status: 429 });
    handler = () => text("<html></html>");
    await expect(dukascopyProvider.candles({ symbol: sym("EURUSD"), tf: "1m", limit: 3 })).rejects.toThrow();
  });

  it("server: forex candles come from Dukascopy unlabelled as proxy, never spot-shifted; falls back to Yahoo on failure", async () => {
    process.env.MARKET_DATA_DISABLE = "yahoofx"; // these tests are about the plain Yahoo spot fallback
    const now = Math.floor(Date.now() / 1000);
    const m = Math.floor(now / 60) * 60;
    handler = () => text(`_cb([${row(m - 60, 1.0871)},${row(m - 120, 1.0872)}]);`);
    const r = await getCandles("EURUSD", "1m");
    expect(r).toMatchObject({ source: "Dukascopy", sourceSymbol: "Dukascopy EUR/USD" });
    expect(r.isProxy).toBeUndefined();
    expect(r.adjusted).toBeUndefined();
    expect(r.basis).toBeUndefined();
    __resetMarketCaches(); calls.length = 0;
    const yahoo = { chart: { result: [{ meta: {}, timestamp: [m - 60], indicators: { quote: [{ open: [1.08], high: [1.09], low: [1.07], close: [1.085], volume: [1] }] } }] } };
    handler = (u) => (u.hostname.includes("dukascopy") ? text("{}", 500) : new Response(JSON.stringify(yahoo), { status: 200 }));
    const r2 = await getCandles("EURUSD", "1m");
    expect(r2.source).toBe("Yahoo Finance");
    // منبع علامت‌خورده (مثلا بعد از 429) تا پایان مهلت کنار گذاشته می‌شه
    __resetMarketCaches(); calls.length = 0;
    providerHealth.markDown("dukascopy", 60_000);
    handler = (u) => (u.hostname.includes("dukascopy") ? text(`_cb([${row(m - 60, 1.0871)}]);`) : new Response(JSON.stringify(yahoo), { status: 200 }));
    expect((await getCandles("EURUSD", "1m")).source).toBe("Yahoo Finance");
    expect(calls.some((c) => c.url.includes("dukascopy"))).toBe(false);
  });
});

describe("applyLiveBar", () => {
  const mk = (time: number, o: number, h: number, l: number, c: number) => ({ time, open: o, high: h, low: l, close: c, volume: 5 });
  const now = 1_700_000_000 - (1_700_000_000 % 60) + 25;
  const bucket = now - 25;

  it("merges into the last bar when it is the current bucket", async () => {
    const { applyLiveBar } = await import("@/lib/marketData/aggregate");
    const c = [mk(bucket - 60, 1, 1.2, 0.9, 1.1), mk(bucket, 1.1, 1.105, 1.095, 1.1)];
    const r = applyLiveBar(c, "1m", 1.11, now, 5);
    expect(r.candles).toHaveLength(2);
    expect(r.candles[1]).toMatchObject({ time: bucket, open: 1.1, high: 1.11, low: 1.095, close: 1.11 });
    expect(r.candles[0]).toBe(c[0]);
    expect(c[1].close).toBe(1.1);
  });

  it("appends a forming bar opening at previous close and tracks high/low across calls", async () => {
    const { applyLiveBar } = await import("@/lib/marketData/aggregate");
    const c = [mk(bucket - 60, 1, 1.2, 0.9, 1.1)];
    const a = applyLiveBar(c, "1m", 1.12, now, 5);
    expect(a.candles[1]).toMatchObject({ time: bucket, open: 1.1, high: 1.12, low: 1.1, close: 1.12, volume: 0 });
    const b = applyLiveBar(c, "1m", 1.08, now + 3, 5, a.state);
    expect(b.candles[1]).toMatchObject({ open: 1.1, high: 1.12, low: 1.08, close: 1.08 });
    const d = applyLiveBar(c, "1m", 1.1, now + 6, 5, b.state);
    expect(d.candles[1]).toMatchObject({ high: 1.12, low: 1.08, close: 1.1 });
  });

  it("opens at bid when there is a gap, and ignores stale state of another bucket", async () => {
    const { applyLiveBar } = await import("@/lib/marketData/aggregate");
    const c = [mk(bucket - 180, 1, 1.2, 0.9, 1.1)];
    const old = { bucket: bucket - 60, open: 9, high: 9, low: 9, close: 9 };
    const r = applyLiveBar(c, "1m", 1.11, now, 5, old);
    expect(r.candles[1]).toMatchObject({ open: 1.11, high: 1.11, low: 1.11 });
  });

  it("skips on market closed, far price, bad bid, or future last bar", async () => {
    const { applyLiveBar } = await import("@/lib/marketData/aggregate");
    const stale = [mk(bucket - 3 * 60 - 3600 - 60, 1, 1, 1, 1)];
    expect(applyLiveBar(stale, "1m", 1, now, 5).candles).toBe(stale);
    const c = [mk(bucket - 60, 1, 1, 1, 1)];
    expect(applyLiveBar(c, "1m", 1.03, now, 5).candles).toBe(c);
    expect(applyLiveBar(c, "1m", NaN, now, 5).candles).toBe(c);
    const fut = [mk(bucket + 60, 1, 1, 1, 1)];
    expect(applyLiveBar(fut, "1m", 1, now, 5).candles).toBe(fut);
  });

  it("uses monday/month alignment for W and M", async () => {
    const { applyLiveBar } = await import("@/lib/marketData/aggregate");
    const t = Date.UTC(2026, 11, 10, 12) / 1000; // Thursday
    const monday = Date.UTC(2026, 11, 7) / 1000;
    const r = applyLiveBar([mk(monday - 604800, 1, 1, 1, 1)], "1W", 1.01, t, 5);
    expect(r.candles[1].time).toBe(monday);
    const m = applyLiveBar([mk(Date.UTC(2026, 10, 1) / 1000, 1, 1, 1, 1)], "1M", 1.01, t, 5);
    expect(m.candles[1].time).toBe(Date.UTC(2026, 11, 1) / 1000);
  });
});
