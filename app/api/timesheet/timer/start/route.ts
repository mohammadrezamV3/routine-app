import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { dayOfInstant } from "@/lib/timesheet/days";
import { parseEntryInput } from "@/lib/timesheet/input";
import { badRefs, badRequest, ENTRY_SELECT, entryToTs, jsonBody, lockUser, ownsRefs, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// POST /api/timesheet/timer/start — هر کاربر فقط یک تایمر فعال؛ شروع جدید قبلی رو (در یک تراکنش با قفل) می‌بنده
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now, tz } = g.ctx;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseEntryInput(b.body, "start", now);
  if (!p.ok) return badRequest(p.error);
  const d = p.data;
  if (!(await ownsRefs(userId, d))) return badRefs();
  const row = await prisma.$transaction(async (tx) => {
    await lockUser(tx, userId, "timer");
    await tx.tsTimeEntry.updateMany({ where: { userId, endedAt: null }, data: { endedAt: now } });
    return tx.tsTimeEntry.create({
      data: {
        userId, kind: d.kind as "WORK", source: d.source ?? (d.kind === "FOCUS" && d.plannedMin ? "POMODORO" : "TIMER"),
        startedAt: now, endedAt: null, day: dayOfInstant(tz, now),
        categoryId: d.categoryId ?? null, projectId: d.projectId ?? null, taskId: d.taskId ?? null,
        note: d.note ?? null, plannedMin: d.kind === "FOCUS" ? d.plannedMin ?? null : null,
        completed: true, productive: d.productive ?? d.kind !== "BREAK",
      },
      select: ENTRY_SELECT,
    });
  });
  return NextResponse.json(entryToTs(row), { status: 201 });
}
export const POST = withGuard({ policy: "write", scope: "ts-timer" }, handlePOST);
