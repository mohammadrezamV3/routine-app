import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { parseNamed } from "@/lib/timesheet/input";
import { badRequest, categoryToTs, err, jsonBody, readCtx, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
const MAX_CATEGORIES = 60;

// GET /api/timesheet/categories?archived=1
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const all = req.nextUrl.searchParams.get("archived") === "1";
  const rows = await prisma.tsCategory.findMany({ where: { userId: g.ctx.userId, ...(all ? {} : { archived: false }) }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 200 });
  return NextResponse.json(rows.map(categoryToTs));
}

async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseNamed(b.body, "create", true);
  if (!p.ok) return badRequest(p.error);
  const { userId } = g.ctx;
  if ((await prisma.tsCategory.count({ where: { userId, archived: false } })) >= MAX_CATEGORIES) return err(400, "تعداد دسته‌ها به سقف رسیده", "Too many categories");
  const last = await prisma.tsCategory.aggregate({ where: { userId }, _max: { sortOrder: true } });
  const row = await prisma.tsCategory.create({ data: { userId, name: p.data.name as string, color: p.data.color as string, icon: p.data.icon ?? null, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
  return NextResponse.json(categoryToTs(row), { status: 201 });
}
export const GET = withGuard({ policy: "read", scope: "ts-cats" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "ts-cats" }, handlePOST);
