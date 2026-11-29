import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { parseHabitInput } from "@/lib/timesheet/input";
import { badRefs, badRequest, err, habitStatsFor, habitToTs, jsonBody, ownsRefs, readCtx, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
const MAX_HABITS = 60;

// GET /api/timesheet/habits → { habits, stats }
async function handleGET() {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const rows = await prisma.tsHabit.findMany({ where: { userId: g.ctx.userId, archived: false }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 200 });
  return NextResponse.json({ habits: rows.map(habitToTs), stats: await habitStatsFor(g.ctx, rows) });
}

async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseHabitInput(b.body, "create");
  if (!p.ok) return badRequest(p.error);
  const { userId } = g.ctx;
  if (!(await ownsRefs(userId, { categoryId: p.data.categoryId }))) return badRefs();
  if ((await prisma.tsHabit.count({ where: { userId, archived: false } })) >= MAX_HABITS) return err(400, "تعداد عادت‌ها به سقف رسیده", "Too many habits");
  const last = await prisma.tsHabit.aggregate({ where: { userId }, _max: { sortOrder: true } });
  const d = p.data;
  const row = await prisma.tsHabit.create({
    data: {
      userId, name: d.name as string, goal: d.goal ?? null, icon: d.icon ?? null, color: d.color as string,
      targetPerWeek: d.targetPerWeek ?? 7, days: d.days ?? [], categoryId: d.categoryId ?? null, sortOrder: (last._max.sortOrder ?? 0) + 1,
    },
  });
  return NextResponse.json(habitToTs(row), { status: 201 });
}
export const GET = withGuard({ policy: "read", scope: "ts-habits" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "ts-habits" }, handlePOST);
