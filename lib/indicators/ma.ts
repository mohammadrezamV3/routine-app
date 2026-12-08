// میانگین‌های متحرک تکمیلی (HMA، DEMA، TEMA، KAMA، VWMA، SMMA، ALMA، LSMA، مک‌گینلی) + قیمت میانه/نمونه.
import type { Candle } from "@/lib/marketData/types";
import { emaArr, linregArr, nullSeries, rmaArr, wmaArr, volumes, zip2, type Series } from "./util";
import type { IndicatorFn } from "./overlays";

const closes = (c: Candle[]) => c.map((x) => x.close);
const NO_DATA: Record<string, Series> = {};

export const hma: IndicatorFn = (c, p) => {
  const cl = closes(c);
  const half = Math.max(1, Math.floor(p.period / 2));
  const sq = Math.max(1, Math.round(Math.sqrt(p.period)));
  const diff = zip2(wmaArr(cl, half), wmaArr(cl, p.period), (a, b) => 2 * a - b);
  return { value: wmaArr(diff, sq) };
};

export const dema: IndicatorFn = (c, p) => {
  const e1 = emaArr(closes(c), p.period);
  const e2 = emaArr(e1, p.period);
  return { value: zip2(e1, e2, (a, b) => 2 * a - b) };
};

export const tema: IndicatorFn = (c, p) => {
  const e1 = emaArr(closes(c), p.period);
  const e2 = emaArr(e1, p.period);
  const e3 = emaArr(e2, p.period);
  const out = nullSeries(c.length);
  for (let i = 0; i < out.length; i++) {
    if (e1[i] !== null && e2[i] !== null && e3[i] !== null) out[i] = 3 * (e1[i] as number) - 3 * (e2[i] as number) + (e3[i] as number);
  }
  return { value: out };
};

/** KAMA کافمن: نسبت کارایی، ثابت هموارسازی fast/slow */
export const kama: IndicatorFn = (c, p) => {
  const n = c.length;
  const out = nullSeries(n);
  const per = p.period;
  if (n <= per) return { value: out };
  const fastSc = 2 / (p.fast + 1);
  const slowSc = 2 / (p.slow + 1);
  let vol = 0;
  for (let i = 1; i <= per; i++) vol += Math.abs(c[i].close - c[i - 1].close);
  let prev = c[per - 1].close;
  for (let i = per; i < n; i++) {
    if (i > per) vol += Math.abs(c[i].close - c[i - 1].close) - Math.abs(c[i - per].close - c[i - per - 1].close);
    const er = vol === 0 ? 0 : Math.abs(c[i].close - c[i - per].close) / vol;
    const sc = Math.pow(er * (fastSc - slowSc) + slowSc, 2);
    prev = prev + sc * (c[i].close - prev);
    out[i] = prev;
  }
  return { value: out };
};

/** VWMA: بدون حجم همه null */
export const vwma: IndicatorFn = (c, p) => {
  const v = volumes(c);
  if (!v) return NO_DATA;
  const n = c.length;
  const out = nullSeries(n);
  let pv = 0;
  let vs = 0;
  for (let i = 0; i < n; i++) {
    pv += c[i].close * v[i];
    vs += v[i];
    if (i >= p.period) {
      pv -= c[i - p.period].close * v[i - p.period];
      vs -= v[i - p.period];
    }
    if (i >= p.period - 1) out[i] = vs > 0 ? pv / vs : c[i].close;
  }
  return { value: out };
};

export const smma: IndicatorFn = (c, p) => ({ value: rmaArr(closes(c), p.period) });

/** ALMA: وزن گاوسی (offset و sigma اعشاری)؛ O(n*period) به‌خاطر وزن‌های ثابت پنجره */
export const alma: IndicatorFn = (c, p) => {
  const n = c.length;
  const out = nullSeries(n);
  const per = p.period;
  const m = Math.floor(p.offset * (per - 1));
  const s = per / p.sigma;
  const w: number[] = [];
  let norm = 0;
  for (let j = 0; j < per; j++) {
    const x = Math.exp(-((j - m) * (j - m)) / (2 * s * s));
    w.push(x);
    norm += x;
  }
  for (let i = per - 1; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < per; j++) sum += w[j] * c[i - per + 1 + j].close;
    out[i] = sum / norm;
  }
  return { value: out };
};

export const lsma: IndicatorFn = (c, p) => ({ value: linregArr(closes(c), p.period).value });

/** مک‌گینلی دینامیک؛ از اندیس period-1 نمایش داده می‌شه (بذر = قیمت) */
export const mcginley: IndicatorFn = (c, p) => {
  const n = c.length;
  const out = nullSeries(n);
  if (n === 0) return { value: out };
  let md = c[0].close;
  for (let i = 1; i < n; i++) {
    const ratio = md === 0 ? 1 : c[i].close / md;
    const d = 0.6 * p.period * Math.pow(ratio, 4);
    md = md + (c[i].close - md) / (d || 1);
    if (i >= p.period - 1) out[i] = md;
  }
  return { value: out };
};

export const medianPrice: IndicatorFn = (c) => ({ value: c.map((x) => (x.high + x.low) / 2) as Series });
export const typicalPrice: IndicatorFn = (c) => ({ value: c.map((x) => (x.high + x.low + x.close) / 3) as Series });
