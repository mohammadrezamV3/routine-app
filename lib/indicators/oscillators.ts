// اسیلاتورها و شاخص‌های پنل جدا.
import type { Candle } from "@/lib/marketData/types";
import { atrArr, emaArr, nullSeries, rmaArr, rollingExtreme, smaArr, trueRange, type Series } from "./util";
import type { IndicatorFn } from "./overlays";

/** RSI وایلدر */
export const rsi: IndicatorFn = (c, p) => {
  const n = c.length;
  const out = nullSeries(n);
  const period = p.period;
  if (n <= period) return { value: out };
  let ag = 0;
  let al = 0;
  for (let i = 1; i <= period; i++) {
    const d = c[i].close - c[i - 1].close;
    if (d > 0) ag += d;
    else al -= d;
  }
  ag /= period;
  al /= period;
  const val = () => (al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al));
  out[period] = val();
  for (let i = period + 1; i < n; i++) {
    const d = c[i].close - c[i - 1].close;
    ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
    al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
    out[i] = val();
  }
  return { value: out };
};

export const macd: IndicatorFn = (c, p) => {
  const cl = c.map((x) => x.close);
  const f = emaArr(cl, p.fast);
  const s = emaArr(cl, p.slow);
  const line: Series = f.map((x, i) => (x === null || s[i] === null ? null : x - (s[i] as number)));
  const signal = emaArr(line, p.signal);
  const hist: Series = line.map((x, i) => (x === null || signal[i] === null ? null : x - (signal[i] as number)));
  return { macd: line, signal, hist };
};

export const stoch: IndicatorFn = (c, p) => {
  const n = c.length;
  const hh = rollingExtreme(c.map((x) => x.high), p.k, "max");
  const ll = rollingExtreme(c.map((x) => x.low), p.k, "min");
  const raw = nullSeries(n);
  for (let i = 0; i < n; i++) {
    if (hh[i] === null || ll[i] === null) continue;
    const r = (hh[i] as number) - (ll[i] as number);
    raw[i] = r === 0 ? 50 : (100 * (c[i].close - (ll[i] as number))) / r;
  }
  const k = smaArr(raw, p.smooth);
  const d = smaArr(k, p.d);
  return { k, d };
};

export const atr: IndicatorFn = (c, p) => ({
  value: atrArr(c.map((x) => x.high), c.map((x) => x.low), c.map((x) => x.close), p.period),
});

export const cci: IndicatorFn = (c, p) => {
  const n = c.length;
  const tp = c.map((x) => (x.high + x.low + x.close) / 3);
  const ma = smaArr(tp, p.period);
  const out = nullSeries(n);
  for (let i = p.period - 1; i < n; i++) {
    const m = ma[i] as number;
    let dev = 0;
    for (let j = i - p.period + 1; j <= i; j++) dev += Math.abs(tp[j] - m);
    dev /= p.period;
    out[i] = dev === 0 ? 0 : (tp[i] - m) / (0.015 * dev);
  }
  return { value: out };
};

/** ADX با هموارسازی وایلدر؛ +DI و -DI هم برمی‌گردن */
export const adx: IndicatorFn = (c, p) => {
  const n = c.length;
  const period = p.period;
  const adxS = nullSeries(n);
  const pdi = nullSeries(n);
  const mdi = nullSeries(n);
  if (n <= period) return { adx: adxS, plusDi: pdi, minusDi: mdi };
  const tr = trueRange(c.map((x) => x.high), c.map((x) => x.low), c.map((x) => x.close));
  let sTr = 0;
  let sP = 0;
  let sM = 0;
  const dx: number[] = [];
  let prevAdx = 0;
  for (let i = 1; i < n; i++) {
    const up = c[i].high - c[i - 1].high;
    const dn = c[i - 1].low - c[i].low;
    const pm = up > dn && up > 0 ? up : 0;
    const mm = dn > up && dn > 0 ? dn : 0;
    if (i <= period) {
      sTr += tr[i];
      sP += pm;
      sM += mm;
    } else {
      sTr = sTr - sTr / period + tr[i];
      sP = sP - sP / period + pm;
      sM = sM - sM / period + mm;
    }
    if (i >= period) {
      const pd = sTr === 0 ? 0 : (100 * sP) / sTr;
      const md = sTr === 0 ? 0 : (100 * sM) / sTr;
      pdi[i] = pd;
      mdi[i] = md;
      const d = pd + md === 0 ? 0 : (100 * Math.abs(pd - md)) / (pd + md);
      dx.push(d);
      if (dx.length === period) {
        prevAdx = dx.reduce((a, b) => a + b, 0) / period;
        adxS[i] = prevAdx;
      } else if (dx.length > period) {
        prevAdx = (prevAdx * (period - 1) + d) / period;
        adxS[i] = prevAdx;
      }
    }
  }
  return { adx: adxS, plusDi: pdi, minusDi: mdi };
};

export const obv: IndicatorFn = (c) => {
  const out = nullSeries(c.length);
  let acc = 0;
  for (let i = 0; i < c.length; i++) {
    if (i > 0) {
      const v = c[i].volume ?? 0;
      if (c[i].close > c[i - 1].close) acc += v;
      else if (c[i].close < c[i - 1].close) acc -= v;
    }
    out[i] = acc;
  }
  return { value: out };
};

export const mfi: IndicatorFn = (c, p) => {
  const n = c.length;
  const out = nullSeries(n);
  const period = p.period;
  const tp = c.map((x) => (x.high + x.low + x.close) / 3);
  const pos: number[] = new Array(n).fill(0);
  const neg: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const flow = tp[i] * (c[i].volume ?? 0);
    if (tp[i] > tp[i - 1]) pos[i] = flow;
    else if (tp[i] < tp[i - 1]) neg[i] = flow;
  }
  let sp = 0;
  let sn = 0;
  for (let i = 1; i < n; i++) {
    sp += pos[i];
    sn += neg[i];
    if (i > period) {
      sp -= pos[i - period];
      sn -= neg[i - period];
    }
    if (i >= period) out[i] = sn <= 0 ? (sp <= 0 ? 50 : 100) : 100 - 100 / (1 + sp / sn);
  }
  return { value: out };
};

export const williams: IndicatorFn = (c, p) => {
  const n = c.length;
  const hh = rollingExtreme(c.map((x) => x.high), p.period, "max");
  const ll = rollingExtreme(c.map((x) => x.low), p.period, "min");
  const out = nullSeries(n);
  for (let i = 0; i < n; i++) {
    if (hh[i] === null || ll[i] === null) continue;
    const r = (hh[i] as number) - (ll[i] as number);
    out[i] = r === 0 ? -50 : (-100 * ((hh[i] as number) - c[i].close)) / r;
  }
  return { value: out };
};

export const volume: IndicatorFn = (c: Candle[]) => ({ value: c.map((x) => x.volume ?? 0) });

// برای استفاده‌ی احتمالی بیرونی
export { rmaArr };
