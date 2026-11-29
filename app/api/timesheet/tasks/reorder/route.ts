import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { isValidDay } from "@/lib/timesheet/days";
import { badRequest, jsonBody, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// POST /api/timesheet/tasks/reorder { day, ids } — ترتیب = جای هر شناسه در آرایه
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const b = await jsonBody<{ day?: unknown; ids?: unknown }>(req);
  if (!b.ok) return b.response;
  const { day, ids } = b.body;
  if (!isValidDay(day)) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  if (!Array.isArray(ids) || ids.length > 300 || ids.some((i) => typeof i !== "string" || i.length > 64)) return badRequest(tr("فهرست کارها نامعتبره", "Invalid task list"));
  const list = Array.from(new Set(ids as string[]));
  await prisma.$transaction(list.map((id, i) => prisma.task.updateMany({ where: { id, userId, day, isTemplate: false }, data: { sortOrder: i } })));
  return NextResponse.json({ ok: true });
}
export const POST = withGuard({ policy: "write", scope: "ts-reorder" }, handlePOST);
