// بارگذاری گزارش تایم‌شیت: شخصی (همه‌ی ثبت‌های خود کاربر، شامل گروه‌ها) یا گروه (فقط عضو).
import type { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { previousRange } from "./days";
import { googleConfigured } from "./google";
import { getDailyGoal } from "./goal";
import { buildReport, entryMinutes, type TsRow } from "./report";
import { ENTRY_INCLUDE, entryRowToTsRow, notFound, requireMember, type TsCtx } from "./server";
import type { TsReport, TsReportScope } from "./types";

export const REPORT_ROW_CAP = 50_000;

export type ReportQuery = { scope: TsReportScope; groupId: string | null; from: string; to: string };

export async function loadReport(ctx: TsCtx, q: ReportQuery): Promise<{ ok: true; report: TsReport; rows: TsRow[] } | { ok: false; response: NextResponse }> {
  let groupName: string | null = null;
  let where: { userId: string } | { groupId: string };
  if (q.scope === "group") {
    if (!q.groupId) return { ok: false, response: notFound() };
    const m = await requireMember(q.groupId, ctx.userId);
    if (!m.ok) return m;
    groupName = m.m.group.name;
    where = { groupId: q.groupId };
  } else {
    where = { userId: ctx.userId };
  }
  const prev = previousRange(q.from, q.to);
  const [rows, prevRows] = await Promise.all([
    prisma.tsEntry.findMany({ where: { ...where, day: { gte: q.from, lte: q.to } }, include: ENTRY_INCLUDE, orderBy: { startedAt: "desc" }, take: REPORT_ROW_CAP }),
    prisma.tsEntry.findMany({ where: { ...where, day: { gte: prev.from, lte: prev.to } }, select: { startedAt: true, endedAt: true }, take: REPORT_ROW_CAP }),
  ]);
  const goalMinutes = q.scope === "me" ? await getDailyGoal(ctx.userId) : null;
  const tsRows = rows.map(entryRowToTsRow);
  const report = buildReport({
    scope: q.scope, groupId: q.scope === "group" ? q.groupId : null, groupName, from: q.from, to: q.to,
    today: ctx.today, now: ctx.now, rows: tsRows,
    prevTotalMinutes: prevRows.reduce((s, r) => s + entryMinutes(r.startedAt, r.endedAt, ctx.now), 0),
    googleExport: googleConfigured(), goalMinutes,
  });
  return { ok: true, report, rows: tsRows };
}

/** پارامترهای scope/groupId از query؛ null = نامعتبر */
export function parseReportQuery(sp: URLSearchParams): { scope: TsReportScope; groupId: string | null } | null {
  const scope = sp.get("scope") ?? "me";
  if (scope !== "me" && scope !== "group") return null;
  const groupId = sp.get("groupId");
  if (scope === "group" && (!groupId || !/^[A-Za-z0-9_-]{1,64}$/.test(groupId))) return null;
  return { scope, groupId: scope === "group" ? groupId : null };
}
