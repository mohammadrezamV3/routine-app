import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { LiveLoop, buildLiveUrl, jitterMs, mergeWants } from "@/lib/marketData/liveClient";
import type { LiveResponse } from "@/lib/marketData/types";

describe("live client helpers", () => {
  it("merges wants: first chart wins, union of quotes, capped at 100", () => {
    const m = mergeWants([{ chart: { symbol: "XAUUSD", tf: "5m" } }, { chart: { symbol: "EURUSD", tf: "1h" }, quotes: ["EURUSD", "GBPUSD"] }, { quotes: ["GBPUSD", "BTCUSD"] }, {}]);
    expect(m.chart).toEqual({ symbol: "XAUUSD", tf: "5m" });
    expect(m.quotes).toEqual(["EURUSD", "GBPUSD", "BTCUSD"]);
    expect(mergeWants([{ quotes: Array.from({ length: 150 }, (_, i) => `S${i}`) }]).quotes.length).toBe(100);
  });
  it("builds one URL for chart + quotes, or null when nothing is wanted", () => {
    expect(buildLiveUrl({ chart: { symbol: "XAUUSD", tf: "5m" }, quotes: ["EURUSD", "GBPUSD"] })).toBe("/api/market/live?c=XAUUSD%3A5m&q=EURUSD%2CGBPUSD");
    expect(buildLiveUrl({ chart: null, quotes: ["EURUSD"] })).toBe("/api/market/live?q=EURUSD");
    expect(buildLiveUrl({ chart: null, quotes: [] })).toBeNull();
  });
  it("jitter stays within 10%", () => {
    expect(jitterMs(3000, 0)).toBe(2700);
    expect(jitterMs(3000, 0.5)).toBe(3000);
    expect(jitterMs(3000, 0.999)).toBeLessThanOrEqual(3300);
  });
});

describe("LiveLoop (shared 3s loop)", () => {
  let hidden = false;
  let handler: (url: string, init: RequestInit) => Response;
  const calls: { url: string; inm?: string }[] = [];
  const mk = () => new LiveLoop({
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, inm: (init.headers as Record<string, string>)["If-None-Match"] });
      return handler(url, init);
    }) as unknown as typeof fetch,
    isHidden: () => hidden,
    rand: () => 0.5,
  });
  const body: LiveResponse = { at: 1, quotes: [{ code: "EURUSD", price: 1.08, change: 0, changePct: 0, at: 1 }] };
  const ok = (etag = 'W/"a"') => new Response(JSON.stringify(body), { status: 200, headers: { ETag: etag } });

  beforeEach(() => { vi.useFakeTimers(); hidden = false; calls.length = 0; handler = () => ok(); });
  afterEach(() => { vi.useRealTimers(); });

  it("sends ONE request per 3s for chart and watchlist together and fans the response out", async () => {
    const loop = mk();
    const chartData = vi.fn(), quoteData = vi.fn();
    const u1 = loop.subscribe({ wants: () => ({ chart: { symbol: "XAUUSD", tf: "5m" } }), onData: chartData });
    const u2 = loop.subscribe({ wants: () => ({ quotes: ["EURUSD"] }), onData: quoteData });
    await vi.advanceTimersByTimeAsync(3000);
    expect(calls.length).toBe(1);
    expect(calls[0].url).toBe("/api/market/live?c=XAUUSD%3A5m&q=EURUSD");
    expect(chartData).toHaveBeenCalledTimes(1);
    expect(quoteData).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(calls.length).toBe(11); // 3s هر بار، نه دو برابر
    u1(); u2();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls.length).toBe(11); // آخرین مشترک رفت = حلقه ایستاد
  });

  it("revalidates with If-None-Match and treats 304 as 'nothing changed'", async () => {
    const loop = mk();
    const data = vi.fn(), status = vi.fn();
    loop.subscribe({ wants: () => ({ quotes: ["EURUSD"] }), onData: data, onStatus: status });
    await vi.advanceTimersByTimeAsync(3000);
    expect(calls[0].inm).toBeUndefined();
    handler = () => new Response(null, { status: 304 });
    await vi.advanceTimersByTimeAsync(3000);
    expect(calls[1].inm).toBe('W/"a"');
    expect(data).toHaveBeenCalledTimes(1); // 304 = بدون onData
    expect(status).toHaveBeenLastCalledWith(true);
  });

  it("drops the ETag when the wanted set changes", async () => {
    const loop = mk();
    let sym = "EURUSD";
    loop.subscribe({ wants: () => ({ quotes: [sym] }), onData: () => {} });
    await vi.advanceTimersByTimeAsync(3000);
    sym = "GBPUSD";
    await vi.advanceTimersByTimeAsync(3000);
    expect(calls[1].url).toContain("GBPUSD");
    expect(calls[1].inm).toBeUndefined();
  });

  it("makes no request while hidden, replay-style empty wants, and resumes on poke", async () => {
    const loop = mk();
    let want: string[] | null = ["EURUSD"];
    loop.subscribe({ wants: () => ({ quotes: want }), onData: () => {} });
    hidden = true;
    await vi.advanceTimersByTimeAsync(12_000);
    expect(calls.length).toBe(0);
    hidden = false;
    loop.poke();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.length).toBe(1);
    want = null; // واچ‌لیست بسته
    await vi.advanceTimersByTimeAsync(15_000);
    expect(calls.length).toBe(1);
  });

  it("backs off exponentially on errors and honours Retry-After on 429/503", async () => {
    const loop = mk();
    const status = vi.fn();
    loop.subscribe({ wants: () => ({ quotes: ["EURUSD"] }), onData: () => {}, onStatus: status });
    handler = () => new Response("{}", { status: 503, headers: { "Retry-After": "20" } });
    await vi.advanceTimersByTimeAsync(3000);
    expect(calls.length).toBe(1);
    expect(status).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(19_000); // کمتر از Retry-After
    expect(calls.length).toBe(1);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(calls.length).toBe(2);
    handler = () => new Response("{}", { status: 500 });
    await vi.advanceTimersByTimeAsync(20_000); // آخرین تاخیر 20s → دو برابر 40s
    handler = () => ok();
    await vi.advanceTimersByTimeAsync(41_000);
    handler = () => ok();
    const n = calls.length;
    await vi.advanceTimersByTimeAsync(3100); // بعد از موفقیت دوباره 3 ثانیه
    expect(calls.length).toBe(n + 1);
  });

  it("a throwing subscriber does not break the others", async () => {
    const loop = mk();
    const good = vi.fn();
    loop.subscribe({ wants: () => ({ quotes: ["EURUSD"] }), onData: () => { throw new Error("x"); } });
    loop.subscribe({ wants: () => ({ quotes: ["EURUSD"] }), onData: good });
    await vi.advanceTimersByTimeAsync(3000);
    expect(good).toHaveBeenCalledTimes(1);
  });
});
