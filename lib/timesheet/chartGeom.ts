import { fmtDur } from "./format";
import { tr } from "../i18n";
// هندسه و مقیاس خالص نمودارهای گزارش تایم‌شیت (بدون ری‌اکت، بدون DOM) — تست‌دار.
import type { TsRange } from "./types";
import { isoLocal, jalaliMonthLength, jalaliToIso, toJalali } from "../jalali";

export type Pt = { x: number; y: number };

/** گرد کردن به عدد «قشنگ» بالاتر (برای سقف محور): 7 -> 8، 130 -> 150 */
export function niceMax(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 8 ? 8 : 10;
  return step * pow;
}

/** مقیاس خطی دامنه -> بازه، با گیر کردن در دو سر */
export function linearScale(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  const span = d1 - d0;
  return (v) => {
    if (span === 0) return r0;
    const t = Math.max(0, Math.min(1, (v - d0) / span));
    return r0 + t * (r1 - r0);
  };
}

/** n تیک مساوی از 0 تا max */
export function ticks(max: number, count = 4): number[] {
  const out: number[] = [];
  for (let i = 0; i <= count; i++) out.push((max * i) / count);
  return out;
}

/** چیدمان n ستون در عرض width با فاصله‌ی pad (نسبت به پهنای هر باند) */
export function bandLayout(n: number, width: number, pad = 0.3): { x: (i: number) => number; w: number; step: number } {
  if (n <= 0) return { x: () => 0, w: 0, step: 0 };
  const step = width / n;
  const w = step * (1 - Math.max(0, Math.min(0.9, pad)));
  return { x: (i) => i * step + (step - w) / 2, w, step };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** مسیر خط صاف (منحنی یکنوا، بدون بیش‌پرش) از نقطه‌ها */
export function smoothPath(pts: Pt[]): string {
  if (!pts.length) return "";
  if (pts.length === 1) return `M${r1(pts[0].x)} ${r1(pts[0].y)}`;
  const n = pts.length;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    m.push(dx[i] === 0 ? 0 : (pts[i + 1].y - pts[i].y) / dx[i]);
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  let d = `M${r1(pts[0].x)} ${r1(pts[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${r1(pts[i].x + h)} ${r1(pts[i].y + t[i] * h)} ${r1(pts[i + 1].x - h)} ${r1(pts[i + 1].y - t[i + 1] * h)} ${r1(pts[i + 1].x)} ${r1(pts[i + 1].y)}`;
  }
  return d;
}

/** مسیر ناحیه‌ی زیر خط تا baseline */
export function areaPath(pts: Pt[], baseY: number): string {
  if (!pts.length) return "";
  return `${smoothPath(pts)}L${r1(pts[pts.length - 1].x)} ${r1(baseY)}L${r1(pts[0].x)} ${r1(baseY)}Z`;
}

/** نقطه روی دایره؛ زاویه به درجه، 0 = بالا، ساعت‌گرد */
export function polar(cx: number, cy: number, r: number, deg: number): Pt {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

/** مسیر حلقه‌ی ناقص (از شعاع داخلی r0 تا بیرونی r1، بین دو زاویه) */
export function ringSlicePath(cx: number, cy: number, rIn: number, rOut: number, a0: number, a1: number): string {
  const large = a1 - a0 > 180 ? 1 : 0;
  const p0 = polar(cx, cy, rOut, a0), p1 = polar(cx, cy, rOut, a1), p2 = polar(cx, cy, rIn, a1), p3 = polar(cx, cy, rIn, a0);
  return `M${r1(p0.x)} ${r1(p0.y)}A${rOut} ${rOut} 0 ${large} 1 ${r1(p1.x)} ${r1(p1.y)}L${r1(p2.x)} ${r1(p2.y)}A${rIn} ${rIn} 0 ${large} 0 ${r1(p3.x)} ${r1(p3.y)}Z`;
}

/** برش‌های دونات: هر برش کسر و زاویه‌ی شروع/پایان؛ مجموع صفر = لیست خالی */
export function donutSlices<T extends { min: number }>(items: T[], gapDeg = 2): (T & { frac: number; a0: number; a1: number })[] {
  const total = items.reduce((s, i) => s + Math.max(0, i.min), 0);
  if (total <= 0) return [];
  const live = items.filter((i) => i.min > 0);
  const gap = live.length > 1 ? gapDeg : 0;
  let at = 0;
  return live.map((i) => {
    const frac = i.min / total;
    const span = frac * 360;
    const a0 = at + gap / 2;
    const a1 = Math.max(a0 + 0.01, at + span - gap / 2);
    at += span;
    return { ...i, frac, a0, a1 };
  });
}

/** دقیقه -> h:mm (واحد ندارد؛ آرگومان‌های قدیمی نادیده گرفته می‌شن) */
export function fmtMinutes(min: number, _h?: string, _m?: string): string {
  return fmtDur(min);
}

/** تغییر نسبت به دوره‌ی قبل: delta مطلق و درصدی؛ null اگه مقایسه‌ای نیست */
export function deltaOf(cur: number, prev: number | null | undefined): { diff: number; pct: number | null; dir: "up" | "down" | "flat" } | null {
  if (prev === null || prev === undefined || !Number.isFinite(prev)) return null;
  const diff = cur - prev;
  const pct = prev === 0 ? null : Math.round((diff / prev) * 100);
  return { diff, pct, dir: Math.abs(diff) < 0.5 ? "flat" : diff > 0 ? "up" : "down" };
}

/** ساعت اوج: ساعت‌هایی که از میانگین بلندتر و بزرگ‌ترین‌اند (برای هایلایت ساعت‌ها) */
export function hourBars(byHour: number[]): { hour: number; min: number; rel: number; peak: boolean }[] {
  const arr = Array.from({ length: 24 }, (_, i) => Math.max(0, byHour[i] ?? 0));
  const max = Math.max(0, ...arr);
  const sorted = [...arr].sort((a, b) => b - a);
  const cut = max > 0 ? Math.max(sorted[2] ?? 0, max * 0.6) : Infinity;
  return arr.map((min, hour) => ({ hour, min, rel: max > 0 ? min / max : 0, peak: min > 0 && min >= cut }));
}

/** جابه‌جایی لنگر بازه: روز ±1، هفته ±7، ماه جلالی ±1 (روز ماه به طول ماه مقصد گیر می‌کنه) */
export function shiftAnchor(range: TsRange, anchor: string, dir: -1 | 1): string {
  const [y, mo, d] = anchor.split("-").map(Number);
  if (range === "day" || range === "week") {
    const t = new Date(y, mo - 1, d + dir * (range === "day" ? 1 : 7));
    return isoLocal(t);
  }
  const [jy, jm, jd] = toJalali(y, mo, d);
  let ny = jy, nm = jm + dir;
  if (nm < 1) { nm = 12; ny--; }
  if (nm > 12) { nm = 1; ny++; }
  return jalaliToIso(ny, nm, Math.min(jd, jalaliMonthLength(nm))) ?? anchor;
}

/** بازه‌ی روزها برای هر دو سر (شامل)، سقف 62 روز تا درخواست‌ها محدود بمونه */
export function daysBetween(from: string, to: string, cap = 62): string[] {
  const out: string[] = [];
  const [y, m, d] = from.split("-").map(Number);
  for (let i = 0; i < cap; i++) {
    const iso = isoLocal(new Date(y, m - 1, d + i));
    out.push(iso);
    if (iso >= to) break;
  }
  return out;
}

/** دقیقه‌ی روز -> «HH:MM» */
export function hhmm(min: number): string {
  const v = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
}

/** برچسب کوتاه شماره‌ی روز از YYYY-MM-DD (روز میلادی ماه برای محور؛ اعداد لاتین) */
export function dayTickLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const j = toJalali(y, m, d);
  return String(j[2]);
}

/** نام کوتاه روز هفته (شنبه تا جمعه؛ فارسی یا انگلیسی بسته به زبان) از YYYY-MM-DD */
export function weekdayShort(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const idx = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 1) % 7;
  const names = tr("ش|ی|د|س|چ|پ|ج", "Sat|Sun|Mon|Tue|Wed|Thu|Fri").split("|");
  return names[idx];
}
