import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { parseRole } from "@/lib/timesheet/input";
import { weekRange } from "@/lib/timesheet/days";
import { entryMinutes } from "@/lib/timesheet/report";
import { badRequest, displayName, ENTRY_INCLUDE, entryToTs, err, forbidden, idParamOk, jsonBody, NAME_SELECT, notFound, readCtx, requireManager, requireMember, safeAvatar, writeCtx } from "@/lib/timesheet/server";
import type { TsMemberDetail, TsRole } from "@/lib/timesheet/types";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; userId: string }> };

// GET: جزئیات یک عضو در همین گروه، فقط برای اعضا. فقط ثبت‌های groupId همین گروه (هفته‌ی جاری)
async function handleGET(_req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id) || !idParamOk(params.userId)) return notFound();
  const g = await readCtx();
  if (!g.ok) return g.response;
  const me = await requireMember(params.id, g.ctx.userId);
  if (!me.ok) return me.response;
  const target = await prisma.tsGroupMember.findUnique({
    where: { groupId_userId: { groupId: params.id, userId: params.userId } },
    select: { role: true, user: { select: { ...NAME_SELECT, avatarUrl: true } } },
  });
  if (!target) return notFound();
  const wk = weekRange(g.ctx.today);
  const rows = await prisma.tsEntry.findMany({
    where: { groupId: params.id, userId: params.userId, day: { gte: wk.from, lte: wk.to } },
    include: ENTRY_INCLUDE, orderBy: { startedAt: "desc" }, take: 300,
  });
  const entries = rows.map((r) => entryToTs(r, g.ctx.now));
  const run = rows.find((r) => !r.endedAt);
  const detail: TsMemberDetail = {
    userId: params.userId, name: displayName(target.user), avatar: safeAvatar(target.user.avatarUrl), role: target.role as TsRole,
    isMe: params.userId === g.ctx.userId,
    weekMinutes: rows.reduce((a, r) => a + entryMinutes(r.startedAt, r.endedAt, g.ctx.now), 0),
    activeDays: new Set(rows.map((r) => r.day)).size,
    running: run ? { title: run.title, startedAt: run.startedAt.toISOString() } : null,
    entries,
  };
  return NextResponse.json({ member: detail });
}

// PATCH: تغییر نقش (فقط OWNER؛ نقش‌ها ADMIN/MEMBER، خود OWNER قابل تغییر نیست)
async function handlePATCH(req: NextRequest, props: Ctx) {
  const params = await props.params;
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
async function handleDELETE(_req: NextRequest, props: Ctx) {
  const params = await props.params;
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
export const GET = withGuard({ policy: "read", scope: "ts-member" }, handleGET);
export const PATCH = withGuard({ policy: "write", scope: "ts-member" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-member" }, handleDELETE);
