// اعتبارسنجی ورودی‌های API تایم‌شیت (خالص). هیچ مقدار نامعتبری بی‌صدا نادیده گرفته نمی‌شه؛ نتیجه یا داده‌ی تمیز یا پیام خطاست.
import { checkNumber, checkOptionalNumber, NUMBER_LIMITS } from "@/lib/numberLimits";
import { tr } from "@/lib/i18n";
import { isValidDay } from "./days";
import { parseRecurrence } from "./recurrence";
import { TS_COLORS, type TsColor, type TsEntryKind, type TsEntrySource, type TsPriority, type TsRecurrence, type TsStatus } from "./types";

export const TEXT_CAPS = { title: 200, notes: 4000, name: 60, goal: 300, note: 500, reason: 200, review: 1000, icon: 40, id: 64 } as const;
export const MAX_BREAKS = 30;

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = <T>(error: string): Parsed<T> => ({ ok: false, error });
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);

const badText = () => tr("متن نامعتبر یا خیلی بلنده", "Invalid or too long text");
const badId = () => tr("شناسه نامعتبر است", "Invalid id");
const badDay = () => tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)");

/** متن اختیاری: رشته‌ی خالی = null، بیشتر از سقف = خطا */
export function textField(v: unknown, cap: number, opts: { required?: boolean } = {}): Parsed<string | null> {
  if (v === null || v === undefined) return opts.required ? fail(badText()) : { ok: true, data: null };
  if (typeof v !== "string") return fail(badText());
  const t = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (t.length > cap) return fail(badText());
  if (!t) return opts.required ? fail(badText()) : { ok: true, data: null };
  return { ok: true, data: t };
}

export function idField(v: unknown): Parsed<string | null> {
  if (v === null || v === undefined || v === "") return { ok: true, data: null };
  if (typeof v !== "string" || v.length > TEXT_CAPS.id || !/^[A-Za-z0-9_-]+$/.test(v)) return fail(badId());
  return { ok: true, data: v };
}

export function dayField(v: unknown): Parsed<string | null> {
  if (v === null || v === undefined || v === "") return { ok: true, data: null };
  return isValidDay(v) ? { ok: true, data: v } : fail(badDay());
}

export function isoInstant(v: unknown): Date | null {
  if (typeof v !== "string" || v.length > 40) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function colorOf(v: unknown): TsColor | null {
  return typeof v === "string" && (TS_COLORS as readonly string[]).includes(v) ? (v as TsColor) : null;
}

// ---------------------------------------------------------------- تسک
export type TaskData = {
  title?: string; notes?: string | null; priority?: TsPriority; status?: TsStatus;
  day?: string | null; startMin?: number | null; endMin?: number | null; estimateMin?: number | null;
  deadline?: Date | null; categoryId?: string | null; projectId?: string | null; habitId?: string | null;
  recurrence?: TsRecurrence | null; big3?: boolean; sortOrder?: number; missedReason?: string | null; carriedFromDay?: string | null;
};
const STATUSES: TsStatus[] = ["TODO", "DOING", "DONE", "MISSED"];

export function parseTaskInput(body: unknown, mode: "create" | "patch"): Parsed<TaskData> {
  if (!isObj(body)) return fail(tr("درخواست نامعتبر است", "Invalid request"));
  const d: TaskData = {};
  if (has(body, "title") || mode === "create") {
    const t = textField(body.title, TEXT_CAPS.title, { required: true });
    if (!t.ok) return fail(tr("عنوان لازم است (حداکثر 200 حرف)", "A title is required (max 200 characters)"));
    d.title = t.data as string;
  }
  if (has(body, "notes")) { const t = textField(body.notes, TEXT_CAPS.notes); if (!t.ok) return t; d.notes = t.data; }
  if (has(body, "missedReason")) { const t = textField(body.missedReason, TEXT_CAPS.reason); if (!t.ok) return t; d.missedReason = t.data; }
  if (has(body, "priority")) {
    if (body.priority !== 0 && body.priority !== 1 && body.priority !== 2) return fail(tr("اولویت نامعتبر است", "Invalid priority"));
    d.priority = body.priority;
  }
  if (has(body, "status")) {
    if (typeof body.status !== "string" || !STATUSES.includes(body.status as TsStatus)) return fail(tr("وضعیت نامعتبر است", "Invalid status"));
    d.status = body.status as TsStatus;
  }
  for (const k of ["day", "carriedFromDay"] as const) {
    if (has(body, k)) { const t = dayField(body[k]); if (!t.ok) return t; d[k] = t.data; }
  }
  for (const k of ["categoryId", "projectId", "habitId"] as const) {
    if (has(body, k)) { const t = idField(body[k]); if (!t.ok) return t; d[k] = t.data; }
  }
  for (const k of ["startMin", "endMin"] as const) {
    if (has(body, k)) { const c = checkOptionalNumber(body[k], NUMBER_LIMITS.tsMinuteOfDay); if (!c.ok) return c; d[k] = c.value; }
  }
  if (d.startMin != null && d.endMin != null && d.endMin <= d.startMin) return fail(tr("پایان باید بعد از شروع باشه", "The end must be after the start"));
  if (d.startMin == null && d.endMin != null) return fail(tr("برای پایان، شروع هم لازمه", "An end time needs a start time"));
  if (has(body, "estimateMin")) { const c = checkOptionalNumber(body.estimateMin, NUMBER_LIMITS.tsEstimateMin); if (!c.ok) return c; d.estimateMin = c.value; }
  if (has(body, "deadline")) {
    if (body.deadline === null || body.deadline === "") d.deadline = null;
    else { const t = isoInstant(body.deadline); if (!t) return fail(tr("مهلت نامعتبر است", "Invalid deadline")); d.deadline = t; }
  }
  if (has(body, "recurrence")) {
    if (body.recurrence === null) d.recurrence = null;
    else { const r = parseRecurrence(body.recurrence); if (!r) return fail(tr("قانون تکرار نامعتبر است", "Invalid repeat rule")); d.recurrence = r; }
  }
  if (has(body, "big3")) { if (typeof body.big3 !== "boolean") return fail(tr("درخواست نامعتبر است", "Invalid request")); d.big3 = body.big3; }
  if (has(body, "sortOrder")) {
    if (typeof body.sortOrder !== "number" || !Number.isInteger(body.sortOrder) || Math.abs(body.sortOrder) > 1_000_000) return fail(tr("ترتیب نامعتبر است", "Invalid order"));
    d.sortOrder = body.sortOrder;
  }
  return { ok: true, data: d };
}

// ---------------------------------------------------------------- دسته/پروژه/عادت
export function parseNamed(body: unknown, mode: "create" | "patch", withIcon: boolean): Parsed<{ name?: string; color?: TsColor; icon?: string | null; archived?: boolean; sortOrder?: number }> {
  if (!isObj(body)) return fail(tr("درخواست نامعتبر است", "Invalid request"));
  const d: { name?: string; color?: TsColor; icon?: string | null; archived?: boolean; sortOrder?: number } = {};
  if (has(body, "name") || mode === "create") {
    const t = textField(body.name, TEXT_CAPS.name, { required: true });
    if (!t.ok) return fail(tr("اسم لازم است (حداکثر 60 حرف)", "A name is required (max 60 characters)"));
    d.name = t.data as string;
  }
  if (has(body, "color") || mode === "create") {
    const c = colorOf(body.color);
    if (!c) return fail(tr("رنگ نامعتبر است", "Invalid color"));
    d.color = c;
  }
  if (withIcon && has(body, "icon")) { const t = textField(body.icon, TEXT_CAPS.icon); if (!t.ok) return t; d.icon = t.data; }
  if (has(body, "archived")) { if (typeof body.archived !== "boolean") return fail(tr("درخواست نامعتبر است", "Invalid request")); d.archived = body.archived; }
  if (has(body, "sortOrder")) {
    if (typeof body.sortOrder !== "number" || !Number.isInteger(body.sortOrder) || Math.abs(body.sortOrder) > 1_000_000) return fail(tr("ترتیب نامعتبر است", "Invalid order"));
    d.sortOrder = body.sortOrder;
  }
  return { ok: true, data: d };
}

export type HabitData = { name?: string; goal?: string | null; icon?: string | null; color?: TsColor; targetPerWeek?: number; days?: number[]; categoryId?: string | null; archived?: boolean; sortOrder?: number };
export function parseHabitInput(body: unknown, mode: "create" | "patch"): Parsed<HabitData> {
  const base = parseNamed(body, mode, true);
  if (!base.ok) return base;
  const b = body as Record<string, unknown>;
  const d: HabitData = { ...base.data };
  if (has(b, "goal")) { const t = textField(b.goal, TEXT_CAPS.goal); if (!t.ok) return t; d.goal = t.data; }
  if (has(b, "targetPerWeek")) { const c = checkNumber(b.targetPerWeek, NUMBER_LIMITS.tsTargetPerWeek); if (!c.ok) return c; d.targetPerWeek = c.value; }
  if (has(b, "days")) {
    if (!Array.isArray(b.days) || b.days.length > 7 || b.days.some((x) => !Number.isInteger(x) || x < 0 || x > 6)) return fail(tr("روزهای عادت نامعتبره", "Invalid habit days"));
    d.days = Array.from(new Set(b.days as number[])).sort((x, y) => x - y);
  }
  if (has(b, "categoryId")) { const t = idField(b.categoryId); if (!t.ok) return t; d.categoryId = t.data; }
  return { ok: true, data: d };
}

// ---------------------------------------------------------------- سابقه‌ی زمان
export type EntryData = {
  kind?: TsEntryKind; source?: TsEntrySource; startedAt?: Date; endedAt?: Date | null;
  categoryId?: string | null; projectId?: string | null; taskId?: string | null; note?: string | null;
  plannedMin?: number | null; completed?: boolean; productive?: boolean;
};
const KINDS: TsEntryKind[] = ["WORK", "FOCUS", "BREAK"];
const SOURCES: TsEntrySource[] = ["TIMER", "MANUAL", "POMODORO"];
export const MAX_ENTRY_MS = 24 * 3_600_000;

export function parseEntryInput(body: unknown, mode: "start" | "manual" | "patch", now: Date): Parsed<EntryData> {
  if (!isObj(body)) return fail(tr("درخواست نامعتبر است", "Invalid request"));
  const d: EntryData = {};
  if (has(body, "kind") || mode !== "patch") {
    if (typeof body.kind !== "string" || !KINDS.includes(body.kind as TsEntryKind)) return fail(tr("نوع نامعتبر است", "Invalid type"));
    d.kind = body.kind as TsEntryKind;
  }
  if (has(body, "source")) {
    if (typeof body.source !== "string" || !SOURCES.includes(body.source as TsEntrySource)) return fail(tr("منبع نامعتبر است", "Invalid source"));
    d.source = body.source as TsEntrySource;
  }
  for (const k of ["categoryId", "projectId", "taskId"] as const) {
    if (has(body, k)) { const t = idField(body[k]); if (!t.ok) return t; d[k] = t.data; }
  }
  if (has(body, "note")) { const t = textField(body.note, TEXT_CAPS.note); if (!t.ok) return t; d.note = t.data; }
  if (has(body, "plannedMin")) { const c = checkOptionalNumber(body.plannedMin, NUMBER_LIMITS.tsPlannedMin); if (!c.ok) return c; d.plannedMin = c.value; }
  for (const k of ["completed", "productive"] as const) {
    if (has(body, k)) { if (typeof body[k] !== "boolean") return fail(tr("درخواست نامعتبر است", "Invalid request")); d[k] = body[k] as boolean; }
  }
  if (mode === "manual" || mode === "patch") {
    if (has(body, "startedAt") || mode === "manual") {
      const s = isoInstant(body.startedAt);
      if (!s) return fail(tr("زمان شروع نامعتبر است", "Invalid start time"));
      d.startedAt = s;
    }
    if (has(body, "endedAt") || mode === "manual") {
      if (body.endedAt === null && mode === "patch") d.endedAt = null;
      else {
        const e = isoInstant(body.endedAt);
        if (!e) return fail(tr("زمان پایان نامعتبر است", "Invalid end time"));
        d.endedAt = e;
      }
    }
    const s = d.startedAt, e = d.endedAt;
    if (s && e) {
      if (e.getTime() <= s.getTime()) return fail(tr("پایان باید بعد از شروع باشه", "The end must be after the start"));
      if (e.getTime() - s.getTime() > MAX_ENTRY_MS) return fail(tr("هر سابقه حداکثر 24 ساعته", "An entry can be 24 hours at most"));
    }
    if (s && s.getTime() > now.getTime() + 5 * 60_000) return fail(tr("زمان شروع در آینده است", "The start is in the future"));
    if (e && e.getTime() > now.getTime() + 5 * 60_000) return fail(tr("زمان پایان در آینده است", "The end is in the future"));
  }
  return { ok: true, data: d };
}

// ---------------------------------------------------------------- مرور روز
export type ReviewData = { mood: number | null; energy: number | null; focus: number | null; rating: number | null; positives: string | null; negatives: string | null; note: string | null };
export function parseReviewInput(body: unknown): Parsed<ReviewData> {
  if (!isObj(body)) return fail(tr("درخواست نامعتبر است", "Invalid request"));
  const out: ReviewData = { mood: null, energy: null, focus: null, rating: null, positives: null, negatives: null, note: null };
  for (const k of ["mood", "energy", "focus", "rating"] as const) {
    const c = checkOptionalNumber(body[k], NUMBER_LIMITS.tsScale);
    if (!c.ok) return c;
    out[k] = c.value;
  }
  for (const k of ["positives", "negatives", "note"] as const) {
    const t = textField(body[k], TEXT_CAPS.review);
    if (!t.ok) return t;
    out[k] = t.data;
  }
  return { ok: true, data: out };
}

// ---------------------------------------------------------------- ساعت کاری دستی
export type WorkManualData = { clockIn: Date | null; clockOut: Date | null; note: string | null; breaks: { startedAt: Date; endedAt: Date | null }[] };
export function parseWorkManual(body: unknown): Parsed<WorkManualData> {
  if (!isObj(body)) return fail(tr("درخواست نامعتبر است", "Invalid request"));
  const parseTime = (v: unknown): Date | null | undefined => (v === null || v === undefined || v === "" ? null : isoInstant(v) ?? undefined);
  const ci = parseTime(body.clockIn), co = parseTime(body.clockOut);
  if (ci === undefined || co === undefined) return fail(tr("ساعت نامعتبر است", "Invalid time"));
  const note = textField(body.note, TEXT_CAPS.note);
  if (!note.ok) return note;
  const raw = body.breaks === undefined ? [] : body.breaks;
  if (!Array.isArray(raw) || raw.length > MAX_BREAKS) return fail(tr("استراحت‌ها نامعتبره", "Invalid breaks"));
  const breaks: { startedAt: Date; endedAt: Date | null }[] = [];
  for (const b of raw) {
    if (!isObj(b)) return fail(tr("استراحت‌ها نامعتبره", "Invalid breaks"));
    const s = isoInstant(b.startedAt);
    const e = parseTime(b.endedAt);
    if (!s || e === undefined) return fail(tr("استراحت‌ها نامعتبره", "Invalid breaks"));
    breaks.push({ startedAt: s, endedAt: e });
  }
  return { ok: true, data: { clockIn: ci, clockOut: co, note: note.data, breaks } };
}
