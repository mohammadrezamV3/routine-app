// اعتبارسنجی خالص ورودی اندیکاتورهای اسکریپتی کاربر (بدون وابستگی سروری).
// name/description/source متن کاربره و هیچ‌وقت لاگ نمی‌شه. کد فقط با پارسر امن Arion Script بررسی می‌شه.
import { tr } from "@/lib/i18n";
import { parseScript } from "@/lib/indicatorScript";
import type { ScriptError, ScriptInput } from "@/lib/indicatorScript";

export const MAX_CUSTOM_INDICATORS = 30;
export const IND_NAME_MAX = 60;
export const IND_DESC_MAX = 500;
export const IND_REASON_MAX = 300;
export const PUBLIC_PAGE_SIZE = 20;
export const MAX_USES_PER_HOUR = 120;

// کنترلی، صفر-عرض و جهت‌نمای دوطرفه
const STRIP = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;
export const cleanLine = (s: string) => s.replace(STRIP, " ").replace(/\s+/g, " ").trim();
const cleanMulti = (s: string) => s.replace(/\r\n?/g, "\n").replace(STRIP, " ").replace(/[ \t]+/g, " ").trim();

export type IndicatorFields = { name: string; description: string | null; source: string; overlay: boolean; inputs: ScriptInput[] };
export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string; scriptErrors?: ScriptError[] };

const bad = (fa: string, en: string): { ok: false; error: string } => ({ ok: false, error: tr(fa, en) });

function parseName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const n = cleanLine(v);
  return n.length >= 1 && n.length <= IND_NAME_MAX ? n : null;
}
function parseDesc(v: unknown): { ok: true; v: string | null } | { ok: false } {
  if (v === undefined || v === null || v === "") return { ok: true, v: null };
  if (typeof v !== "string") return { ok: false };
  const d = cleanMulti(v);
  if (d.length > IND_DESC_MAX) return { ok: false };
  return { ok: true, v: d || null };
}

/** سورس رو با پارسر امن بررسی می‌کنه و overlay رو از خود اسکریپت (indicator(...)) برمی‌داره */
export function validateSource(source: unknown): Parsed<{ source: string; overlay: boolean; inputs: ScriptInput[]; scriptName: string }> {
  if (typeof source !== "string" || source.trim().length === 0) return bad("کد اندیکاتور خالیه", "The indicator code is empty");
  const p = parseScript(source);
  if (!p.ok) return { ok: false, error: tr("کد خطا داره", "The code has errors"), scriptErrors: p.errors };
  return { ok: true, data: { source, overlay: p.meta.overlay, inputs: p.meta.inputs, scriptName: p.meta.name } };
}

/** POST بدنه: { name?, description?, source }؛ اگه name نباشه از indicator("...") برداشته می‌شه */
export function parseIndicatorCreate(body: unknown): Parsed<IndicatorFields> {
  if (!body || typeof body !== "object") return bad("درخواست نامعتبر", "Invalid request");
  const b = body as Record<string, unknown>;
  const s = validateSource(b.source);
  if (!s.ok) return s;
  const name = b.name === undefined ? parseName(s.data.scriptName) : parseName(b.name);
  if (!name) return bad("اسم اندیکاتور بین 1 تا 60 حرف باشه", "The name must be 1 to 60 characters");
  const d = parseDesc(b.description);
  if (!d.ok) return bad("توضیح حداکثر 500 حرفه", "The description is at most 500 characters");
  return { ok: true, data: { name, description: d.v, source: s.data.source, overlay: s.data.overlay, inputs: s.data.inputs } };
}

export type IndicatorPatch = { name?: string; description?: string | null; source?: string; overlay?: boolean };

export function parseIndicatorPatch(body: unknown): Parsed<IndicatorPatch> {
  if (!body || typeof body !== "object") return bad("درخواست نامعتبر", "Invalid request");
  const b = body as Record<string, unknown>;
  const out: IndicatorPatch = {};
  if (b.name !== undefined) {
    const n = parseName(b.name);
    if (!n) return bad("اسم اندیکاتور بین 1 تا 60 حرف باشه", "The name must be 1 to 60 characters");
    out.name = n;
  }
  if (b.description !== undefined) {
    const d = parseDesc(b.description);
    if (!d.ok) return bad("توضیح حداکثر 500 حرفه", "The description is at most 500 characters");
    out.description = d.v;
  }
  if (b.source !== undefined) {
    const s = validateSource(b.source);
    if (!s.ok) return s;
    out.source = s.data.source;
    out.overlay = s.data.overlay;
  }
  if (Object.keys(out).length === 0) return bad("چیزی برای ویرایش نیست", "Nothing to update");
  return { ok: true, data: out };
}

export function parsePublishBody(body: unknown): Parsed<{ isPublic: boolean }> {
  const v = body && typeof body === "object" ? (body as Record<string, unknown>).isPublic : undefined;
  return typeof v === "boolean" ? { ok: true, data: { isPublic: v } } : bad("درخواست نامعتبر", "Invalid request");
}

export function parseReportBody(body: unknown): Parsed<{ reason: string }> {
  const v = body && typeof body === "object" ? (body as Record<string, unknown>).reason : undefined;
  if (typeof v !== "string") return bad("دلیل گزارش لازمه", "A reason is required");
  const r = cleanMulti(v);
  if (r.length < 3 || r.length > IND_REASON_MAX) return bad("دلیل بین 3 تا 300 حرف باشه", "The reason must be 3 to 300 characters");
  return { ok: true, data: { reason: r } };
}

export type PublicSort = "popular" | "new";
export function parsePublicQuery(sp: URLSearchParams): { sort: PublicSort; q: string | null; cursor: string | null } | { error: string } {
  const sort: PublicSort = sp.get("sort") === "new" ? "new" : "popular";
  const cursorRaw = sp.get("cursor");
  let cursor: string | null = null;
  if (cursorRaw) {
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(cursorRaw)) return { error: tr("نشانگر صفحه نامعتبره", "Invalid page cursor") };
    cursor = cursorRaw;
  }
  return { sort, q: sp.get("q"), cursor };
}
