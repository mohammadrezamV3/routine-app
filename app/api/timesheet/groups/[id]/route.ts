import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { generateInviteCode } from "@/lib/timesheet/inviteCode";
import { parseGroupBody } from "@/lib/timesheet/input";
import { badRequest, idParamOk, jsonBody, loadGroupDetail, notFound, readCtx, requireManager, requireMember, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function handleGET(_req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await readCtx();
  if (!g.ok) return g.response;
  const group = await loadGroupDetail(params.id, g.ctx);
  return group ? NextResponse.json({ group }) : notFound();
}

// PATCH: نام/رنگ/کد جدید دعوت — فقط مدیرها
async function handlePATCH(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const m = await requireManager(params.id, g.ctx.userId);
  if (!m.ok) return m.response;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseGroupBody(b.body, true);
  if (!p.ok) return badRequest(p.error);
  const { name, color, bio, icon, regenerateCode } = p.data;
  await prisma.tsGroup.update({
    where: { id: params.id },
    data: { ...(name !== undefined ? { name } : {}), ...(color !== undefined ? { color } : {}), ...(bio !== undefined ? { bio } : {}), ...(icon !== undefined ? { icon } : {}), ...(regenerateCode ? { inviteCode: generateInviteCode() } : {}) },
  });
  const group = await loadGroupDetail(params.id, g.ctx);
  return group ? NextResponse.json({ group }) : notFound();
}

// DELETE: OWNER = آرشیو گروه (ثبت‌ها می‌مونن)، بقیه = ترک گروه
async function handleDELETE(_req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const m = await requireMember(params.id, userId);
  if (!m.ok) return m.response;
  if (m.m.role === "OWNER") {
    await prisma.tsGroup.updateMany({ where: { id: params.id, ownerId: userId }, data: { archived: true } });
  } else {
    await prisma.tsGroupMember.deleteMany({ where: { groupId: params.id, userId } });
  }
  return NextResponse.json({ ok: true });
}
export const GET = withGuard({ policy: "read", scope: "ts-group" }, handleGET);
export const PATCH = withGuard({ policy: "write", scope: "ts-group" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-group" }, handleDELETE);
