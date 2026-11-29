import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { isValidDay } from "@/lib/timesheet/days";
import { badRequest, habitStatsFor, idParamOk, jsonBody, notFound, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

// POST /api/timesheet/habits/[id]/log { day, done } → { stats }
async function handlePOST(req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  if (!idParamOk(params.id)) return notFound();
  const b = await jsonBody<{ day?: unknown; done?: unknown }>(req);
  if (!b.ok) return b.response;
  const { day, done } = b.body;
  if (!isValidDay(day) || typeof done !== "boolean") return badRequest(tr("درخواست نامعتبر است", "Invalid request"));
  if (day > g.ctx.today) return badRequest(tr("برای روزهای آینده نمی‌شه ثبت کرد", "You cannot log a future day"));
  const { userId } = g.ctx;
  const habit = await prisma.tsHabit.findFirst({ where: { id: params.id, userId }, select: { id: true, days: true, createdAt: true } });
  if (!habit) return notFound();
  if (done) {
    await prisma.tsHabitLog.upsert({ where: { habitId_day: { habitId: habit.id, day } }, create: { habitId: habit.id, userId, day, done: true }, update: { done: true } });
  } else {
    await prisma.tsHabitLog.deleteMany({ where: { habitId: habit.id, userId, day } });
  }
  const [stats] = await habitStatsFor(g.ctx, [habit]);
  return NextResponse.json({ stats });
}
export const POST = withGuard({ policy: "write", scope: "ts-habit-log" }, handlePOST);
