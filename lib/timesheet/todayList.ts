// منطق خالص فهرست امروز: ترتیب کارهای باز و شمارنده‌های سه کاشی
import type { TsHabit, TsTask } from "./types";
import { isScheduled } from "./habitCalc";

/** کارهای باز: اول زمان‌دارها به ترتیب ساعت، بعد بی‌ساعت‌ها به ترتیب دستی */
export function orderOpenTasks(tasks: TsTask[]): TsTask[] {
  const open = tasks.filter((t) => !t.isTemplate && t.status !== "DONE");
  const timed = open.filter((t) => t.startMin != null).sort((a, b) => (a.startMin! - b.startMin!) || (a.sortOrder - b.sortOrder));
  const rest = open.filter((t) => t.startMin == null).sort((a, b) => a.sortOrder - b.sortOrder);
  return [...timed, ...rest];
}

export function doneTasks(tasks: TsTask[]): TsTask[] {
  return tasks.filter((t) => !t.isTemplate && t.status === "DONE").sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
}

/** عادت‌های برنامه‌دار همان روز */
export function habitsOfDay(habits: TsHabit[], day: string): TsHabit[] {
  return habits.filter((h) => !h.archived && isScheduled(h.days, day));
}

/** نمایش یک نسبت پیشرفت 0..1 (تخمین در برابر زمان رفته) */
export function ratio(done: number, total: number): number {
  return total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
}
