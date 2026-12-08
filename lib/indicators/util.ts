// ابزارهای خالص مشترک شاخص‌ها (بدون وابستگی به React یا سرور).
// فرض: سری ورودی فقط در ابتدا null دارد (دوره‌ی گرم‌شدن).

export type Series = (number | null)[];

export function nullSeries(n: number): Series {
  return new Array<number | null>(n).fill(null);
}

export function firstValid(v: Series): number {
  for (let i = 0; i < v.length; i++) if (v[i] !== null && Number.isFinite(v[i] as number)) return i;
  return -1;
}

/** میانگین ساده (O(n)) */
export function smaArr(v: Series, period: number): Series {
  const n = v.length;
  const out = nullSeries(n);
  const s = firstValid(v);
  if (s < 0 || period < 1) return out;
  let sum = 0;
  for (let i = s; i < n; i++) {
    sum += v[i] as number;
    if (i - s >= period) sum -= v[i - period] as number;
    if (i - s >= period - 1) out[i] = sum / period;
  }
  return out;
}

/** هموارسازی نمایی با بذر SMA؛ alpha = 2/(p+1) برای EMA و 1/p برای Wilder */
export function expSmooth(v: Series, period: number, alpha: number): Series {
  const n = v.length;
  const out = nullSeries(n);
  const s = firstValid(v);
  if (s < 0 || period < 1 || n - s < period) return out;
  let sum = 0;
  for (let i = s; i < s + period; i++) sum += v[i] as number;
  let prev = sum / period;
  out[s + period - 1] = prev;
  for (let i = s + period; i < n; i++) {
    prev = prev + alpha * ((v[i] as number) - prev);
    out[i] = prev;
  }
  return out;
}

export function emaArr(v: Series, period: number): Series {
  return expSmooth(v, period, 2 / (period + 1));
}

/** میانگین Wilder (RMA) */
export function rmaArr(v: Series, period: number): Series {
  return expSmooth(v, period, 1 / period);
}

/** میانگین وزنی خطی (وزن 1..p، تازه‌ترین بیشترین)؛ O(n) با جمع‌های لغزنده */
export function wmaArr(v: Series, period: number): Series {
  const n = v.length;
  const out = nullSeries(n);
  const s = firstValid(v);
  if (s < 0 || period < 1) return out;
  const denom = (period * (period + 1)) / 2;
  let sum = 0;
  let w = 0;
  for (let i = s; i < n; i++) {
    const x = v[i] as number;
    const k = i - s;
    if (k < period) {
      sum += x;
      w += (k + 1) * x;
    } else {
      w = w - sum + period * x;
      sum = sum - (v[i - period] as number) + x;
    }
    if (k >= period - 1) out[i] = w / denom;
  }
  return out;
}

/** بیشینه/کمینه‌ی لغزنده با صف یکنوا (O(n)) */
export function rollingExtreme(v: number[], period: number, mode: "max" | "min"): Series {
  const n = v.length;
  const out = nullSeries(n);
  if (period < 1) return out;
  const dq: number[] = [];
  let head = 0;
  for (let i = 0; i < n; i++) {
    const x = v[i];
    while (dq.length > head) {
      const last = v[dq[dq.length - 1]];
      if (mode === "max" ? last <= x : last >= x) dq.pop();
      else break;
    }
    dq.push(i);
    if (dq[head] <= i - period) head++;
    if (i >= period - 1) out[i] = v[dq[head]];
  }
  return out;
}

/** True Range؛ اولین کندل = high-low */
export function trueRange(h: number[], l: number[], c: number[]): number[] {
  const out: number[] = new Array(h.length);
  for (let i = 0; i < h.length; i++) {
    if (i === 0) out[i] = h[i] - l[i];
    else out[i] = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
  }
  return out;
}

/** ATR با میانگین Wilder (اولین مقدار در اندیس period-1) */
export function atrArr(h: number[], l: number[], c: number[], period: number): Series {
  return rmaArr(trueRange(h, l, c), period);
}

// ── ابزارهای مشترک شاخص‌های تکمیلی ──────────────────────────────────

/** سری ورودی رو از اولین مقدار معتبر برش می‌ده، fn رو روش اجرا می‌کنه و دوباره با null جلو پر می‌کنه */
export function onValid(v: Series, fn: (x: number[]) => Series): Series {
  const s = firstValid(v);
  const out = nullSeries(v.length);
  if (s < 0) return out;
  const r = fn(v.slice(s) as number[]);
  for (let i = 0; i < r.length; i++) out[s + i] = r[i];
  return out;
}

/** ترکیب نقطه‌ای دو سری؛ هر جا یکی null باشه خروجی null */
export function zip2(a: Series, b: Series, fn: (x: number, y: number) => number): Series {
  const out = nullSeries(a.length);
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x !== null && y !== null) {
      const r = fn(x, y);
      out[i] = Number.isFinite(r) ? r : null;
    }
  }
  return out;
}

export function mapSeries(a: Series, fn: (x: number) => number): Series {
  return a.map((x) => {
    if (x === null) return null;
    const r = fn(x);
    return Number.isFinite(r) ? r : null;
  });
}

/** جمع لغزنده روی آرایه‌ی عددی */
export function rollingSum(v: number[], period: number): Series {
  const out = nullSeries(v.length);
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    s += v[i];
    if (i >= period) s -= v[i - period];
    if (i >= period - 1) out[i] = s;
  }
  return out;
}

/** انحراف معیار جامعه با جمع‌های لغزنده (O(n)) */
export function stdevArr(v: number[], period: number): Series {
  const out = nullSeries(v.length);
  let s = 0;
  let q = 0;
  for (let i = 0; i < v.length; i++) {
    s += v[i];
    q += v[i] * v[i];
    if (i >= period) {
      s -= v[i - period];
      q -= v[i - period] * v[i - period];
    }
    if (i >= period - 1) {
      const m = s / period;
      out[i] = Math.sqrt(Math.max(0, q / period - m * m));
    }
  }
  return out;
}

/** رگرسیون خطی لغزنده (O(n)): مقدار خط در آخرین کندل پنجره، شیب و انحراف باقیمانده‌ها */
export function linregArr(y: number[], period: number): { value: Series; slope: Series; sd: Series } {
  const n = y.length;
  const value = nullSeries(n);
  const slope = nullSeries(n);
  const sd = nullSeries(n);
  const p = period;
  if (p < 1) return { value, slope, sd };
  const sx = (p * (p - 1)) / 2;
  const sxx = ((p - 1) * p * (2 * p - 1)) / 6;
  const den = p * sxx - sx * sx;
  let sy = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    if (i < p) {
      sy += y[i];
      sxy += i * y[i];
      syy += y[i] * y[i];
    } else {
      const o = y[i - p];
      sxy = sxy - (sy - o) + (p - 1) * y[i];
      sy = sy - o + y[i];
      syy = syy - o * o + y[i] * y[i];
    }
    if (i >= p - 1) {
      const b = p === 1 ? 0 : (p * sxy - sx * sy) / den;
      const a = (sy - b * sx) / p;
      value[i] = a + b * (p - 1);
      slope[i] = b;
      const sse = syy - a * sy - b * sxy;
      sd[i] = Math.sqrt(Math.max(0, sse / p));
    }
  }
  return { value, slope, sd };
}

/** اندیس بیشینه/کمینه‌ی پنجره (در تساوی تازه‌ترین)؛ O(n) */
export function rollingArg(v: number[], window: number, mode: "max" | "min"): Series {
  const n = v.length;
  const out = nullSeries(n);
  const dq: number[] = [];
  let head = 0;
  for (let i = 0; i < n; i++) {
    const x = v[i];
    while (dq.length > head) {
      const last = v[dq[dq.length - 1]];
      if (mode === "max" ? last <= x : last >= x) dq.pop();
      else break;
    }
    dq.push(i);
    if (dq[head] <= i - window) head++;
    if (i >= window - 1) out[i] = dq[head];
  }
  return out;
}

/** RSI وایلدر روی آرایه‌ی دلخواه (اولین مقدار در اندیس period) */
export function rsiOf(v: number[], period: number): Series {
  const n = v.length;
  const out = nullSeries(n);
  if (n <= period) return out;
  let ag = 0;
  let al = 0;
  for (let i = 1; i <= period; i++) {
    const d = v[i] - v[i - 1];
    if (d > 0) ag += d;
    else al -= d;
  }
  ag /= period;
  al /= period;
  const val = () => (al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al));
  out[period] = val();
  for (let i = period + 1; i < n; i++) {
    const d = v[i] - v[i - 1];
    ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
    al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
    out[i] = val();
  }
  return out;
}

/** تاخیر: مقدار اندیس i-k در اندیس i */
export function lagSeries(v: Series, k: number): Series {
  const out = nullSeries(v.length);
  for (let i = k; i < v.length; i++) out[i] = v[i - k];
  return out;
}

/** اگه حجم واقعی در کندل‌ها نبود null برمی‌گرده (شاخص‌های حجمی خروجی null می‌دن) */
export function volumes(c: { volume?: number }[]): number[] | null {
  let any = false;
  const out: number[] = new Array(c.length);
  for (let i = 0; i < c.length; i++) {
    const v = c[i].volume;
    if (typeof v === "number" && Number.isFinite(v)) {
      out[i] = v;
      if (v > 0) any = true;
    } else out[i] = 0;
  }
  return any ? out : null;
}
