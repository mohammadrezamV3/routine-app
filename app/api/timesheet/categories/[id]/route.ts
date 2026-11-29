import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { parseNamed } from "@/lib/timesheet/input";
import { badRequest, categoryToTs, idParamOk, jsonBody, notFound, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

async function handlePATCH(req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  if (!idParamOk(params.id)) return notFound();
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseNamed(b.body, "patch", true);
  if (!p.ok) return badRequest(p.error);
  const r = await prisma.tsCategory.updateMany({ where: { id: params.id, userId: g.ctx.userId }, data: p.data });
  if (!r.count) return notFound();
  return NextResponse.json(categoryToTs(await prisma.tsCategory.findFirstOrThrow({ where: { id: params.id, userId: g.ctx.userId } })));
}

// حذف = آرشیو (رنگ و اسم برای تاریخچه و گزارش‌ها می‌مونه)
async function handleDELETE(_req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  if (!idParamOk(params.id)) return notFound();
  const r = await prisma.tsCategory.updateMany({ where: { id: params.id, userId: g.ctx.userId }, data: { archived: true } });
  return r.count ? NextResponse.json({ ok: true }) : notFound();
}
export const PATCH = withGuard({ policy: "write", scope: "ts-cat" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-cat" }, handleDELETE);
