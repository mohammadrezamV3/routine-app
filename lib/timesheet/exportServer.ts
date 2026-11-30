// خروجی تایم‌شیت: جدول واحد برای خروجی مرکزی داده‌ها (/api/export?module=timesheet) و سازنده‌ی فایل‌ها.
import { prisma } from "@/lib/prisma";
import type { Cell } from "@/lib/export/csv";
import type { Table } from "@/lib/export/rows";
import { hoursDecimal } from "./format";
import { entryMinutes } from "./report";
import { TS_REPORT_MAX_DAYS } from "./types";

type Range = { from: string | null; to: string | null };
export const TS_EXPORT_CAP = 50_000;

/** همه‌ی ثبت‌های شخصی کاربر (شامل ثبت‌های داخل گروه‌ها که خودش ثبت کرده)؛ ستون‌ها انگلیسی و ثابت */
export async function timesheetCombinedTable(userId: string, r: Range, now = new Date()): Promise<Table> {
  const dayWhere = r.from || r.to ? { day: { ...(r.from ? { gte: r.from } : {}), ...(r.to ? { lte: r.to } : {}) } } : {};
  const rows = await prisma.tsEntry.findMany({
    where: { userId, ...dayWhere }, orderBy: { startedAt: "asc" }, take: TS_EXPORT_CAP,
    include: { project: { select: { name: true } }, group: { select: { name: true } } },
  });
  const columns = ["day", "started_at", "ended_at", "minutes", "hours", "title", "project", "group", "routine", "source", "note"];
  return {
    columns,
    rows: rows.map((e): Record<string, Cell> => {
      const min = entryMinutes(e.startedAt, e.endedAt, now);
      return {
        day: e.day, started_at: e.startedAt.toISOString(), ended_at: e.endedAt?.toISOString() ?? "", minutes: min, hours: hoursDecimal(min),
        title: e.title, project: e.project?.name ?? "", group: e.group?.name ?? "", routine: e.routineTitle ?? "", source: e.source, note: e.note,
      };
    }),
  };
}

export const EXPORT_MAX_DAYS = TS_REPORT_MAX_DAYS;

/** نام فایل ASCII: timesheet-2026-11-01_2026-11-30.ext */
export function exportFileName(from: string, to: string, ext: string, scope: "me" | "group"): string {
  return `timesheet${scope === "group" ? "-group" : ""}-${from}_${to}.${ext}`;
}
