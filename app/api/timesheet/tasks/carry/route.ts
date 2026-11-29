import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { isValidDay } from "@/lib/timesheet/days";
import { badRequest, jsonBody, writeCtx } from "@/lib/timesheet/server";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";

// POST /api/timesheet/tasks/carry { ids, toDay } → { moved }
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const b = await jsonBody<{ ids?: unknown; toDay?: unknown }>(req);
  if (!b.ok) return b.response;
  const { ids, toDay } = b.body;
  if (!isValidDay(toDay)) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || ids.some((i) => typeof i !== "string" || i.length > 64)) {
    return badRequest(tr("فهرست کارها نامعتبره", "Invalid task list"));
  }
  const rows = await prisma.task.findMany({
    where: { id: { in: ids as string[] }, userId, isTemplate: false, status: { in: ["TODO", "DOING"] } },
    select: { id: true, day: true, carriedFromDay: true },
  });
  let moved = 0;
  for (const r of rows) {
    if (r.day === toDay) continue;
    try {
      await prisma.task.update({ where: { id: r.id }, data: { day: toDay, carriedFromDay: r.carriedFromDay ?? r.day, big3: false } });
      moved++;
    } catch (e) {
      // نمونه‌ی همون سری از قبل اون روز هست؛ این یکی جا می‌مونه
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  return NextResponse.json({ moved });
}
export const POST = withGuard({ policy: "write", scope: "ts-carry" }, handlePOST);
