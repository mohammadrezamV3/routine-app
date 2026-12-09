// منطق خالص سبک ترسیم‌ها: قابلیت هر ابزار، سبک خط، سطح‌های فیبوناچی، گروه‌های تایم‌فریم،
// ابزارهای محبوب و جای نوار شناور (پاک‌سازی ایمن)، و الگوی پیش‌فرض هر ابزار. بدون DOM.
import { TIMEFRAMES, type DrawingStyle, type DrawingTool, type DrawLevel, type Timeframe } from "@/lib/marketData/types";
import { DRAWING_TOOLS } from "./layoutInput";

export type LineStyleName = "solid" | "dashed" | "dotted";

export function lineStyleOf(st: DrawingStyle | undefined): LineStyleName {
  if (!st) return "solid";
  if (st.lineStyle === "solid" || st.lineStyle === "dashed" || st.lineStyle === "dotted") return st.lineStyle;
  return st.dash ? "dashed" : "solid";
}
/** سبک خط را ست می‌کنه و dash قدیمی رو هم‌گام نگه می‌داره */
export function withLineStyle(st: DrawingStyle | undefined, ls: LineStyleName): DrawingStyle {
  return { ...st, lineStyle: ls, dash: ls === "dashed" };
}

export type ToolCaps = {
  /** رنگ/ضخامت/سبک خط */
  line: boolean;
  fill: boolean;
  text: boolean;
  /** امتداد چپ/راست */
  extend: boolean;
  /** برچسب قیمت */
  price: boolean;
  levels: boolean;
  /** هشدار قیمت (قیمت نقطه‌ی اول) */
  alert: boolean;
};

const NONE: ToolCaps = { line: true, fill: false, text: false, extend: false, price: false, levels: false, alert: false };
const CAPS: Partial<Record<DrawingTool, Partial<ToolCaps>>> = {
  trend: { extend: true },
  ray: { extend: true },
  extended: { extend: true },
  hline: { price: true, alert: true },
  hray: { price: true, alert: true },
  rect: { fill: true },
  ellipse: { fill: true },
  triangle: { fill: true },
  channel: { fill: true },
  fib: { levels: true },
  fibExt: { levels: true },
  text: { line: false, text: true },
  pricenote: { text: true, price: true, alert: true },
};
export function toolCaps(tool: DrawingTool): ToolCaps {
  return { ...NONE, ...(CAPS[tool] ?? {}) };
}

/** مقدار پیش‌فرض امتداد هر ابزار وقتی کاربر چیزی نگفته */
export function extendOf(tool: DrawingTool, st: DrawingStyle | undefined): { l: boolean; r: boolean } {
  return { l: st?.extL ?? tool === "extended", r: st?.extR ?? (tool === "ray" || tool === "extended") };
}

export const FIB_DEFAULT_LEVELS: DrawLevel[] = [
  { v: 0, on: true }, { v: 0.236, on: true }, { v: 0.382, on: true }, { v: 0.5, on: true }, { v: 0.618, on: true }, { v: 0.786, on: true }, { v: 1, on: true },
  { v: 1.272, on: false }, { v: 1.618, on: false }, { v: 2.618, on: false },
];
export const FIB_EXT_DEFAULT_LEVELS: DrawLevel[] = [
  { v: 0, on: true }, { v: 0.382, on: true }, { v: 0.618, on: true }, { v: 1, on: true }, { v: 1.272, on: true }, { v: 1.618, on: true }, { v: 2.618, on: true },
  { v: 3.618, on: false }, { v: 4.236, on: false },
];
export const FIB_COLORS = ["#9AA5B1", "#E05252", "#F5B83D", "#16C79A", "#2DD4BF", "#4C9AFF", "#9AA5B1", "#C77DFF", "#FF7A59", "#D1D4DC"];
export const MAX_LEVELS = 12;

export function levelsOf(tool: DrawingTool, st: DrawingStyle | undefined): DrawLevel[] {
  if (st?.levels && st.levels.length) return st.levels;
  return tool === "fibExt" ? FIB_EXT_DEFAULT_LEVELS : FIB_DEFAULT_LEVELS;
}
/** رنگ پیش‌فرض یک سطح بر اساس جایگاهش */
export const levelColor = (l: DrawLevel, i: number) => l.c ?? FIB_COLORS[i % FIB_COLORS.length];

// ── دیده‌شدن در تایم‌فریم‌ها (مثل گروه‌های تریدینگ‌ویو) ─────────────────────
export type TfGroupId = "minutes" | "hours" | "days" | "weeks" | "months";
export const TF_GROUPS: { id: TfGroupId; tfs: Timeframe[] }[] = [
  { id: "minutes", tfs: ["1m", "5m", "15m", "30m"] },
  { id: "hours", tfs: ["1h", "4h"] },
  { id: "days", tfs: ["1D"] },
  { id: "weeks", tfs: ["1W"] },
  { id: "months", tfs: ["1M"] },
];
/** ترسیم بدون tfs در همه‌ی تایم‌فریم‌ها دیده می‌شه */
export function visibleTfs(tfs: Timeframe[] | undefined): Set<Timeframe> {
  return new Set<Timeframe>(tfs && tfs.length ? tfs : TIMEFRAMES);
}
export function groupOn(tfs: Timeframe[] | undefined, id: TfGroupId): boolean {
  const g = TF_GROUPS.find((x) => x.id === id)!;
  const v = visibleTfs(tfs);
  return g.tfs.every((t) => v.has(t));
}
/** روشن/خاموش‌کردن یک گروه؛ خروجی undefined یعنی همه‌ی تایم‌فریم‌ها */
export function toggleGroup(tfs: Timeframe[] | undefined, id: TfGroupId): Timeframe[] | undefined {
  const g = TF_GROUPS.find((x) => x.id === id)!;
  const cur = visibleTfs(tfs);
  const turnOn = !groupOn(tfs, id);
  for (const t of g.tfs) { if (turnOn) cur.add(t); else cur.delete(t); }
  const next = TIMEFRAMES.filter((t) => cur.has(t));
  return next.length === TIMEFRAMES.length ? undefined : next;
}

// ── ابزارهای محبوب و جای نوار شناور ─────────────────────────────────────────
export const MAX_FAVORITES = 12;
export function sanitizeFavorites(raw: unknown): DrawingTool[] {
  if (!Array.isArray(raw)) return [];
  const out: DrawingTool[] = [];
  for (const x of raw) {
    if (typeof x === "string" && (DRAWING_TOOLS as string[]).includes(x) && !out.includes(x as DrawingTool)) out.push(x as DrawingTool);
    if (out.length >= MAX_FAVORITES) break;
  }
  return out;
}
export type FloatPos = { x: number; y: number };
/** جای نوار به‌صورت نسبت 0 تا 1 از فضای آزاد ظرف؛ مقدار بد = null */
export function sanitizeFloatPos(raw: unknown): FloatPos | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { x?: unknown; y?: unknown };
  if (typeof r.x !== "number" || typeof r.y !== "number" || !Number.isFinite(r.x) || !Number.isFinite(r.y)) return null;
  return { x: Math.min(1, Math.max(0, r.x)), y: Math.min(1, Math.max(0, r.y)) };
}
/** نسبت → پیکسل داخل ظرف با حاشیه */
export function floatToPx(pos: FloatPos, box: { w: number; h: number }, bar: { w: number; h: number }, margin = 6): { left: number; top: number } {
  const fw = Math.max(0, box.w - bar.w - margin * 2), fh = Math.max(0, box.h - bar.h - margin * 2);
  return { left: margin + pos.x * fw, top: margin + pos.y * fh };
}
/** پیکسل → نسبت (برای ذخیره)؛ همیشه داخل 0..1 */
export function pxToFloat(px: { left: number; top: number }, box: { w: number; h: number }, bar: { w: number; h: number }, margin = 6): FloatPos {
  const fw = Math.max(1, box.w - bar.w - margin * 2), fh = Math.max(1, box.h - bar.h - margin * 2);
  return { x: Math.min(1, Math.max(0, (px.left - margin) / fw)), y: Math.min(1, Math.max(0, (px.top - margin) / fh)) };
}

// ── الگوی پیش‌فرض هر ابزار ────────────────────────────────────────────────
export const TEMPLATE_KEYS = ["color", "width", "dash", "lineStyle", "fill", "fillOn", "textColor", "fontSize", "bold", "extL", "extR", "showPrice", "levels"] as const;
export type ToolTemplates = Partial<Record<DrawingTool, DrawingStyle>>;

/** فقط کلیدهای الگوپذیر (متن خود ترسیم هرگز) */
export function templateFrom(st: DrawingStyle | undefined): DrawingStyle {
  const out: Record<string, unknown> = {};
  if (st) for (const k of TEMPLATE_KEYS) if (st[k] !== undefined) out[k] = st[k];
  return out as DrawingStyle;
}
export function sanitizeTemplates(raw: unknown): ToolTemplates {
  if (!raw || typeof raw !== "object") return {};
  const out: ToolTemplates = {};
  for (const t of DRAWING_TOOLS) {
    const v = (raw as Record<string, unknown>)[t];
    if (!v || typeof v !== "object") continue;
    const s = v as Record<string, unknown>;
    const st: DrawingStyle = {};
    if (typeof s.color === "string" && s.color.length <= 40) st.color = s.color;
    if (typeof s.width === "number" && Number.isFinite(s.width)) st.width = Math.min(8, Math.max(1, s.width));
    if (typeof s.dash === "boolean") st.dash = s.dash;
    if (s.lineStyle === "solid" || s.lineStyle === "dashed" || s.lineStyle === "dotted") st.lineStyle = s.lineStyle;
    if (typeof s.fill === "string" && s.fill.length <= 40) st.fill = s.fill;
    if (typeof s.fillOn === "boolean") st.fillOn = s.fillOn;
    if (typeof s.textColor === "string" && s.textColor.length <= 40) st.textColor = s.textColor;
    if (typeof s.fontSize === "number" && Number.isFinite(s.fontSize)) st.fontSize = Math.min(48, Math.max(8, s.fontSize));
    if (typeof s.bold === "boolean") st.bold = s.bold;
    if (typeof s.extL === "boolean") st.extL = s.extL;
    if (typeof s.extR === "boolean") st.extR = s.extR;
    if (typeof s.showPrice === "boolean") st.showPrice = s.showPrice;
    if (Array.isArray(s.levels)) {
      const lv = s.levels.slice(0, 16).filter((l): l is DrawLevel => !!l && typeof (l as DrawLevel).v === "number" && Number.isFinite((l as DrawLevel).v) && typeof (l as DrawLevel).on === "boolean")
        .map((l) => ({ v: l.v, on: l.on, ...(typeof l.c === "string" ? { c: l.c } : {}) }));
      if (lv.length) st.levels = lv;
    }
    if (Object.keys(st).length) out[t] = st;
  }
  return out;
}

export const TEMPLATES_KEY = "arion:proDrawTpl";
export function loadTemplates(): ToolTemplates {
  try { return sanitizeTemplates(JSON.parse(localStorage.getItem(TEMPLATES_KEY) || "{}")); } catch { return {}; }
}
export function saveTemplate(tool: DrawingTool, st: DrawingStyle | null): void {
  try {
    const all = loadTemplates();
    if (st && Object.keys(st).length) all[tool] = st; else delete all[tool];
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(all));
  } catch { /* بدون ذخیره هم کار می‌کنه */ }
}

/** شفافیت پیش‌فرض پرکردن هر شکل (وقتی کاربر رنگ پرکردن نداده) */
export function defaultFillAlpha(tool: DrawingTool): number {
  return tool === "ellipse" ? 0.1 : tool === "channel" ? 0.08 : 0.12;
}
