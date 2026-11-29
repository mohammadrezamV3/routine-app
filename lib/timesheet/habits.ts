// آمار عادت‌ها (خالص): فقط روی روزهای برنامه‌دار. days=[] یعنی هر روز.
import { addDaysIso, diffDays, weekRangeOf, weekdayIndex } from "./days";
import type { TsHabitStats } from "./types";

export type HabitLike = { id: string; days: number[]; createdDay: string | null };

export function isScheduled(days: number[], day: string): boolean {
  return days.length === 0 || days.includes(weekdayIndex(day));
}

const HORIZON = 400;

/**
 * - streak: از امروز به عقب؛ روز برنامه‌دار انجام‌شده +1، روز برنامه‌دار انجام‌نشده زنجیره رو می‌شکنه،
 *   روز غیربرنامه‌دار رد می‌شه؛ امروزِ هنوز انجام‌نشده زنجیره رو نمی‌شکنه (فرصت داره).
 * - best: بلندترین زنجیره‌ی تاریخچه با همان قاعده (امروز انجام‌نشده شکستن حساب نمی‌شه).
 * - successRate30: روی روزهای برنامه‌دار 30 روز اخیر (از روز ساخت عادت)، امروز فقط اگه انجام شده شمرده می‌شه.
 */
export function computeHabitStats(h: HabitLike, doneDays: Set<string>, today: string): TsHabitStats {
  const floor = h.createdDay && h.createdDay <= today ? h.createdDay : addDaysIso(today, -HORIZON);
  const first = floor < addDaysIso(today, -HORIZON) ? addDaysIso(today, -HORIZON) : floor;
  // اگه کاربر پیش از روز ساخت هم ثبت کرده باشه، از اولین ثبت شروع می‌کنیم
  let start = first;
  for (const d of doneDays) if (d < start && d >= addDaysIso(today, -HORIZON)) start = d;

  let best = 0;
  let run = 0;
  const span = diffDays(start, today);
  for (let i = 0; i <= span; i++) {
    const d = addDaysIso(start, i);
    if (!isScheduled(h.days, d)) continue;
    if (doneDays.has(d)) { run++; best = Math.max(best, run); }
    else if (d === today) { /* هنوز فرصت داره */ }
    else run = 0;
  }
  // streak جاری = run در انتهای پیمایش (امروز انجام‌نشده زنجیره رو نگه می‌داره)
  const streak = run;

  let sched = 0;
  let done = 0;
  for (let i = 0; i < 30; i++) {
    const d = addDaysIso(today, -i);
    if (d < start && !doneDays.has(d)) continue;
    if (h.createdDay && d < h.createdDay && !doneDays.has(d)) continue;
    if (!isScheduled(h.days, d)) { if (doneDays.has(d)) { sched++; done++; } continue; }
    if (d === today && !doneDays.has(d)) continue;
    sched++;
    if (doneDays.has(d)) done++;
  }
  const week = weekRangeOf(today).days;
  const doneList: string[] = [];
  for (let i = 119; i >= 0; i--) {
    const d = addDaysIso(today, -i);
    if (doneDays.has(d)) doneList.push(d);
  }
  return {
    habitId: h.id,
    streak,
    best,
    successRate30: sched ? Math.round((done / sched) * 100) : 0,
    weekDone: week.filter((d) => doneDays.has(d)).length,
    doneDays: doneList,
  };
}

/** نرخ موفقیت در یک بازه (برای گزارش): روزهای برنامه‌دار تا min(to, امروز) */
export function habitRateInRange(h: HabitLike, doneDays: Set<string>, days: string[], today: string): { rate: number; scheduled: number; done: number } {
  let sched = 0;
  let done = 0;
  for (const d of days) {
    if (d > today) continue;
    if (h.createdDay && d < h.createdDay && !doneDays.has(d)) continue;
    if (!isScheduled(h.days, d) && !doneDays.has(d)) continue;
    if (d === today && !doneDays.has(d)) continue;
    sched++;
    if (doneDays.has(d)) done++;
  }
  return { rate: sched ? Math.round((done / sched) * 100) : 0, scheduled: sched, done };
}
