// توابع داخلی Arion Script. هر فراخوانی (site) تاریخچه‌ی آرگومان‌ها و خروجی خودش رو
// به‌ازای هر کندل نگه می‌داره؛ پس هیچ تابعی به حافظه‌ی سراسری یا کد پویا وابسته نیست.
import { MAX_LEN } from "./types";

export type Val = number | boolean | null | Val[];
export type Cands = { o: number[]; h: number[]; l: number[]; c: number[]; v: (number | null)[]; tr: number[] };
export type Site = { args: (number | boolean | null)[][]; out: (number | null)[]; aux: (number | null)[][]; hits: (number | null)[]; last: number };
export type Ctx = { i: number; n: number; a: (number | boolean | null | undefined)[]; site: Site; c: Cands; charge: (k: number) => void };

export type FnDef = {
  params: string[];
  min: number;
  /** Infinity برای توابع چندآرگومانی */
  max: number;
  /** نوع هر آرگومان: n عدد، b شرط. آخرین حرف برای آرگومان‌های اضافه تکرار می‌شه */
  kinds: string;
  /** وضعیت‌دار: داخل حلقه‌ی for مجاز نیست */
  stateful: boolean;
  tuple?: number;
  run: (x: Ctx) => Val;
};

const nn = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const fin = (v: number): number | null => (Number.isFinite(v) ? v : null);
const at = <T,>(arr: (T | null | undefined)[] | undefined, i: number): T | null => (arr && i >= 0 && i < arr.length ? arr[i] ?? null : null);
const len = (v: unknown, def = 14): number | null => {
  const d = v === undefined ? def : nn(v);
  if (d === null) return null;
  const f = Math.floor(d);
  return f < 1 ? null : Math.min(f, MAX_LEN);
};
const numArr = (a: (number | boolean | null)[] | undefined, i: number): number | null => nn(at(a as (number | null)[], i));

/** پنجره‌ی n تایی تا اندیس i کاملا معتبر؟ */
function full(arr: (number | boolean | null)[], i: number, n: number): boolean {
  if (i - n + 1 < 0) return false;
  for (let k = i - n + 1; k <= i; k++) if (nn(arr[k]) === null) return false;
  return true;
}
function sumWin(arr: (number | boolean | null)[], i: number, n: number): number | null {
  if (!full(arr, i, n)) return null;
  let s = 0;
  for (let k = i - n + 1; k <= i; k++) s += arr[k] as number;
  return s;
}
function wmaOn(arr: (number | boolean | null)[], i: number, n: number): number | null {
  if (!full(arr, i, n)) return null;
  let s = 0;
  for (let k = 0; k < n; k++) s += (arr[i - n + 1 + k] as number) * (k + 1);
  return s / ((n * (n + 1)) / 2);
}
function expStep(src: (number | boolean | null)[], out: (number | null)[], i: number, n: number, alpha: number): number | null {
  const v = nn(src[i]);
  if (v === null) return (out[i] = null);
  const p = i > 0 ? nn(out[i - 1]) : null;
  if (p !== null) return (out[i] = p + alpha * (v - p));
  const s = sumWin(src, i, n);
  return (out[i] = s === null ? null : s / n);
}
function stdevOn(arr: (number | boolean | null)[], i: number, n: number): number | null {
  const s = sumWin(arr, i, n);
  if (s === null) return null;
  const m = s / n;
  let q = 0;
  for (let k = i - n + 1; k <= i; k++) { const d = (arr[k] as number) - m; q += d * d; }
  return Math.sqrt(q / n);
}
function extreme(arr: (number | boolean | null)[], i: number, n: number, max: boolean): number | null {
  if (!full(arr, i, n)) return null;
  let r = arr[i] as number;
  for (let k = i - n + 1; k < i; k++) { const v = arr[k] as number; if (max ? v > r : v < r) r = v; }
  return r;
}
const aux = (s: Site, k: number) => (s.aux[k] ??= []);

const D = (params: string[], min: number, run: (x: Ctx) => Val, o: Partial<Pick<FnDef, "max" | "kinds" | "stateful" | "tuple">> = {}): FnDef =>
  ({ params, min, max: o.max ?? params.length, kinds: o.kinds ?? "n", stateful: o.stateful ?? false, tuple: o.tuple, run });

/** سری ورودی اول؛ هر تابع وضعیت‌دار آرگومان‌هاش رو توسط مفسر در site.args[k][i] ثبت‌شده می‌بینه */
const H = (x: Ctx, k = 0) => x.site.args[k];

function windowFn(f: (x: Ctx, n: number) => number | null): FnDef {
  return D(["source", "length"], 2, (x) => {
    const n = len(x.a[1]);
    if (n === null) return null;
    x.charge(n);
    return f(x, n);
  }, { stateful: true });
}

export const FUNCTIONS: Map<string, FnDef> = new Map<string, FnDef>([
  ["sma", windowFn((x, n) => { const s = sumWin(H(x), x.i, n); return s === null ? null : s / n; })],
  ["sum", windowFn((x, n) => sumWin(H(x), x.i, n))],
  ["wma", windowFn((x, n) => wmaOn(H(x), x.i, n))],
  ["stdev", windowFn((x, n) => stdevOn(H(x), x.i, n))],
  ["highest", windowFn((x, n) => extreme(H(x), x.i, n, true))],
  ["lowest", windowFn((x, n) => extreme(H(x), x.i, n, false))],
  ["ema", D(["source", "length"], 2, (x) => { const n = len(x.a[1]); if (n === null) return null; x.charge(n); return expStep(H(x), x.site.out, x.i, n, 2 / (n + 1)); }, { stateful: true })],
  ["rma", D(["source", "length"], 2, (x) => { const n = len(x.a[1]); if (n === null) return null; x.charge(n); return expStep(H(x), x.site.out, x.i, n, 1 / n); }, { stateful: true })],
  ["hma", D(["source", "length"], 2, (x) => {
    const n = len(x.a[1]);
    if (n === null) return null;
    x.charge(n * 3);
    const half = Math.max(1, Math.floor(n / 2)), sq = Math.max(1, Math.floor(Math.sqrt(n)));
    const a = wmaOn(H(x), x.i, half), b = wmaOn(H(x), x.i, n);
    const diff = aux(x.site, 0);
    diff[x.i] = a === null || b === null ? null : 2 * a - b;
    return wmaOn(diff, x.i, sq);
  }, { stateful: true })],
  ["vwma", D(["source", "length"], 2, (x) => {
    const n = len(x.a[1]);
    if (n === null || x.i - n + 1 < 0) return null;
    x.charge(n);
    let sv = 0, s = 0;
    for (let k = x.i - n + 1; k <= x.i; k++) {
      const p = numArr(H(x), k), v = x.c.v[k];
      if (p === null || v === null || v === undefined) return null;
      s += p * v; sv += v;
    }
    return sv === 0 ? null : s / sv;
  }, { stateful: true })],
  ["rsi", D(["source", "length"], 2, (x) => {
    const n = len(x.a[1]);
    if (n === null) return null;
    x.charge(n);
    const src = H(x), i = x.i;
    const cur = numArr(src, i), prev = numArr(src, i - 1);
    const gain = aux(x.site, 0), loss = aux(x.site, 1);
    if (cur === null || prev === null) { gain[i] = null; loss[i] = null; return null; }
    const d = cur - prev;
    gain[i] = d > 0 ? d : 0; loss[i] = d < 0 ? -d : 0;
    const ag = expStep(gain, aux(x.site, 2), i, n, 1 / n), al = expStep(loss, aux(x.site, 3), i, n, 1 / n);
    if (ag === null || al === null) return null;
    return al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al);
  }, { stateful: true })],
  ["change", D(["source", "length"], 1, (x) => {
    const n = len(x.a[1], 1); if (n === null) return null;
    const a = numArr(H(x), x.i), b = numArr(H(x), x.i - n);
    return a === null || b === null ? null : a - b;
  }, { stateful: true })],
  ["mom", D(["source", "length"], 2, (x) => {
    const n = len(x.a[1]); if (n === null) return null;
    const a = numArr(H(x), x.i), b = numArr(H(x), x.i - n);
    return a === null || b === null ? null : a - b;
  }, { stateful: true })],
  ["roc", D(["source", "length"], 2, (x) => {
    const n = len(x.a[1]); if (n === null) return null;
    const a = numArr(H(x), x.i), b = numArr(H(x), x.i - n);
    return a === null || b === null || b === 0 ? null : (100 * (a - b)) / Math.abs(b);
  }, { stateful: true })],
  ["tr", D([], 0, (x) => x.c.tr[x.i] ?? null)],
  ["atr", D(["length"], 1, (x) => {
    const n = len(x.a[0]); if (n === null) return null;
    x.charge(n);
    return expStep(x.c.tr, x.site.out, x.i, n, 1 / n);
  }, { stateful: true })],
  ["crossover", D(["a", "b"], 2, (x) => crossDir(x, 1), { stateful: true })],
  ["crossunder", D(["a", "b"], 2, (x) => crossDir(x, -1), { stateful: true })],
  ["cross", D(["a", "b"], 2, (x) => crossDir(x, 0), { stateful: true })],
  ["nz", D(["x", "replacement"], 1, (x) => { const v = nn(x.a[0]); if (v !== null) return v; return nn(x.a[1]) ?? 0; })],
  ["isna", D(["x"], 1, (x) => nn(x.a[0]) === null)],
  ["abs", D(["x"], 1, (x) => { const v = nn(x.a[0]); return v === null ? null : Math.abs(v); })],
  ["sqrt", D(["x"], 1, (x) => { const v = nn(x.a[0]); return v === null || v < 0 ? null : Math.sqrt(v); })],
  ["log", D(["x"], 1, (x) => { const v = nn(x.a[0]); return v === null || v <= 0 ? null : Math.log(v); })],
  ["exp", D(["x"], 1, (x) => { const v = nn(x.a[0]); return v === null ? null : fin(Math.exp(v)); })],
  ["floor", D(["x"], 1, (x) => { const v = nn(x.a[0]); return v === null ? null : Math.floor(v); })],
  ["ceil", D(["x"], 1, (x) => { const v = nn(x.a[0]); return v === null ? null : Math.ceil(v); })],
  ["sign", D(["x"], 1, (x) => { const v = nn(x.a[0]); return v === null ? null : Math.sign(v); })],
  ["pow", D(["base", "exponent"], 2, (x) => { const a = nn(x.a[0]), b = nn(x.a[1]); return a === null || b === null ? null : fin(Math.pow(a, b)); })],
  ["round", D(["x", "digits"], 1, (x) => {
    const v = nn(x.a[0]); if (v === null) return null;
    const d = Math.min(10, Math.max(0, Math.floor(nn(x.a[1]) ?? 0)));
    const m = 10 ** d;
    return Math.round(v * m) / m;
  })],
  ["min", D(["a", "b"], 2, (x) => reduceN(x, Math.min), { max: Infinity })],
  ["max", D(["a", "b"], 2, (x) => reduceN(x, Math.max), { max: Infinity })],
  ["avg", D(["a", "b"], 1, (x) => { const r = reduceN(x, (...v) => v.reduce((p, q) => p + q, 0) / v.length); return r; }, { max: Infinity })],
  ["linreg", D(["source", "length", "offset"], 2, (x) => {
    const n = len(x.a[1]); if (n === null) return null;
    x.charge(n);
    const src = H(x), i = x.i;
    if (!full(src, i, n)) return null;
    const off = Math.floor(nn(x.a[2]) ?? 0);
    let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (let k = 0; k < n; k++) { const y = src[i - n + 1 + k] as number; sx += k; sy += y; sxy += k * y; sxx += k * k; }
    const den = n * sxx - sx * sx;
    const slope = den === 0 ? 0 : (n * sxy - sx * sy) / den;
    const icpt = (sy - slope * sx) / n;
    return fin(icpt + slope * (n - 1 - off));
  }, { stateful: true })],
  ["cci", D(["source", "length"], 2, (x) => {
    const n = len(x.a[1]); if (n === null) return null;
    x.charge(n * 2);
    const src = H(x), i = x.i;
    const s = sumWin(src, i, n); if (s === null) return null;
    const m = s / n;
    let dev = 0;
    for (let k = i - n + 1; k <= i; k++) dev += Math.abs((src[k] as number) - m);
    dev /= n;
    return dev === 0 ? 0 : ((src[i] as number) - m) / (0.015 * dev);
  }, { stateful: true })],
  ["mfi", D(["source", "length"], 2, (x) => {
    const n = len(x.a[1]); if (n === null || x.i - n < 0) return null;
    x.charge(n);
    const src = H(x);
    let pos = 0, neg = 0;
    for (let k = x.i - n + 1; k <= x.i; k++) {
      const p = numArr(src, k), q = numArr(src, k - 1), v = x.c.v[k];
      if (p === null || q === null || v === null || v === undefined) return null;
      if (p > q) pos += p * v; else if (p < q) neg += p * v;
    }
    return neg === 0 ? (pos === 0 ? 50 : 100) : 100 - 100 / (1 + pos / neg);
  }, { stateful: true })],
  ["wpr", D(["length"], 1, (x) => {
    const n = len(x.a[0]); if (n === null || x.i - n + 1 < 0) return null;
    x.charge(n);
    let hh = -Infinity, ll = Infinity;
    for (let k = x.i - n + 1; k <= x.i; k++) { hh = Math.max(hh, x.c.h[k]); ll = Math.min(ll, x.c.l[k]); }
    return hh === ll ? -50 : (100 * (x.c.c[x.i] - hh)) / (hh - ll);
  })],
  ["stoch", D(["source", "high", "low", "length"], 4, (x) => {
    const n = len(x.a[3]); if (n === null) return null;
    x.charge(n * 2);
    const hh = extreme(H(x, 1), x.i, n, true), ll = extreme(H(x, 2), x.i, n, false), s = nn(x.a[0]);
    if (hh === null || ll === null || s === null) return null;
    return hh === ll ? 50 : (100 * (s - ll)) / (hh - ll);
  }, { stateful: true })],
  ["macd", D(["source", "fast", "slow", "signal"], 1, (x) => {
    const f = len(x.a[1], 12), s = len(x.a[2], 26), g = len(x.a[3], 9);
    if (f === null || s === null || g === null) return [null, null, null];
    x.charge(f + s + g);
    const i = x.i;
    const fe = expStep(H(x), aux(x.site, 0), i, f, 2 / (f + 1)), se = expStep(H(x), aux(x.site, 1), i, s, 2 / (s + 1));
    const line = aux(x.site, 2);
    line[i] = fe === null || se === null ? null : fe - se;
    const sig = expStep(line, aux(x.site, 3), i, g, 2 / (g + 1));
    return [line[i], sig, line[i] === null || sig === null ? null : (line[i] as number) - sig];
  }, { stateful: true, tuple: 3 })],
  ["bb", D(["source", "length", "mult"], 1, (x) => {
    const n = len(x.a[1], 20); if (n === null) return [null, null, null];
    x.charge(n * 2);
    const m = nn(x.a[2]) ?? 2;
    const s = sumWin(H(x), x.i, n), sd = stdevOn(H(x), x.i, n);
    if (s === null || sd === null) return [null, null, null];
    const b = s / n;
    return [b, b + m * sd, b - m * sd];
  }, { stateful: true, tuple: 3 })],
  ["supertrend", D(["factor", "length"], 0, (x) => {
    const f = nn(x.a[0]) ?? 3, n = len(x.a[1], 10);
    if (n === null) return [null, null];
    x.charge(n);
    const i = x.i;
    const atr = expStep(x.c.tr, x.site.out, i, n, 1 / n);
    const fl = aux(x.site, 0), fu = aux(x.site, 1), st = aux(x.site, 2), dr = aux(x.site, 3);
    if (atr === null) { fl[i] = fu[i] = st[i] = dr[i] = null; return [null, null]; }
    const mid = (x.c.h[i] + x.c.l[i]) / 2;
    const ub = mid + f * atr, lb = mid - f * atr;
    const pl = nn(fl[i - 1]), pu = nn(fu[i - 1]), pc = i > 0 ? x.c.c[i - 1] : null, ps = nn(st[i - 1]);
    const L = pl === null || lb > pl || (pc !== null && pc < pl) ? lb : pl;
    const U = pu === null || ub < pu || (pc !== null && pc > pu) ? ub : pu;
    fl[i] = L; fu[i] = U;
    let dir: number;
    if (ps === null) dir = 1;
    else if (ps === pu) dir = x.c.c[i] > U ? -1 : 1;
    else dir = x.c.c[i] < L ? 1 : -1;
    dr[i] = dir;
    st[i] = dir === -1 ? L : U;
    return [st[i], dir];
  }, { stateful: true, tuple: 2 })],
  ["valuewhen", D(["condition", "source", "occurrence"], 2, (x) => {
    if (x.a[0] === true) x.site.hits.push(nn(x.a[1]));
    const occ = Math.max(0, Math.floor(nn(x.a[2]) ?? 0));
    const h = x.site.hits;
    return h.length - 1 - occ >= 0 ? h[h.length - 1 - occ] : null;
  }, { kinds: "bnn", stateful: true })],
  ["barssince", D(["condition"], 1, (x) => {
    if (x.a[0] === true) x.site.last = x.i;
    return x.site.last < 0 ? null : x.i - x.site.last;
  }, { kinds: "b", stateful: true })],
]);

function crossDir(x: Ctx, dir: 1 | -1 | 0): boolean {
  const i = x.i;
  const a = nn(x.a[0]), b = nn(x.a[1]), pa = numArr(H(x, 0), i - 1), pb = numArr(H(x, 1), i - 1);
  if (a === null || b === null || pa === null || pb === null) return false;
  const up = a > b && pa <= pb, down = a < b && pa >= pb;
  return dir === 1 ? up : dir === -1 ? down : up || down;
}

function reduceN(x: Ctx, f: (...v: number[]) => number): number | null {
  const v: number[] = [];
  for (const a of x.a) {
    if (a === undefined) continue;
    const q = nn(a);
    if (q === null) return null;
    v.push(q);
  }
  return v.length ? fin(f(...v)) : null;
}

/** پالت اسم رنگ‌ها (فقط هگز یا یکی از این اسم‌ها پذیرفته می‌شه) */
export const COLOR_NAMES: Record<string, string> = Object.assign(Object.create(null) as Record<string, string>, {
  red: "#ef4444", green: "#22c55e", blue: "#3b82f6", orange: "#f97316", yellow: "#eab308", purple: "#a855f7",
  aqua: "#06b6d4", white: "#ffffff", gray: "#9ca3af", silver: "#d1d5db", lime: "#84cc16", teal: "#14b8a6", pink: "#ec4899",
});
