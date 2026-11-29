import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { dayOfInstant } from "@/lib/timesheet/days";
import { parseEntryInput } from "@/lib/timesheet/input";
import { badRefs, badRequest, ENTRY_SELECT, entryToTs, err, jsonBody, ownsRefs, rangeParams, readCtx, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
const MAX_ENTRIES_PER_DAY = 500;

// GET /api/timesheet/entries?from&to
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const r = rangeParams(req.nextUrl.searchParams);
  if ("error" in r) return r.error;
  const rows = await prisma.tsTimeEntry.findMany({
    where: { userId: g.ctx.userId, day: { gte: r.from, lte: r.to } }, orderBy: { startedAt: "asc" }, select: ENTRY_SELECT, take: 20_000,
  });
  return NextResponse.json(rows.map(entryToTs));
}

// POST /api/timesheet/entries — ثبت دستی (هم‌پوشانی مجازه؛ هشدارش کار UI)
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now, tz } = g.ctx;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseEntryInput(b.body, "manual", now);
  if (!p.ok) return badRequest(p.error);
  const d = p.data;
  if (!(await ownsRefs(userId, d))) return badRefs();
  const startedAt = d.startedAt as Date;
  const day = dayOfInstant(tz, startedAt);
  if ((await prisma.tsTimeEntry.count({ where: { userId, day } })) >= MAX_ENTRIES_PER_DAY) return err(400, "تعداد سوابق این روز به سقف رسیده", "Too many entries for this day");
  const row = await prisma.tsTimeEntry.create({
    data: {
      userId, kind: d.kind as "WORK", source: d.source ?? "MANUAL", startedAt, endedAt: d.endedAt as Date, day,
      categoryId: d.categoryId ?? null, projectId: d.projectId ?? null, taskId: d.taskId ?? null, note: d.note ?? null,
      plannedMin: d.kind === "FOCUS" ? d.plannedMin ?? null : null, completed: d.completed ?? true, productive: d.productive ?? d.kind !== "BREAK",
    },
    select: ENTRY_SELECT,
  });
  return NextResponse.json(entryToTs(row), { status: 201 });
}
export const GET = withGuard({ policy: "read", scope: "ts-entries" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "ts-entries" }, handlePOST);
