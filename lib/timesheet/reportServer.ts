// بارگذاری داده‌ی گزارش (جاری + دوره‌ی قبل) و ساخت TsReport. منطق در report.ts و insights.ts خالصه.
import { prisma } from "@/lib/prisma";
import { addDaysIso, dayOfInstant, previousRangeOf, rangeOf } from "./days";
import { habitToTs, loadSettings, type TsCtx } from "./server";
import { toTsWorkDay, projectMinutes } from "./work";
import { buildReport, type NameColor, type RawEntry, type RawHabit, type RawTask, type RawWork, type ReportData } from "./report";
import { colorOf } from "./input";
import type { TsRange, TsReport, TsDayReview, TsStatus } from "./types";

type Span = { from: string; to: string; days: string[] };

async function loadSpan(ctx: TsCtx, range: TsRange, span: Span, standardDayMin: number, habitDone: Map<string, Set<string>>): Promise<ReportData> {
  const { userId, now } = ctx;
  const [tasks, entries, workRows, reviews] = await Promise.all([
    prisma.task.findMany({
      where: { userId, isTemplate: false, day: { gte: span.from, lte: span.to } },
      select: { id: true, title: true, day: true, status: true, startMin: true, endMin: true, estimateMin: true, categoryId: true, carriedFromDay: true },
      take: 10_000,
    }),
    prisma.tsTimeEntry.findMany({
      where: { userId, day: { gte: span.from, lte: span.to } },
      select: { id: true, kind: true, startedAt: true, endedAt: true, day: true, categoryId: true, projectId: true, taskId: true, note: true, productive: true, completed: true },
      take: 20_000,
    }),
    prisma.tsWorkDay.findMany({ where: { userId, day: { gte: span.from, lte: span.to } }, include: { breaks: { select: { id: true, startedAt: true, endedAt: true } } }, take: 400 }),
    prisma.tsDayReview.findMany({ where: { userId, day: { gte: span.from, lte: span.to } } }),
  ]);
  const rawEntries: RawEntry[] = entries.map((e) => ({ ...e, kind: e.kind as RawEntry["kind"] }));
  const work: RawWork[] = workRows.map((w) => {
    const tsw = toTsWorkDay(w, standardDayMin, projectMinutes(rawEntries.filter((e) => e.day === w.day), now), now);
    return { day: w.day, netMin: tsw.netMin, overtimeMin: tsw.overtimeMin, projectMin: tsw.projectMin };
  });
  const rawTasks: RawTask[] = tasks.map((t) => ({ ...t, status: t.status as TsStatus }));
  const rv: TsDayReview[] = reviews.map((r) => ({ day: r.day, mood: r.mood, energy: r.energy, focus: r.focus, rating: r.rating, positives: r.positives, negatives: r.negatives, note: r.note }));
  return { range, from: span.from, to: span.to, days: span.days, tasks: rawTasks, entries: rawEntries, work, habitDone, reviews: rv };
}

/** گزارش یک بازه به‌همراه مقایسه با دوره‌ی قبل. anchor باید روز معتبر باشه. */
export async function buildReportFor(ctx: TsCtx, range: TsRange, anchor: string): Promise<TsReport> {
  const { userId, today, tz } = ctx;
  const cur = rangeOf(range, anchor);
  const prev = previousRangeOf(range, anchor);
  const [settings, cats, projs, habitRows, logs] = await Promise.all([
    loadSettings(userId),
    prisma.tsCategory.findMany({ where: { userId }, select: { id: true, name: true, color: true } }),
    prisma.tsProject.findMany({ where: { userId }, select: { id: true, name: true, color: true } }),
    prisma.tsHabit.findMany({ where: { userId, archived: false }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 200 }),
    prisma.tsHabitLog.findMany({ where: { userId, done: true, day: { gte: addDaysIso(cur.to, -400), lte: cur.to } }, select: { habitId: true, day: true } }),
  ]);
  const habitDone = new Map<string, Set<string>>();
  for (const l of logs) { const s = habitDone.get(l.habitId) ?? new Set<string>(); s.add(l.day); habitDone.set(l.habitId, s); }
  const [curData, prevData] = await Promise.all([
    loadSpan(ctx, range, cur, settings.standardDayMin, habitDone),
    loadSpan(ctx, range, prev, settings.standardDayMin, habitDone),
  ]);
  const nc = (r: { id: string; name: string; color: string }): NameColor => ({ id: r.id, name: r.name, color: colorOf(r.color) ?? "slate" });
  const habits: RawHabit[] = habitRows.map((h) => ({ id: h.id, days: h.days, createdDay: dayOfInstant(tz, h.createdAt), name: habitToTs(h).name, color: habitToTs(h).color }));
  const hasPrev = prevData.tasks.length + prevData.entries.length + prevData.work.length > 0;
  return buildReport(curData, hasPrev ? prevData : null, { today, now: ctx.now, tz, settings, categories: cats.map(nc), projects: projs.map(nc), habits });
}
