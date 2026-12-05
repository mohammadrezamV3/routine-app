import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { dayInTz } from "@/lib/timesheet/days";
import { checkSpan, parseEntryPatch } from "@/lib/timesheet/input";
import { badRequest, ENTRY_INCLUDE, entryToTs, err, idParamOk, jsonBody, notFound, resolveEntryRefs, writeCtx } from "@/lib/timesheet/server";
import type { Prisma } from "@/lib/generated/prisma/client";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/timesheet/entries/[id] — فقط ثبت خود کاربر
async function handlePATCH(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now, tz } = g.ctx;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseEntryPatch(b.body);
  if (!p.ok) return badRequest(p.error);
  const d = p.data;
  const cur = await prisma.tsEntry.findFirst({ where: { id: params.id, userId }, select: { id: true, groupId: true, projectId: true, startedAt: true, endedAt: true } });
  if (!cur) return notFound();

  const data: Prisma.TsEntryUncheckedUpdateInput = {};
  if (d.title !== undefined) data.title = d.title;
  if (d.note !== undefined) data.note = d.note;
  if (d.routineKey !== undefined) { data.routineKey = d.routineKey; if (!d.routineKey) data.routineTitle = null; }
  if (d.routineTitle !== undefined && d.routineKey !== null) data.routineTitle = d.routineTitle;

  if (d.groupId !== undefined || d.projectId !== undefined) {
    // گروه/پروژه‌ی فعلی که تغییر نکرده نباید به‌خاطر آرشیوشدن/ترک گروه رد بشه
    const nextProject = d.projectId !== undefined ? d.projectId : cur.projectId;
    const nextGroup = d.groupId !== undefined ? d.groupId : cur.groupId;
    const refs = await resolveEntryRefs(userId, { groupId: nextGroup, projectId: nextProject }, { allowArchivedProject: d.projectId === undefined });
    if (!refs.ok) return refs.response;
    data.groupId = refs.groupId;
    data.projectId = refs.projectId;
  }

  if (d.startedAt !== undefined || d.endedAt !== undefined) {
    const s = d.startedAt ?? cur.startedAt;
    const e = d.endedAt ?? cur.endedAt;
    if (!e) return err(400, "ثبت در حال اجراست؛ اول متوقفش کن", "This entry is still running; stop it first");
    const span = checkSpan(s, e, now);
    if (span) return badRequest(span);
    data.startedAt = s; data.endedAt = e; data.day = dayInTz(s, tz);
  }

  await prisma.tsEntry.updateMany({ where: { id: params.id, userId }, data });
  const row = await prisma.tsEntry.findFirst({ where: { id: params.id, userId }, include: ENTRY_INCLUDE });
  if (!row) return notFound();
  return NextResponse.json({ entry: entryToTs(row, now) });
}

async function handleDELETE(_req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const r = await prisma.tsEntry.deleteMany({ where: { id: params.id, userId: g.ctx.userId } });
  if (r.count === 0) return notFound();
  return NextResponse.json({ ok: true });
}
export const PATCH = withGuard({ policy: "write", scope: "ts-entry" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-entry" }, handleDELETE);
