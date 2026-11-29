import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { dayOfInstant } from "@/lib/timesheet/days";
import { MAX_ENTRY_MS, parseEntryInput } from "@/lib/timesheet/input";
import { badRefs, badRequest, ENTRY_SELECT, entryToTs, idParamOk, jsonBody, notFound, ownsRefs, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

async function handlePATCH(req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  if (!idParamOk(params.id)) return notFound();
  const { userId, now, tz } = g.ctx;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseEntryInput(b.body, "patch", now);
  if (!p.ok) return badRequest(p.error);
  const d = p.data;
  const cur = await prisma.tsTimeEntry.findFirst({ where: { id: params.id, userId }, select: { startedAt: true, endedAt: true } });
  if (!cur) return notFound();
  if (!(await ownsRefs(userId, d))) return badRefs();

  const startedAt = d.startedAt ?? cur.startedAt;
  const endedAt = d.endedAt !== undefined ? d.endedAt : cur.endedAt;
  if (endedAt) {
    if (endedAt.getTime() <= startedAt.getTime()) return badRequest(tr("پایان باید بعد از شروع باشه", "The end must be after the start"));
    if (endedAt.getTime() - startedAt.getTime() > MAX_ENTRY_MS) return badRequest(tr("هر سابقه حداکثر 24 ساعته", "An entry can be 24 hours at most"));
  }
  const data: Prisma.TsTimeEntryUncheckedUpdateInput = { ...d, startedAt, endedAt, day: dayOfInstant(tz, startedAt) };
  const r = await prisma.tsTimeEntry.updateMany({ where: { id: params.id, userId }, data });
  if (!r.count) return notFound();
  return NextResponse.json(entryToTs(await prisma.tsTimeEntry.findFirstOrThrow({ where: { id: params.id, userId }, select: ENTRY_SELECT })));
}

async function handleDELETE(_req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  if (!idParamOk(params.id)) return notFound();
  const r = await prisma.tsTimeEntry.deleteMany({ where: { id: params.id, userId: g.ctx.userId } });
  return r.count ? NextResponse.json({ ok: true }) : notFound();
}
export const PATCH = withGuard({ policy: "write", scope: "ts-entry" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-entry" }, handleDELETE);
