import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { normalizeQuery } from "@/lib/guard/queryNormalize";
import { isValidDay } from "@/lib/timesheet/days";
import { idField } from "@/lib/timesheet/input";
import { badRequest, readCtx, TASK_SELECT, tasksToTs } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
const PAGE = 30;
const STATUSES = ["TODO", "DOING", "DONE", "MISSED"];

// GET /api/timesheet/tasks/search?q=&categoryId=&status=&from=&to=&cursor= → { items, next }
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const { userId, now } = g.ctx;
  const sp = req.nextUrl.searchParams;

  const where: Prisma.TaskWhereInput = { userId, isTemplate: false };
  const rawQ = sp.get("q");
  if (rawQ && rawQ.trim()) {
    const n = normalizeQuery(rawQ, { min: 1, max: 80 });
    if (!n.ok) return NextResponse.json({ items: [], next: null });
    where.OR = [{ title: { contains: n.q, mode: "insensitive" } }, { notes: { contains: n.q, mode: "insensitive" } }];
  }
  const cat = idField(sp.get("categoryId"));
  if (!cat.ok) return badRequest(cat.error);
  if (cat.data) where.categoryId = cat.data;
  const status = sp.get("status");
  if (status) {
    if (!STATUSES.includes(status)) return badRequest(tr("وضعیت نامعتبر است", "Invalid status"));
    where.status = status as "TODO";
  }
  const from = sp.get("from"), to = sp.get("to");
  if ((from && !isValidDay(from)) || (to && !isValidDay(to))) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  if (from || to) where.day = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  const cursor = idField(sp.get("cursor"));
  if (!cursor.ok) return badRequest(cursor.error);

  const rows = await prisma.task.findMany({
    where, orderBy: [{ day: { sort: "desc", nulls: "last" } }, { id: "desc" }], select: TASK_SELECT, take: PAGE + 1,
    ...(cursor.data ? { cursor: { id: cursor.data }, skip: 1 } : {}),
  });
  const page = rows.slice(0, PAGE);
  return NextResponse.json({ items: await tasksToTs(userId, page, now), next: rows.length > PAGE ? page[page.length - 1].id : null });
}
export const GET = withGuard({ policy: "search", scope: "ts-search" }, handleGET);
