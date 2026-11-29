// GET /api/timesheet/day: یک درخواست، چند کوئری موازی. نمونه‌های تکراری همون روز تنبل و idempotent ساخته می‌شن.
import { prisma } from "@/lib/prisma";
import { parseIsoDate } from "@/lib/validate";
import { tasksForDate, timeEndMinutes, timeStartMinutes } from "@/lib/schedule";
import { addDaysIso, dayOfInstant } from "./days";
import { computeHabitStats } from "./habits";
import { instanceData, templatesToMaterialize } from "./recurrence";
import { projectMinutes, toTsWorkDay } from "./work";
import {
  categoryToTs, entryToTs, ENTRY_SELECT, habitToTs, projectToTs, TASK_SELECT, tasksToTs, WORK_INCLUDE,
  loadSettings, type TsCtx,
} from "./server";
import type { TsDayPayload, TsDayReview } from "./types";

/** نمونه‌های قالب‌های تکراری برای یک روز؛ idempotent با @@unique([parentId, day]). تعداد ساخته‌شده رو برمی‌گردونه */
export async function materializeDay(userId: string, day: string): Promise<number> {
  const templates = await prisma.task.findMany({
    where: { userId, isTemplate: true },
    select: { id: true, day: true, recurrence: true, title: true, notes: true, priority: true, startMin: true, endMin: true, estimateMin: true, categoryId: true, projectId: true, habitId: true, sortOrder: true },
    take: 500,
  });
  if (!templates.length) return 0;
  const existing = await prisma.task.findMany({ where: { userId, day, parentId: { in: templates.map((t) => t.id) } }, select: { parentId: true } });
  const have = new Set(existing.map((e) => e.parentId as string));
  const ids = new Set(templatesToMaterialize(templates, day, have));
  const data = templates.filter((t) => ids.has(t.id)).map((t) => instanceData({ ...t, userId }, day));
  if (!data.length) return 0;
  const r = await prisma.task.createMany({ data, skipDuplicates: true });
  return r.count;
}

function noon(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

type OccLike = { id: string; name: string; jsDay: number; time: string; startDate?: string; endDate?: string };

async function loadRoutineBlocks(userId: string, day: string): Promise<TsDayPayload["routineBlocks"]> {
  const date = parseIsoDate(day);
  const [settings, entry] = await Promise.all([
    prisma.userSetting.findMany({ where: { userId, key: { in: ["customOccurrences", "removedOccurrences"] } }, select: { key: true, value: true } }),
    date ? prisma.dailyEntry.findUnique({ where: { userId_date: { userId, date } }, select: { completedItems: true } }) : null,
  ]);
  const by = new Map(settings.map((s) => [s.key, s.value]));
  const custom = (Array.isArray(by.get("customOccurrences")) ? (by.get("customOccurrences") as unknown[]) : []).filter(
    (c): c is OccLike => !!c && typeof (c as OccLike).id === "string" && typeof (c as OccLike).name === "string" && typeof (c as OccLike).jsDay === "number" && typeof (c as OccLike).time === "string",
  );
  const removed = new Set<string>((Array.isArray(by.get("removedOccurrences")) ? (by.get("removedOccurrences") as unknown[]) : []).filter((x): x is string => typeof x === "string"));
  const done = (entry?.completedItems && typeof entry.completedItems === "object" && !Array.isArray(entry.completedItems) ? entry.completedItems : {}) as Record<string, unknown>;
  return tasksForDate(noon(day), { customOccurrences: custom, removedOccurrences: removed }).map((t) => {
    const start = timeStartMinutes(t.time);
    let end = timeEndMinutes(t.time);
    if (start != null && end != null && end <= start) end = 1440;
    return { id: t.id, title: t.name, startMin: start, endMin: start == null ? null : end, done: done[t.id] === true };
  });
}

export async function loadDayPayload(ctx: TsCtx, day: string): Promise<TsDayPayload> {
  const { userId, now, today } = ctx;
  const logsFrom = addDaysIso(today, -400);

  const materialized = materializeDay(userId, day);
  const [settings, cats, projs, habitRows, logs, entryRows, running, workRow, reviewRow, routineBlocks, overdueRows] = await Promise.all([
    loadSettings(userId),
    prisma.tsCategory.findMany({ where: { userId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 200 }),
    prisma.tsProject.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, take: 300 }),
    prisma.tsHabit.findMany({ where: { userId, archived: false }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 200 }),
    prisma.tsHabitLog.findMany({ where: { userId, done: true, OR: [{ day: { gte: logsFrom } }, { day }] }, select: { habitId: true, day: true } }),
    prisma.tsTimeEntry.findMany({ where: { userId, day }, orderBy: { startedAt: "asc" }, select: ENTRY_SELECT, take: 1000 }),
    prisma.tsTimeEntry.findFirst({ where: { userId, endedAt: null }, orderBy: { startedAt: "desc" }, select: ENTRY_SELECT }),
    prisma.tsWorkDay.findUnique({ where: { userId_day: { userId, day } }, include: WORK_INCLUDE }),
    prisma.tsDayReview.findUnique({ where: { userId_day: { userId, day } } }),
    loadRoutineBlocks(userId, day),
    prisma.task.findMany({
      where: { userId, isTemplate: false, status: { in: ["TODO", "DOING"] }, day: { gte: addDaysIso(day < today ? day : today, -60), lt: day < today ? day : today } },
      orderBy: [{ day: "desc" }, { sortOrder: "asc" }], select: TASK_SELECT, take: 100,
    }),
    materialized,
  ]);

  const taskRows = await prisma.task.findMany({
      where: {
        userId, isTemplate: false,
        OR: [
          { day },
          { day: null, status: { in: ["TODO", "DOING"] }, dueDate: { lt: new Date(`${addDaysIso(day, 4)}T00:00:00.000Z`) } },
        ],
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: TASK_SELECT, take: 500,
  });
  const tasks = await tasksToTs(userId, [...taskRows, ...overdueRows], now);
  const taskIds = new Set(taskRows.map((t) => t.id));
  const doneByHabit = new Map<string, Set<string>>();
  for (const l of logs) {
    const s = doneByHabit.get(l.habitId) ?? new Set<string>();
    s.add(l.day);
    doneByHabit.set(l.habitId, s);
  }
  const habits = habitRows.map(habitToTs);
  const habitStats = habitRows.map((h) => computeHabitStats({ id: h.id, days: h.days, createdDay: dayOfInstant(ctx.tz, h.createdAt) }, doneByHabit.get(h.id) ?? new Set(), today));
  const habitDone = habitRows.filter((h) => doneByHabit.get(h.id)?.has(day)).map((h) => h.id);

  const entries = entryRows.map(entryToTs);
  const work = workRow ? toTsWorkDay(workRow, settings.standardDayMin, projectMinutes(entryRows, now), now) : null;
  const review: TsDayReview | null = reviewRow
    ? { day: reviewRow.day, mood: reviewRow.mood, energy: reviewRow.energy, focus: reviewRow.focus, rating: reviewRow.rating, positives: reviewRow.positives, negatives: reviewRow.negatives, note: reviewRow.note }
    : null;

  return {
    day, today, settings,
    categories: cats.map(categoryToTs),
    projects: projs.map(projectToTs),
    tasks: tasks.filter((t) => taskIds.has(t.id)),
    overdue: tasks.filter((t) => !taskIds.has(t.id)),
    habits, habitDone, habitStats,
    entries,
    running: running ? entryToTs(running) : null,
    workDay: work,
    review,
    routineBlocks,
  };
}
