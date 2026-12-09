// اعتبارسنجی بدنه‌ی هشدار قیمت (خالص، تست‌دار). متن‌ها با tr.
import { tr } from "@/lib/i18n";
import { checkNumber } from "@/lib/numberLimits";
import { findSymbol } from "./catalog";
import { ALERT_NOTE_MAX, isAlertCondition } from "./alerts";
import { linePriceAt, type LineGeom } from "./lineAlert";
import type { AlertCondition } from "./types";

export type AlertKind = "PRICE" | "LINE";
export type AlertCreate = {
  symbol: string; condition: AlertCondition; price: number; note: string | null; once: boolean;
  kind: AlertKind; drawingId: string | null;
} & Partial<LineGeom>;
const MAX_UNIX_SEC = 2_147_483_647;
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
  const note = parseNote(b.note);
  if (!note.ok) return note;
  if (b.once !== undefined && typeof b.once !== "boolean") return { ok: false, error: tr("درخواست نامعتبر", "Invalid request") };
  const once = b.once !== false;
  if (b.kind !== undefined && b.kind !== "PRICE" && b.kind !== "LINE") return { ok: false, error: tr("نوع هشدار نامعتبر است", "Invalid alert type") };
  if (b.kind !== "LINE") {
    const p = checkNumber(b.price, "alertPrice");
    if (!p.ok) return { ok: false, error: p.error };
    return { ok: true, data: { symbol: sym.code, condition: b.condition, price: p.value, note: note.data, once, kind: "PRICE", drawingId: null } };
  }
  const bad = { ok: false as const, error: tr("نقطه‌های خط نامعتبرند", "Invalid line points") };
  const times: number[] = [];
  for (const k of ["p1Time", "p2Time"] as const) {
    const t = b[k];
    if (typeof t !== "number" || !Number.isInteger(t) || t < 0 || t > MAX_UNIX_SEC) return bad;
    times.push(t);
  }
  if (times[0] === times[1]) return bad;
  const prices: number[] = [];
  for (const k of ["p1Price", "p2Price"] as const) {
    const c = checkNumber(b[k], "alertPrice");
    if (!c.ok) return { ok: false, error: c.error };
    prices.push(c.value);
  }
  for (const k of ["extendLeft", "extendRight"] as const) {
    if (b[k] !== undefined && typeof b[k] !== "boolean") return bad;
  }
  let drawingId: string | null = null;
  if (b.drawingId !== undefined && b.drawingId !== null) {
    if (typeof b.drawingId !== "string" || b.drawingId.length > 64) return bad;
    drawingId = b.drawingId || null;
  }
  const geom: LineGeom = {
    p1Time: times[0], p2Time: times[1], p1Price: prices[0], p2Price: prices[1],
    extendLeft: b.extendLeft === true, extendRight: b.extendRight === true,
  };
  // price = قیمت خط در لحظه‌ی ساخت (برای فهرست)؛ اگه خط الان فعال نیست نزدیک‌ترین سر
  const now = linePriceAt(geom, Math.floor(Date.now() / 1000));
  const snap = checkNumber(now ?? (Math.floor(Date.now() / 1000) > Math.max(times[0], times[1]) ? (times[0] > times[1] ? prices[0] : prices[1]) : (times[0] > times[1] ? prices[1] : prices[0])), "alertPrice");
  if (!snap.ok) return { ok: false, error: snap.error };
  return { ok: true, data: { symbol: sym.code, condition: b.condition, price: snap.value, note: note.data, once, kind: "LINE", drawingId, ...geom } };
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
