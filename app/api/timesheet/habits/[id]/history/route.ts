import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { addDaysIso } from "@/lib/timesheet/days";
import { habitStatsFor, habitToTs, idParamOk, notFound, readCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

// GET /api/timesheet/habits/[id]/history → { habit, stats, logs } (365 روز)
async function handleGET(_req: Request, { params }: P) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  if (!idParamOk(params.id)) return notFound();
  const { userId, today } = g.ctx;
  const habit = await prisma.tsHabit.findFirst({ where: { id: params.id, userId } });
  if (!habit) return notFound();
  const [stats, logs] = await Promise.all([
    habitStatsFor(g.ctx, [habit]),
    prisma.tsHabitLog.findMany({ where: { habitId: habit.id, userId, day: { gte: addDaysIso(today, -364) } }, orderBy: { day: "asc" }, select: { day: true, done: true } }),
  ]);
  return NextResponse.json({ habit: habitToTs(habit), stats: stats[0], logs });
}
export const GET = withGuard({ policy: "read", scope: "ts-habit-hist" }, handleGET);
