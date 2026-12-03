import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { parseProjectBody } from "@/lib/timesheet/input";
import { badRequest, idParamOk, jsonBody, notFound, projectToTs, requireManager, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** پروژه‌ی شخصی خود کاربر، یا پروژه‌ی گروهی که مدیرشه؛ وگرنه 404/403 */
async function loadEditable(id: string, userId: string) {
  if (!idParamOk(id)) return { ok: false as const, response: notFound() };
  const p = await prisma.tsProject.findFirst({ where: { id }, select: { id: true, userId: true, groupId: true } });
  if (!p) return { ok: false as const, response: notFound() };
  if (p.groupId) {
    const m = await requireManager(p.groupId, userId);
    return m.ok ? { ok: true as const, project: p } : { ok: false as const, response: m.response };
  }
  if (p.userId !== userId) return { ok: false as const, response: notFound() };
  return { ok: true as const, project: p };
}

async function handlePATCH(req: NextRequest, props: Ctx) {
  const params = await props.params;
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const e = await loadEditable(params.id, g.ctx.userId);
  if (!e.ok) return e.response;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseProjectBody(b.body, true);
  if (!p.ok) return badRequest(p.error);
  const { name, color, archived } = p.data;
  const row = await prisma.tsProject.update({
    where: { id: e.project.id },
    data: { ...(name !== undefined ? { name } : {}), ...(color !== undefined ? { color } : {}), ...(archived !== undefined ? { archived } : {}) },
  });
  return NextResponse.json({ project: projectToTs(row) });
}

// DELETE = آرشیو (ثبت‌های قبلی نگه داشته می‌شن)
async function handleDELETE(_req: NextRequest, props: Ctx) {
  const params = await props.params;
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const e = await loadEditable(params.id, g.ctx.userId);
  if (!e.ok) return e.response;
  await prisma.tsProject.update({ where: { id: e.project.id }, data: { archived: true } });
  return NextResponse.json({ ok: true });
}
export const PATCH = withGuard({ policy: "write", scope: "ts-project" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-project" }, handleDELETE);
