import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { addDaysIso } from "@/lib/timesheet/days";
import { parseTaskInput } from "@/lib/timesheet/input";
import { readStoredRecurrence, withSkip } from "@/lib/timesheet/recurrence";
import { badRefs, badRequest, err, idParamOk, jsonBody, notFound, ownsRefs, TASK_SELECT, tasksToTs, writeCtx } from "@/lib/timesheet/server";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

type P = { params: { id: string } };
const SERIES_FIELDS = ["title", "notes", "priority", "startMin", "endMin", "estimateMin", "categoryId", "projectId", "habitId", "sortOrder"] as const;

// PATCH /api/timesheet/tasks/[id]?scope=one|series
async function handlePATCH(req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now, today } = g.ctx;
  if (!idParamOk(params.id)) return notFound();
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseTaskInput(b.body, "patch");
  if (!p.ok) return badRequest(p.error);
  const d = p.data;
  const cur = await prisma.task.findFirst({ where: { id: params.id, userId }, select: { ...TASK_SELECT, startMin: true, endMin: true } });
  if (!cur) return notFound();
  if (!(await ownsRefs(userId, d))) return badRefs();

  // پایان/شروع تکی نباید ترکیب ناسازگار بسازه
  const startMin = d.startMin !== undefined ? d.startMin : cur.startMin;
  const endMin = d.endMin !== undefined ? d.endMin : cur.endMin;
  if (startMin == null && endMin != null) return badRequest("end without start");
  if (startMin != null && endMin != null && endMin <= startMin) return badRequest("end before start");

  const newDay = d.day !== undefined ? d.day : cur.day;
  if (d.big3 && !cur.big3 && newDay) {
    const c = await prisma.task.count({ where: { userId, day: newDay, big3: true, isTemplate: false, id: { not: cur.id } } });
    if (c >= 3) return err(409, "حداکثر سه کار اصلی در روز", "At most three main tasks per day");
  }

  const data: Prisma.TaskUncheckedUpdateInput = {};
  if (d.title !== undefined) data.title = d.title;
  if (d.notes !== undefined) data.notes = d.notes;
  if (d.priority !== undefined) data.priority = d.priority;
  if (d.day !== undefined) data.day = d.day;
  if (d.startMin !== undefined) data.startMin = d.startMin;
  if (d.endMin !== undefined) data.endMin = d.endMin;
  if (d.estimateMin !== undefined) data.estimateMin = d.estimateMin;
  if (d.deadline !== undefined) data.dueDate = d.deadline;
  if (d.categoryId !== undefined) data.categoryId = d.categoryId;
  if (d.projectId !== undefined) data.projectId = d.projectId;
  if (d.habitId !== undefined) data.habitId = d.habitId;
  if (d.big3 !== undefined) data.big3 = d.big3;
  if (d.sortOrder !== undefined) data.sortOrder = d.sortOrder;
  if (d.missedReason !== undefined) data.missedReason = d.missedReason;
  if (d.carriedFromDay !== undefined) data.carriedFromDay = d.carriedFromDay;
  if (d.status !== undefined) {
    data.status = d.status;
    data.completedAt = d.status === "DONE" ? (cur.completedAt ?? now) : null;
  }
  if (d.recurrence !== undefined && cur.isTemplate) {
    const old = readStoredRecurrence(cur.recurrence);
    data.recurrence = d.recurrence ? ({ ...d.recurrence, ...(old?.skip.length ? { skip: old.skip } : {}) } as object) : Prisma.DbNull;
  }

  const scope = req.nextUrl.searchParams.get("scope");
  try {
    await prisma.$transaction(async (tx) => {
      await tx.task.update({ where: { id: cur.id }, data });
      // کار وصل به عادت: تموم‌شدنش خودکار عادت همون روز رو هم ثبت می‌کنه
      const habitId = d.habitId !== undefined ? d.habitId : cur.habitId;
      if (d.status === "DONE" && cur.status !== "DONE" && habitId) {
        const hd = newDay ?? today;
        await tx.tsHabitLog.upsert({ where: { habitId_day: { habitId, day: hd } }, create: { habitId, userId, day: hd, done: true }, update: { done: true } });
      }
      if (scope === "series") {
        const tplId = cur.isTemplate ? cur.id : cur.parentId;
        if (tplId) {
          const shared: Prisma.TaskUncheckedUpdateManyInput = {};
          for (const k of SERIES_FIELDS) if (data[k] !== undefined) (shared as Record<string, unknown>)[k] = data[k];
          if (Object.keys(shared).length) {
            if (!cur.isTemplate) await tx.task.updateMany({ where: { id: tplId, userId }, data: shared });
            // نمونه‌های آینده‌ی دست‌نخورده
            const from = cur.day && cur.day > today ? cur.day : today;
            await tx.task.updateMany({ where: { userId, parentId: tplId, status: "TODO", day: { gte: from }, id: { not: cur.id } }, data: shared });
          }
        }
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return err(409, "این کار تکراری همون روز از قبل هست", "This repeating task already exists on that day");
    throw e;
  }
  const row = await prisma.task.findFirstOrThrow({ where: { id: cur.id, userId }, select: TASK_SELECT });
  return NextResponse.json((await tasksToTs(userId, [row], now))[0]);
}

// DELETE /api/timesheet/tasks/[id]?scope=one|series
async function handleDELETE(req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, today } = g.ctx;
  if (!idParamOk(params.id)) return notFound();
  const cur = await prisma.task.findFirst({ where: { id: params.id, userId }, select: { id: true, day: true, parentId: true, isTemplate: true } });
  if (!cur) return notFound();
  const series = req.nextUrl.searchParams.get("scope") === "series";
  const tplId = cur.isTemplate ? cur.id : cur.parentId;

  await prisma.$transaction(async (tx) => {
    if (series && tplId) {
      const from = cur.day && !cur.isTemplate ? cur.day : addDaysIso(today, -3650);
      // تاریخچه‌ی انجام‌شده می‌مونه؛ فقط نمونه‌های انجام‌نشده‌ی از این روز به بعد و خود قالب پاک می‌شن
      await tx.task.deleteMany({ where: { userId, parentId: tplId, status: { in: ["TODO", "DOING"] }, day: { gte: from } } });
      await tx.task.deleteMany({ where: { id: tplId, userId } });
      await tx.task.deleteMany({ where: { id: cur.id, userId } });
      return;
    }
    await tx.task.deleteMany({ where: { id: cur.id, userId } });
    if (cur.parentId && cur.day) {
      // نمونه‌ی تکی پاک می‌شه و نباید دوباره ساخته بشه
      const tpl = await tx.task.findFirst({ where: { id: cur.parentId, userId, isTemplate: true }, select: { recurrence: true } });
      const next = tpl ? withSkip(tpl.recurrence, cur.day) : null;
      if (next) await tx.task.updateMany({ where: { id: cur.parentId, userId }, data: { recurrence: next as object } });
    }
  });
  return NextResponse.json({ ok: true });
}

export const PATCH = withGuard({ policy: "write", scope: "ts-task" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-task-del" }, handleDELETE);
