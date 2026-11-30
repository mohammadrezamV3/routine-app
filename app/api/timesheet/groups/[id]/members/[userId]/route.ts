import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { parseRole } from "@/lib/timesheet/input";
import { badRequest, err, forbidden, idParamOk, jsonBody, notFound, requireManager, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type Ctx = { params: { id: string; userId: string } };

// PATCH: تغییر نقش (فقط OWNER؛ نقش‌ها ADMIN/MEMBER، خود OWNER قابل تغییر نیست)
async function handlePATCH(req: NextRequest, { params }: Ctx) {
  if (!idParamOk(params.id) || !idParamOk(params.userId)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const m = await requireManager(params.id, g.ctx.userId);
  if (!m.ok) return m.response;
  if (m.m.role !== "OWNER") return forbidden();
  const b = await jsonBody(req, 2048);
  if (!b.ok) return b.response;
  const r = parseRole(b.body);
  if (!r.ok) return badRequest(r.error);
  const target = await prisma.tsGroupMember.findUnique({ where: { groupId_userId: { groupId: params.id, userId: params.userId } }, select: { id: true, role: true } });
  if (!target) return notFound();
  if (target.role === "OWNER") return err(400, "نقش مالک گروه عوض نمی‌شود", "The owner role cannot be changed");
  await prisma.tsGroupMember.updateMany({ where: { id: target.id, groupId: params.id }, data: { role: r.data } });
  return NextResponse.json({ ok: true });
}

// DELETE: حذف عضو توسط مدیرها (ADMIN فقط MEMBER؛ OWNER هر ADMIN/MEMBER؛ هیچ‌وقت OWNER)
async function handleDELETE(_req: NextRequest, { params }: Ctx) {
  if (!idParamOk(params.id) || !idParamOk(params.userId)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const m = await requireManager(params.id, g.ctx.userId);
  if (!m.ok) return m.response;
  const target = await prisma.tsGroupMember.findUnique({ where: { groupId_userId: { groupId: params.id, userId: params.userId } }, select: { id: true, role: true } });
  if (!target) return notFound();
  if (target.role === "OWNER") return err(400, "مالک گروه حذف نمی‌شود", "The group owner cannot be removed");
  if (target.role === "ADMIN" && m.m.role !== "OWNER") return forbidden();
  await prisma.tsGroupMember.deleteMany({ where: { id: target.id, groupId: params.id } });
  return NextResponse.json({ ok: true });
}
export const PATCH = withGuard({ policy: "write", scope: "ts-member" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-member" }, handleDELETE);
