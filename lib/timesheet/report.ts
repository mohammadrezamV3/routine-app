// ساخت گزارش تایم‌شیت از ردیف‌های خام (خالص، بدون دیتابیس). همه‌ی بخش‌ها از همین ورودی می‌آن تا اعداد با هم بخونن.
import { tr } from "@/lib/i18n";
import { addDaysIso, minuteOfInstant, weekdayIndex } from "./days";
import { isScheduled, habitRateInRange, computeHabitStats, type HabitLike } from "./habits";
import { entryMinutes } from "./work";
import { buildInsights, type InsightExtras } from "./insights";
import type { TsColor, TsDayReview, TsRange, TsReport, TsSettings, TsStatus } from "./types";

export type RawTask = {
  id: string; title: string; day: string | null; status: TsStatus; startMin: number | null; endMin: number | null;
  estimateMin: number | null; categoryId: string | null; carriedFromDay: string | null;
};
export type RawEntry = {
  id: string; kind: "WORK" | "FOCUS" | "BREAK"; startedAt: Date; endedAt: Date | null; day: string;
  categoryId: string | null; projectId: string | null; taskId: string | null; note: string | null;
  productive: boolean; completed: boolean;
};
export type RawWork = { day: string; netMin: number; overtimeMin: number; projectMin: Record<string, number> };
export type RawHabit = HabitLike & { name: string; color: TsColor };
export type NameColor = { id: string; name: string; color: TsColor };

/** داده‌ی یک بازه (دوره‌ی جاری یا قبلی) */
export type ReportData = {
  range: TsRange; from: string; to: string; days: string[];
  tasks: RawTask[];
  entries: RawEntry[];
  work: RawWork[];
  habitDone: Map<string, Set<string>>; // habitId -> روزهای انجام‌شده (حداقل 120 روز تا انتهای بازه)
  reviews: TsDayReview[];
};
export type ReportEnv = {
  today: string; now: Date; tz: string; settings: TsSettings;
  categories: NameColor[]; projects: NameColor[]; habits: RawHabit[];
};

const FALLBACK_COLOR: TsColor = "slate";
const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export function isMissed(t: Pick<RawTask, "status" | "day">, today: string): boolean {
  return t.status === "MISSED" || ((t.status === "TODO" || t.status === "DOING") && !!t.day && t.day < today);
}

/** تقسیم دقیقه‌های یک بازه‌ی زمانی روی ساعت‌های شبانه‌روز (به وقت کاربر) */
export function spreadByHour(start: Date, minutes: number, tz: string, into: number[]): void {
  let m = minuteOfInstant(tz, start);
  let left = minutes;
  while (left > 0) {
    const take = Math.min(left, 60 - (m % 60));
    into[Math.floor(m / 60) % 24] += take;
    left -= take;
    m = (m + take) % 1440;
  }
}

export function peakHoursOf(byHour: number[], limit = 3): number[] {
  return byHour
    .map((min, h) => ({ min, h }))
    .filter((x) => x.min > 0)
    .sort((a, b) => b.min - a.min || a.h - b.h)
    .slice(0, limit)
    .map((x) => x.h);
}

export type DayScoreInput = {
  planned: number; done: number; habitScheduled: number; habitDone: number; focusMin: number; productiveMin: number;
};
/**
 * امتیاز بهره‌وری روز (0..100): ترکیب وزنی فقط از اجزایی که داده دارن (تسک 40، عادت 20، تمرکز 20، زمان مفید 20).
 * هدف تمرکز 120 دقیقه و زمان مفید 240 دقیقه در روزه. بدون هیچ داده = 0.
 */
export function dayScore(i: DayScoreInput): number {
  const parts: { w: number; v: number }[] = [];
  if (i.planned > 0) parts.push({ w: 40, v: i.done / i.planned });
  if (i.habitScheduled > 0) parts.push({ w: 20, v: i.habitDone / i.habitScheduled });
  if (i.focusMin > 0) parts.push({ w: 20, v: Math.min(1, i.focusMin / 120) });
  if (i.productiveMin > 0) parts.push({ w: 20, v: Math.min(1, i.productiveMin / 240) });
  const wsum = parts.reduce((n, p) => n + p.w, 0);
  if (!wsum) return 0;
  return Math.round(clamp((parts.reduce((n, p) => n + p.w * p.v, 0) / wsum) * 100));
}

function summarize(d: ReportData, env: ReportEnv) {
  const planned = d.tasks.length;
  const done = d.tasks.filter((t) => t.status === "DONE").length;
  const timed = d.tasks.filter((t) => t.startMin != null && t.endMin != null && t.day != null && t.day <= env.today);
  const adherence = pct(timed.filter((t) => t.status === "DONE").length, timed.length);
  const byHour = new Array(24).fill(0);
  let focusMin = 0;
  for (const e of d.entries) {
    if (e.kind !== "FOCUS") continue;
    const m = entryMinutes(e, env.now);
    focusMin += m;
    spreadByHour(e.startedAt, m, env.tz, byHour);
  }
  return {
    completionRate: pct(done, planned),
    focusMin,
    netWorkMin: d.work.reduce((n, w) => n + w.netMin, 0),
    adherence,
    timedCount: timed.length,
    byHour,
  };
}

export function buildReport(cur: ReportData, prev: ReportData | null, env: ReportEnv): TsReport {
  const { today, now, tz, settings } = env;
  const catById = new Map(env.categories.map((c) => [c.id, c]));
  const projById = new Map(env.projects.map((p) => [p.id, p]));
  const taskById = new Map(cur.tasks.map((t) => [t.id, t]));

  // ---- تسک‌ها
  const planned = cur.tasks.length;
  const doneCount = cur.tasks.filter((t) => t.status === "DONE").length;
  const missedCount = cur.tasks.filter((t) => isMissed(t, today)).length;
  const tasksByDay = cur.days.map((day) => {
    const ts = cur.tasks.filter((t) => t.day === day);
    return { day, planned: ts.length, done: ts.filter((t) => t.status === "DONE").length };
  });

  // ---- زمان
  const timeEntries = cur.entries.filter((e) => e.kind !== "BREAK");
  const mins = new Map<string, number>();
  for (const e of cur.entries) mins.set(e.id, entryMinutes(e, now));
  const m = (e: RawEntry) => mins.get(e.id) ?? 0;
  let totalMin = 0, productiveMin = 0;
  const catMin = new Map<string | null, number>();
  const dayMin = new Map<string, number>();
  const actMin = new Map<string, number>();
  const trackedByTask = new Map<string, number>();
  const prodByDay = new Map<string, number>();
  const focusByDay = new Map<string, number>();
  for (const e of timeEntries) {
    const x = m(e);
    totalMin += x;
    if (e.productive) { productiveMin += x; prodByDay.set(e.day, (prodByDay.get(e.day) ?? 0) + x); }
    catMin.set(e.categoryId, (catMin.get(e.categoryId) ?? 0) + x);
    dayMin.set(e.day, (dayMin.get(e.day) ?? 0) + x);
    if (e.kind === "FOCUS") focusByDay.set(e.day, (focusByDay.get(e.day) ?? 0) + x);
    if (e.taskId) trackedByTask.set(e.taskId, (trackedByTask.get(e.taskId) ?? 0) + x);
    const label = (e.taskId && taskById.get(e.taskId)?.title) || (e.note ?? "").trim() || (e.categoryId && catById.get(e.categoryId)?.name) || tr("بدون عنوان", "Untitled");
    actMin.set(label, (actMin.get(label) ?? 0) + x);
  }
  const byCategory = [...catMin.entries()]
    .map(([id, min]) => {
      const c = id ? catById.get(id) : undefined;
      return { id, name: c?.name ?? tr("بدون دسته", "No category"), color: c?.color ?? FALLBACK_COLOR, min };
    })
    .filter((x) => x.min > 0)
    .sort((a, b) => b.min - a.min);
  const topActivities = [...actMin.entries()].map(([label, min]) => ({ label, min })).filter((x) => x.min > 0).sort((a, b) => b.min - a.min).slice(0, 5);

  // ---- تخمین در برابر واقعی
  const estimateVsActual = cur.tasks
    .filter((t) => t.estimateMin != null && (trackedByTask.get(t.id) ?? 0) > 0)
    .map((t) => ({ taskId: t.id, title: t.title, estimateMin: t.estimateMin as number, actualMin: trackedByTask.get(t.id) ?? 0 }))
    .sort((a, b) => Math.abs(b.actualMin - b.estimateMin) - Math.abs(a.actualMin - a.estimateMin))
    .slice(0, 10);

  // ---- تمرکز
  const cs = summarize(cur, env);
  const focusEntries = cur.entries.filter((e) => e.kind === "FOCUS");
  const focus = {
    sessions: focusEntries.length,
    completed: focusEntries.filter((e) => e.completed && e.endedAt).length,
    totalMin: cs.focusMin,
    byHour: cs.byHour,
    peakHours: peakHoursOf(cs.byHour),
  };

  // ---- کار
  const workDaysSet = new Set(settings.workDays);
  const plannedWork = cur.days.filter((d) => d <= today && workDaysSet.has(weekdayIndex(d))).length * settings.standardDayMin;
  const projMin = new Map<string, number>();
  for (const w of cur.work) for (const [pid, x] of Object.entries(w.projectMin)) projMin.set(pid, (projMin.get(pid) ?? 0) + x);
  const work = {
    plannedMin: plannedWork,
    netMin: cs.netWorkMin,
    overtimeMin: cur.work.reduce((n, w) => n + w.overtimeMin, 0),
    byDay: cur.days.map((day) => ({ day, netMin: cur.work.filter((w) => w.day === day).reduce((n, w) => n + w.netMin, 0) })),
    byProject: [...projMin.entries()]
      .map(([id, min]) => { const p = projById.get(id); return { id, name: p?.name ?? tr("پروژه", "Project"), color: p?.color ?? FALLBACK_COLOR, min }; })
      .filter((x) => x.min > 0)
      .sort((a, b) => b.min - a.min),
  };

  // ---- عادت‌ها
  const habits = env.habits.map((h) => {
    const set = cur.habitDone.get(h.id) ?? new Set<string>();
    const r = habitRateInRange(h, set, cur.days, today);
    const upTo = cur.to < today ? cur.to : today;
    const stats = computeHabitStats(h, set, upTo);
    return { habitId: h.id, name: h.name, color: h.color, rate: r.rate, streak: stats.streak, scheduled: r.scheduled };
  }).filter((h) => h.scheduled > 0).map(({ scheduled: _s, ...rest }) => rest);

  // ---- امتیاز روزانه
  const productivityTrend = cur.days.filter((d) => d <= today).map((day) => {
    const ts = cur.tasks.filter((t) => t.day === day);
    let hs = 0, hd = 0;
    for (const h of env.habits) {
      if (h.createdDay && day < h.createdDay) continue;
      const set = cur.habitDone.get(h.id);
      if (isScheduled(h.days, day)) { if (day !== today || set?.has(day)) { hs++; if (set?.has(day)) hd++; } }
    }
    return { day, score: dayScore({ planned: ts.length, done: ts.filter((t) => t.status === "DONE").length, habitScheduled: hs, habitDone: hd, focusMin: focusByDay.get(day) ?? 0, productiveMin: prodByDay.get(day) ?? 0 }) };
  });

  const reviewByDay = new Map(cur.reviews.map((r) => [r.day, r]));
  const mood = cur.days.map((day) => {
    const r = reviewByDay.get(day);
    return { day, mood: r?.mood ?? null, energy: r?.energy ?? null, focus: r?.focus ?? null };
  });

  const ps = prev ? summarize(prev, env) : null;
  const previous = ps ? { completionRate: ps.completionRate, focusMin: ps.focusMin, netWorkMin: ps.netWorkMin, adherence: ps.adherence } : null;

  const report: TsReport = {
    range: cur.range, from: cur.from, to: cur.to, days: cur.days,
    tasks: { planned, done: doneCount, missed: missedCount, completionRate: pct(doneCount, planned), byDay: tasksByDay },
    estimateVsActual,
    habits,
    time: { totalMin, productiveMin, unproductiveMin: Math.max(0, totalMin - productiveMin), byCategory, byDay: cur.days.map((day) => ({ day, min: dayMin.get(day) ?? 0 })), topActivities },
    focus, work,
    adherence: cs.adherence,
    mood, productivityTrend, previous,
    insights: [],
  };

  const plannedMinTotal = cur.tasks.reduce((n, t) => n + (t.estimateMin ?? (t.startMin != null && t.endMin != null && t.endMin > t.startMin ? t.endMin - t.startMin : 0)), 0);
  const elapsedDays = cur.days.filter((d) => d <= today).length || cur.days.length;
  const extras: InsightExtras = {
    plannedMinTotal,
    availableMin: elapsedDays * Math.max(0, settings.dayEndMin - settings.dayStartMin),
    carriedCount: cur.tasks.filter((t) => t.carriedFromDay).length,
    timedTasks: cs.timedCount,
    standardDayMin: settings.standardDayMin,
  };
  report.insights = buildInsights(report, extras);
  return report;
}

export { addDaysIso };
