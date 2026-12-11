import { describe, it, expect } from "vitest";
import { firstDiff, mergeLiveTail, mergeOlderPage, repairCandle, sanitizeCandles, seriesProblems } from "@/lib/proChart/candleMerge";
import { aggregateCandles, applyLiveBar, bucketStart } from "@/lib/marketData/aggregate";
import { candlesVia, isSessionTf } from "@/lib/marketData/tfFetch";
import { findSymbol } from "@/lib/marketData/catalog";
import { liveEtag } from "@/lib/marketData/liveEtag";
import { shiftCandles } from "@/lib/marketData/spotBasis";
import { TF_SECONDS, type Candle, type CandlesResponse } from "@/lib/marketData/types";
import type { CandleRequest, MarketProvider } from "@/lib/marketData/providers/types";

const bar = (time: number, o: number, h: number, l: number, c: number): Candle => ({ time, open: o, high: h, low: l, close: c });

describe("repairCandle / sanitizeCandles", () => {
  it("widens high/low to contain open and close", () => {
    expect(repairCandle(bar(60, 1.1, 1.05, 1.2, 1.15))).toEqual(bar(60, 1.1, 1.2, 1.05, 1.15));
    expect(repairCandle(bar(60, 1.1, 1.0, 1.2, 1.15))).toEqual(bar(60, 1.1, 1.2, 1.0, 1.15));
  });
  it("rejects NaN and non-positive bars", () => {
    expect(repairCandle(bar(60, NaN, 1, 1, 1))).toBeNull();
    expect(repairCandle(bar(0, 1, 1, 1, 1))).toBeNull();
    expect(repairCandle(bar(60, 1, 1, -1, 1))).toBeNull();
  });
  it("returns the same reference for a clean series and fixes unsorted/duplicate/invalid ones", () => {
    const clean = [bar(60, 1, 2, 1, 2), bar(120, 2, 3, 2, 3)];
    expect(sanitizeCandles(clean)).toBe(clean);
    const dirty = [bar(180, 1, 2, 1, 2), bar(60, 1, 1.5, 1.2, 3), bar(60, 2, 2, 2, 2), bar(120, NaN, 1, 1, 1)];
    const out = sanitizeCandles(dirty);
    expect(out.map((c) => c.time)).toEqual([60, 180]);
    expect(out[0]).toEqual(bar(60, 2, 2, 2, 2));
    expect(seriesProblems(out, 60)).toEqual([]);
  });
});

describe("mergeLiveTail", () => {
  const cur = [0, 1, 2, 3, 4, 5, 6].map((i) => bar(60 * (i + 1), 1 + i, 2 + i, 0.5 + i, 1.5 + i));
  it("updates the last bar in place and appends the next one", () => {
    const r = mergeLiveTail(cur, [bar(420, 7.5, 9, 7, 8), bar(480, 8, 8, 8, 8)], 60);
    expect(r.changedFrom).toBe(6);
    expect(r.candles.length).toBe(8);
    expect(seriesProblems(r.candles, 60)).toEqual([]);
  });
  it("reports no change for identical data (same reference)", () => {
    const r = mergeLiveTail(cur, cur.slice(-3), 60);
    expect(r.changedFrom).toBe(-1);
    expect(r.candles).toBe(cur);
  });
  it("never lets a response move bars older than the last 4", () => {
    const r = mergeLiveTail(cur, [bar(60, 99, 99, 99, 99), bar(120, 99, 99, 99, 99)], 60);
    expect(r.changedFrom).toBe(-1);
  });
  it("rejects off-grid bars close to the last bar (no overlapping ghost bars) but accepts a new session", () => {
    const tf = 7200;
    const base = [bar(3600 * 7, 1, 2, 1, 2)]; // odd-hour session grid
    const ghost = mergeLiveTail(base, [bar(3600 * 8, 2, 3, 2, 3)], tf);
    expect(ghost.changedFrom).toBe(-1);
    const next = mergeLiveTail(base, [bar(3600 * 9, 2, 3, 2, 3)], tf);
    expect(next.candles.length).toBe(2);
    const newSession = mergeLiveTail(base, [bar(3600 * 7 + 20 * 3600, 2, 3, 2, 3)], tf);
    expect(newSession.candles.length).toBe(2);
  });
  it("repairs invalid incoming bars and rejects bars from the future", () => {
    const r = mergeLiveTail(cur, [bar(420, 7, 6, 8, 7.5), bar(99999, 1, 1, 1, 1)], 60, 600);
    expect(r.candles[6]).toEqual(bar(420, 7, 8, 6, 7.5));
    expect(r.candles.length).toBe(7);
  });
  it("is stable for 1W and 1M bars (never touches older months)", () => {
    const m = [bar(1_735_689_600, 1, 2, 1, 2), bar(1_738_368_000, 2, 3, 2, 3)];
    const r = mergeLiveTail(m, [bar(1_738_368_000, 2, 4, 2, 3.5)], TF_SECONDS["1M"]);
    expect(r.changedFrom).toBe(1);
    expect(r.candles[1].high).toBe(4);
  });
});

describe("mergeOlderPage", () => {
  const cur = [bar(10_000, 1, 2, 1, 2), bar(10_060, 2, 3, 2, 3)];
  it("prepends only strictly older, non-overlapping bars", () => {
    const page = [bar(9_880, 1, 1, 1, 1), bar(9_940, 1, 1, 1, 1), bar(10_000, 9, 9, 9, 9), bar(10_030, 5, 5, 5, 5)];
    const r = mergeOlderPage(cur, page, 60);
    expect(r.added).toBe(2);
    expect(r.candles.map((c) => c.time)).toEqual([9_880, 9_940, 10_000, 10_060]);
    expect(r.candles[2].open).toBe(1); // the bar on screen is never replaced by the page
    expect(seriesProblems(r.candles, 60)).toEqual([]);
  });
  it("adds nothing for an empty or fully overlapping page", () => {
    expect(mergeOlderPage(cur, [], 60).candles).toBe(cur);
    expect(mergeOlderPage(cur, [bar(10_000, 1, 1, 1, 1)], 60).added).toBe(0);
  });
});

describe("basis shift keeps every bar valid and is reversible on the grid", () => {
  it("shifting by basis then by -basis restores the series", () => {
    const c = [bar(60, 3735.236, 3735.9, 3734.1, 3735.5), bar(120, 3735.5, 3736, 3735, 3735.8)];
    const there = shiftCandles(c, 2.4, 2);
    expect(seriesProblems(there, 60)).toEqual([]);
    expect(firstDiff(shiftCandles(there, -2.4, 2), c)).toBe(-1);
  });
});

// ── server: session-anchored tail (US30 2h used to land on even hours while history was on odd hours) ─────────────────
const HOUR = 3600;
/** 1h bars: Sunday 23:00 UTC to Friday 21:00 UTC, 4 weeks, ends at `endSec`; Mondays etc. continuous (like an index CFD). */
function weekFeed(endSec: number): Candle[] {
  const out: Candle[] = [];
  const weekStart = 1_796_000_000 - (1_796_000_000 % 604800) - 4 * 86400 - 3 * 604800; // a Monday 00:00 in the past minus offset
  for (let w = 0; w < 4; w++) {
    const open = weekStart + w * 604800 - HOUR; // Sunday 23:00
    for (let h = 0; h < 5 * 24 - 2; h++) {
      const t = open + h * HOUR;
      if (t > endSec) return out;
      const p = 40000 + ((t / HOUR) % 17) * 3;
      out.push({ time: t, open: p, high: p + 5, low: p - 5, close: p + 1 });
    }
  }
  return out;
}

function fakeDuka(feed: Candle[]): MarketProvider {
  return {
    id: "dukascopy", name: "Dukascopy", supports: () => true, describe: () => ({ source: "Dukascopy", sourceSymbol: "x", isProxy: false }),
    async candles(req: CandleRequest) {
      const upto = req.to !== undefined ? feed.filter((c) => c.time <= req.to!) : feed;
      const page = upto.slice(-req.limit);
      return { candles: page, hasMore: upto.length > page.length };
    },
  };
}

describe("candlesVia: session tail is anchored like the history", () => {
  const us30 = findSymbol("US30")!;
  it("isSessionTf is only true for sub-daily index/stock timeframes", () => {
    expect(isSessionTf("indices", "2h")).toBe(true);
    expect(isSessionTf("indices", "1D")).toBe(false);
    expect(isSessionTf("forex", "2h")).toBe(false);
  });
  for (const tf of ["2h", "3h", "45m"] as const) {
    it(`US30 ${tf}: tail bars equal the bars of the full-history aggregation`, async () => {
      // pick a "now" in the middle of a week so the tail window has no weekend gap in its last 8 hours
      const probe = weekFeed(Number.MAX_SAFE_INTEGER);
      const end = probe[Math.floor(probe.length * 0.62)].time;
      const feed = weekFeed(end);
      const p = fakeDuka(feed);
      const hist = await candlesVia(p, { symbol: us30, tf, limit: 500 });
      const tail = await candlesVia(p, { symbol: us30, tf, limit: 3, tail: true });
      expect(tail.candles.length).toBeGreaterThan(0);
      for (const t of tail.candles) {
        const h = hist.candles.find((c) => c.time === t.time);
        expect(h, `tail bar ${t.time} must exist on the history grid`).toBeTruthy();
        expect(h).toEqual(t);
      }
    });
  }
});

describe("applyLiveBar with a session grid", () => {
  const closes = (t: number) => bar(t, 100, 101, 99, 100);
  it("keeps the last session bar in place instead of creating a UTC-grid ghost", () => {
    const last = closes(7 * HOUR); // odd-hour session grid, 2h bars
    const now = 8 * HOUR + 1800; // UTC bucket would be 8:00, session bucket is 7:00
    const utc = applyLiveBar([last], "2h", 100.5, now, 2);
    expect(utc.candles.length).toBe(2); // the old UTC-grid behaviour: a ghost bar at 8:00 overlapping the 7:00-9:00 bar
    expect(seriesProblems(utc.candles, 7200).length).toBeGreaterThan(0);
    const sess = applyLiveBar([last], "2h", 100.5, now, 2, undefined, { sessionGrid: true });
    expect(sess.candles.length).toBe(1);
    expect(sess.candles[0].close).toBe(100.5);
    const next = applyLiveBar([last], "2h", 100.5, 9 * HOUR + 60, 2, undefined, { sessionGrid: true });
    expect(next.candles.map((c) => c.time)).toEqual([7 * HOUR, 9 * HOUR]);
  });
  it("creates nothing across a session break", () => {
    const r = applyLiveBar([closes(7 * HOUR)], "2h", 100.5, 7 * HOUR + 5 * HOUR, 2, undefined, { sessionGrid: true });
    expect(r.candles.length).toBe(1);
  });
  it("UTC-grid behaviour is unchanged for normal timeframes", () => {
    const r = applyLiveBar([closes(bucketStart(10_000_000, 60))], "1m", 100.2, bucketStart(10_000_000, 60) + 75, 2);
    expect(r.candles.length).toBe(2);
    expect(seriesProblems(r.candles, 60)).toEqual([]);
  });
});

describe("liveEtag", () => {
  const res = (basis?: number, bid?: number): CandlesResponse => ({ symbol: "XAUUSD", tf: "1m", candles: [bar(60, 1, 2, 1, 2)], hasMore: false, source: "Yahoo Finance", at: 1, basis, bid });
  it("changes when basis or bid change even if the candles are the same", () => {
    expect(liveEtag(res(1, 5))).not.toBe(liveEtag(res(2, 5)));
    expect(liveEtag(res(1, 5))).not.toBe(liveEtag(res(1, 6)));
    expect(liveEtag(res(1, 5))).toBe(liveEtag({ ...res(1, 5), at: 999 }));
  });
});
