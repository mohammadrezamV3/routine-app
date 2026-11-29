// خروجی تایم‌شیت (CSV/JSON). ستون‌ها انگلیسی و ثابت‌ان (قرارداد فایل)؛ BOM و خنثی‌سازی فرمول از lib/export/csv.
import { prisma } from "@/lib/prisma";
import type { Cell } from "@/lib/export/csv";
import type { Table } from "@/lib/export/rows";
import { entryMinutes } from "./work";

export type TsExportKind = "work" | "time" | "tasks" | "habits";
export const TS_EXPORT_KINDS: TsExportKind[] = ["work", "time", "tasks", "habits"];
export const TS_EXPORT_CAP = 50_000;
const min = (a: Date | null, b: Date | null) => (a && b ? Math.max(0, Math.round((b.getTime() - a.getTime()) / 60_000)) : null);

type Range = { from: string | null; to: string | null };
const dayWhere = (r: Range) => (r.from || r.to ? { day: { ...(r.from ? { gte: r.from } : {}), ...(r.to ? { lte: r.to } : {}) } } : {});

export async function buildTsTable(kind: TsExportKind, userId: string, r: Range, now = new Date()): Promise<Table> {
  const take = TS_EXPORT_CAP;
  if (kind === "tasks") {
    const [rows, cats, projs] = await Promise.all([
      prisma.task.findMany({ where: { userId, isTemplate: false, ...dayWhere(r) }, orderBy: [{ day: "asc" }, { sortOrder: "asc" }], take }),
      prisma.tsCategory.findMany({ where: { userId }, select: { id: true, name: true } }),
      prisma.tsProject.findMany({ where: { userId }, select: { id: true, name: true } }),
    ]);
    const cn = new Map(cats.map((c) => [c.id, c.name]));
    const pn = new Map(projs.map((p) => [p.id, p.name]));
    const ids = rows.map((t) => t.id);
    const ents = ids.length ? await prisma.tsTimeEntry.findMany({ where: { userId, taskId: { in: ids }, kind: { in: ["WORK", "FOCUS"] } }, select: { taskId: true, startedAt: true, endedAt: true } }) : [];
    const tracked = new Map<string, number>();
    for (const e of ents) if (e.taskId) tracked.set(e.taskId, (tracked.get(e.taskId) ?? 0) + entryMinutes(e, now));
    const columns = ["day", "title", "status", "priority", "start_min", "end_min", "estimate_min", "tracked_min", "category", "project", "big3", "deadline", "completed_at", "carried_from", "missed_reason", "notes"];
    return {
      columns,
      rows: rows.map((t): Record<string, Cell> => ({
        day: t.day, title: t.title, status: t.status, priority: t.priority, start_min: t.startMin, end_min: t.endMin, estimate_min: t.estimateMin,
        tracked_min: tracked.get(t.id) ?? 0, category: t.categoryId ? cn.get(t.categoryId) ?? "" : "", project: t.projectId ? pn.get(t.projectId) ?? "" : "",
        big3: t.big3, deadline: t.dueDate?.toISOString() ?? "", completed_at: t.completedAt?.toISOString() ?? "", carried_from: t.carriedFromDay, missed_reason: t.missedReason, notes: t.notes,
      })),
    };
  }
  if (kind === "time") {
    const [rows, cats, projs] = await Promise.all([
      prisma.tsTimeEntry.findMany({ where: { userId, ...dayWhere(r) }, orderBy: { startedAt: "asc" }, take, include: { task: { select: { title: true } } } }),
      prisma.tsCategory.findMany({ where: { userId }, select: { id: true, name: true } }),
      prisma.tsProject.findMany({ where: { userId }, select: { id: true, name: true } }),
    ]);
    const cn = new Map(cats.map((c) => [c.id, c.name]));
    const pn = new Map(projs.map((p) => [p.id, p.name]));
    return {
      columns: ["day", "kind", "source", "started_at", "ended_at", "minutes", "category", "project", "task", "note", "productive", "completed"],
      rows: rows.map((e): Record<string, Cell> => ({
        day: e.day, kind: e.kind, source: e.source, started_at: e.startedAt.toISOString(), ended_at: e.endedAt?.toISOString() ?? "", minutes: entryMinutes(e, now),
        category: e.categoryId ? cn.get(e.categoryId) ?? "" : "", project: e.projectId ? pn.get(e.projectId) ?? "" : "", task: e.task?.title ?? "", note: e.note, productive: e.productive, completed: e.completed,
      })),
    };
  }
  if (kind === "work") {
    const rows = await prisma.tsWorkDay.findMany({ where: { userId, ...dayWhere(r) }, orderBy: { day: "asc" }, take, include: { breaks: true } });
    const set = await prisma.userSetting.findUnique({ where: { userId_key: { userId, key: "timesheet" } }, select: { value: true } });
    const std = (set?.value as { standardDayMin?: number } | null)?.standardDayMin ?? 480;
    const { computeWork } = await import("./work");
    return {
      columns: ["day", "clock_in", "clock_out", "break_min", "gross_min", "net_min", "overtime_min", "manual", "note"],
      rows: rows.map((w): Record<string, Cell> => {
        const t = computeWork(w, std, now);
        return { day: w.day, clock_in: w.clockIn?.toISOString() ?? "", clock_out: w.clockOut?.toISOString() ?? "", break_min: t.breakMin, gross_min: t.grossMin, net_min: t.netMin, overtime_min: t.overtimeMin, manual: w.manual, note: w.note };
      }),
    };
  }
  const logs = await prisma.tsHabitLog.findMany({ where: { userId, ...dayWhere(r) }, orderBy: [{ day: "asc" }], take, include: { habit: { select: { name: true, archived: true } } } });
  return {
    columns: ["day", "habit", "done", "habit_archived"],
    rows: logs.map((l): Record<string, Cell> => ({ day: l.day, habit: l.habit.name, done: l.done, habit_archived: l.habit.archived })),
  };
}

/** جدول واحد برای خروجی مرکزی (/api/export?module=timesheet): هر رکورد یک سطر با ستون record */
export async function timesheetCombinedTable(userId: string, r: Range): Promise<Table> {
  const [t, e, w, h] = await Promise.all([buildTsTable("tasks", userId, r), buildTsTable("time", userId, r), buildTsTable("work", userId, r), buildTsTable("habits", userId, r)]);
  const rows: Record<string, Cell>[] = [
    ...t.rows.map((x) => ({ record: "task", day: x.day, title: x.title, status: x.status, start: x.start_min, end: x.end_min, minutes: x.tracked_min, category: x.category, project: x.project, note: x.notes } as Record<string, Cell>)),
    ...e.rows.map((x) => ({ record: "time", day: x.day, title: x.task, status: x.kind, start: x.started_at, end: x.ended_at, minutes: x.minutes, category: x.category, project: x.project, note: x.note } as Record<string, Cell>)),
    ...w.rows.map((x) => ({ record: "work", day: x.day, title: "", status: x.manual ? "manual" : "clock", start: x.clock_in, end: x.clock_out, minutes: x.net_min, category: "", project: "", note: x.note } as Record<string, Cell>)),
    ...h.rows.map((x) => ({ record: "habit", day: x.day, title: x.habit, status: x.done ? "done" : "missed", start: "", end: "", minutes: null, category: "", project: "", note: "" } as Record<string, Cell>)),
  ];
  return { columns: ["record", "day", "title", "status", "start", "end", "minutes", "category", "project", "note"], rows };
}
