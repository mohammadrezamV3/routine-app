// شاخص‌های روی چارت قیمت. هر تابع: (کندل‌ها، پارامترها) → خروجی‌های هم‌طول با null در گرم‌شدن.
import type { Candle } from "@/lib/marketData/types";
import { atrArr, emaArr, nullSeries, rollingExtreme, smaArr, wmaArr, type Series } from "./util";

export type IndicatorFn = (candles: Candle[], p: Record<string, number>) => Record<string, Series>;

const closes = (c: Candle[]) => c.map((x) => x.close);

export const sma: IndicatorFn = (c, p) => ({ value: smaArr(closes(c), p.period) });
export const ema: IndicatorFn = (c, p) => ({ value: emaArr(closes(c), p.period) });
export const wma: IndicatorFn = (c, p) => ({ value: wmaArr(closes(c), p.period) });

/** بولینگر: انحراف معیار جامعه (مثل TradingView) */
export const bb: IndicatorFn = (c, p) => {
  const n = c.length;
  const period = p.period;
  const mid = smaArr(closes(c), period);
  const upper = nullSeries(n);
  const lower = nullSeries(n);
  let sum = 0;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const x = c[i].close;
    sum += x;
    sq += x * x;
    if (i >= period) {
      const o = c[i - period].close;
      sum -= o;
      sq -= o * o;
    }
    if (i >= period - 1) {
      const m = sum / period;
      const sd = Math.sqrt(Math.max(0, sq / period - m * m));
      upper[i] = m + p.mult * sd;
      lower[i] = m - p.mult * sd;
    }
  }
  return { upper, middle: mid, lower };
};

/** VWAP با ریست روزانه UTC. اگر حجم نبود، وزن برابر. */
export const vwap: IndicatorFn = (c) => {
  const n = c.length;
  const out = nullSeries(n);
  let day = -1;
  let pv = 0;
  let vol = 0;
  let tpSum = 0;
  let cnt = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.floor(c[i].time / 86400);
    if (d !== day) {
      day = d;
      pv = 0;
      vol = 0;
      tpSum = 0;
      cnt = 0;
    }
    const tp = (c[i].high + c[i].low + c[i].close) / 3;
    const w = c[i].volume ?? 1;
    pv += tp * w;
    vol += w;
    tpSum += tp;
    cnt++;
    out[i] = vol > 0 ? pv / vol : tpSum / cnt;
  }
  return { value: out };
};

/** ایچیموکو: spanA/spanB به اندازه‌ی displacement به جلو رانده می‌شن (در طول همین کندل‌ها)، chikou به عقب. */
export const ichimoku: IndicatorFn = (c, p) => {
  const n = c.length;
  const h = c.map((x) => x.high);
  const l = c.map((x) => x.low);
  const mid = (period: number): Series => {
    const hh = rollingExtreme(h, period, "max");
    const ll = rollingExtreme(l, period, "min");
    return hh.map((x, i) => (x === null || ll[i] === null ? null : (x + (ll[i] as number)) / 2));
  };
  const tenkan = mid(p.tenkan);
  const kijun = mid(p.kijun);
  const spanBRaw = mid(p.senkouB);
  const d = p.displacement;
  const spanA = nullSeries(n);
  const spanB = nullSeries(n);
  const chikou = nullSeries(n);
  for (let i = 0; i < n; i++) {
    const j = i - d;
    if (j >= 0) {
      const t = tenkan[j];
      const k = kijun[j];
      spanA[i] = t === null || k === null ? null : (t + k) / 2;
      spanB[i] = spanBRaw[j];
    }
    if (i + d < n) chikou[i] = c[i + d].close;
  }
  return { tenkan, kijun, spanA, spanB, chikou };
};

/** Parabolic SAR (Wilder) */
export const psar: IndicatorFn = (c, p) => {
  const n = c.length;
  const out = nullSeries(n);
  if (n < 2) return { value: out };
  const { step, maxStep } = p;
  let bull = c[1].close >= c[0].close;
  let sar = bull ? c[0].low : c[0].high;
  let ep = bull ? c[0].high : c[0].low;
  let af = step;
  for (let i = 1; i < n; i++) {
    sar = sar + af * (ep - sar);
    if (bull) {
      sar = Math.min(sar, c[i - 1].low, i >= 2 ? c[i - 2].low : Infinity);
      if (c[i].low < sar) {
        bull = false;
        sar = ep;
        ep = c[i].low;
        af = step;
      } else if (c[i].high > ep) {
        ep = c[i].high;
        af = Math.min(af + step, maxStep);
      }
    } else {
      sar = Math.max(sar, c[i - 1].high, i >= 2 ? c[i - 2].high : -Infinity);
      if (c[i].high > sar) {
        bull = true;
        sar = ep;
        ep = c[i].high;
        af = step;
      } else if (c[i].low < ep) {
        ep = c[i].low;
        af = Math.min(af + step, maxStep);
      }
    }
    out[i] = sar;
  }
  return { value: out };
};

/** Supertrend با ATR وایلدر؛ زیر قیمت در روند صعودی، بالای قیمت در نزولی */
export const supertrend: IndicatorFn = (c, p) => {
  const n = c.length;
  const out = nullSeries(n);
  const atr = atrArr(c.map((x) => x.high), c.map((x) => x.low), c.map((x) => x.close), p.period);
  let fu = 0;
  let fl = 0;
  let dir = 1;
  let started = false;
  for (let i = 0; i < n; i++) {
    const a = atr[i];
    if (a === null) continue;
    const hl2 = (c[i].high + c[i].low) / 2;
    const up = hl2 + p.mult * a;
    const lo = hl2 - p.mult * a;
    if (!started) {
      started = true;
      fu = up;
      fl = lo;
      dir = c[i].close >= hl2 ? 1 : -1;
    } else {
      const pc = c[i - 1].close;
      const nfu = up < fu || pc > fu ? up : fu;
      const nfl = lo > fl || pc < fl ? lo : fl;
      fu = nfu;
      fl = nfl;
      if (dir === -1 && c[i].close > fu) dir = 1;
      else if (dir === 1 && c[i].close < fl) dir = -1;
    }
    out[i] = dir === 1 ? fl : fu;
  }
  return { value: out };
};
