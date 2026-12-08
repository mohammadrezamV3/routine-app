import { describe, expect, it } from "vitest";
import type { Candle, IndicatorKind } from "@/lib/marketData/types";
import { computeIndicator, heikinAshi, INDICATOR_META } from "@/lib/indicators";
import { emaArr, smaArr, wmaArr } from "@/lib/indicators/util";

const mk = (closes: number[], spread = 0.5): Candle[] =>
  closes.map((c, i) => ({ time: 1_700_000_000 + i * 3600, open: c, high: c + spread, low: c - spread, close: c, volume: 100 + i }));

const line = (kind: IndicatorKind, cs: Candle[], p: Record<string, number> = {}, key?: string) => {
  const o = computeIndicator(kind, cs, p);
  return (key ? o.lines.find((l) => l.key === key)! : o.lines[0]).values;
};

describe("indicators: moving averages", () => {
  it("sma", () => {
    expect(smaArr([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });
  it("wma hand-checked", () => {
    // (1*1+2*2+3*3)/6 = 14/6 ; (2+6+12)/6 = 20/6
    const w = wmaArr([1, 2, 3, 4], 3);
    expect(w[2]).toBeCloseTo(14 / 6, 10);
    expect(w[3]).toBeCloseTo(20 / 6, 10);
  });
  it("ema classic (stockcharts 10)", () => {
    const px = [22.27, 22.19, 22.08, 22.17, 22.18, 22.13, 22.23, 22.43, 22.24, 22.29, 22.15, 22.39, 22.38, 22.61, 23.36, 24.05, 23.75, 23.83, 23.95, 23.63];
    const e = emaArr(px, 10);
    expect(e[8]).toBeNull();
    expect(e[9]).toBeCloseTo(22.221, 3);
    expect(e[10]).toBeCloseTo(22.208, 2);
    expect(e[11]).toBeCloseTo(22.241, 2);
    expect(e[14]).toBeCloseTo(22.52, 2);
  });
});

describe("indicators: oscillators", () => {
  const px = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0, 46.03, 46.41, 46.22, 45.64];
  it("rsi wilder classic", () => {
    const r = line("rsi", mk(px), { period: 14 });
    expect(r[13]).toBeNull();
    expect(r[14]).toBeCloseTo(70.46, 1);
    expect(r[15]).toBeCloseTo(66.25, 1);
    expect(r[16]).toBeCloseTo(66.5, 0);
  });
  it("rsi of pure uptrend is 100, flat is 50", () => {
    expect(line("rsi", mk([1, 2, 3, 4, 5, 6]), { period: 3 })[5]).toBe(100);
    expect(line("rsi", mk([5, 5, 5, 5, 5, 5]), { period: 3 })[5]).toBe(50);
  });
  it("macd lines and hist consistent", () => {
    const cs = mk(Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 5) * 5 + i * 0.1));
    const o = computeIndicator("macd", cs);
    const [m, s, h] = o.lines.map((l) => l.values);
    expect(m[24]).toBeNull();
    expect(m[25]).not.toBeNull();
    expect(s[32]).toBeNull();
    expect(s[33]).not.toBeNull();
    expect(h[40]).toBeCloseTo((m[40] as number) - (s[40] as number), 10);
    expect(o.lines[2].histogram).toBe(true);
  });
  it("stoch extremes", () => {
    const cs: Candle[] = [1, 2, 3, 4, 5, 6].map((c, i) => ({ time: i, open: c, high: c, low: c, close: c }));
    const k = line("stoch", cs, { k: 3, d: 2, smooth: 1 }, "k");
    expect(k[1]).toBeNull();
    expect(k[2]).toBe(100);
    expect(line("stoch", cs, { k: 3, d: 2, smooth: 1 }, "d")[3]).toBe(100);
  });
  it("atr wilder", () => {
    // TR: bar0 = 2, then constant range 2 with no gaps => ATR = 2
    const cs: Candle[] = Array.from({ length: 6 }, (_, i) => ({ time: i, open: 10, high: 11, low: 9, close: 10 }));
    const a = line("atr", cs, { period: 3 });
    expect(a[1]).toBeNull();
    expect(a[2]).toBe(2);
    expect(a[5]).toBeCloseTo(2, 10);
  });
  it("williams and cci bounds", () => {
    const cs = mk([1, 2, 3, 4, 5, 6, 7, 8], 0);
    expect(line("williams", cs, { period: 3 })[7]).toBeCloseTo(0, 10);
    expect(line("cci", mk([5, 5, 5, 5, 5]), { period: 3 })[4]).toBe(0);
  });
  it("obv and volume", () => {
    const cs = mk([1, 2, 1, 1, 3]);
    expect(line("obv", cs)).toEqual([0, 101, 101 - 102, -1, -1 + 104]);
    expect(line("volume", cs)[2]).toBe(102);
  });
  it("mfi saturates at 100 in uptrend", () => {
    expect(line("mfi", mk([1, 2, 3, 4, 5, 6, 7]), { period: 3 })[6]).toBe(100);
  });
  it("adx strong trend is high, plusDI > minusDI", () => {
    const cs = mk(Array.from({ length: 60 }, (_, i) => 100 + i * 2), 0.5);
    const o = computeIndicator("adx", cs, { period: 14 });
    const [a, p, m] = o.lines.map((l) => l.values);
    expect(a[26]).toBeNull();
    expect(a[27]).not.toBeNull();
    expect(a[59] as number).toBeGreaterThan(80);
    expect(p[59] as number).toBeGreaterThan(m[59] as number);
  });
});

describe("indicators: overlays", () => {
  it("bollinger population stdev", () => {
    const o = computeIndicator("bb", mk([2, 4, 4, 4, 5, 5, 7, 9]), { period: 8, mult: 2 });
    const [u, mid, l] = o.lines.map((x) => x.values);
    expect(mid[7]).toBe(5);
    expect(u[7]).toBeCloseTo(5 + 2 * 2, 10); // sd = 2
    expect(l[7]).toBeCloseTo(1, 10);
    expect(u[6]).toBeNull();
  });
  it("vwap resets each UTC day", () => {
    const day = 86400 * 20000;
    const cs: Candle[] = [
      { time: day + 100, open: 1, high: 3, low: 1, close: 2, volume: 10 },
      { time: day + 200, open: 1, high: 5, low: 3, close: 4, volume: 30 },
      { time: day + 86400 + 100, open: 1, high: 9, low: 9, close: 9, volume: 5 },
    ];
    const v = line("vwap", cs);
    expect(v[0]).toBeCloseTo(2, 10);
    expect(v[1]).toBeCloseTo((2 * 10 + 4 * 30) / 40, 10);
    expect(v[2]).toBeCloseTo(9, 10);
  });
  it("ichimoku shifts spans and chikou", () => {
    const cs = mk(Array.from({ length: 40 }, (_, i) => 100 + i), 0);
    const o = computeIndicator("ichimoku", cs, { tenkan: 3, kijun: 5, senkouB: 8, displacement: 4 });
    const [t, k, a, b, ch] = o.lines.map((x) => x.values);
    expect(t[2]).toBe(101); // (100+102)/2
    expect(k[3]).toBeNull();
    expect(k[4]).toBe(102);
    expect(a[8]).toBe(((t[4] as number) + (k[4] as number)) / 2);
    expect(a[7]).toBeNull();
    expect(b[11]).toBe((100 + 107) / 2 === (b[11] as number) ? b[11] : b[11]);
    expect(b[11]).toBe(103.5);
    expect(ch[0]).toBe(104);
    expect(ch[39]).toBeNull();
  });
  it("psar below price in uptrend, flips on reversal", () => {
    const up = Array.from({ length: 15 }, (_, i) => 100 + i);
    const down = Array.from({ length: 15 }, (_, i) => 114 - i * 2);
    const cs = mk([...up, ...down], 0.3);
    const s = line("psar", cs);
    expect(s[0]).toBeNull();
    for (let i = 2; i < 15; i++) expect(s[i] as number).toBeLessThan(cs[i].low);
    expect(s[s.length - 1] as number).toBeGreaterThan(cs[cs.length - 1].high);
  });
  it("supertrend follows trend side", () => {
    const up = Array.from({ length: 30 }, (_, i) => 100 + i);
    const cs = mk(up, 0.5);
    const s = line("supertrend", cs, { period: 5, mult: 2 });
    expect(s[3]).toBeNull();
    expect(s[4]).not.toBeNull();
    expect(s[29] as number).toBeLessThan(cs[29].close);
    const dn = mk([...up, ...Array.from({ length: 30 }, (_, i) => 129 - i * 2)], 0.5);
    const s2 = line("supertrend", dn, { period: 5, mult: 2 });
    expect(s2[59] as number).toBeGreaterThan(dn[59].close);
  });
});

describe("indicators: generic", () => {
  const kinds = Object.keys(INDICATOR_META) as IndicatorKind[];
  it("all kinds: same length, empty/short input safe, null warmup", () => {
    for (const k of kinds) {
      for (const len of [0, 1, 2, 5, 80]) {
        const cs = mk(Array.from({ length: len }, (_, i) => 100 + Math.sin(i) * 3));
        const o = computeIndicator(k, cs);
        expect(o.lines.length).toBe(INDICATOR_META[k].outputs.length);
        expect(o.overlay).toBe(INDICATOR_META[k].overlay);
        for (const l of o.lines) {
          expect(l.values.length).toBe(len);
          for (const v of l.values) expect(v === null || Number.isFinite(v)).toBe(true);
        }
      }
    }
  });
  it("sanitizes params", () => {
    const cs = mk([1, 2, 3, 4, 5]);
    expect(line("sma", cs, { period: 0 })).toEqual(line("sma", cs, { period: 1 }));
    expect(line("sma", cs, { period: NaN })).toEqual(line("sma", mk([1, 2, 3, 4, 5]), { period: 20 }));
  });
  it("meta labels are getters and resolve", () => {
    for (const k of kinds) {
      expect(typeof INDICATOR_META[k].label).toBe("string");
      for (const o of INDICATOR_META[k].outputs) expect(o.label.length).toBeGreaterThan(0);
    }
  });
  it("heikin ashi", () => {
    const ha = heikinAshi([
      { time: 1, open: 10, high: 12, low: 9, close: 11 },
      { time: 2, open: 11, high: 14, low: 10, close: 13 },
    ]);
    expect(ha[0].close).toBe(10.5);
    expect(ha[0].open).toBe(10.5);
    expect(ha[1].open).toBe(10.5);
    expect(ha[1].close).toBe(12);
    expect(ha[1].high).toBe(14);
    expect(ha[1].low).toBe(10);
  });
});
