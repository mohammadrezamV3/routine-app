// منطق خالص روز/هفته/ماه تایم‌شیت (قابل استفاده در کلاینت). روزها رشته‌ی YYYY-MM-DD به وقت کاربرن؛
// هفته شنبه تا جمعه و ماه، ماه جلالی. هیچ getter محلی Date استفاده نمی‌شه.
import { toJalali } from "@/lib/jalali";
import { addDaysIso, isoToUtcDate, localIso, safeTimezone } from "@/lib/weeklyAnalysis/week";
import type { TsRangeKind } from "./types";

const DAY_MS = 86_400_000;
/** تا چند روز جلوتر از امروز قابل دیدنه (فقط‌خواندنی) */
export const TS_FUTURE_DAYS = 366;
export { safeTimezone };

export type DayRange = { from: string; to: string };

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

export function addDays(day: string, n: number): string {
  return addDaysIso(day, n);
}

/** روز یک لحظه به وقت timezone */
export function dayInTz(date: Date, tz: string | null | undefined): string {
  return localIso(safeTimezone(tz), date);
}

/** امروز به وقت timezone */
export function todayInTz(tz: string | null | undefined, now: Date = new Date()): string {
  return dayInTz(now, tz);
}

/** شاخص روز هفته: 0=شنبه .. 6=جمعه */
export function weekdayIndex(day: string): number {
  return (isoToUtcDate(day).getUTCDay() + 1) % 7;
}

/** تعداد روزهای گذشته‌ی هفته تا همین روز (شنبه = 1 .. جمعه = 7) */
export function weekDaysElapsed(day: string): number {
  return weekdayIndex(day) + 1;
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

/** هفته‌ی شنبه تا جمعه‌ای که day توشه */
export function weekRange(day: string): DayRange {
  const from = addDaysIso(day, -weekdayIndex(day));
  return { from, to: addDaysIso(from, 6) };
}

export function jalaliOfDay(day: string): [number, number, number] {
  const d = isoToUtcDate(day);
  return toJalali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** ماه جلالی که day توشه */
export function monthRange(day: string): DayRange {
  const [, jm, jd] = jalaliOfDay(day);
  const from = addDaysIso(day, -(jd - 1));
  let to = from;
  for (let i = 1; i < 32; i++) {
    const next = addDaysIso(from, i);
    if (jalaliOfDay(next)[1] !== jm) break;
    to = next;
  }
  return { from, to };
}

/** جابه‌جایی بازه: هفته/ماه به هفته/ماه قبل یا بعد، سفارشی به همون طول */
export function shiftRange(kind: TsRangeKind, from: string, to: string, dir: -1 | 1): DayRange {
  if (kind === "week") return weekRange(addDaysIso(from, dir * 7));
  if (kind === "month") return monthRange(dir < 0 ? addDaysIso(from, -1) : addDaysIso(to, 1));
  const len = diffDays(from, to) + 1;
  return { from: addDaysIso(from, dir * len), to: addDaysIso(to, dir * len) };
}

/** بازه‌ی هم‌طول درست قبل از [from..to] */
export function previousRange(from: string, to: string): DayRange {
  const len = diffDays(from, to) + 1;
  return { from: addDaysIso(from, -len), to: addDaysIso(from, -1) };
}

/** UTC آغاز و پایان (انحصاری) یک بازه‌ی روز، با حاشیه‌ی یک روز برای اختلاف timezone */
export function instantWindow(from: string, to: string): { gte: Date; lt: Date } {
  return { gte: isoToUtcDate(addDaysIso(from, -1)), lt: isoToUtcDate(addDaysIso(to, 2)) };
}
