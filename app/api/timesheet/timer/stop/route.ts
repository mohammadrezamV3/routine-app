import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { ENTRY_INCLUDE, entryToTs, lockUser, writeCtx } from "@/lib/timesheet/server";
import { TS_ENTRY_MAX_MIN } from "@/lib/timesheet/types";

export const dynamic = "force-dynamic";

// POST /api/timesheet/timer/stop — idempotent: بدون تایمر روشن {entry:null}؛ تایمر فراموش‌شده روی سقف 24 ساعت بسته می‌شه
async function handlePOST() {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now } = g.ctx;
  const row = await prisma.$transaction(async (tx) => {
    await lockUser(tx, userId, "timer");
    const open = await tx.tsEntry.findFirst({ where: { userId, endedAt: null }, orderBy: { startedAt: "desc" }, select: { id: true, startedAt: true } });
    if (!open) return null;
    const cap = new Date(open.startedAt.getTime() + TS_ENTRY_MAX_MIN * 60_000);
    await tx.tsEntry.updateMany({ where: { id: open.id, userId, endedAt: null }, data: { endedAt: cap < now ? cap : now } });
    return tx.tsEntry.findFirst({ where: { id: open.id, userId }, include: ENTRY_INCLUDE });
  });
  return NextResponse.json({ entry: row ? entryToTs(row, now) : null });
}
export const POST = withGuard({ policy: "write", scope: "ts-timer" }, handlePOST);
