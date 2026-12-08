import { describe, expect, it } from "vitest";
import type { Candle, IndicatorKind } from "@/lib/marketData/types";
import { computeIndicator, INDICATOR_META, INDICATOR_ORDER } from "@/lib/indicators";

const T0 = 1_700_000_000;
const synth = (n: number, withVol = true): Candle[] =>
  Array.from({ length: n }, (_, i) => {
    const base = 100 + 8 * Math.sin(i / 9) + i * 0.05 + 2 * Math.sin(i * 1.7);
    const open = base + Math.sin(i * 0.9);
    const close = base + Math.cos(i * 1.3);
    return {
      time: T0 + i * 3600, open, close,
      high: Math.max(open, close) + 1 + Math.abs(Math.sin(i)),
      low: Math.min(open, close) - 1 - Math.abs(Math.cos(i)),
      ...(withVol ? { volume: 1000 + 300 * Math.sin(i / 5) + (i % 7) * 50 } : {}),
    };
  });
const mk = (closes: number[], spread = 0.5, vol = true): Candle[] =>
  closes.map((c, i) => ({ time: T0 + i * 3600, open: c, high: c + spread, low: c - spread, close: c, ...(vol ? { volume: 100 + i } : {}) }));
const line = (kind: IndicatorKind, cs: Candle[], p: Record<string, number> = {}, key?: string) => {
  const o = computeIndicator(kind, cs, p);
  return (key ? o.lines.find((l) => l.key === key)! : o.lines[0]).values;
};

const EXTRA = INDICATOR_ORDER.filter((k) => !["sma", "ema", "wma", "bb", "vwap", "ichimoku", "psar", "supertrend", "rsi", "macd", "stoch", "atr", "cci", "adx", "obv", "mfi", "williams", "volume"].includes(k));
// شاخص‌هایی که از اولین کندل مقدار دارن
const FROM_START = new Set<IndicatorKind>(["medianPrice", "typicalPrice", "nvi", "pvi", "pvt", "adl", "mcginley"]);
// خروجی‌هایی که طبیعتا پراکنده‌ان (فقط روی پیوت/فراکتال)
const SPARSE = new Set<IndicatorKind>(["zigzag", "fractals"]);

describe("indicators extra: registry", () => {
  it("order covers every kind exactly once and meta is complete", () => {
    const keys = Object.keys(INDICATOR_META) as IndicatorKind[];
    expect(new Set(INDICATOR_ORDER).size).toBe(INDICATOR_ORDER.length);
    expect([...INDICATOR_ORDER].sort()).toEqual([...keys].sort());
    expect(keys.length).toBeGreaterThanOrEqual(55);
    for (const k of keys) {
      const m = INDICATOR_META[k];
      expect(["trend", "momentum", "volatility", "volume", "bands", "other"]).toContain(m.category);
      expect(m.author.length).toBeGreaterThan(0);
      expect(m.label.length).toBeGreaterThan(0);
      expect(m.outputs.length).toBeGreaterThan(0);
    }
  });
});

describe("indicators extra: sanity per kind", () => {
  const cs = synth(300);
  for (const k of EXTRA) {
    it(k, () => {
      const o = computeIndicator(k, cs);
      expect(o.lines.length).toBe(INDICATOR_META[k].outputs.length);
      let finiteTotal = 0;
      for (const l of o.lines) {
        expect(l.values.length).toBe(cs.length);
        for (const v of l.values) {
          if (v !== null) {
            expect(Number.isFinite(v)).toBe(true);
            finiteTotal++;
          }
        }
      }
      expect(finiteTotal).toBeGreaterThan(SPARSE.has(k) ? 2 : 50);
      if (!FROM_START.has(k) && !SPARSE.has(k) && k !== "pivots" && k !== "fractals") {
        expect(o.lines[0].values[0]).toBeNull();
      }
    });
    it(`${k} short and empty input`, () => {
      expect(computeIndicator(k, []).lines[0].values).toEqual([]);
      expect(computeIndicator(k, synth(3)).lines[0].values.length).toBe(3);
    });
  }
  it("volume indicators are all-null without volume", () => {
    const nv = synth(120, false);
    for (const k of EXTRA.filter((x) => INDICATOR_META[x].needsVolume)) {
      for (const l of computeIndicator(k, nv).lines) expect(l.values.every((v) => v === null)).toBe(true);
    }
  });
});

describe("indicators extra: reference values", () => {
  it("hma is exact on a linear series (zero lag)", () => {
    const h = line("hma", mk(Array.from({ length: 30 }, (_, i) => i)), { period: 4 });
    // اولین مقدار: wma(4) در اندیس 3، بعد wma(2) روی اختلاف در اندیس 4
    expect(h[3]).toBeNull();
    expect(h[4]).toBeCloseTo(4, 10);
    expect(h[20]).toBeCloseTo(20, 10);
  });
  it("keltner on flat price with constant range", () => {
    const cs = mk(Array(40).fill(10), 0.5);
    const o = computeIndicator("keltner", cs, { period: 5, atrPeriod: 5, mult: 2 });
    const u = o.lines[0].values;
    const m = o.lines[1].values;
    const l = o.lines[2].values;
    expect(m[39]).toBeCloseTo(10, 10);
    expect(u[39]).toBeCloseTo(12, 10);
    expect(l[39]).toBeCloseTo(8, 10);
  });
  it("donchian", () => {
    const cs = [3, 5, 4, 8, 6, 2].map((x) => ({ time: T0, open: x, close: x, high: x + 1, low: x - 1 }));
    const o = computeIndicator("donchian", cs, { period: 3 });
    expect(o.lines[0].values).toEqual([null, null, 6, 9, 9, 9]);
    expect(o.lines[2].values).toEqual([null, null, 2, 3, 3, 1]);
    expect(o.lines[1].values[5]).toBe(5);
  });
  it("aroon on a steady uptrend", () => {
    const cs = mk(Array.from({ length: 40 }, (_, i) => 100 + i));
    expect(line("aroon", cs, { period: 10 }, "up")[30]).toBe(100);
    expect(line("aroon", cs, { period: 10 }, "down")[30]).toBe(0);
    expect(line("aroonOsc", cs, { period: 10 })[30]).toBe(100);
    expect(line("aroon", cs, { period: 10 }, "up")[9]).toBeNull();
    expect(line("aroon", cs, { period: 10 }, "up")[10]).toBe(100);
  });
  it("stochRsi warmup and range", () => {
    const cs = synth(120);
    const k = line("stochRsi", cs, {}, "k");
    const d = line("stochRsi", cs, {}, "d");
    expect(k.findIndex((v) => v !== null)).toBe(14 + 13 + 2);
    expect(d.findIndex((v) => v !== null)).toBe(14 + 13 + 2 + 2);
    for (const v of k) if (v !== null) expect(v).toBeGreaterThanOrEqual(-1e-9), expect(v).toBeLessThanOrEqual(100 + 1e-9);
  });
  it("roc and momentum", () => {
    const cs = mk([100, 110, 121, 133.1]);
    const r = line("roc", cs, { period: 1 });
    expect(r[0]).toBeNull();
    expect(r[1]).toBeCloseTo(10, 10);
    expect(r[3]).toBeCloseTo(10, 10);
    expect(line("momentum", cs, { period: 2 })[2]).toBeCloseTo(21, 10);
  });
  it("cmf is +1 when closes at highs and -1 at lows", () => {
    const up = Array.from({ length: 30 }, (_, i) => ({ time: T0 + i * 60, open: 10, close: 11, high: 11, low: 9, volume: 50 + i }));
    const dn = up.map((c) => ({ ...c, close: 9 }));
    expect(line("cmf", up, { period: 5 })[10]).toBeCloseTo(1, 10);
    expect(line("cmf", dn, { period: 5 })[10]).toBeCloseTo(-1, 10);
  });
  it("adl accumulates volume when closing at the high", () => {
    const cs = Array.from({ length: 5 }, (_, i) => ({ time: T0 + i * 60, open: 10, close: 11, high: 11, low: 9, volume: 100 + i }));
    expect(line("adl", cs)).toEqual([100, 201, 303, 406, 510]);
  });
  it("pivots classic from the previous UTC day", () => {
    const day = 86400;
    const base = Math.floor(T0 / day) * day;
    const cs: Candle[] = [
      { time: base + 3600, open: 10, high: 20, low: 5, close: 12 },
      { time: base + 7200, open: 12, high: 18, low: 8, close: 15 },
      { time: base + day + 3600, open: 15, high: 16, low: 14, close: 15 },
    ];
    const o = computeIndicator("pivots", cs, { type: 0 });
    const get = (key: string) => o.lines.find((l) => l.key === key)!.values;
    expect(get("p")[1]).toBeNull();
    const P = (20 + 5 + 15) / 3;
    expect(get("p")[2]).toBeCloseTo(P, 10);
    expect(get("r1")[2]).toBeCloseTo(2 * P - 5, 10);
    expect(get("s1")[2]).toBeCloseTo(2 * P - 20, 10);
    expect(get("r3")[2]).toBeCloseTo(20 + 2 * (P - 5), 10);
    // نوع 0 باید با resolveParams صفر بمونه و نوع 2 کاماریلا بده
    const cam = computeIndicator("pivots", cs, { type: 2 }).lines.find((l) => l.key === "r1")!.values;
    expect(cam[2]).toBeCloseTo(15 + (15 * 1.1) / 12, 10);
  });
  it("zigzag marks pivots only", () => {
    const px = [10, 12, 15, 13, 10, 12, 16, 14, 9];
    const cs = px.map((x, i) => ({ time: T0 + i * 60, open: x, close: x, high: x, low: x }));
    const z = line("zigzag", cs, { deviation: 10 });
    const piv = z.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
    expect(piv).toEqual([0, 2, 4, 6, 8]);
    expect(z[2]).toBe(15);
    expect(z[4]).toBe(10);
  });
  it("fractals detect a single peak", () => {
    const hs = [1, 2, 3, 9, 3, 2, 1, 2, 3];
    const cs = hs.map((h, i) => ({ time: T0 + i * 60, open: h, close: h, high: h, low: h }));
    const up = line("fractals", cs, { period: 2 }, "up");
    expect(up[3]).toBe(9);
    expect(up.filter((v) => v !== null).length).toBe(1);
  });
  it("lsma and slope are exact on a line", () => {
    const cs = mk(Array.from({ length: 30 }, (_, i) => 3 + 2 * i));
    expect(line("lsma", cs, { period: 10 })[20]).toBeCloseTo(43, 8);
    expect(line("linregSlope", cs, { period: 10 })[20]).toBeCloseTo(2, 8);
  });
});
