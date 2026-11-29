import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { parseHabitInput } from "@/lib/timesheet/input";
import { badRefs, badRequest, habitToTs, idParamOk, jsonBody, notFound, ownsRefs, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

async function handlePATCH(req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  if (!idParamOk(params.id)) return notFound();
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseHabitInput(b.body, "patch");
  if (!p.ok) return badRequest(p.error);
  const { userId } = g.ctx;
  if (!(await ownsRefs(userId, { categoryId: p.data.categoryId }))) return badRefs();
  const r = await prisma.tsHabit.updateMany({ where: { id: params.id, userId }, data: p.data });
  if (!r.count) return notFound();
  return NextResponse.json(habitToTs(await prisma.tsHabit.findFirstOrThrow({ where: { id: params.id, userId } })));
}

// حذف = آرشیو؛ لاگ‌ها و آمار تاریخی می‌مونن
async function handleDELETE(_req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  if (!idParamOk(params.id)) return notFound();
  const r = await prisma.tsHabit.updateMany({ where: { id: params.id, userId: g.ctx.userId }, data: { archived: true } });
  return r.count ? NextResponse.json({ ok: true }) : notFound();
}
export const PATCH = withGuard({ policy: "write", scope: "ts-habit" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-habit" }, handleDELETE);
