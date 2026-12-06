import { describe, it, expect } from "vitest";
import { MARKET_SYMBOLS, SYMBOL_CODES, findSymbol, searchSymbols } from "@/lib/marketData/catalog";
import { aggregateCandles } from "@/lib/marketData/aggregate";
import { parseYahooChart } from "@/lib/marketData/yahooParse";
import { quoteFromChart } from "@/lib/marketData/providers/yahoo";
import { parseTwelveData, twelveSymbol } from "@/lib/marketData/providers/twelvedata";
import { ttlSecondsFor } from "@/lib/marketData/server";
import type { Candle } from "@/lib/marketData/types";

describe("catalog", () => {
  it("has exactly 250 unique symbols", () => {
    expect(MARKET_SYMBOLS.length).toBe(250);
    expect(new Set(SYMBOL_CODES).size).toBe(250);
    expect(new Set(MARKET_SYMBOLS.map((s) => s.providerSymbol)).size).toBe(250);
  });
  it("has enough symbols per category", () => {
    const n = (c: string) => MARKET_SYMBOLS.filter((s) => s.category === c).length;
    expect(n("forex")).toBeGreaterThanOrEqual(70);
    expect(n("crypto")).toBeGreaterThanOrEqual(30);
    expect(n("indices")).toBeGreaterThanOrEqual(22);
    expect(n("commodities")).toBeGreaterThanOrEqual(8);
    expect(n("stocks")).toBeGreaterThanOrEqual(100);
    expect(findSymbol("BRKB")!.providerSymbol).toBe("BRK-B");
  });
  it("digits and pip are sane", () => {
    for (const s of MARKET_SYMBOLS) {
      expect(s.providerSymbol).toBeTruthy();
      expect(s.digits).toBeGreaterThanOrEqual(0);
      expect(s.pip).toBeGreaterThanOrEqual(Math.pow(10, -s.digits) * 0.999);
    }
    expect(findSymbol("USDJPY")!.pip).toBe(0.01);
    expect(findSymbol("EURJPY")!.digits).toBe(3);
    expect(findSymbol("EURUSD")!.pip).toBe(0.0001);
    expect(findSymbol("XAUUSD")!.pip).toBe(0.1);
    expect(findSymbol("XAUUSD")!.providerSymbol).toBe("GC=F");
    expect(findSymbol("BTCUSD")!.providerSymbol).toBe("BTC-USD");
  });
  it("find and search", () => {
    expect(findSymbol("eur/usd")?.code).toBe("EURUSD");
    expect(findSymbol("NOPE")).toBeUndefined();
    expect(searchSymbols("gold")[0].code).toBe("XAUUSD");
    expect(searchSymbols("طلا")[0].code).toBe("XAUUSD");
    expect(searchSymbols("eurus")[0].code).toBe("EURUSD");
    expect(searchSymbols("").length).toBeGreaterThan(0);
    expect(typeof findSymbol("EURUSD")!.label).toBe("string");
  });
  it("covers the required categories", () => {
    for (const c of ["USDTRY", "USDZAR", "USDMXN", "USDSGD", "USDHKD", "USDSEK", "USDNOK", "USDPLN", "EURTRY", "XPTUSD", "XPDUSD", "US30", "DXY", "NGAS", "AAPL"]) {
      expect(findSymbol(c), c).toBeTruthy();
    }
  });
});

const c = (time: number, o: number, h: number, l: number, cl: number, v?: number): Candle => ({ time, open: o, high: h, low: l, close: cl, ...(v != null ? { volume: v } : {}) });

describe("aggregateCandles", () => {
  it("4h aligned to UTC 0", () => {
    const base = Date.UTC(2024, 0, 1) / 1000; // Monday 00:00
    const hourly = Array.from({ length: 8 }, (_, i) => c(base + i * 3600, 10 + i, 20 + i, 5 + i, 11 + i, 1));
    const out = aggregateCandles(hourly, 14400);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ time: base, open: 10, high: 23, low: 5, close: 14, volume: 4 });
    expect(out[1].time).toBe(base + 14400);
    // شروع نامرتب (ساعت 1) هنوز به 0 می‌ره
    expect(aggregateCandles([c(base + 3600, 1, 2, 0, 1)], 14400)[0].time).toBe(base);
  });
  it("weekly is Monday-aligned", () => {
    const mon = Date.UTC(2024, 0, 1) / 1000;
    const days = [0, 1, 2, 3, 4, 7].map((d, i) => c(mon + d * 86400, i, i + 1, i - 1, i));
    const out = aggregateCandles(days, 604800);
    expect(out.map((x) => x.time)).toEqual([mon, mon + 7 * 86400]);
    // یکشنبه به هفته‌ی قبلی تعلق داره
    const sun = c(mon + 6 * 86400, 1, 1, 1, 1);
    expect(aggregateCandles([sun], 604800)[0].time).toBe(mon);
  });
  it("monthly is calendar", () => {
    const jan31 = Date.UTC(2024, 0, 31) / 1000;
    const feb1 = Date.UTC(2024, 1, 1) / 1000;
    const out = aggregateCandles([c(jan31, 1, 5, 1, 4), c(feb1, 4, 9, 3, 8)], 2592000);
    expect(out.map((x) => x.time)).toEqual([Date.UTC(2024, 0, 1) / 1000, Date.UTC(2024, 1, 1) / 1000]);
  });
  it("sorts input and drops invalid", () => {
    const out = aggregateCandles([c(7200, 2, 2, 2, 2), c(0, 1, 1, 1, 1), c(NaN, 1, 1, 1, 1)], 14400);
    expect(out).toHaveLength(1);
    expect(out[0].open).toBe(1);
    expect(out[0].close).toBe(2);
  });
});

const fixture = {
  chart: {
    result: [{
      meta: { regularMarketPrice: 1.1, previousClose: 1.0 },
      timestamp: [1000, 1060, 1120, 1180, 1180],
      indicators: { quote: [{
        open: [1, null, 1.2, 1.3, 1.3], high: [1.1, null, 1.3, 1.4, 1.5], low: [0.9, null, 1.1, 1.2, 1.2],
        close: [1.05, null, 1.25, 1.35, 1.4], volume: [100, null, 0, 50, 60],
      }] },
    }],
    error: null,
  },
};

describe("parseYahooChart", () => {
  it("drops null bars, dedups, handles volume", () => {
    const out = parseYahooChart(fixture);
    expect(out.map((x) => x.time)).toEqual([1000, 1120, 1180]);
    expect(out[0].volume).toBe(100);
    expect(out[1].volume).toBeUndefined();
    expect(out[2].close).toBe(1.4); // آخرین تکراری برنده
  });
  it("is safe on junk", () => {
    expect(parseYahooChart(null)).toEqual([]);
    expect(parseYahooChart({ chart: { result: null, error: { code: "Not Found" } } })).toEqual([]);
  });
  it("quote from chart", () => {
    const q = quoteFromChart("EURUSD", fixture)!;
    expect(q.price).toBe(1.1);
    expect(q.change).toBeCloseTo(1.1 - 1.25);
    expect(quoteFromChart("X", {})).toBeNull();
  });
});

describe("twelvedata + ttl", () => {
  it("maps symbols and parses", () => {
    expect(twelveSymbol(findSymbol("EURUSD")!)).toBe("EUR/USD");
    expect(twelveSymbol(findSymbol("XAUUSD")!)).toBe("XAU/USD");
    expect(twelveSymbol(findSymbol("BTCUSD")!)).toBe("BTC/USD");
    expect(twelveSymbol(findSymbol("US30")!)).toBeNull();
    const out = parseTwelveData({ values: [
      { datetime: "2024-01-01 01:00:00", open: "2", high: "3", low: "1", close: "2.5" },
      { datetime: "2024-01-01 00:00:00", open: "1", high: "2", low: "0.5", close: "1.5", volume: "10" },
    ] });
    expect(out[0].time).toBe(Date.UTC(2024, 0, 1) / 1000);
    expect(out[0].volume).toBe(10);
  });
  it("ttl by tf", () => {
    expect(ttlSecondsFor("1m")).toBe(20);
    expect(ttlSecondsFor("1h")).toBe(60);
    expect(ttlSecondsFor("1D")).toBe(300);
  });
});
