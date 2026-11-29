// لایه‌ی سروری تایم‌شیت: گیت‌ها، serializerها و بارگذاری داده. منطق خالص در فایل‌های هم‌پوشه است.
import { NextResponse } from "next/server";
import { ModuleKey, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked, requireFeature } from "@/lib/featureFlagsServer";
import { tr } from "@/lib/i18n";
import { readJsonBody } from "@/lib/validate";
import {
  addDaysIso, dayOfInstant, daysBetween, diffDays, instantWindow, isValidDay, safeTimezone, todayInTz,
} from "./days";
import { normalizeSettings, TS_SETTINGS_KEY } from "./settings";
import { stripRecurrence } from "./recurrence";
import { entryMinutes, projectMinutes, toTsWorkDay, computeWork } from "./work";
import { colorOf } from "./input";
import type { TsCategory, TsHabit, TsPriority, TsProject, TsSettings, TsStatus, TsTask, TsTimeEntry, TsWorkDay } from "./types";

export type TsCtx = { userId: string; isSuperAdmin: boolean; tz: string; now: Date; today: string };

export const err = (status: number, fa: string, en: string, extra?: Record<string, unknown>) =>
  NextResponse.json({ error: tr(fa, en), ...extra }, { status });
export const badRequest = (message: string) => NextResponse.json({ error: message }, { status: 400 });
export const notFound = () => err(404, "پیدا نشد", "Not found");

export async function userTimezone(userId: string): Promise<string> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  return safeTimezone(u?.timezone);
}

function build(g: { userId: string; isSuperAdmin: boolean }, tz: string): TsCtx {
  const now = new Date();
  return { userId: g.userId, isSuperAdmin: g.isSuperAdmin, tz, now, today: todayInTz(tz, now) };
}

/** گیت خواندن: وارد بودن + فلگ timesheet (خواندن تاریخچه آزاده، گیت ماژول نداره) */
export async function readCtx(): Promise<{ ok: true; ctx: TsCtx } | { ok: false; response: NextResponse }> {
  const g = await requireFeature("timesheet");
  if (!g.ok) return g;
  return { ok: true, ctx: build(g, await userTimezone(g.userId)) };
}

/** گیت نوشتن: ماژول TASKS (پایه + دوره‌ی آزمایشی) + فلگ timesheet */
export async function writeCtx(): Promise<{ ok: true; ctx: TsCtx } | { ok: false; response: NextResponse }> {
  const g = await requireModule(ModuleKey.TASKS);
  if (!g.ok) return g;
  const off = await featureBlocked("timesheet", g.userId);
  if (off) return { ok: false, response: off };
  return { ok: true, ctx: build(g, await userTimezone(g.userId)) };
}

/** گیت هوش مصنوعی: AI_INSIGHT + فلگ timesheet */
export async function aiCtx(): Promise<{ ok: true; ctx: TsCtx } | { ok: false; response: NextResponse }> {
  const g = await requireModule(ModuleKey.AI_INSIGHT);
  if (!g.ok) return g;
  const off = await featureBlocked("timesheet", g.userId);
  if (off) return { ok: false, response: off };
  return { ok: true, ctx: build(g, await userTimezone(g.userId)) };
}

export async function jsonBody<T = Record<string, unknown>>(req: Request, maxBytes = 32 * 1024): Promise<{ ok: true; body: T } | { ok: false; response: NextResponse }> {
  const p = await readJsonBody<T>(req, maxBytes);
  return p.ok ? p : { ok: false, response: NextResponse.json({ error: p.error }, { status: p.status }) };
}

export function dayParam(v: string | null | undefined, fallback?: string): string | null {
  if (v == null || v === "") return fallback ?? null;
  return isValidDay(v) ? v : null;
}

export const MAX_RANGE = 400;
/** from/to اجباری، معتبر، ترتیب درست و سقف طول */
export function rangeParams(sp: URLSearchParams, maxDays = MAX_RANGE): { from: string; to: string } | { error: NextResponse } {
  const from = sp.get("from"), to = sp.get("to");
  if (!isValidDay(from) || !isValidDay(to)) return { error: badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)")) };
  if (from > to) return { error: badRequest(tr("شروع بازه بعد از پایان آن است", "The range starts after it ends")) };
  if (diffDays(from, to) + 1 > maxDays) return { error: badRequest(tr(`بازه حداکثر ${maxDays} روزه`, `The range is limited to ${maxDays} days`)) };
  return { from, to };
}

// ---------------------------------------------------------------- تنظیمات
export async function loadSettings(userId: string): Promise<TsSettings> {
  const row = await prisma.userSetting.findUnique({ where: { userId_key: { userId, key: TS_SETTINGS_KEY } }, select: { value: true } });
  return normalizeSettings(row?.value);
}

// ---------------------------------------------------------------- serializerها
export const TASK_SELECT = {
  id: true, title: true, notes: true, priority: true, status: true, day: true, startMin: true, endMin: true, estimateMin: true,
  dueDate: true, categoryId: true, projectId: true, habitId: true, isTemplate: true, recurrence: true, parentId: true, big3: true,
  sortOrder: true, missedReason: true, carriedFromDay: true, completedAt: true,
} satisfies Prisma.TaskSelect;
export type TaskRow = Prisma.TaskGetPayload<{ select: typeof TASK_SELECT }>;

const pri = (n: number): TsPriority => (n === 0 || n === 2 ? n : 1);

export function taskToTs(r: TaskRow, trackedMin = 0): TsTask {
  return {
    id: r.id, title: r.title, notes: r.notes, priority: pri(r.priority), status: r.status as TsStatus,
    day: r.day, startMin: r.startMin, endMin: r.endMin, estimateMin: r.estimateMin,
    deadline: r.dueDate ? r.dueDate.toISOString() : null,
    categoryId: r.categoryId, projectId: r.projectId, habitId: r.habitId,
    isTemplate: r.isTemplate, recurrence: stripRecurrence(r.recurrence), parentId: r.parentId,
    big3: r.big3, sortOrder: r.sortOrder, missedReason: r.missedReason, carriedFromDay: r.carriedFromDay,
    completedAt: r.completedAt ? r.completedAt.toISOString() : null, trackedMin,
  };
}

/** مجموع دقیقه‌های ثبت‌شده‌ی (کار + تمرکز) وصل به هر تسک */
export async function trackedByTask(userId: string, taskIds: string[], now: Date): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!taskIds.length) return out;
  const rows = await prisma.tsTimeEntry.findMany({
    where: { userId, taskId: { in: taskIds }, kind: { in: ["WORK", "FOCUS"] } },
    select: { taskId: true, startedAt: true, endedAt: true },
  });
  for (const r of rows) if (r.taskId) out.set(r.taskId, (out.get(r.taskId) ?? 0) + entryMinutes(r, now));
  return out;
}

export async function tasksToTs(userId: string, rows: TaskRow[], now: Date): Promise<TsTask[]> {
  const tracked = await trackedByTask(userId, rows.map((r) => r.id), now);
  return rows.map((r) => taskToTs(r, tracked.get(r.id) ?? 0));
}

export function categoryToTs(r: { id: string; name: string; color: string; icon: string | null; archived: boolean; sortOrder: number }): TsCategory {
  return { id: r.id, name: r.name, color: colorOf(r.color) ?? "slate", icon: r.icon, archived: r.archived, sortOrder: r.sortOrder };
}
export function projectToTs(r: { id: string; name: string; color: string; archived: boolean }): TsProject {
  return { id: r.id, name: r.name, color: colorOf(r.color) ?? "slate", archived: r.archived };
}
export function habitToTs(r: { id: string; name: string; goal: string | null; icon: string | null; color: string; targetPerWeek: number; days: number[]; categoryId: string | null; archived: boolean; sortOrder: number; createdAt: Date }): TsHabit {
  return { id: r.id, name: r.name, goal: r.goal, icon: r.icon, color: colorOf(r.color) ?? "slate", targetPerWeek: r.targetPerWeek, days: r.days, categoryId: r.categoryId, archived: r.archived, sortOrder: r.sortOrder, createdAt: r.createdAt.toISOString() };
}
export function entryToTs(r: { id: string; kind: string; source: string; startedAt: Date; endedAt: Date | null; day: string; categoryId: string | null; projectId: string | null; taskId: string | null; note: string | null; plannedMin: number | null; completed: boolean; productive: boolean }): TsTimeEntry {
  return {
    id: r.id, kind: r.kind as TsTimeEntry["kind"], source: r.source as TsTimeEntry["source"],
    startedAt: r.startedAt.toISOString(), endedAt: r.endedAt ? r.endedAt.toISOString() : null, day: r.day,
    categoryId: r.categoryId, projectId: r.projectId, taskId: r.taskId, note: r.note, plannedMin: r.plannedMin, completed: r.completed, productive: r.productive,
  };
}
export const ENTRY_SELECT = { id: true, kind: true, source: true, startedAt: true, endedAt: true, day: true, categoryId: true, projectId: true, taskId: true, note: true, plannedMin: true, completed: true, productive: true } satisfies Prisma.TsTimeEntrySelect;

export const WORK_INCLUDE = { breaks: { select: { id: true, startedAt: true, endedAt: true }, orderBy: { startedAt: "asc" as const } } };

/** روز(های) کاری با زمان پروژه‌ها (از سوابق WORK همون روز) */
export async function workDaysToTs(userId: string, rows: Prisma.TsWorkDayGetPayload<{ include: typeof WORK_INCLUDE }>[], standardDayMin: number, now: Date): Promise<TsWorkDay[]> {
  if (!rows.length) return [];
  const days = rows.map((r) => r.day);
  const entries = await prisma.tsTimeEntry.findMany({
    where: { userId, day: { in: days }, kind: "WORK", projectId: { not: null } },
    select: { day: true, kind: true, projectId: true, startedAt: true, endedAt: true },
  });
  const byDay = new Map<string, typeof entries>();
  for (const e of entries) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
  return rows.map((r) => toTsWorkDay(r, standardDayMin, projectMinutes(byDay.get(r.day) ?? [], now), now));
}

/** قفل سبک سطح کاربر داخل تراکنش (مثلا یک تایمر فعال)؛ با lock پارامتری، بدون SQL دستی */
export async function lockUser(tx: Prisma.TransactionClient, userId: string, scope: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId + ":" + scope}))`;
}

/** مالکیت شناسه‌ها: هر شناسه‌ی غیرتهی باید مال همین کاربر باشه */
export async function ownsRefs(userId: string, refs: { categoryId?: string | null; projectId?: string | null; habitId?: string | null; taskId?: string | null }): Promise<boolean> {
  const checks: Promise<number>[] = [];
  if (refs.categoryId) checks.push(prisma.tsCategory.count({ where: { id: refs.categoryId, userId } }));
  if (refs.projectId) checks.push(prisma.tsProject.count({ where: { id: refs.projectId, userId } }));
  if (refs.habitId) checks.push(prisma.tsHabit.count({ where: { id: refs.habitId, userId } }));
  if (refs.taskId) checks.push(prisma.task.count({ where: { id: refs.taskId, userId } }));
  return (await Promise.all(checks)).every((n) => n === 1);
}
export const badRefs = () => err(400, "یکی از موردهای انتخاب‌شده پیدا نشد", "One of the selected items was not found");

export { addDaysIso, dayOfInstant, daysBetween, instantWindow, entryMinutes, computeWork };

/** پارامتر مسیر: فقط شناسه‌ی معقول (cuid)؛ هرچیز دیگه 404 */
export function idParamOk(id: string): boolean {
  return typeof id === "string" && id.length > 0 && id.length <= 64 && /^[A-Za-z0-9_-]+$/.test(id);
}

/** آمار عادت‌ها از لاگ‌های 400 روز اخیر */
export async function habitStatsFor(ctx: TsCtx, habits: { id: string; days: number[]; createdAt: Date }[]) {
  const { computeHabitStats } = await import("./habits");
  if (!habits.length) return [];
  const logs = await prisma.tsHabitLog.findMany({
    where: { userId: ctx.userId, done: true, habitId: { in: habits.map((h) => h.id) }, day: { gte: addDaysIso(ctx.today, -400) } },
    select: { habitId: true, day: true },
  });
  const by = new Map<string, Set<string>>();
  for (const l of logs) { const s = by.get(l.habitId) ?? new Set<string>(); s.add(l.day); by.set(l.habitId, s); }
  return habits.map((h) => computeHabitStats({ id: h.id, days: h.days, createdDay: dayOfInstant(ctx.tz, h.createdAt) }, by.get(h.id) ?? new Set(), ctx.today));
}
