// اسیلاتورها و مومنتوم تکمیلی.
import type { Candle } from "@/lib/marketData/types";
import {
  emaArr, linregArr, nullSeries, onValid, rollingExtreme, rollingSum, rsiOf, smaArr, stdevArr, trueRange, wmaArr, zip2, type Series,
} from "./util";
import type { IndicatorFn } from "./overlays";

const closes = (c: Candle[]) => c.map((x) => x.close);
const hl2 = (c: Candle[]) => c.map((x) => (x.high + x.low) / 2);

/** استوکاستیک روی یک سری (٪ بین کمینه و بیشینه‌ی پنجره) */
function stochOf(v: Series, period: number, fallback = 50): Series {
  return onValid(v, (x) => {
    const hh = rollingExtreme(x, period, "max");
    const ll = rollingExtreme(x, period, "min");
    const out = nullSeries(x.length);
    for (let i = 0; i < x.length; i++) {
      if (hh[i] === null || ll[i] === null) continue;
      const r = (hh[i] as number) - (ll[i] as number);
      out[i] = r === 0 ? fallback : (100 * (x[i] - (ll[i] as number))) / r;
    }
    return out;
  });
}

export const stochRsi: IndicatorFn = (c, p) => {
  const r = rsiOf(closes(c), p.rsiPeriod);
  const raw = stochOf(r, p.stochPeriod);
  const k = smaArr(raw, p.k);
  return { k, d: smaArr(k, p.d) };
};

export const roc: IndicatorFn = (c, p) => {
  const out = nullSeries(c.length);
  for (let i = p.period; i < c.length; i++) {
    const b = c[i - p.period].close;
    if (b !== 0) out[i] = (100 * (c[i].close - b)) / b;
  }
  return { value: out };
};

export const momentum: IndicatorFn = (c, p) => {
  const out = nullSeries(c.length);
  for (let i = p.period; i < c.length; i++) out[i] = c[i].close - c[i - p.period].close;
  return { value: out };
};

function aoSeries(c: Candle[], fast: number, slow: number): Series {
  const m = hl2(c);
  return zip2(smaArr(m, fast), smaArr(m, slow), (a, b) => a - b);
}

export const awesome: IndicatorFn = (c, p) => ({ value: aoSeries(c, p.fast, p.slow) });

export const accelerator: IndicatorFn = (c, p) => {
  const ao = aoSeries(c, p.fast, p.slow);
  return { value: zip2(ao, smaArr(ao, p.signal), (a, b) => a - b) };
};

export const cmo: IndicatorFn = (c, p) => {
  const n = c.length;
  const up: number[] = new Array(n).fill(0);
  const dn: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const d = c[i].close - c[i - 1].close;
    if (d > 0) up[i] = d;
    else dn[i] = -d;
  }
  const su = rollingSum(up, p.period);
  const sd = rollingSum(dn, p.period);
  const out = nullSeries(n);
  for (let i = p.period; i < n; i++) {
    const t = (su[i] as number) + (sd[i] as number);
    out[i] = t === 0 ? 0 : (100 * ((su[i] as number) - (sd[i] as number))) / t;
  }
  return { value: out };
};

export const ultimate: IndicatorFn = (c, p) => {
  const n = c.length;
  const bp: number[] = new Array(n).fill(0);
  const tr = trueRange(c.map((x) => x.high), c.map((x) => x.low), closes(c));
  const trr: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const lo = Math.min(c[i].low, c[i - 1].close);
    bp[i] = c[i].close - lo;
    trr[i] = Math.max(c[i].high, c[i - 1].close) - lo;
  }
  void tr;
  const bs = [p.p1, p.p2, p.p3].map((k) => rollingSum(bp, k));
  const ts = [p.p1, p.p2, p.p3].map((k) => rollingSum(trr, k));
  const out = nullSeries(n);
  const start = Math.max(p.p1, p.p2, p.p3);
  const avg = (k: number, i: number) => ((ts[k][i] as number) === 0 ? 0 : (bs[k][i] as number) / (ts[k][i] as number));
  for (let i = start; i < n; i++) out[i] = (100 * (4 * avg(0, i) + 2 * avg(1, i) + avg(2, i))) / 7;
  return { value: out };
};

export const tsi: IndicatorFn = (c, p) => {
  const n = c.length;
  const m = nullSeries(n);
  const am = nullSeries(n);
  for (let i = 1; i < n; i++) {
    const d = c[i].close - c[i - 1].close;
    m[i] = d;
    am[i] = Math.abs(d);
  }
  const num = emaArr(emaArr(m, p.long), p.short);
  const den = emaArr(emaArr(am, p.long), p.short);
  const t = zip2(num, den, (a, b) => (b === 0 ? 0 : (100 * a) / b));
  return { tsi: t, signal: emaArr(t, p.signal) };
};

export const ppo: IndicatorFn = (c, p) => {
  const cl = closes(c);
  const f = emaArr(cl, p.fast);
  const s = emaArr(cl, p.slow);
  const line = zip2(f, s, (a, b) => (b === 0 ? NaN : (100 * (a - b)) / b));
  const signal = emaArr(line, p.signal);
  return { ppo: line, signal, hist: zip2(line, signal, (a, b) => a - b) };
};

function rocArr(cl: number[], period: number): Series {
  const out = nullSeries(cl.length);
  for (let i = period; i < cl.length; i++) if (cl[i - period] !== 0) out[i] = (100 * (cl[i] - cl[i - period])) / cl[i - period];
  return out;
}

export const kst: IndicatorFn = (c, p) => {
  const cl = closes(c);
  const parts = [1, 2, 3, 4].map((k) => smaArr(rocArr(cl, p[`r${k}`]), p[`s${k}`]));
  const out = nullSeries(c.length);
  for (let i = 0; i < c.length; i++) {
    if (parts.every((a) => a[i] !== null)) out[i] = parts.reduce((acc, a, j) => acc + (j + 1) * (a[i] as number), 0);
  }
  return { kst: out, signal: smaArr(out, p.signal) };
};

export const coppock: IndicatorFn = (c, p) => {
  const cl = closes(c);
  return { value: wmaArr(zip2(rocArr(cl, p.roc1), rocArr(cl, p.roc2), (a, b) => a + b), p.wma) };
};

export const rvi: IndicatorFn = (c, p) => {
  const n = c.length;
  const num = nullSeries(n);
  const den = nullSeries(n);
  const co = c.map((x) => x.close - x.open);
  const hl = c.map((x) => x.high - x.low);
  for (let i = 3; i < n; i++) {
    num[i] = (co[i] + 2 * co[i - 1] + 2 * co[i - 2] + co[i - 3]) / 6;
    den[i] = (hl[i] + 2 * hl[i - 1] + 2 * hl[i - 2] + hl[i - 3]) / 6;
  }
  const r = zip2(smaArr(num, p.period), smaArr(den, p.period), (a, b) => (b === 0 ? 0 : a / b));
  const sig = nullSeries(n);
  for (let i = 3; i < n; i++) {
    if (r[i] !== null && r[i - 1] !== null && r[i - 2] !== null && r[i - 3] !== null) {
      sig[i] = ((r[i] as number) + 2 * (r[i - 1] as number) + 2 * (r[i - 2] as number) + (r[i - 3] as number)) / 6;
    }
  }
  return { rvi: r, signal: sig };
};

/** تبدیل فیشر (ایلرز) روی قیمت میانه */
export const fisher: IndicatorFn = (c, p) => {
  const n = c.length;
  const m = hl2(c);
  const hh = rollingExtreme(m, p.period, "max");
  const ll = rollingExtreme(m, p.period, "min");
  const fi = nullSeries(n);
  const trig = nullSeries(n);
  let v = 0;
  let f = 0;
  for (let i = p.period - 1; i < n; i++) {
    const r = (hh[i] as number) - (ll[i] as number);
    const norm = r === 0 ? 0 : (m[i] - (ll[i] as number)) / r - 0.5;
    v = Math.max(-0.999, Math.min(0.999, 0.66 * norm + 0.67 * v));
    const prevF = f;
    f = 0.5 * Math.log((1 + v) / (1 - v)) + 0.5 * f;
    fi[i] = f;
    if (i > p.period - 1) trig[i] = prevF;
  }
  return { fisher: fi, trigger: trig };
};

/** Schaff Trend Cycle */
export const stc: IndicatorFn = (c, p) => {
  const cl = closes(c);
  const macd = zip2(emaArr(cl, p.fast), emaArr(cl, p.slow), (a, b) => a - b);
  const smoothStoch = (src: Series): Series =>
    onValid(src, (x) => {
      const hh = rollingExtreme(x, p.cycle, "max");
      const ll = rollingExtreme(x, p.cycle, "min");
      const out = nullSeries(x.length);
      let prev: number | null = null;
      for (let i = 0; i < x.length; i++) {
        if (hh[i] === null) continue;
        const r = (hh[i] as number) - (ll[i] as number);
        const rawV: number = r > 0 ? (100 * (x[i] - (ll[i] as number))) / r : (prev ?? 0);
        prev = prev === null ? rawV : prev + p.factor * (rawV - prev);
        out[i] = prev;
      }
      return out;
    });
  return { value: smoothStoch(smoothStoch(macd)) };
};

export const elderRay: IndicatorFn = (c, p) => {
  const e = emaArr(closes(c), p.period);
  return {
    bull: zip2(e, c.map((x) => x.high) as Series, (m, h) => h - m),
    bear: zip2(e, c.map((x) => x.low) as Series, (m, l) => l - m),
  };
};

/** Connors RSI = میانگین RSI قیمت، RSI رشته‌ی صعود/نزول و رتبه‌ی درصدی ROC (O(n*rankPeriod)) */
export const connorsRsi: IndicatorFn = (c, p) => {
  const n = c.length;
  const cl = closes(c);
  const r1 = rsiOf(cl, p.rsiPeriod);
  const streak: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const d = cl[i] - cl[i - 1];
    streak[i] = d > 0 ? Math.max(streak[i - 1], 0) + 1 : d < 0 ? Math.min(streak[i - 1], 0) - 1 : 0;
  }
  const r2 = rsiOf(streak, p.streakPeriod);
  const roc1: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) roc1[i] = cl[i - 1] === 0 ? 0 : (100 * (cl[i] - cl[i - 1])) / cl[i - 1];
  const out = nullSeries(n);
  for (let i = p.rankPeriod; i < n; i++) {
    let below = 0;
    for (let j = i - p.rankPeriod; j < i; j++) if (roc1[j] < roc1[i]) below++;
    const rank = (100 * below) / p.rankPeriod;
    if (r1[i] !== null && r2[i] !== null) out[i] = ((r1[i] as number) + (r2[i] as number) + rank) / 3;
  }
  return { value: out };
};

/** Squeeze Momentum (LazyBear): value هیستوگرام مومنتوم، squeeze = 1 وقتی بولینگر داخل کلتنر است */
export const squeeze: IndicatorFn = (c, p) => {
  const n = c.length;
  const cl = closes(c);
  const hi = rollingExtreme(c.map((x) => x.high), p.period, "max");
  const lo = rollingExtreme(c.map((x) => x.low), p.period, "min");
  const sm = smaArr(cl, p.period);
  const sd = stdevArr(cl, p.period);
  const tr = trueRange(c.map((x) => x.high), c.map((x) => x.low), cl);
  const rangeMa = smaArr(tr, p.period);
  const dev: Series = nullSeries(n);
  const sq = nullSeries(n);
  for (let i = 0; i < n; i++) {
    if (hi[i] === null || sm[i] === null) continue;
    dev[i] = cl[i] - (((hi[i] as number) + (lo[i] as number)) / 2 + (sm[i] as number)) / 2;
    const bbU = (sm[i] as number) + p.mult * (sd[i] as number);
    const bbL = (sm[i] as number) - p.mult * (sd[i] as number);
    const kcU = (sm[i] as number) + p.kcMult * (rangeMa[i] as number);
    const kcL = (sm[i] as number) - p.kcMult * (rangeMa[i] as number);
    sq[i] = bbL > kcL && bbU < kcU ? 1 : 0;
  }
  const val = onValid(dev, (x) => linregArr(x, p.period).value);
  return { value: val, squeeze: sq };
};

