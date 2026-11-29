import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { ENTRY_SELECT, entryToTs, jsonBody, lockUser, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// POST /api/timesheet/timer/stop { completed? } → سابقه‌ی بسته‌شده یا null (تایمری نبود)
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now } = g.ctx;
  const b = await jsonBody<{ completed?: unknown }>(req);
  if (!b.ok) return b.response;
  const completed = typeof b.body.completed === "boolean" ? b.body.completed : true;
  const row = await prisma.$transaction(async (tx) => {
    await lockUser(tx, userId, "timer");
    const run = await tx.tsTimeEntry.findFirst({ where: { userId, endedAt: null }, orderBy: { startedAt: "desc" }, select: { id: true } });
    if (!run) return null;
    await tx.tsTimeEntry.updateMany({ where: { userId, endedAt: null, id: { not: run.id } }, data: { endedAt: now } });
    return tx.tsTimeEntry.update({ where: { id: run.id }, data: { endedAt: now, completed }, select: ENTRY_SELECT });
  });
  return NextResponse.json(row ? entryToTs(row) : null);
}
export const POST = withGuard({ policy: "write", scope: "ts-timer" }, handlePOST);
