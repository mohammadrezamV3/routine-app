import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { withIdempotency } from "@/lib/idempotency";
import { dayInTz } from "@/lib/timesheet/days";
import { parseTimerStart } from "@/lib/timesheet/input";
import { badRequest, ENTRY_INCLUDE, entryToTs, jsonBody, lockUser, resolveEntryRefs, writeCtx } from "@/lib/timesheet/server";
import { TS_ENTRY_MAX_MIN } from "@/lib/timesheet/types";

export const dynamic = "force-dynamic";

// POST /api/timesheet/timer/start — هر کاربر فقط یک تایمر فعال؛ شروع جدید قبلی رو (در یک تراکنش با قفل) می‌بنده
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now, tz } = g.ctx;
  return withIdempotency(req, userId, "ts-timer-start", async () => {
    const b = await jsonBody(req);
    if (!b.ok) return b.response;
    const p = parseTimerStart(b.body);
    if (!p.ok) return badRequest(p.error);
    const d = p.data;
    const refs = await resolveEntryRefs(userId, d);
    if (!refs.ok) return refs.response;
    const row = await prisma.$transaction(async (tx) => {
      await lockUser(tx, userId, "timer");
      const open = await tx.tsEntry.findMany({ where: { userId, endedAt: null }, select: { id: true, startedAt: true } });
      for (const o of open) {
        const cap = new Date(o.startedAt.getTime() + TS_ENTRY_MAX_MIN * 60_000);
        await tx.tsEntry.updateMany({ where: { id: o.id, userId }, data: { endedAt: cap < now ? cap : now } });
      }
      return tx.tsEntry.create({
        data: {
          userId, groupId: refs.groupId, projectId: refs.projectId, title: d.title, routineKey: d.routineKey ?? null,
          routineTitle: d.routineKey ? d.routineTitle ?? null : null, source: "TIMER", startedAt: now, endedAt: null, day: dayInTz(now, tz),
        },
        include: ENTRY_INCLUDE,
      });
    });
    return NextResponse.json({ running: entryToTs(row, now) }, { status: 201 });
  });
}
export const POST = withGuard({ policy: "write", scope: "ts-timer" }, handlePOST);
