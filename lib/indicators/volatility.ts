// شاخص‌های نوسان و حجم تکمیلی. شاخص‌های حجمی بدون حجم واقعی همه null می‌دن.
import type { Candle } from "@/lib/marketData/types";
import { atrArr, emaArr, nullSeries, rollingExtreme, rollingSum, smaArr, stdevArr, trueRange, volumes, zip2, type Series } from "./util";
import type { IndicatorFn } from "./overlays";

const closes = (c: Candle[]) => c.map((x) => x.close);
const NO_DATA: Record<string, Series> = {};
const highs = (c: Candle[]) => c.map((x) => x.high);
const lows = (c: Candle[]) => c.map((x) => x.low);

export const stddev: IndicatorFn = (c, p) => ({ value: stdevArr(closes(c), p.period) });

/** نوسان تاریخی: انحراف معیار بازده لگاریتمی * sqrt(تعداد دوره در سال) به درصد */
export const histVol: IndicatorFn = (c, p) => {
  const n = c.length;
  const r: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) r[i] = c[i - 1].close > 0 && c[i].close > 0 ? Math.log(c[i].close / c[i - 1].close) : 0;
  const sd = stdevArr(r.slice(1), p.period);
  const out = nullSeries(n);
  const k = 100 * Math.sqrt(p.annual);
  for (let i = 1; i < n; i++) if (sd[i - 1] !== null) out[i] = (sd[i - 1] as number) * k;
  return { value: out };
};

export const chaikinVol: IndicatorFn = (c, p) => {
  const e = emaArr(c.map((x) => x.high - x.low), p.emaPeriod);
  const out = nullSeries(c.length);
  for (let i = p.rocPeriod; i < c.length; i++) {
    const a = e[i];
    const b = e[i - p.rocPeriod];
    if (a !== null && b !== null && b !== 0) out[i] = (100 * (a - b)) / b;
  }
  return { value: out };
};

export const natr: IndicatorFn = (c, p) => {
  const atr = atrArr(highs(c), lows(c), closes(c), p.period);
  return { value: atr.map((a, i) => (a === null || c[i].close === 0 ? null : (100 * a) / c[i].close)) };
};

export const choppiness: IndicatorFn = (c, p) => {
  const tr = trueRange(highs(c), lows(c), closes(c));
  const s = rollingSum(tr, p.period);
  const hh = rollingExtreme(highs(c), p.period, "max");
  const ll = rollingExtreme(lows(c), p.period, "min");
  const out = nullSeries(c.length);
  const lg = Math.log10(p.period);
  for (let i = 0; i < c.length; i++) {
    if (s[i] === null) continue;
    const r = (hh[i] as number) - (ll[i] as number);
    if (r > 0 && lg > 0 && (s[i] as number) > 0) out[i] = (100 * Math.log10((s[i] as number) / r)) / lg;
  }
  return { value: out };
};

export const ulcer: IndicatorFn = (c, p) => {
  const cl = closes(c);
  const mx = rollingExtreme(cl, p.period, "max");
  const dd = nullSeries(c.length);
  for (let i = 0; i < c.length; i++) if (mx[i] !== null && (mx[i] as number) !== 0) dd[i] = Math.pow((100 * (cl[i] - (mx[i] as number))) / (mx[i] as number), 2);
  const m = smaArr(dd, p.period);
  return { value: m.map((x) => (x === null ? null : Math.sqrt(x))) };
};

// ── حجم ─────────────────────────────────────────────────────────────

/** جریان پول هر کندل (ضریب موقعیت بسته شدن * حجم) */
function mfVolume(c: Candle[], v: number[]): number[] {
  return c.map((x, i) => {
    const r = x.high - x.low;
    return r === 0 ? 0 : (((x.close - x.low) - (x.high - x.close)) / r) * v[i];
  });
}

export const cmf: IndicatorFn = (c, p) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const mv = rollingSum(mfVolume(c, v), p.period);
  const vs = rollingSum(v, p.period);
  return { value: mv.map((x, i) => (x === null ? null : (vs[i] as number) === 0 ? 0 : x / (vs[i] as number))) };
};

function adlSeries(c: Candle[], v: number[]): number[] {
  const mv = mfVolume(c, v);
  let acc = 0;
  return mv.map((x) => (acc += x));
}

export const adl: IndicatorFn = (c) => {
  const v = volumes(c);
  return v ? { value: adlSeries(c, v) } : NO_DATA;
};

export const chaikinOsc: IndicatorFn = (c, p) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const a = adlSeries(c, v);
  return { value: zip2(emaArr(a, p.fast), emaArr(a, p.slow), (x, y) => x - y) };
};

export const forceIndex: IndicatorFn = (c, p) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const raw = nullSeries(c.length);
  for (let i = 1; i < c.length; i++) raw[i] = (c[i].close - c[i - 1].close) * v[i];
  return { value: emaArr(raw, p.period) };
};

export const eom: IndicatorFn = (c, p) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const raw = nullSeries(c.length);
  for (let i = 1; i < c.length; i++) {
    const dist = (c[i].high + c[i].low) / 2 - (c[i - 1].high + c[i - 1].low) / 2;
    const r = c[i].high - c[i].low;
    raw[i] = r === 0 || v[i] === 0 ? 0 : dist / (v[i] / p.divisor / r);
  }
  return { value: smaArr(raw, p.period) };
};

export const nvi: IndicatorFn = (c) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const out = nullSeries(c.length);
  let x = 1000;
  for (let i = 0; i < c.length; i++) {
    if (i > 0 && v[i] < v[i - 1] && c[i - 1].close !== 0) x *= c[i].close / c[i - 1].close;
    out[i] = x;
  }
  return { value: out };
};

export const pvi: IndicatorFn = (c) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const out = nullSeries(c.length);
  let x = 1000;
  for (let i = 0; i < c.length; i++) {
    if (i > 0 && v[i] > v[i - 1] && c[i - 1].close !== 0) x *= c[i].close / c[i - 1].close;
    out[i] = x;
  }
  return { value: out };
};

export const pvt: IndicatorFn = (c) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const out = nullSeries(c.length);
  let x = 0;
  for (let i = 0; i < c.length; i++) {
    if (i > 0 && c[i - 1].close !== 0) x += ((c[i].close - c[i - 1].close) / c[i - 1].close) * v[i];
    out[i] = x;
  }
  return { value: out };
};

export const volOsc: IndicatorFn = (c, p) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  return { value: zip2(emaArr(v, p.short), emaArr(v, p.long), (a, b) => (b === 0 ? NaN : (100 * (a - b)) / b)) };
};

export const klinger: IndicatorFn = (c, p) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const n = c.length;
  const vf = nullSeries(n);
  let trend = 1;
  let cm = 0;
  let prevDm = 0;
  for (let i = 1; i < n; i++) {
    const hlc = c[i].high + c[i].low + c[i].close;
    const prev = c[i - 1].high + c[i - 1].low + c[i - 1].close;
    const t = hlc > prev ? 1 : -1;
    const dm = c[i].high - c[i].low;
    cm = i === 1 || t !== trend ? prevDm + dm : cm + dm;
    trend = t;
    prevDm = dm;
    vf[i] = cm === 0 ? 0 : v[i] * Math.abs(2 * (dm / cm - 1)) * t * 100;
  }
  const kvo = zip2(emaArr(vf, p.fast), emaArr(vf, p.slow), (a, b) => a - b);
  return { kvo, signal: emaArr(kvo, p.signal) };
};

