// اعتبارسنجی و پاک‌سازی چیدمان ذخیره‌شده‌ی چارت حرفه‌ای (خالص؛ هم سرور هم کلاینت).
import type { ChartStyle, Drawing, DrawingTool, DrawPoint, IndicatorConfig, IndicatorKind, Timeframe } from "@/lib/marketData/types";
import { TIMEFRAMES } from "@/lib/marketData/types";

export const MAX_DRAWINGS = 500;
export const MAX_LAYOUT_BYTES = 200 * 1024;
export const DRAWING_TOOLS: DrawingTool[] = [
  "trend", "ray", "extended", "hline", "vline", "hray", "channel", "rect", "ellipse", "triangle",
  "fib", "fibExt", "pitchfork", "long", "short", "measure", "text", "arrow", "brush", "pricenote",
  "infoline", "crossline", "trendangle", "flattop", "fibtime", "fibcircles", "abcd", "xabcd",
  "daterange", "pricerange", "datepricerange", "highlighter", "arrowup", "arrowdown",
  "circle", "path", "polyline", "note", "callout", "pricelabel", "flag",
];
const STYLES: ChartStyle[] = ["candles", "bars", "hollow", "heikin", "line", "area"];

export type ChartLayoutData = {
  drawings: Drawing[];
  indicators: IndicatorConfig[];
  style: ChartStyle;
  tf: Timeframe;
};

const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** رنگ امن: hex، rgb/rgba، hsl/hsla یا نام ساده/transparent؛ هیچ‌وقت url(...)/var(...)/عبارت دلخواه */
const SAFE_COLOR_RE = /^(#[0-9a-f]{3,8}|(?:rgb|hsl)a?\([\d\s.,%/-]+\)|[a-z]{3,20})$/i;
export const safeColor = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && SAFE_COLOR_RE.test(v.trim());
const POINT_TIME_MAX = 4_300_000_000;
const POINT_PRICE_MAX = 1e12;

const KIND_RE = /^[A-Za-z0-9_:.-]{1,60}$/;
const PARAM_KEY_RE = /^[A-Za-z0-9_.-]{1,32}$/;

/** شاخص ذخیره‌شده: فقط فیلدهای شناخته‌شده؛ params فقط عدد متناهی (بدون کلید خطرناک) */
export function sanitizeIndicator(raw: unknown): IndicatorConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id || r.id.length > 64) return null;
  if (typeof r.kind !== "string" || !KIND_RE.test(r.kind)) return null;
  if (!r.params || typeof r.params !== "object" || Array.isArray(r.params)) return null;
  const params: Record<string, number> = {};
  let n = 0;
  for (const [k, v] of Object.entries(r.params as Record<string, unknown>)) {
    if (k === "__proto__" || !PARAM_KEY_RE.test(k) || !fin(v)) continue;
    params[k] = v;
    if (++n >= 24) break;
  }
  return { id: r.id, kind: r.kind as IndicatorKind, params, ...(safeColor(r.color) ? { color: r.color.trim() } : {}), ...(r.hidden === true ? { hidden: true } : {}) };
}

export function sanitizeDrawing(raw: unknown): Drawing | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Drawing>;
  if (typeof r.id !== "string" || !r.id || r.id.length > 64) return null;
  if (!DRAWING_TOOLS.includes(r.tool as DrawingTool)) return null;
  if (!Array.isArray(r.points) || r.points.length < 1 || r.points.length > 400) return null;
  const points: DrawPoint[] = [];
  for (const p of r.points) {
    if (!p || !fin((p as DrawPoint).time) || !fin((p as DrawPoint).price)) return null;
    if (Math.abs((p as DrawPoint).time) > POINT_TIME_MAX || Math.abs((p as DrawPoint).price) > POINT_PRICE_MAX) return null;
    points.push({ time: (p as DrawPoint).time, price: (p as DrawPoint).price });
  }
  const s = r.style && typeof r.style === "object" ? r.style : {};
  const style: Drawing["style"] = {};
  if (safeColor(s.color)) style.color = s.color.trim();
  if (fin(s.width)) style.width = Math.min(8, Math.max(1, s.width));
  if (typeof s.dash === "boolean") style.dash = s.dash;
  if (safeColor(s.fill)) style.fill = s.fill.trim();
  if (typeof s.text === "string") style.text = s.text.slice(0, 500);
  if (fin(s.fontSize)) style.fontSize = Math.min(48, Math.max(8, s.fontSize));
  if (s.lineStyle === "solid" || s.lineStyle === "dashed" || s.lineStyle === "dotted") style.lineStyle = s.lineStyle;
  if (typeof s.fillOn === "boolean") style.fillOn = s.fillOn;
  if (safeColor(s.textColor)) style.textColor = s.textColor.trim();
  if (typeof s.bold === "boolean") style.bold = s.bold;
  if (typeof s.extL === "boolean") style.extL = s.extL;
  if (typeof s.extR === "boolean") style.extR = s.extR;
  if (typeof s.showPrice === "boolean") style.showPrice = s.showPrice;
  if (typeof s.fibTrend === "boolean") style.fibTrend = s.fibTrend;
  if (safeColor(s.fibTrendColor)) style.fibTrendColor = s.fibTrendColor.trim();
  if (fin(s.lvlWidth)) style.lvlWidth = Math.min(8, Math.max(1, s.lvlWidth));
  if (s.lvlStyle === "solid" || s.lvlStyle === "dashed" || s.lvlStyle === "dotted") style.lvlStyle = s.lvlStyle;
  if (fin(s.bgAlpha)) style.bgAlpha = Math.min(1, Math.max(0, s.bgAlpha));
  if (typeof s.reverse === "boolean") style.reverse = s.reverse;
  if (typeof s.showPrices === "boolean") style.showPrices = s.showPrices;
  if (s.lvlMode === "values" || s.lvlMode === "percents") style.lvlMode = s.lvlMode;
  if (s.lblSide === "left" || s.lblSide === "right") style.lblSide = s.lblSide;
  if (s.leftEnd === "normal" || s.leftEnd === "arrow") style.leftEnd = s.leftEnd;
  if (s.rightEnd === "normal" || s.rightEnd === "arrow") style.rightEnd = s.rightEnd;
  if (typeof s.midPoint === "boolean") style.midPoint = s.midPoint;
  if (typeof s.italic === "boolean") style.italic = s.italic;
  if (s.statsMode === "hidden" || s.statsMode === "compact" || s.statsMode === "values") style.statsMode = s.statsMode;
  for (const k of ["statsPrice", "statsPct", "statsBars", "statsTime", "statsDist", "statsAngle"] as const) if (typeof s[k] === "boolean") style[k] = s[k];
  if (Array.isArray(s.levels)) {
    const lv = s.levels.slice(0, 16).filter((l) => l && fin((l as { v: unknown }).v) && typeof (l as { on: unknown }).on === "boolean")
      .map((l) => ({ v: Math.min(100, Math.max(-100, l.v)), on: l.on, ...(safeColor(l.c) ? { c: l.c } : {}) }));
    if (lv.length) style.levels = lv;
  }
  const tfs = Array.isArray(r.tfs) ? r.tfs.filter((t): t is Timeframe => (TIMEFRAMES as readonly string[]).includes(t as string)) : [];
  return { id: r.id, tool: r.tool as DrawingTool, points, style, ...(r.locked ? { locked: true } : {}), ...(r.hidden ? { hidden: true } : {}), ...(tfs.length > 0 && tfs.length < TIMEFRAMES.length ? { tfs } : {}) };
}

export function sanitizeDrawings(raw: unknown): Drawing[] {
  if (!Array.isArray(raw)) return [];
  const out: Drawing[] = [];
  const seen = new Set<string>();
  for (const d of raw) {
    const c = sanitizeDrawing(d);
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id);
    out.push(c);
    if (out.length >= MAX_DRAWINGS) break;
  }
  return out;
}

/** ورودی نامعتبر = ok:false؛ فیلدهای ناقص به پیش‌فرض می‌رن */
export function parseLayoutData(raw: unknown): { ok: true; data: ChartLayoutData } | { ok: false; error: "bad" | "too_many" | "too_big" } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "bad" };
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.drawings) && r.drawings.length > MAX_DRAWINGS) return { ok: false, error: "too_many" };
  const indicators = Array.isArray(r.indicators)
    ? r.indicators.slice(0, 40).map(sanitizeIndicator).filter((i): i is IndicatorConfig => i !== null)
    : [];
  const data: ChartLayoutData = {
    drawings: sanitizeDrawings(r.drawings),
    indicators,
    style: STYLES.includes(r.style as ChartStyle) ? (r.style as ChartStyle) : "candles",
    tf: (TIMEFRAMES as readonly string[]).includes(r.tf as string) ? (r.tf as Timeframe) : "1h",
  };
  if (JSON.stringify(data).length > MAX_LAYOUT_BYTES) return { ok: false, error: "too_big" };
  return { ok: true, data };
}
