// کمک‌های خالص صفحه‌ی امروز: روزها، قالب ساعت، گروه‌بندی تسک‌ها، چرخه‌ی وضعیت.
import type { TsStatus, TsTask, TsPriority } from "./types";
import { isoLocal, toJalali, J_MONTHS, J_MONTHS_EN } from "@/lib/jalali";

export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}
export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return isoLocal(d);
}
export function todayLocal(): string { return isoLocal(new Date()); }

/** 0 = شنبه .. 6 = جمعه (مثل قرارداد تکرار) */
export function weekdayIdx(day: string): number {
  return (parseDay(day).getDay() + 1) % 7;
}

export function jalaliParts(day: string): { jy: number; jm: number; jd: number } {
  const d = parseDay(day);
  const [jy, jm, jd] = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return { jy, jm, jd };
}
export function jalaliLabel(day: string, en: boolean): string {
  const { jy, jm, jd } = jalaliParts(day);
  return `${jd} ${(en ? J_MONTHS_EN : J_MONTHS)[jm - 1]} ${jy}`;
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
export function fmtClock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}
/** 1440 رو «24:00» نشون می‌ده */
export function fmtClockEnd(min: number): string {
  return min >= 1440 ? "24:00" : fmtClock(min);
}
export function parseClock(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 24 || mi > 59 || (h === 24 && mi > 0)) return null;
  return h * 60 + mi;
}
/** مدت کوتاه و امن برای RTL: زیر یک ساعت «45m»، بالاتر «1:30» */
export function fmtDur(min: number): string {
  const t = Math.max(0, Math.round(min));
  if (t < 60) return `${t}m`;
  return `${Math.floor(t / 60)}:${pad2(t % 60)}`;
}
export function nowMinOf(d: Date): number { return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }

export const STATUS_CYCLE: TsStatus[] = ["TODO", "DOING", "DONE", "MISSED"];
export function nextStatus(s: TsStatus): TsStatus {
  return STATUS_CYCLE[(STATUS_CYCLE.indexOf(s) + 1) % STATUS_CYCLE.length];
}
/** کلیک تیک: انجام نشده -> انجام شده، انجام شده -> انجام نشده */
export function tickStatus(s: TsStatus): TsStatus { return s === "DONE" ? "TODO" : "DONE"; }

export type TaskGroups = { big3: TsTask[]; scheduled: TsTask[]; unscheduled: TsTask[]; done: TsTask[] };
export function groupTasks(tasks: TsTask[]): TaskGroups {
  const real = tasks.filter((t) => !t.isTemplate);
  const byOrder = (a: TsTask, b: TsTask) => a.sortOrder - b.sortOrder;
  const open = real.filter((t) => t.status !== "DONE");
  const big3 = open.filter((t) => t.big3).sort(byOrder).slice(0, 3);
  const ids = new Set(big3.map((t) => t.id));
  const rest = open.filter((t) => !ids.has(t.id));
  return {
    big3,
    scheduled: rest.filter((t) => t.startMin != null).sort((a, b) => (a.startMin! - b.startMin!) || byOrder(a, b)),
    unscheduled: rest.filter((t) => t.startMin == null).sort(byOrder),
    done: real.filter((t) => t.status === "DONE").sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? "")),
  };
}
/** سه مأموریت امروز: تسک‌های big3 (انجام‌شده‌ها هم می‌مونن تا حلقه کامل بشه) */
export function big3Of(tasks: TsTask[]): TsTask[] {
  return tasks.filter((t) => !t.isTemplate && t.big3).sort((a, b) => a.sortOrder - b.sortOrder).slice(0, 3);
}
/** پیشرفت یک مأموریت: زمان ثبت‌شده به تخمین؛ انجام‌شده = 1 */
export function taskProgress(t: Pick<TsTask, "status" | "estimateMin" | "trackedMin">): number {
  if (t.status === "DONE") return 1;
  if (!t.estimateMin) return 0;
  return Math.min(1, t.trackedMin / t.estimateMin);
}
export const PRIORITY_LABEL: Record<TsPriority, [string, string]> = { 0: ["کم", "Low"], 1: ["متوسط", "Medium"], 2: ["زیاد", "High"] };

/** پیشرفت امروز (برای قوس روز): نسبت گذشته‌ی بازه‌ی نمای روز */
export function dayProgress(nowMin: number, startMin: number, endMin: number): number {
  return Math.max(0, Math.min(1, (nowMin - startMin) / Math.max(1, endMin - startMin)));
}

/** روز محلی (YYYY-MM-DD) یک زمان ISO */
export function isoDayOf(iso: string): string { return isoLocal(new Date(iso)); }
/** پایان روز (23:59 محلی) به‌صورت ISO برای موعد */
export function deadlineIso(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 0).toISOString();
}
