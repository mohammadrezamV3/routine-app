// جدول‌های خروجی (اکسل/داک/CSV) از گزارش + ردیف‌ها. نام‌ها با tr (زبان درخواست‌دهنده).
import { tr } from "@/lib/i18n";
import { localMinuteOfDay, safeTimezone } from "@/lib/weeklyAnalysis/week";
import { hoursDecimal } from "./format";
import { entryMinutes, NO_PROJECT_KEY, type TsRow } from "./report";
import type { TsReport } from "./types";

export type ExportCell = string | number | null;
export type ExportTable = { name: string; columns: string[]; rows: ExportCell[][] };
export type ExportDoc = { title: string; summary: string[]; tables: ExportTable[] };

const clock = (d: Date, tz: string) => {
  const m = localMinuteOfDay(tz, d);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export function entriesTable(rows: TsRow[], scope: "me" | "group", tz: string, now: Date): ExportTable {
  const zone = safeTimezone(tz);
  const group = scope === "group";
  const columns = [
    tr("تاریخ", "Date"), tr("شروع", "Start"), tr("پایان", "End"), tr("دقیقه", "Minutes"), tr("ساعت", "Hours"),
    tr("عنوان", "Title"), tr("پروژه", "Project"), tr("گروه", "Group"), tr("برنامه‌ی روتین", "Routine"),
    ...(group ? [tr("عضو", "Member")] : []), tr("یادداشت", "Note"),
  ];
  const sorted = [...rows].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  return {
    name: tr("ثبت‌ها", "Entries"),
    columns,
    rows: sorted.map((r) => {
      const min = entryMinutes(r.startedAt, r.endedAt, now);
      return [
        r.day, clock(r.startedAt, zone), r.endedAt ? clock(r.endedAt, zone) : "", min, hoursDecimal(min),
        r.title, r.projectName ?? "", r.groupName ?? "", r.routineTitle ?? "",
        ...(group ? [r.userName] : []), r.note ?? "",
      ];
    }),
  };
}

export function summaryTables(rep: TsReport): ExportTable[] {
  const m = (min: number): ExportCell[] => [min, hoursDecimal(min)];
  const minCols = [tr("دقیقه", "Minutes"), tr("ساعت", "Hours")];
  const out: ExportTable[] = [];
  out.push({ name: tr("خلاصه‌ی روزها", "By day"), columns: [tr("تاریخ", "Date"), ...minCols], rows: rep.days.map((d) => [d.day, ...m(d.minutes)]) });
  out.push({
    name: tr("خلاصه‌ی پروژه‌ها", "By project"), columns: [tr("پروژه", "Project"), ...minCols],
    rows: rep.byProject.map((b) => [b.key === NO_PROJECT_KEY ? tr("بدون پروژه", "No project") : b.name, ...m(b.minutes)]),
  });
  if (rep.scope === "group") {
    out.push({ name: tr("خلاصه‌ی اعضا", "By member"), columns: [tr("عضو", "Member"), ...minCols], rows: rep.byMember.map((x) => [x.name, ...m(x.minutes)]) });
  } else {
    out.push({ name: tr("خلاصه‌ی گروه‌ها", "By group"), columns: [tr("گروه", "Group"), ...minCols], rows: rep.byGroup.map((x) => [x.name, ...m(x.minutes)]) });
    if (rep.byRoutine.length) out.push({ name: tr("خلاصه‌ی روتین", "By routine"), columns: [tr("برنامه‌ی روتین", "Routine"), ...minCols], rows: rep.byRoutine.map((x) => [x.name, ...m(x.minutes)]) });
  }
  return out;
}

export function buildExportDoc(rep: TsReport, rows: TsRow[], tz: string, now: Date): ExportDoc {
  const title = rep.scope === "group"
    ? tr(`تایم‌شیت گروه ${rep.groupName ?? ""}`, `Group timesheet: ${rep.groupName ?? ""}`)
    : tr("تایم‌شیت من", "My timesheet");
  const summary = [
    `${rep.from} - ${rep.to}`,
    tr(`مجموع: ${hoursDecimal(rep.totalMinutes)} ساعت (${rep.entryCount} ثبت)`, `Total: ${hoursDecimal(rep.totalMinutes)} hours (${rep.entryCount} entries)`),
    tr(`میانگین روزانه: ${hoursDecimal(rep.avgPerDayMinutes)} ساعت`, `Daily average: ${hoursDecimal(rep.avgPerDayMinutes)} hours`),
  ];
  if (rep.scope === "me" && rep.goalMinutes) {
    summary.push(
      tr(`هدف روزانه: ${hoursDecimal(rep.goalMinutes)} ساعت`, `Daily goal: ${hoursDecimal(rep.goalMinutes)} hours`),
      tr(`روزهای رسیدن به هدف: ${rep.goalDaysMet}`, `Days goal met: ${rep.goalDaysMet}`),
    );
  }
  return { title, summary, tables: [...summaryTables(rep), entriesTable(rows, rep.scope, tz, now)] };
}

/** CSV فقط جدول ثبت‌ها */
export function entriesCsvParts(doc: ExportDoc): { columns: string[]; rows: Record<string, ExportCell>[] } {
  const t = doc.tables[doc.tables.length - 1];
  return { columns: t.columns, rows: t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]]))) };
}
