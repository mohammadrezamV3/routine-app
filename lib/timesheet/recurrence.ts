// تکرار تسک‌ها: آیا قالب در یک روز رخ می‌ده، و ساخت یک‌باره‌ی نمونه‌ها (خالص؛ نوشتن دیتابیس در server.ts).
// قالب در ستون Task.recurrence ذخیره می‌شه؛ کلید اضافه‌ی `skip` (روزهای حذف‌شده‌ی تکی) فقط سمت ذخیره‌سازی وجود داره
// و هیچ‌وقت به کلاینت نمی‌ره (stripRecurrence).
import { checkNumber } from "@/lib/numberLimits";
import { diffDays, jalaliOfDay, weekdayIndex, addDaysIso } from "./days";
import type { TsRecurrence } from "./types";

export type StoredRecurrence = TsRecurrence & { skip?: string[] };
export const MAX_SKIP_DAYS = 400;
export const MAX_EVERY = 365;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** ورودی نامعتبر = null. فقط شکل مجاز قرارداد پذیرفته می‌شه. */
export function parseRecurrence(raw: unknown): TsRecurrence | null {
  if (!isObj(raw)) return null;
  if (raw.kind === "daily") {
    const e = typeof raw.every === "number" ? raw.every : NaN;
    return Number.isInteger(e) && e >= 1 && e <= MAX_EVERY ? { kind: "daily", every: e } : null;
  }
  if (raw.kind === "weekly") {
    if (!Array.isArray(raw.days)) return null;
    const days = Array.from(new Set(raw.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))).sort((a, b) => a - b);
    return days.length ? { kind: "weekly", days } : null;
  }
  if (raw.kind === "monthly") {
    const c = checkNumber(raw.dayOfMonth, { min: 1, max: 31, decimals: 0, fa: "روز ماه", en: "Day of month" });
    return c.ok ? { kind: "monthly", dayOfMonth: c.value } : null;
  }
  return null;
}

/** مقدار ذخیره‌شده → قانون خالص + روزهای حذف‌شده */
export function readStoredRecurrence(raw: unknown): { rule: TsRecurrence; skip: string[] } | null {
  const rule = parseRecurrence(raw);
  if (!rule) return null;
  const skipRaw = isObj(raw) && Array.isArray(raw.skip) ? raw.skip : [];
  return { rule, skip: skipRaw.filter((s): s is string => typeof s === "string").slice(0, MAX_SKIP_DAYS) };
}

export function stripRecurrence(raw: unknown): TsRecurrence | null {
  return readStoredRecurrence(raw)?.rule ?? null;
}

export function withSkip(raw: unknown, day: string): StoredRecurrence | null {
  const r = readStoredRecurrence(raw);
  if (!r) return null;
  const skip = Array.from(new Set([...r.skip, day])).sort().slice(-MAX_SKIP_DAYS);
  return { ...r.rule, skip };
}

/** آخرین روز ماه جلالی؟ */
function isLastDayOfJalaliMonth(day: string): boolean {
  return jalaliOfDay(addDaysIso(day, 1))[1] !== jalaliOfDay(day)[1];
}

/**
 * آیا قالبی که از `start` شروع شده در `day` رخ می‌ده؟
 * - روزانه: هر N روز از شروع؛ هفتگی: روزهای هفته (0=شنبه)؛
 * - ماهانه: روز ماه جلالی؛ اگه ماه کوتاه‌تر باشه (31 در ماه 30 روزه) آخر همون ماه.
 * قبل از شروع هیچ‌وقت رخ نمی‌ده.
 */
export function occursOn(rule: TsRecurrence, start: string, day: string): boolean {
  const off = diffDays(start, day);
  if (off < 0) return false;
  switch (rule.kind) {
    case "daily": return off % Math.max(1, rule.every) === 0;
    case "weekly": return rule.days.includes(weekdayIndex(day));
    case "monthly": {
      const d = jalaliOfDay(day)[2];
      return d === rule.dayOfMonth || (rule.dayOfMonth > d && isLastDayOfJalaliMonth(day));
    }
  }
}

export type TemplateLike = {
  id: string;
  day: string | null; // روز شروع
  recurrence: unknown;
};

/** قالب‌هایی که باید در این روز نمونه داشته باشن و هنوز ندارن (idempotent با existingParentIds) */
export function templatesToMaterialize(templates: TemplateLike[], day: string, existingParentIds: Set<string>): string[] {
  const out: string[] = [];
  for (const t of templates) {
    if (!t.day || existingParentIds.has(t.id)) continue;
    const r = readStoredRecurrence(t.recurrence);
    if (!r) continue;
    if (r.skip.includes(day)) continue;
    if (occursOn(r.rule, t.day, day)) out.push(t.id);
  }
  return out;
}

export type InstanceSource = {
  userId: string; id: string; title: string; notes: string | null; priority: number;
  startMin: number | null; endMin: number | null; estimateMin: number | null;
  categoryId: string | null; projectId: string | null; habitId: string | null; sortOrder: number;
};

/** داده‌ی ساخت نمونه‌ی یک روز از قالب */
export function instanceData(t: InstanceSource, day: string) {
  return {
    userId: t.userId, title: t.title, notes: t.notes, priority: t.priority,
    startMin: t.startMin, endMin: t.endMin, estimateMin: t.estimateMin,
    categoryId: t.categoryId, projectId: t.projectId, habitId: t.habitId, sortOrder: t.sortOrder,
    day, status: "TODO" as const, isTemplate: false, parentId: t.id, big3: false,
  };
}

/** سقف روزهایی که یک درخواست می‌تونه یکجا نمونه بسازه (محافظ در برابر بازه‌ی بزرگ) */
export const MAX_MATERIALIZE_DAYS = 62;
