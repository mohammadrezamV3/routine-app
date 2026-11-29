import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { parseNamed } from "@/lib/timesheet/input";
import { badRequest, projectToTs, err, jsonBody, readCtx, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
const MAX_PROJECTS = 100;

// GET /api/timesheet/categories?archived=1
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const all = req.nextUrl.searchParams.get("archived") === "1";
  const rows = await prisma.tsProject.findMany({ where: { userId: g.ctx.userId, ...(all ? {} : { archived: false }) }, orderBy: { createdAt: "asc" }, take: 200 });
  return NextResponse.json(rows.map(projectToTs));
}

async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseNamed(b.body, "create", false);
  if (!p.ok) return badRequest(p.error);
  const { userId } = g.ctx;
  if ((await prisma.tsProject.count({ where: { userId, archived: false } })) >= MAX_PROJECTS) return err(400, "تعداد پروژه‌ها به سقف رسیده", "Too many projects");
  const row = await prisma.tsProject.create({ data: { userId, name: p.data.name as string, color: p.data.color as string } });
  return NextResponse.json(projectToTs(row), { status: 201 });
}
export const GET = withGuard({ policy: "read", scope: "ts-projects" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "ts-projects" }, handlePOST);
