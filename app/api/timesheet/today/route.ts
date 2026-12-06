import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { TS_FUTURE_DAYS, addDays, isValidDay, weekRange } from "@/lib/timesheet/days";
import { badRequest, canWriteModule, ENTRY_INCLUDE, entryToTs, myGroups, projectToTs, readCtx } from "@/lib/timesheet/server";
import { getDailyGoal } from "@/lib/timesheet/goal";
import { entryMinutes } from "@/lib/timesheet/report";
import { sumMinutes } from "@/lib/timesheet/dashboardSummary";
import { tr } from "@/lib/i18n";
import type { TsToday } from "@/lib/timesheet/types";

export const dynamic = "force-dynamic";

// GET /api/timesheet/today?day=YYYY-MM-DD
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const { userId, now, today, isSuperAdmin } = g.ctx;
  const dayParam = req.nextUrl.searchParams.get("day");
  if (dayParam && !isValidDay(dayParam)) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  const day = dayParam || today;
  if (day > addDays(today, TS_FUTURE_DAYS)) return badRequest(tr("این روز خیلی دوره", "This day is too far ahead"));

  const groups = await myGroups(userId);
  const wk = weekRange(day);
  const [rows, running, personal, groupProjects, canWrite, goalMinutes, weekRows] = await Promise.all([
    prisma.tsEntry.findMany({ where: { userId, day, endedAt: { not: null } }, include: ENTRY_INCLUDE, orderBy: { startedAt: "asc" }, take: 1000 }),
    prisma.tsEntry.findFirst({ where: { userId, endedAt: null }, include: ENTRY_INCLUDE, orderBy: { startedAt: "desc" } }),
    prisma.tsProject.findMany({ where: { userId, archived: false }, orderBy: { createdAt: "asc" }, take: 200 }),
    groups.length ? prisma.tsProject.findMany({ where: { groupId: { in: groups.map((x) => x.id) }, archived: false }, orderBy: { createdAt: "asc" }, take: 500 }) : Promise.resolve([]),
    canWriteModule(userId, isSuperAdmin),
    getDailyGoal(userId),
    // هفته‌ی شنبه تا همون روز (تایمر روشن تا لحظه‌ی پاسخ)
    prisma.tsEntry.findMany({ where: { userId, day: { gte: wk.from, lte: day } }, select: { startedAt: true, endedAt: true }, take: 5000 }),
  ]);
  const entries = rows.map((r) => entryToTs(r, now));
  const byRoutine: Record<string, number> = {};
  let total = 0;
  const add = (key: string | null, min: number) => { total += min; if (key) byRoutine[key] = (byRoutine[key] ?? 0) + min; };
  for (const e of entries) add(e.routineKey, e.minutes);
  if (running && running.day === day) add(running.routineKey, entryMinutes(running.startedAt, null, now));

  const body: TsToday = {
    day, running: running ? entryToTs(running, now) : null, entries, totalMinutes: total, byRoutine,
    groups: groups.map(({ id, name, color }) => ({ id, name, color })),
    projects: [...personal, ...groupProjects].map(projectToTs),
    canWrite, goalMinutes,
    weekMinutes: sumMinutes(weekRows, now),
  };
  return NextResponse.json(body);
}
export const GET = withGuard({ policy: "read", scope: "ts-today" }, handleGET);
