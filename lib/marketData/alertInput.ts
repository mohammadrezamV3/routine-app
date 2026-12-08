// اعتبارسنجی بدنه‌ی هشدار قیمت (خالص، تست‌دار). متن‌ها با tr.
import { tr } from "@/lib/i18n";
import { checkNumber } from "@/lib/numberLimits";
import { findSymbol } from "./catalog";
import { ALERT_NOTE_MAX, isAlertCondition } from "./alerts";
import type { AlertCondition } from "./types";

export type AlertCreate = { symbol: string; condition: AlertCondition; price: number; note: string | null; once: boolean };
export type AlertPatch = Partial<Pick<AlertCreate, "condition" | "price" | "note" | "once">> & { active?: boolean };
type R<T> = { ok: true; data: T } | { ok: false; error: string };

function parseNote(v: unknown): R<string | null> {
  if (v === null || v === undefined) return { ok: true, data: null };
  if (typeof v !== "string") return { ok: false, error: tr("یادداشت نامعتبر است", "Invalid note") };
  const t = v.trim();
  if (t.length > ALERT_NOTE_MAX) return { ok: false, error: tr(`یادداشت حداکثر ${ALERT_NOTE_MAX} حرف`, `Note is at most ${ALERT_NOTE_MAX} characters`) };
  return { ok: true, data: t || null };
}

export function parseAlertCreate(body: unknown): R<AlertCreate> {
  if (!body || typeof body !== "object") return { ok: false, error: tr("درخواست نامعتبر", "Invalid request") };
  const b = body as Record<string, unknown>;
  const sym = typeof b.symbol === "string" ? findSymbol(b.symbol) : undefined;
  if (!sym) return { ok: false, error: tr("نماد نامعتبر است", "Unknown symbol") };
  if (!isAlertCondition(b.condition)) return { ok: false, error: tr("شرط هشدار نامعتبر است", "Invalid alert condition") };
  const p = checkNumber(b.price, "alertPrice");
  if (!p.ok) return { ok: false, error: p.error };
  const note = parseNote(b.note);
  if (!note.ok) return note;
  if (b.once !== undefined && typeof b.once !== "boolean") return { ok: false, error: tr("درخواست نامعتبر", "Invalid request") };
  return { ok: true, data: { symbol: sym.code, condition: b.condition, price: p.value, note: note.data, once: b.once !== false } };
}

export function parseAlertPatch(body: unknown): R<AlertPatch> {
  if (!body || typeof body !== "object") return { ok: false, error: tr("درخواست نامعتبر", "Invalid request") };
  const b = body as Record<string, unknown>;
  const out: AlertPatch = {};
  if (b.condition !== undefined) {
    if (!isAlertCondition(b.condition)) return { ok: false, error: tr("شرط هشدار نامعتبر است", "Invalid alert condition") };
    out.condition = b.condition;
  }
  if (b.price !== undefined) {
    const p = checkNumber(b.price, "alertPrice");
    if (!p.ok) return { ok: false, error: p.error };
    out.price = p.value;
  }
  if (b.note !== undefined) {
    const n = parseNote(b.note);
    if (!n.ok) return n;
    out.note = n.data;
  }
  for (const k of ["once", "active"] as const) {
    if (b[k] !== undefined) {
      if (typeof b[k] !== "boolean") return { ok: false, error: tr("درخواست نامعتبر", "Invalid request") };
      out[k] = b[k] as boolean;
    }
  }
  if (Object.keys(out).length === 0) return { ok: false, error: tr("چیزی برای تغییر نیست", "Nothing to update") };
  return { ok: true, data: out };
}
