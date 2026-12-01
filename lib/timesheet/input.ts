// اعتبارسنجی بدنه‌ی درخواست‌های تایم‌شیت (خالص). خطاها با tr و پیام قابل نمایش به کاربر.
import { tr } from "@/lib/i18n";
import { parseBio, parseIcon } from "./groupMeta";
import {
  TS_COLORS, TS_ENTRY_MAX_MIN, TS_NAME_MAX, TS_NOTE_MAX, TS_TITLE_MAX,
  type TsColor, type TsEntryCreateBody, type TsEntryPatchBody, type TsGroupBody, type TsProjectBody, type TsTimerStartBody,
} from "./types";

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

const FUTURE_SLACK_MS = 5 * 60_000;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function isColor(v: unknown): v is TsColor {
  return typeof v === "string" && (TS_COLORS as readonly string[]).includes(v);
}

/** متن تک‌خطی: trim، حذف کاراکترهای کنترلی */
function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max * 4).trim();
}

export function parseIsoDate(v: unknown): Date | null {
  if (typeof v !== "string" || v.length < 10 || v.length > 40) return null;
  if (!/^\d{4}-\d{2}-\d{2}T/.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function optId(v: unknown): string | null | undefined | "bad" {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  return typeof v === "string" && ID_RE.test(v) ? v : "bad";
}

function optText(v: unknown, max: number): string | null | undefined | "bad" {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== "string") return "bad";
  const t = v.replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (t.length > max) return "bad";
  return t === "" ? null : t;
}

type Common = {
  title?: string; groupId?: string | null; projectId?: string | null; routineKey?: string | null; routineTitle?: string | null; note?: string | null;
};

function parseCommon(b: Record<string, unknown>, requireTitle: boolean): Parsed<Common> {
  const out: Common = {};
  if (b.title !== undefined || requireTitle) {
    const t = cleanText(b.title, TS_TITLE_MAX);
    if (t === null) return fail(tr("عنوان لازم است", "A title is required"));
    if (t.length === 0) return fail(tr("عنوان لازم است", "A title is required"));
    if (t.length > TS_TITLE_MAX) return fail(tr(`عنوان حداکثر ${TS_TITLE_MAX} نویسه`, `Title is limited to ${TS_TITLE_MAX} characters`));
    out.title = t;
  }
  for (const k of ["groupId", "projectId", "routineKey"] as const) {
    const v = optId(b[k]);
    if (v === "bad") return fail(tr("شناسه‌ی نامعتبر", "Invalid id"));
    if (v !== undefined) out[k] = v;
  }
  const rt = optText(b.routineTitle, TS_TITLE_MAX);
  if (rt === "bad") return fail(tr("عنوان برنامه‌ی روتین نامعتبر است", "Invalid routine title"));
  if (rt !== undefined) out.routineTitle = rt;
  const note = optText(b.note, TS_NOTE_MAX);
  if (note === "bad") return fail(tr(`یادداشت حداکثر ${TS_NOTE_MAX} نویسه`, `Note is limited to ${TS_NOTE_MAX} characters`));
  if (note !== undefined) out.note = note;
  return { ok: true, data: out };
}

export function parseTimerStart(body: unknown): Parsed<TsTimerStartBody & { note?: string | null }> {
  const b = obj(body);
  if (!b) return fail(tr("بدنه‌ی درخواست نامعتبر است", "Invalid request body"));
  const c = parseCommon(b, true);
  if (!c.ok) return c;
  return { ok: true, data: { ...(c.data as Common & { title: string }) } };
}

/** بررسی بازه‌ی یک ثبت: پایان بعد از شروع، سقف مدت، نه در آینده */
export function checkSpan(startedAt: Date, endedAt: Date, now: Date): string | null {
  if (endedAt.getTime() <= startedAt.getTime()) return tr("پایان باید بعد از شروع باشد", "End must be after start");
  if ((endedAt.getTime() - startedAt.getTime()) / 60_000 > TS_ENTRY_MAX_MIN) return tr("یک ثبت بیشتر از 24 ساعت نمی‌شود", "An entry cannot exceed 24 hours");
  if (endedAt.getTime() > now.getTime() + FUTURE_SLACK_MS || startedAt.getTime() > now.getTime() + FUTURE_SLACK_MS) return tr("زمان نمی‌تواند در آینده باشد", "Time cannot be in the future");
  return null;
}

export type EntryCreateParsed = Omit<TsEntryCreateBody, "startedAt" | "endedAt"> & { startedAt: Date; endedAt: Date };

export function parseEntryCreate(body: unknown, now: Date): Parsed<EntryCreateParsed> {
  const b = obj(body);
  if (!b) return fail(tr("بدنه‌ی درخواست نامعتبر است", "Invalid request body"));
  const c = parseCommon(b, true);
  if (!c.ok) return c;
  const s = parseIsoDate(b.startedAt), e = parseIsoDate(b.endedAt);
  if (!s || !e) return fail(tr("زمان شروع و پایان لازم است", "Start and end times are required"));
  const span = checkSpan(s, e, now);
  if (span) return fail(span);
  return { ok: true, data: { ...(c.data as Common & { title: string }), startedAt: s, endedAt: e } };
}

export type EntryPatchParsed = Omit<TsEntryPatchBody, "startedAt" | "endedAt"> & { startedAt?: Date; endedAt?: Date };

/** بدنه‌ی PATCH: فقط فیلدهای ارسالی؛ بازه‌ی نهایی بعد از ادغام با ردیف فعلی در روت چک می‌شه (checkSpan) */
export function parseEntryPatch(body: unknown): Parsed<EntryPatchParsed> {
  const b = obj(body);
  if (!b) return fail(tr("بدنه‌ی درخواست نامعتبر است", "Invalid request body"));
  const c = parseCommon(b, false);
  if (!c.ok) return c;
  const out: EntryPatchParsed = { ...c.data };
  if (b.startedAt !== undefined) {
    const s = parseIsoDate(b.startedAt);
    if (!s) return fail(tr("زمان شروع نامعتبر است", "Invalid start time"));
    out.startedAt = s;
  }
  if (b.endedAt !== undefined) {
    const e = parseIsoDate(b.endedAt);
    if (!e) return fail(tr("زمان پایان نامعتبر است", "Invalid end time"));
    out.endedAt = e;
  }
  if (Object.keys(out).length === 0) return fail(tr("چیزی برای تغییر نیست", "Nothing to change"));
  return { ok: true, data: out };
}

function parseNameColor(b: Record<string, unknown>, partial: boolean): Parsed<{ name?: string; color?: TsColor }> {
  const out: { name?: string; color?: TsColor } = {};
  if (b.name !== undefined || !partial) {
    const n = cleanText(b.name, TS_NAME_MAX);
    if (!n) return fail(tr("نام لازم است", "A name is required"));
    if (n.length > TS_NAME_MAX) return fail(tr(`نام حداکثر ${TS_NAME_MAX} نویسه`, `Name is limited to ${TS_NAME_MAX} characters`));
    out.name = n;
  }
  if (b.color !== undefined || !partial) {
    if (!isColor(b.color)) return fail(tr("رنگ نامعتبر است", "Invalid color"));
    out.color = b.color;
  }
  return { ok: true, data: out };
}

export function parseProjectBody(body: unknown, partial = false): Parsed<Partial<TsProjectBody> & { archived?: boolean }> {
  const b = obj(body);
  if (!b) return fail(tr("بدنه‌ی درخواست نامعتبر است", "Invalid request body"));
  const nc = parseNameColor(b, partial);
  if (!nc.ok) return nc;
  const out: Partial<TsProjectBody> & { archived?: boolean } = { ...nc.data };
  const g = optId(b.groupId);
  if (g === "bad") return fail(tr("شناسه‌ی نامعتبر", "Invalid id"));
  if (g !== undefined) out.groupId = g;
  if (b.archived !== undefined) {
    if (typeof b.archived !== "boolean") return fail(tr("مقدار نامعتبر", "Invalid value"));
    out.archived = b.archived;
  }
  if (partial && Object.keys(out).length === 0) return fail(tr("چیزی برای تغییر نیست", "Nothing to change"));
  return { ok: true, data: out };
}

export function parseGroupBody(body: unknown, partial = false): Parsed<Partial<TsGroupBody> & { regenerateCode?: boolean }> {
  const b = obj(body);
  if (!b) return fail(tr("بدنه‌ی درخواست نامعتبر است", "Invalid request body"));
  const nc = parseNameColor(b, partial);
  if (!nc.ok) return nc;
  const out: Partial<TsGroupBody> & { regenerateCode?: boolean } = { ...nc.data };
  if (b.bio !== undefined) {
    const r = parseBio(b.bio);
    if (!r.ok) return fail(r.error);
    out.bio = r.value;
  }
  if (b.icon !== undefined) {
    const r = parseIcon(b.icon);
    if (!r.ok) return fail(r.error);
    out.icon = r.value;
  }
  if (b.regenerateCode !== undefined) {
    if (typeof b.regenerateCode !== "boolean") return fail(tr("مقدار نامعتبر", "Invalid value"));
    out.regenerateCode = b.regenerateCode;
  }
  if (partial && Object.keys(out).length === 0) return fail(tr("چیزی برای تغییر نیست", "Nothing to change"));
  return { ok: true, data: out };
}

export function parseRole(body: unknown): Parsed<"ADMIN" | "MEMBER"> {
  const b = obj(body);
  const r = b?.role;
  if (r !== "ADMIN" && r !== "MEMBER") return fail(tr("نقش نامعتبر است", "Invalid role"));
  return { ok: true, data: r };
}
