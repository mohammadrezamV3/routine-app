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
