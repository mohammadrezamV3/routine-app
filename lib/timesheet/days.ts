// منطق خالص روز/هفته/ماه تایم‌شیت. روزها رشته‌ی YYYY-MM-DD به وقت کاربرن (هیچ getter محلی Date استفاده نمی‌شه)،
// هفته شنبه تا جمعه و ماه، ماه جلالی. شاخص روز هفته: 0=شنبه .. 6=جمعه (قرارداد TsRecurrence/TsHabit.days).
import { toJalali } from "@/lib/jalali";
import { addDaysIso, isoToUtcDate, localIso, localMinuteOfDay, safeTimezone, utcIso } from "@/lib/weeklyAnalysis/week";
import type { TsRange } from "./types";

const DAY_MS = 86_400_000;
export { addDaysIso, safeTimezone };

/** رشته‌ی روز واقعی تقویمی؟ (2026-02-31 رد می‌شه) */
export function isValidDay(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** امروز به وقت کاربر */
export function todayInTz(tz: string | null | undefined, now: Date = new Date()): string {
  return localIso(safeTimezone(tz), now);
}

/** روز یک لحظه به وقت کاربر */
export function dayOfInstant(tz: string | null | undefined, d: Date): string {
  return localIso(safeTimezone(tz), d);
}

/** دقیقه از نیمه‌شب محلی (0..1439) */
export function minuteOfInstant(tz: string | null | undefined, d: Date): number {
  return localMinuteOfDay(safeTimezone(tz), d);
}

/** شاخص روز هفته: 0=شنبه .. 6=جمعه */
export function weekdayIndex(day: string): number {
  return (isoToUtcDate(day).getUTCDay() + 1) % 7;
}

/** فاصله‌ی روزها (b - a) */
export function diffDays(a: string, b: string): number {
  return Math.round((isoToUtcDate(b).getTime() - isoToUtcDate(a).getTime()) / DAY_MS);
}

/** [from..to] شامل هر دو سر */
export function daysBetween(from: string, to: string, cap = 400): string[] {
  const n = Math.min(cap, Math.max(0, diffDays(from, to)) + 1);
  return Array.from({ length: n }, (_, i) => addDaysIso(from, i));
}

export function weekRangeOf(anchor: string): { from: string; to: string; days: string[] } {
  const from = addDaysIso(anchor, -weekdayIndex(anchor));
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(from, i));
  return { from, to: days[6], days };
}

export function jalaliOfDay(day: string): [number, number, number] {
  const d = isoToUtcDate(day);
  return toJalali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function jalaliDayOfMonth(day: string): number {
  return jalaliOfDay(day)[2];
}

export function monthRangeOf(anchor: string): { from: string; to: string; days: string[] } {
  const [, jm, jd] = jalaliOfDay(anchor);
  const from = addDaysIso(anchor, -(jd - 1));
  const days: string[] = [];
  let cur = from;
  for (let i = 0; i < 32; i++) {
    if (jalaliOfDay(cur)[1] !== jm) break;
    days.push(cur);
    cur = addDaysIso(cur, 1);
  }
  return { from, to: days[days.length - 1], days };
}

export function rangeOf(range: TsRange, anchor: string): { from: string; to: string; days: string[] } {
  if (range === "day") return { from: anchor, to: anchor, days: [anchor] };
  return range === "week" ? weekRangeOf(anchor) : monthRangeOf(anchor);
}

/** دوره‌ی قبل هم‌اندازه: روز قبل، هفته‌ی قبل، ماه جلالی قبل */
export function previousRangeOf(range: TsRange, anchor: string): { from: string; to: string; days: string[] } {
  const r = rangeOf(range, anchor);
  return rangeOf(range, addDaysIso(r.from, -1));
}

export function isRange(v: unknown): v is TsRange {
  return v === "day" || v === "week" || v === "month";
}

/** UTC آغاز و پایان (انحصاری) یک بازه‌ی روز، با حاشیه‌ی یک روز برای اختلاف timezone */
export function instantWindow(from: string, to: string): { gte: Date; lt: Date } {
  return { gte: isoToUtcDate(addDaysIso(from, -1)), lt: isoToUtcDate(addDaysIso(to, 2)) };
}

export function isoOf(d: Date): string {
  return utcIso(d);
}

/** تاریخ جلالی → روز میلادی (خالص و مستقل از timezone). null = تاریخ جلالی وجود نداره */
export function jalaliToDay(jy: number, jm: number, jd: number): string | null {
  if (!Number.isInteger(jy) || !Number.isInteger(jm) || !Number.isInteger(jd)) return null;
  if (jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
  let off = 0;
  for (let i = 1; i < jm; i++) off += i <= 6 ? 31 : 30;
  off += jd - 1;
  const base = `${jy + 621}-03-21`;
  for (const delta of [0, -1, 1, -2, 2]) {
    const day = addDaysIso(base, off + delta);
    const j = jalaliOfDay(day);
    if (j[0] === jy && j[1] === jm && j[2] === jd) return day;
  }
  return null;
}
