import { describe, it, expect } from "vitest";
import { parseYahooChart, yahooSessionEnd } from "@/lib/marketData/yahooParse";
import { aggregateCandles, dropLeadingPartialSession } from "@/lib/marketData/aggregate";
import { fmtCloseIn, nextBarClose } from "@/lib/proChart/barClose";
import { LIVE_POLL_MS, nextLivePollDelay } from "@/lib/proChart/state";
import { tailTtlMs } from "@/lib/marketData/server";
import { findSymbol } from "@/lib/marketData/catalog";
import type { Candle } from "@/lib/marketData/types";

const chart = (ts: number[], o: (number | null)[], h = o, l = o, c = o, v: (number | null)[] = o.map(() => 0)) => ({
  chart: { result: [{ timestamp: ts, indicators: { quote: [{ open: o, high: h, low: l, close: c, volume: v }] } }] },
});

describe("parseYahooChart", () => {
  it("drops null/NaN/non-positive rows instead of zeroing them and sorts by time", () => {
    const out = parseYahooChart(chart([300, 100, 200, 400], [3, 1, null, 0], [3, 1, null, 0], [3, 1, null, 0], [3, 1, null, 0]));
    expect(out.map((c) => c.time)).toEqual([100, 300]);
    expect(out.every((c) => c.open > 0 && Number.isFinite(c.close))).toBe(true);
  });
  it("merges Yahoo's trailing live row into the current hourly bar (07:00 + 07:08)", () => {
    const t0 = 1_796_792_400; // 07:00 UTC on a 3600 grid
    const out = parseYahooChart(chart([t0 - 3600, t0, t0 + 480], [1.08, 1.081, 1.0815], [1.081, 1.083, 1.0815], [1.079, 1.0805, 1.0815], [1.081, 1.0815, 1.0815]), 3600);
    expect(out.length).toBe(2);
    expect(out[1].time).toBe(t0);
    expect(out[1].high).toBe(1.083);
    expect(out[1].close).toBe(1.0815);
  });
  it("snaps a live 1m row with an off-grid time to the new minute bar", () => {
    const base = 1_796_800_140;
    const out = parseYahooChart(chart([base, base + 60, base + 131], [1, 2, 3], [1, 2, 3], [1, 2, 3], [1, 2, 3]), 60);
    expect(out.map((c) => c.time)).toEqual([base, base + 60, base + 120]);
  });
  it("merges today's partial row into the running weekly/monthly bar", () => {
    const mon = 1_796_601_600 - 2 * 86400 + 0; // arbitrary week start
    const week = parseYahooChart(chart([mon - 7 * 86400, mon, mon + 2 * 86400 + 7000], [1, 2, 3], [1, 5, 4], [1, 2, 1], [1, 4, 3.5]), 7 * 86400);
    expect(week.length).toBe(2);
    expect(week[1]).toMatchObject({ time: mon, open: 2, high: 5, low: 1, close: 3.5 });
    const month = parseYahooChart(chart([1000000, 1000000 + 31 * 86400, 1000000 + 40 * 86400], [1, 2, 3]), 30 * 86400);
    expect(month.length).toBe(2); // ردیف +40 روز جزو ماه جاری (+31) است
    expect(parseYahooChart(chart([1000000, 1000000 + 31 * 86400, 1000000 + 62 * 86400], [1, 2, 3]), 30 * 86400).length).toBe(3);
  });
  it("keeps 23h daily gaps (DST) as separate bars", () => {
    const out = parseYahooChart(chart([0 + 1000, 82800 + 1000, 82800 + 1000 + 86400], [1, 2, 3]), 86400);
    expect(out.length).toBe(3);
  });
  it("reads the regular session end", () => {
    const j = { chart: { result: [{ meta: { currentTradingPeriod: { regular: { start: 1, end: 1_796_849_999 } } } }] } };
    expect(yahooSessionEnd(j)).toBe(1_796_850_000);
    expect(yahooSessionEnd({})).toBeUndefined();
  });
});

describe("session aggregation (stocks/indices)", () => {
  const c = (time: number): Candle => ({ time, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 });
  const open = Date.UTC(2026, 11, 2, 14, 30) / 1000;
  const day = Array.from({ length: 6 }, (_, i) => c(open + i * 3600)); // 14:30 .. 19:30
  it("builds 4h bars from the session open, not the UTC grid", () => {
    const out = aggregateCandles([...day, c(open + 6 * 3600)], 14400, { session: true });
    expect(out.map((b) => new Date(b.time * 1000).toISOString().slice(11, 16))).toEqual(["14:30", "18:30"]);
    expect(out[0].volume).toBe(40);
    // مقایسه با شبکه‌ی UTC: سه کندل 12:00 / 16:00 / 20:00
    expect(aggregateCandles(day, 14400).map((b) => new Date(b.time * 1000).getUTCHours())).toEqual([12, 16]);
  });
  it("restarts the grid every session", () => {
    const next = day.map((b) => c(b.time + 86400));
    const out = aggregateCandles([...day, ...next], 14400, { session: true });
    expect(out.length).toBe(4);
    expect(out[2].time).toBe(open + 86400);
  });
  it("drops only the leading partial session", () => {
    const partial = [c(open + 2 * 3600), c(open + 3 * 3600)];
    const next = day.map((b) => c(b.time + 86400));
    expect(dropLeadingPartialSession([...partial, ...next]).length).toBe(next.length);
    expect(dropLeadingPartialSession(day).length).toBe(day.length);
  });
});

describe("nextBarClose / fmtCloseIn", () => {
  const T = Date.UTC(2026, 11, 9, 7, 8, 31) / 1000; // Wed
  it("intraday: next grid boundary after the last bar", () => {
    const last = Math.floor(T / 60) * 60;
    expect(nextBarClose({ nowSec: T, tf: "1m", lastTime: last })).toBe(last + 60);
    const h = Math.floor(T / 3600) * 3600;
    expect(nextBarClose({ nowSec: T, tf: "1h", lastTime: h })).toBe(h + 3600);
    // کندل آخر قدیمی = بازار بسته
    expect(nextBarClose({ nowSec: T, tf: "5m", lastTime: T - 3 * 3600 })).toBeNull();
    // سهام: کندل 30 دقیقه‌ای که از :30 شروع شده
    const half = Date.UTC(2026, 11, 8, 15, 30) / 1000;
    expect(nextBarClose({ nowSec: half + 600, tf: "1h", lastTime: half, category: "stocks" })).toBe(half + 3600);
  });
  it("daily uses the session end, crypto uses UTC midnight", () => {
    const start = Date.UTC(2026, 11, 9, 0, 0) / 1000;
    const end = start + 86400 - 60;
    expect(nextBarClose({ nowSec: T, tf: "1D", lastTime: start, sessionEnd: end, category: "forex" })).toBe(end);
    expect(nextBarClose({ nowSec: T, tf: "1D", lastTime: start, category: "crypto" })).toBe(start + 86400);
  });
  it("weekly: Friday close for stocks, next Monday for crypto; monthly: next month start", () => {
    const weekStart = Date.UTC(2026, 11, 7, 14, 30) / 1000;
    const wedEnd = Date.UTC(2026, 11, 9, 21, 0) / 1000;
    expect(nextBarClose({ nowSec: T, tf: "1W", lastTime: weekStart, sessionEnd: wedEnd, category: "stocks" })).toBe(Date.UTC(2026, 11, 11, 21, 0) / 1000);
    expect(nextBarClose({ nowSec: T, tf: "1W", lastTime: Date.UTC(2026, 11, 7) / 1000, category: "crypto" })).toBe(Date.UTC(2026, 11, 14) / 1000);
    expect(nextBarClose({ nowSec: T, tf: "1M", lastTime: Date.UTC(2026, 11, 1) / 1000, category: "forex" })).toBe(Date.UTC(2027, 0, 1) / 1000);
  });
  it("formats like TradingView", () => {
    expect(fmtCloseIn(754)).toBe("12:34");
    expect(fmtCloseIn(3723)).toBe("1:02:03");
    expect(fmtCloseIn(2 * 86400 + 4 * 3600 + 59)).toBe("2d 4h");
    expect(fmtCloseIn(-5)).toBe("00:00");
  });
});

describe("live polling policy", () => {
  it("polls every 3s and backs off on failures, honouring Retry-After", () => {
    expect(nextLivePollDelay(LIVE_POLL_MS, null)).toBe(3000);
    expect(nextLivePollDelay(3000, { status: 502 })).toBe(6000);
    expect(nextLivePollDelay(6000, { status: 500 })).toBe(12000);
    expect(nextLivePollDelay(3000, { status: 429, retryAfterSec: 30 })).toBe(30000);
    expect(nextLivePollDelay(40000, { status: 503 })).toBe(60000);
    expect(nextLivePollDelay(60000, { status: 503, retryAfterSec: 600 })).toBe(60000);
  });
  it("tail cache TTL: 2s live, longer when the market is closed or the provider is quota-limited", () => {
    const now = Date.now();
    const fresh = { symbol: "EURUSD", tf: "1m" as const, candles: [{ time: Math.floor(now / 1000) - 30, open: 1, high: 1, low: 1, close: 1 }], hasMore: false, source: "x", at: now };
    expect(tailTtlMs("Yahoo Finance", "1m", fresh, now)).toBe(2000);
    expect(tailTtlMs("Twelve Data", "1m", fresh, now)).toBe(15000);
    const old = { ...fresh, candles: [{ ...fresh.candles[0], time: Math.floor(now / 1000) - 86400 }] };
    expect(tailTtlMs("Yahoo Finance", "1m", old, now)).toBe(15000);
  });
});

describe("catalog provider symbols", () => {
  it("uses the correct Yahoo tickers for coins whose plain BASE-USD ticker is wrong", () => {
    expect(findSymbol("TONUSD")!.providerSymbol).toBe("TON11419-USD");
    expect(findSymbol("UNIUSD")!.providerSymbol).toBe("UNI7083-USD");
    expect(findSymbol("POLUSD")!.providerSymbol).toBe("POL28321-USD");
    expect(findSymbol("GRTUSD")!.providerSymbol).toBe("GRT6719-USD");
    expect(findSymbol("BTCUSD")!.providerSymbol).toBe("BTC-USD");
  });
});

describe("roundCandles", () => {
  it("removes Yahoo float32 noise using the symbol digits", async () => {
    const { roundCandles } = await import("@/lib/marketData/aggregate");
    const [r] = roundCandles([{ time: 1, open: 1.086130142211914, high: 1.0862999, low: 1.08589, close: 1.0861301 }], 5);
    expect(r.open).toBe(1.08613);
    expect(r.high).toBe(1.0863);
    expect(r.close).toBe(1.08613);
  });
});

describe("parseYahooChart flat FX bars", () => {
  const base = 1_796_800_140;
  it("connects fully flat bars to the previous close and leaves the first and non-flat bars alone", () => {
    const o = [1.1, 1.102, 1.101, 1.1005];
    const h = [1.1, 1.102, 1.1012, 1.1005];
    const l = [1.1, 1.102, 1.0998, 1.1005];
    const c = [1.1, 1.102, 1.1008, 1.1005];
    const out = parseYahooChart(chart([base, base + 60, base + 120, base + 180], o, h, l, c), 60);
    expect(out[0]).toMatchObject({ open: 1.1, high: 1.1, low: 1.1, close: 1.1 });
    expect(out[1]).toMatchObject({ open: 1.1, high: 1.102, low: 1.1, close: 1.102 });
    expect(out[2]).toMatchObject({ open: 1.101, high: 1.1012, low: 1.0998, close: 1.1008 });
    expect(out[3]).toMatchObject({ open: 1.1008, high: 1.1008, low: 1.1005, close: 1.1005 });
    for (const x of out) expect(x.low <= Math.min(x.open, x.close) && x.high >= Math.max(x.open, x.close)).toBe(true);
  });
  it("keeps the live bar's open stable across polls (based on previous closed bar, not previous poll)", () => {
    const a = parseYahooChart(chart([base, base + 60, base + 125], [1.1, 1.102, 1.103]), 60);
    const b = parseYahooChart(chart([base, base + 60, base + 131], [1.1, 1.102, 1.1035]), 60);
    expect(a[2].time).toBe(b[2].time);
    expect(a[2].open).toBe(1.102);
    expect(b[2].open).toBe(1.102);
    expect(b[2].close).toBe(1.1035);
  });
});
