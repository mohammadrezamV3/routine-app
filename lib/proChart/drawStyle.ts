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
  trend: { extend: true, text: true },
  ray: { extend: true, text: true },
  extended: { extend: true, text: true },
  infoline: { extend: true, text: true },
  trendangle: { extend: true },
  hline: { price: true, alert: true, text: true },
  hray: { price: true, alert: true, text: true },
  crossline: { price: true, alert: true },
  rect: { fill: true, text: true },
  ellipse: { fill: true, text: true },
  circle: { fill: true, text: true },
  triangle: { fill: true },
  polyline: { fill: true },
  path: {},
  channel: { fill: true },
  flattop: { fill: true },
  pitchfork: { fill: true },
  fib: { levels: true },
  fibExt: { levels: true },
  fibcircles: { levels: true },
  fibtime: {},
  abcd: { text: false },
  xabcd: { fill: true },
  long: { fill: false },
  short: { fill: false },
  daterange: { fill: false },
  pricerange: { fill: false },
  datepricerange: { fill: false },
  text: { line: false, text: true },
  note: { line: false, text: true, fill: false },
  callout: { text: true },
  pricelabel: { line: false, text: true },
  pricenote: { text: true, price: true, alert: true },
  arrowup: { line: false, fill: false },
  arrowdown: { line: false, fill: false },
  flag: {},
  highlighter: {},
};
/** ابزارهای سطح‌دار فیبوناچی (پنجره‌ی تنظیمات شبکه‌ی سطح‌ها رو نشون می‌ده) */
export const FIB_TOOLS: DrawingTool[] = ["fib", "fibExt", "fibcircles"];
export function toolCaps(tool: DrawingTool): ToolCaps {
  return { ...NONE, ...(CAPS[tool] ?? {}) };
}

/** مقدار پیش‌فرض امتداد هر ابزار وقتی کاربر چیزی نگفته */
export function extendOf(tool: DrawingTool, st: DrawingStyle | undefined): { l: boolean; r: boolean } {
  return { l: st?.extL ?? tool === "extended", r: st?.extR ?? (tool === "ray" || tool === "extended") };
}

export const FIB_DEFAULT_LEVELS: DrawLevel[] = [
  { v: 0, on: true }, { v: 0.236, on: true }, { v: 0.382, on: true }, { v: 0.5, on: true }, { v: 0.618, on: true }, { v: 0.786, on: true }, { v: 1, on: true },
  { v: 1.618, on: false }, { v: 2.618, on: false }, { v: 3.618, on: false }, { v: 4.236, on: false },
];
export const FIB_EXT_DEFAULT_LEVELS: DrawLevel[] = [
  { v: 0, on: true }, { v: 0.382, on: true }, { v: 0.618, on: true }, { v: 1, on: true }, { v: 1.272, on: true }, { v: 1.618, on: true }, { v: 2.618, on: true },
  { v: 3.618, on: false }, { v: 4.236, on: false },
];
/** رنگ سطح‌ها (پالت تریدینگ‌ویو) */
export const FIB_COLORS = ["#787B86", "#F23645", "#FF9800", "#4CAF50", "#089981", "#00BCD4", "#787B86", "#2962FF", "#F23645", "#9C27B0", "#E91E63"];
export const FIBC_DEFAULT_LEVELS: DrawLevel[] = [
  { v: 0.236, on: true }, { v: 0.382, on: true }, { v: 0.5, on: true }, { v: 0.618, on: true }, { v: 0.786, on: true }, { v: 1, on: true },
  { v: 1.618, on: false }, { v: 2.618, on: false },
];
export const MAX_LEVELS = 12;

export function levelsOf(tool: DrawingTool, st: DrawingStyle | undefined): DrawLevel[] {
  if (st?.levels && st.levels.length) return st.levels;
  return tool === "fibExt" ? FIB_EXT_DEFAULT_LEVELS : tool === "fibcircles" ? FIBC_DEFAULT_LEVELS : FIB_DEFAULT_LEVELS;
}
/** رنگ پیش‌فرض یک سطح بر اساس جایگاهش */
export const levelColor = (l: DrawLevel, i: number) => l.c ?? FIB_COLORS[i % FIB_COLORS.length];

// ── دیده‌شدن در تایم‌فریم‌ها (مثل گروه‌های تریدینگ‌ویو) ─────────────────────
export type TfGroupId = "seconds" | "minutes" | "hours" | "days" | "weeks" | "months";
export const TF_GROUPS: { id: TfGroupId; tfs: Timeframe[] }[] = [
  { id: "seconds", tfs: ["1s", "5s", "10s", "15s", "30s", "45s"] },
  { id: "minutes", tfs: ["1m", "2m", "3m", "5m", "10m", "15m", "30m", "45m"] },
  { id: "hours", tfs: ["1h", "2h", "3h", "4h"] },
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

/** Visibility tab: value range of each interval group (TV shows min/max inputs + slider per group) */
export const TF_GROUP_DOMAIN: Record<TfGroupId, [number, number]> = { seconds: [1, 59], minutes: [1, 59], hours: [1, 24], days: [1, 366], weeks: [1, 52], months: [1, 12] };
const TF_VALUE: Record<Timeframe, number> = {
  "1s": 1, "5s": 5, "10s": 10, "15s": 15, "30s": 30, "45s": 45,
  "1m": 1, "2m": 2, "3m": 3, "5m": 5, "10m": 10, "15m": 15, "30m": 30, "45m": 45,
  "1h": 1, "2h": 2, "3h": 3, "4h": 4, "1D": 1, "1W": 1, "1M": 1,
};
/** current [min, max] shown for a group (full domain when every interval of the group is on) */
export function tfGroupRange(tfs: Timeframe[] | undefined, id: TfGroupId): [number, number] {
  const g = TF_GROUPS.find((x) => x.id === id)!;
  const dom = TF_GROUP_DOMAIN[id];
  const v = visibleTfs(tfs);
  const on = g.tfs.filter((t) => v.has(t));
  if (on.length === g.tfs.length || on.length === 0) return dom;
  const vals = on.map((t) => TF_VALUE[t]);
  return [Math.min(...vals), Math.max(...vals)];
}
/** show only the intervals of the group whose value is inside [min, max]; other groups unchanged */
export function setTfGroupRange(tfs: Timeframe[] | undefined, id: TfGroupId, min: number, max: number): Timeframe[] | undefined {
  const g = TF_GROUPS.find((x) => x.id === id)!;
  const cur = visibleTfs(tfs);
  for (const t of g.tfs) { if (TF_VALUE[t] >= min && TF_VALUE[t] <= max) cur.add(t); else cur.delete(t); }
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
export const TEMPLATE_KEYS = ["color", "width", "dash", "lineStyle", "fill", "fillOn", "textColor", "fontSize", "bold", "italic", "extL", "extR", "showPrice", "levels", "fibTrend", "fibTrendColor", "lvlWidth", "lvlStyle", "bgAlpha", "reverse", "showPrices", "lvlMode", "lblSide", "leftEnd", "rightEnd", "midPoint"] as const;
export type ToolTemplates = Partial<Record<DrawingTool, DrawingStyle>>;

/** فقط کلیدهای الگوپذیر (متن خود ترسیم هرگز) */
export function templateFrom(st: DrawingStyle | undefined): DrawingStyle {
  const out: Record<string, unknown> = {};
  if (st) for (const k of TEMPLATE_KEYS) if (st[k] !== undefined) out[k] = st[k];
  return out as DrawingStyle;
}
/** یک الگو را پاک‌سازی می‌کنه؛ خالی یا نامعتبر = null */
export function sanitizeTemplateStyle(v: unknown): DrawingStyle | null {
  if (!v || typeof v !== "object") return null;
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
  if (typeof s.italic === "boolean") st.italic = s.italic;
  for (const k of ["fibTrend", "reverse", "showPrices", "midPoint"] as const) if (typeof s[k] === "boolean") st[k] = s[k] as boolean;
  if (typeof s.fibTrendColor === "string" && s.fibTrendColor.length <= 40) st.fibTrendColor = s.fibTrendColor;
  if (typeof s.lvlWidth === "number" && Number.isFinite(s.lvlWidth)) st.lvlWidth = Math.min(8, Math.max(1, s.lvlWidth));
  if (s.lvlStyle === "solid" || s.lvlStyle === "dashed" || s.lvlStyle === "dotted") st.lvlStyle = s.lvlStyle;
  if (typeof s.bgAlpha === "number" && Number.isFinite(s.bgAlpha)) st.bgAlpha = Math.min(1, Math.max(0, s.bgAlpha));
  if (s.lvlMode === "values" || s.lvlMode === "percents") st.lvlMode = s.lvlMode;
  if (s.lblSide === "left" || s.lblSide === "right") st.lblSide = s.lblSide;
  if (s.leftEnd === "normal" || s.leftEnd === "arrow") st.leftEnd = s.leftEnd;
  if (s.rightEnd === "normal" || s.rightEnd === "arrow") st.rightEnd = s.rightEnd;
  if (Array.isArray(s.levels)) {
    const lv = s.levels.slice(0, 16).filter((l): l is DrawLevel => !!l && typeof (l as DrawLevel).v === "number" && Number.isFinite((l as DrawLevel).v) && typeof (l as DrawLevel).on === "boolean")
      .map((l) => ({ v: l.v, on: l.on, ...(typeof l.c === "string" ? { c: l.c } : {}) }));
    if (lv.length) st.levels = lv;
  }
  return Object.keys(st).length ? st : null;
}

export function sanitizeTemplates(raw: unknown): ToolTemplates {
  if (!raw || typeof raw !== "object") return {};
  const out: ToolTemplates = {};
  for (const t of DRAWING_TOOLS) {
    const st = sanitizeTemplateStyle((raw as Record<string, unknown>)[t]);
    if (st) out[t] = st;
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
  return tool === "channel" || tool === "pitchfork" ? 0.1 : 0.2;
}

// ── الگوهای نام‌دار (جدا از الگوی پیش‌فرض هر ابزار، فقط روی همین دستگاه) ─────────
export type NamedTemplate = { name: string; style: DrawingStyle };
export type NamedTemplates = Partial<Record<DrawingTool, NamedTemplate[]>>;
export const NAMED_TEMPLATES_KEY = "arion:proDrawTplNamed";
export const MAX_NAMED_TEMPLATES = 30;
export const MAX_TEMPLATE_NAME = 40;

export function cleanTemplateName(raw: unknown): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, MAX_TEMPLATE_NAME) : "";
}
const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

export function sanitizeNamedTemplates(raw: unknown): NamedTemplates {
  if (!raw || typeof raw !== "object") return {};
  const out: NamedTemplates = {};
  for (const t of DRAWING_TOOLS) {
    const arr = (raw as Record<string, unknown>)[t];
    if (!Array.isArray(arr)) continue;
    const list: NamedTemplate[] = [];
    for (const it of arr) {
      if (!it || typeof it !== "object") continue;
      const name = cleanTemplateName((it as { name?: unknown }).name);
      const style = sanitizeTemplateStyle((it as { style?: unknown }).style);
      if (!name || !style || list.some((x) => sameName(x.name, name))) continue;
      list.push({ name, style });
      if (list.length >= MAX_NAMED_TEMPLATES) break;
    }
    if (list.length) out[t] = list;
  }
  return out;
}
/** افزودن یا جایگزینی (هم‌نام بدون توجه به بزرگی و کوچکی حروف)؛ نام یا الگوی خالی = بدون تغییر */
export function upsertNamed(list: NamedTemplate[] | undefined, name: string, st: DrawingStyle): NamedTemplate[] {
  const n = cleanTemplateName(name);
  const style = sanitizeTemplateStyle(st);
  const cur = list ?? [];
  if (!n || !style) return cur;
  const i = cur.findIndex((x) => sameName(x.name, n));
  if (i >= 0) return cur.map((x, k) => (k === i ? { name: n, style } : x));
  return [...cur, { name: n, style }].slice(-MAX_NAMED_TEMPLATES);
}
export function removeNamed(list: NamedTemplate[] | undefined, name: string): NamedTemplate[] {
  return (list ?? []).filter((x) => !sameName(x.name, name));
}
export function loadNamedTemplates(): NamedTemplates {
  try { return sanitizeNamedTemplates(JSON.parse(localStorage.getItem(NAMED_TEMPLATES_KEY) || "{}")); } catch { return {}; }
}
function writeNamed(all: NamedTemplates): void {
  try { localStorage.setItem(NAMED_TEMPLATES_KEY, JSON.stringify(all)); } catch { /* بدون ذخیره هم کار می‌کنه */ }
}
export function saveNamedTemplate(tool: DrawingTool, name: string, st: DrawingStyle | null): NamedTemplate[] {
  const all = loadNamedTemplates();
  const next = st ? upsertNamed(all[tool], name, st) : all[tool] ?? [];
  if (next.length) all[tool] = next; else delete all[tool];
  writeNamed(all);
  return next;
}
export function deleteNamedTemplate(tool: DrawingTool, name: string): NamedTemplate[] {
  const all = loadNamedTemplates();
  const next = removeNamed(all[tool], name);
  if (next.length) all[tool] = next; else delete all[tool];
  writeNamed(all);
  return next;
}
