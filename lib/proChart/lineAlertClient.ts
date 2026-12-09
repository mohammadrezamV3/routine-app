// ساخت هشدار از روی ترسیم خط (خط روند، نیم‌خط، خط امتدادی، خط افقی، نیم‌خط افقی).
// فقط کاربر واردشده؛ مهمان خطای مشخص می‌گیره. بدون وابستگی به UI چارت.
import type { AlertCondition, Drawing, DrawingTool } from "@/lib/marketData/types";
import { linePriceAt, validLineGeom, type LineGeom } from "@/lib/marketData/lineAlert";
import type { AlertDto } from "@/lib/marketData/alertDto";

export const LINE_ALERT_TOOLS: readonly DrawingTool[] = ["trend", "ray", "extended", "hline", "hray"];

export type LineAlertOpts = {
  condition?: AlertCondition;
  /** آخرین قیمت (برای انتخاب خودکار جهت عبور وقتی condition نیست) */
  lastPrice?: number | null;
  once?: boolean;
  note?: string;
  /** ثانیه‌ی یونیکس «الان» برای تست؛ پیش‌فرض ساعت سیستم */
  nowSec?: number;
};
export type LineAlertResult = { ok: true; alert: AlertDto } | { ok: false; error: string; needsLogin?: boolean };

/** آیا این ترسیم خطیه که هشدار می‌گیره؟ */
export function canAlertOnDrawing(d: Drawing): boolean {
  return LINE_ALERT_TOOLS.includes(d.tool) && d.points.length >= (d.tool === "hline" || d.tool === "hray" ? 1 : 2);
}

/** هندسه‌ی هشدار از ترسیم (همان قرارداد امتداد drawStyle.extendOf)؛ null = پشتیبانی نمی‌شه */
export function drawingToLineGeom(d: Drawing): LineGeom | null {
  if (!canAlertOnDrawing(d)) return null;
  const st = d.style;
  if (d.tool === "hline" || d.tool === "hray") {
    const p = d.points[0];
    return { p1Time: Math.round(p.time), p1Price: p.price, p2Time: Math.round(p.time) + 1, p2Price: p.price, extendLeft: d.tool === "hline", extendRight: true };
  }
  const [a, b] = d.points;
  const extendLeft = st?.extL ?? d.tool === "extended";
  // هشدار همیشه رو به آینده امتداد داره: پاره‌خطی که سرش در گذشته تموم شده وگرنه هیچ‌وقت فعال نمی‌شد
  const extendRight = true;
  const g: LineGeom = { p1Time: Math.round(a.time), p1Price: a.price, p2Time: Math.round(b.time), p2Price: b.price, extendLeft, extendRight };
  return validLineGeom(g) ? g : null;
}

/** بدنه‌ی POST /api/market/alerts */
export function lineAlertPayload(symbol: string, d: Drawing, opts: LineAlertOpts = {}) {
  const g = drawingToLineGeom(d);
  if (!g) return null;
  let condition = opts.condition;
  if (!condition) {
    const L = linePriceAt(g, opts.nowSec ?? Math.floor(Date.now() / 1000));
    const last = opts.lastPrice;
    condition = L !== null && typeof last === "number" && Number.isFinite(last) ? (last <= L ? "crossUp" : "crossDown") : "cross";
  }
  return { symbol, kind: "LINE" as const, condition, ...g, drawingId: d.id, once: opts.once ?? true, ...(opts.note ? { note: opts.note } : {}) };
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** ساخت هشدار روی خط؛ هیچ‌وقت throw نمی‌کنه (متن خطا انگلیسیه، رابط چارت انگلیسی است) */
export async function createLineAlert(symbol: string, d: Drawing, opts: LineAlertOpts = {}): Promise<LineAlertResult> {
  const body = lineAlertPayload(symbol, d, opts);
  if (!body) return { ok: false, error: "This drawing can't have an alert" };
  let res: Response;
  try {
    res = await fetch("/api/market/alerts", {
      method: "POST", cache: "no-store",
      headers: { "Content-Type": "application/json", "x-arion-request-id": newId() },
      body: JSON.stringify(body),
    });
  } catch { return { ok: false, error: "Connection failed" }; }
  if (res.status === 401) return { ok: false, error: "Log in to create alerts", needsLogin: true };
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data && typeof data.error === "string" ? data.error : "";
    return { ok: false, error: e && /[^\x00-\x7F]|\s/.test(e) ? e : "Something went wrong" };
  }
  return { ok: true, alert: data.alert as AlertDto };
}

/** برچسب ردیف فهرست هشدارها: re-export برای اتصال به پنل Alerts */
export { formatLineAlert } from "@/lib/marketData/lineAlert";
