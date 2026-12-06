// باندها و کانال‌ها + شاخص‌های روند (کلتنر، دونچین، انولوپ، کانال انحراف، آرون، ورتکس، زیگزاگ، پیوت، فراکتال، آلیگیتور، شیب، تریکس، DPO).
import type { Candle } from "@/lib/marketData/types";
import {
  atrArr, emaArr, lagSeries, linregArr, mapSeries, nullSeries, rmaArr, rollingArg, rollingExtreme, rollingSum, smaArr, trueRange, zip2, type Series,
} from "./util";
import type { IndicatorFn } from "./overlays";

const closes = (c: Candle[]) => c.map((x) => x.close);
const highs = (c: Candle[]) => c.map((x) => x.high);
const lows = (c: Candle[]) => c.map((x) => x.low);

export const keltner: IndicatorFn = (c, p) => {
  const mid = emaArr(closes(c), p.period);
  const atr = atrArr(highs(c), lows(c), closes(c), p.atrPeriod);
  return {
    upper: zip2(mid, atr, (m, a) => m + p.mult * a),
    middle: mid,
    lower: zip2(mid, atr, (m, a) => m - p.mult * a),
  };
};

export const donchian: IndicatorFn = (c, p) => {
  const upper = rollingExtreme(highs(c), p.period, "max");
  const lower = rollingExtreme(lows(c), p.period, "min");
  return { upper, middle: zip2(upper, lower, (a, b) => (a + b) / 2), lower };
};

export const envelopes: IndicatorFn = (c, p) => {
  const mid = smaArr(closes(c), p.period);
  const k = p.percent / 100;
  return { upper: mapSeries(mid, (m) => m * (1 + k)), middle: mid, lower: mapSeries(mid, (m) => m * (1 - k)) };
};

/** کانال انحراف: خط رگرسیون ± ضریب * انحراف معیار باقیمانده‌ها */
export const stdChannel: IndicatorFn = (c, p) => {
  const r = linregArr(closes(c), p.period);
  return {
    upper: zip2(r.value, r.sd, (v, s) => v + p.mult * s),
    middle: r.value,
    lower: zip2(r.value, r.sd, (v, s) => v - p.mult * s),
  };
};

function aroonParts(c: Candle[], period: number) {
  const win = period + 1;
  const hi = rollingArg(highs(c), win, "max");
  const lo = rollingArg(lows(c), win, "min");
  const up = nullSeries(c.length);
  const down = nullSeries(c.length);
  for (let i = 0; i < c.length; i++) {
    if (hi[i] === null || lo[i] === null) continue;
    up[i] = (100 * (period - (i - (hi[i] as number)))) / period;
    down[i] = (100 * (period - (i - (lo[i] as number)))) / period;
  }
  return { up, down };
}

export const aroon: IndicatorFn = (c, p) => aroonParts(c, p.period);
export const aroonOsc: IndicatorFn = (c, p) => {
  const a = aroonParts(c, p.period);
  return { value: zip2(a.up, a.down, (u, d) => u - d) };
};

export const vortex: IndicatorFn = (c, p) => {
  const n = c.length;
  const vmp: number[] = new Array(n).fill(0);
  const vmm: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    vmp[i] = Math.abs(c[i].high - c[i - 1].low);
    vmm[i] = Math.abs(c[i].low - c[i - 1].high);
  }
  const tr = trueRange(highs(c), lows(c), closes(c));
  const sp = rollingSum(vmp, p.period);
  const sm = rollingSum(vmm, p.period);
  const st = rollingSum(tr, p.period);
  const plus = nullSeries(n);
  const minus = nullSeries(n);
  for (let i = p.period; i < n; i++) {
    // اندیس 0 پیش‌حرکت ندارد پس پنجره از اندیس period کامل می‌شود
    const t = st[i] as number;
    if (t > 0) {
      plus[i] = (sp[i] as number) / t;
      minus[i] = (sm[i] as number) / t;
    }
  }
  return { plus, minus };
};

/** زیگزاگ بر اساس درصد انحراف؛ فقط روی کندل‌های پیوت مقدار دارد و بین پیوت‌ها null است (آخرین پیوت تاییدنشده). */
export const zigzag: IndicatorFn = (c, p) => {
  const n = c.length;
  const out = nullSeries(n);
  if (n === 0) return { value: out };
  const dev = p.deviation / 100;
  let dir = 0;
  let hiI = 0;
  let loI = 0;
  let extI = 0;
  let extV = 0;
  for (let i = 0; i < n; i++) {
    const h = c[i].high;
    const l = c[i].low;
    if (dir === 0) {
      if (h > c[hiI].high) hiI = i;
      if (l < c[loI].low) loI = i;
      if (h >= c[loI].low * (1 + dev) && loI !== i) {
        out[loI] = c[loI].low;
        dir = 1;
        extI = i;
        extV = h;
      } else if (l <= c[hiI].high * (1 - dev) && hiI !== i) {
        out[hiI] = c[hiI].high;
        dir = -1;
        extI = i;
        extV = l;
      }
    } else if (dir === 1) {
      if (h > extV) {
        extV = h;
        extI = i;
      } else if (l <= extV * (1 - dev)) {
        out[extI] = extV;
        dir = -1;
        extI = i;
        extV = l;
      }
    } else if (l < extV) {
      extV = l;
      extI = i;
    } else if (h >= extV * (1 + dev)) {
      out[extI] = extV;
      dir = 1;
      extI = i;
      extV = h;
    }
  }
  if (dir !== 0) out[extI] = extV;
  return { value: out };
};

/** پیوت روزانه از روز قبل (UTC). type: 0 کلاسیک، 1 فیبوناچی، 2 کاماریلا، 3 وودی. */
export const pivots: IndicatorFn = (c, p) => {
  const n = c.length;
  const keys = ["p", "r1", "r2", "r3", "s1", "s2", "s3"] as const;
  const res: Record<string, Series> = {};
  for (const k of keys) res[k] = nullSeries(n);
  let day = -1;
  let dh = 0;
  let dl = 0;
  let dc = 0;
  let have = false;
  let lv: number[] | null = null;
  for (let i = 0; i < n; i++) {
    const d = Math.floor(c[i].time / 86400);
    if (d !== day) {
      if (day !== -1) have = true;
      if (have) lv = pivotLevels(p.type, dh, dl, dc, c[i].open);
      day = d;
      dh = c[i].high;
      dl = c[i].low;
      dc = c[i].close;
    } else {
      dh = Math.max(dh, c[i].high);
      dl = Math.min(dl, c[i].low);
      dc = c[i].close;
    }
    if (lv) keys.forEach((k, j) => (res[k][i] = (lv as number[])[j]));
  }
  return res;
};

function pivotLevels(type: number, h: number, l: number, cl: number, todayOpen: number): number[] {
  const r = h - l;
  if (type === 1) {
    const P = (h + l + cl) / 3;
    return [P, P + 0.382 * r, P + 0.618 * r, P + r, P - 0.382 * r, P - 0.618 * r, P - r];
  }
  if (type === 2) {
    const P = (h + l + cl) / 3;
    return [P, cl + (r * 1.1) / 12, cl + (r * 1.1) / 6, cl + (r * 1.1) / 4, cl - (r * 1.1) / 12, cl - (r * 1.1) / 6, cl - (r * 1.1) / 4];
  }
  const P = type === 3 ? (h + l + 2 * todayOpen) / 4 : (h + l + cl) / 3;
  return [P, 2 * P - l, P + r, h + 2 * (P - l), 2 * P - h, P - r, l - 2 * (h - P)];
}

/** فراکتال بیل ویلیامز؛ مقدار روی خود کندل فراکتال (با تاخیر period کندل تایید می‌شه) */
export const fractals: IndicatorFn = (c, p) => {
  const n = c.length;
  const up = nullSeries(n);
  const down = nullSeries(n);
  const k = p.period;
  for (let i = k; i < n - k; i++) {
    let isUp = true;
    let isDown = true;
    for (let j = 1; j <= k; j++) {
      if (!(c[i].high > c[i - j].high && c[i].high > c[i + j].high)) isUp = false;
      if (!(c[i].low < c[i - j].low && c[i].low < c[i + j].low)) isDown = false;
    }
    if (isUp) up[i] = c[i].high;
    if (isDown) down[i] = c[i].low;
  }
  return { up, down };
};

/** آلیگیتور: SMMA قیمت میانه، به جلو جابه‌جا شده */
export const alligator: IndicatorFn = (c, p) => {
  const mid = c.map((x) => (x.high + x.low) / 2);
  return {
    jaw: lagSeries(rmaArr(mid, p.jaw), p.jawShift),
    teeth: lagSeries(rmaArr(mid, p.teeth), p.teethShift),
    lips: lagSeries(rmaArr(mid, p.lips), p.lipsShift),
  };
};

export const linregSlope: IndicatorFn = (c, p) => ({ value: linregArr(closes(c), p.period).slope });

/** TRIX: تغییر درصدی یک‌دوره‌ای EMA سه‌گانه */
export const trix: IndicatorFn = (c, p) => {
  const e3 = emaArr(emaArr(emaArr(closes(c), p.period), p.period), p.period);
  const out = nullSeries(c.length);
  for (let i = 1; i < e3.length; i++) {
    const a = e3[i];
    const b = e3[i - 1];
    if (a !== null && b !== null && b !== 0) out[i] = (100 * (a - b)) / b;
  }
  return { value: out, signal: emaArr(out, p.signal) };
};

/** DPO: قیمت جابه‌جا شده منهای SMA */
export const dpo: IndicatorFn = (c, p) => {
  const sm = smaArr(closes(c), p.period);
  const shift = Math.floor(p.period / 2) + 1;
  const out = nullSeries(c.length);
  for (let i = 0; i < c.length; i++) {
    if (sm[i] !== null && i - shift >= 0) out[i] = c[i - shift].close - (sm[i] as number);
  }
  return { value: out };
};
