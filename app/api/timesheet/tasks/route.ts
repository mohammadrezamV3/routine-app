import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { badRefs, badRequest, err, jsonBody, ownsRefs, TASK_SELECT, taskToTs, writeCtx } from "@/lib/timesheet/server";
import { parseTaskInput } from "@/lib/timesheet/input";

export const dynamic = "force-dynamic";
const MAX_TASKS_PER_DAY = 300;
const MAX_TEMPLATES = 100;

// POST /api/timesheet/tasks  (قالب + نمونه‌ی همون روز اگه recurrence بده)
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, today } = g.ctx;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseTaskInput(b.body, "create");
  if (!p.ok) return badRequest(p.error);
  const d = p.data;
  const day = d.day === undefined ? today : d.day;
  if (!(await ownsRefs(userId, d))) return badRefs();

  if (day) {
    const n = await prisma.task.count({ where: { userId, day, isTemplate: false } });
    if (n >= MAX_TASKS_PER_DAY) return err(400, `هر روز حداکثر ${MAX_TASKS_PER_DAY} کار`, `At most ${MAX_TASKS_PER_DAY} tasks per day`);
    if (d.big3) {
      const c = await prisma.task.count({ where: { userId, day, big3: true, isTemplate: false } });
      if (c >= 3) return err(409, "حداکثر سه کار اصلی در روز", "At most three main tasks per day");
    }
  }
  const common = {
    userId, title: d.title as string, notes: d.notes ?? null, priority: d.priority ?? 1,
    startMin: d.startMin ?? null, endMin: d.endMin ?? null, estimateMin: d.estimateMin ?? null, dueDate: d.deadline ?? null,
    categoryId: d.categoryId ?? null, projectId: d.projectId ?? null, habitId: d.habitId ?? null, sortOrder: d.sortOrder ?? 0,
  };
  const exec = async () => {
    if (d.recurrence) {
      if (!day) return err(400, "برای کار تکراری روز شروع لازمه", "A repeating task needs a start day");
      if ((await prisma.task.count({ where: { userId, isTemplate: true } })) >= MAX_TEMPLATES) return err(400, "تعداد کارهای تکراری به سقف رسیده", "Too many repeating tasks");
      const row = await prisma.$transaction(async (tx) => {
        const tpl = await tx.task.create({ data: { ...common, day, isTemplate: true, recurrence: d.recurrence as object, status: "TODO" }, select: { id: true } });
        return tx.task.create({
          data: { ...common, day, isTemplate: false, parentId: tpl.id, status: d.status ?? "TODO", big3: d.big3 ?? false, completedAt: d.status === "DONE" ? new Date() : null },
          select: TASK_SELECT,
        });
      });
      return NextResponse.json(taskToTs(row), { status: 201 });
    }
    const row = await prisma.task.create({
      data: {
        ...common, day, status: d.status ?? "TODO", big3: d.big3 ?? false, missedReason: d.missedReason ?? null,
        carriedFromDay: d.carriedFromDay ?? null, completedAt: d.status === "DONE" ? new Date() : null,
      },
      select: TASK_SELECT,
    });
    return NextResponse.json(taskToTs(row), { status: 201 });
  };
  return exec();
}
export const POST = withGuard({ policy: "write", scope: "ts-tasks" }, handlePOST);
