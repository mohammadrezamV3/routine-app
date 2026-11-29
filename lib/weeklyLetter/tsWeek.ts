// عددهای تایم‌شیت برای «اعداد هفته»ی هفته‌نامه (فقط بخش روتین / دامنه‌ی اصلی، فقط وقتی داده‌ای هست).
// بخش خالص (buildTsNumbers) تست‌دار؛ gatherTsNumbers فقط چند کوئری ارزان با userId.
import { prisma } from "@/lib/prisma";
import { resolveFeaturesFor } from "@/lib/featureFlagsServer";
import { tr } from "@/lib/i18n";
import { daysOfWeekIso, localIso, safeTimezone } from "@/lib/weeklyAnalysis/week";
import type { WeekNumber } from "@/lib/weeklyAnalysis/types";
import { focusMinutes, netWorkMinutes } from "@/lib/timesheet/dashboardSummary";

export type TsWeekFacts = { focusMin: number; netWorkMin: number; habitDone: number; habitScheduled: number };

const hours1 = (min: number) => (Math.round((min / 60) * 10) / 10).toString();

/** عددهای هفته؛ هرکدوم فقط وقتی داده‌ی واقعی داره (صفر = نمایش داده نمی‌شه) */
export function buildTsNumbers(f: TsWeekFacts): WeekNumber[] {
  const out: WeekNumber[] = [];
  if (f.focusMin > 0) out.push({ key: "ts_focus", label: tr("ساعت تمرکز", "Focus hours"), value: hours1(f.focusMin), unit: tr("ساعت", "h"), domain: "tasks", tone: "neutral" });
  if (f.netWorkMin > 0) out.push({ key: "ts_work", label: tr("ساعت کار خالص", "Net work hours"), value: hours1(f.netWorkMin), unit: tr("ساعت", "h"), domain: "tasks", tone: "neutral" });
  if (f.habitScheduled > 0) {
    const rate = Math.round((f.habitDone / f.habitScheduled) * 100);
    out.push({
      key: "ts_habits", label: tr("پایبندی به عادت‌ها", "Habit consistency"), value: `${rate}`, unit: "%", domain: "tasks",
      tone: rate >= 70 ? "good" : rate < 40 ? "bad" : "neutral", hint: `${f.habitDone}/${f.habitScheduled}`,
    });
  }
  return out;
}

/** تعداد روزهای برنامه‌دار یک عادت در بازه‌ی روزها (days: 0=شنبه..6=جمعه؛ خالی = هر روز) */
export function scheduledCount(habitDays: number[], weekDayIdxs: number[]): number {
  return habitDays.length === 0 ? weekDayIdxs.length : weekDayIdxs.filter((i) => habitDays.includes(i)).length;
}

export async function gatherTsNumbers(userId: string, tz: string, weekStart: string, weekEnd: string, now: Date): Promise<WeekNumber[]> {
  const features = (await resolveFeaturesFor(userId)) as Record<string, boolean>;
  if (features.timesheet !== true) return [];
  const zone = safeTimezone(tz);
  const today = localIso(zone, now);
  const last = weekEnd < today ? weekEnd : today;
  if (last < weekStart) return [];
  const days = daysOfWeekIso(weekStart).filter((d) => d <= last);
  const idxOf = (d: string) => daysOfWeekIso(weekStart).indexOf(d);
  const [entries, workDays, habits, logs] = await Promise.all([
    prisma.tsTimeEntry.findMany({ where: { userId, kind: "FOCUS", day: { gte: weekStart, lte: weekEnd } }, select: { kind: true, startedAt: true, endedAt: true } }),
    prisma.tsWorkDay.findMany({
      where: { userId, day: { gte: weekStart, lte: weekEnd } },
      select: { clockIn: true, clockOut: true, breaks: { select: { startedAt: true, endedAt: true } } },
    }),
    prisma.tsHabit.findMany({ where: { userId, archived: false }, select: { id: true, days: true, createdAt: true } }),
    prisma.tsHabitLog.findMany({ where: { userId, done: true, day: { gte: weekStart, lte: weekEnd } }, select: { habitId: true } }),
  ]);
  let scheduled = 0;
  for (const h of habits) {
    const created = localIso(zone, h.createdAt);
    const from = days.filter((d) => d >= created);
    scheduled += scheduledCount(h.days, from.map(idxOf));
  }
  const ids = new Set(habits.map((h) => h.id));
  return buildTsNumbers({
    focusMin: focusMinutes(entries, now),
    netWorkMin: workDays.reduce((s, w) => s + netWorkMinutes(w, now), 0),
    habitDone: logs.filter((l) => ids.has(l.habitId)).length,
    habitScheduled: scheduled,
  });
}
