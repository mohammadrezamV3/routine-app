// اعتبارسنجی و پاک‌سازی چیدمان ذخیره‌شده‌ی چارت حرفه‌ای (خالص؛ هم سرور هم کلاینت).
import type { ChartStyle, Drawing, DrawingTool, DrawPoint, IndicatorConfig, Timeframe } from "@/lib/marketData/types";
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

export function sanitizeDrawing(raw: unknown): Drawing | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Drawing>;
  if (typeof r.id !== "string" || !r.id || r.id.length > 64) return null;
  if (!DRAWING_TOOLS.includes(r.tool as DrawingTool)) return null;
  if (!Array.isArray(r.points) || r.points.length < 1 || r.points.length > 400) return null;
  const points: DrawPoint[] = [];
  for (const p of r.points) {
    if (!p || !fin((p as DrawPoint).time) || !fin((p as DrawPoint).price)) return null;
    points.push({ time: (p as DrawPoint).time, price: (p as DrawPoint).price });
  }
  const s = r.style && typeof r.style === "object" ? r.style : {};
  const style: Drawing["style"] = {};
  if (typeof s.color === "string" && s.color.length <= 40) style.color = s.color;
  if (fin(s.width)) style.width = Math.min(8, Math.max(1, s.width));
  if (typeof s.dash === "boolean") style.dash = s.dash;
  if (typeof s.fill === "string" && s.fill.length <= 40) style.fill = s.fill;
  if (typeof s.text === "string") style.text = s.text.slice(0, 500);
  if (fin(s.fontSize)) style.fontSize = Math.min(48, Math.max(8, s.fontSize));
  if (s.lineStyle === "solid" || s.lineStyle === "dashed" || s.lineStyle === "dotted") style.lineStyle = s.lineStyle;
  if (typeof s.fillOn === "boolean") style.fillOn = s.fillOn;
  if (typeof s.textColor === "string" && s.textColor.length <= 40) style.textColor = s.textColor;
  if (typeof s.bold === "boolean") style.bold = s.bold;
  if (typeof s.extL === "boolean") style.extL = s.extL;
  if (typeof s.extR === "boolean") style.extR = s.extR;
  if (typeof s.showPrice === "boolean") style.showPrice = s.showPrice;
  if (typeof s.fibTrend === "boolean") style.fibTrend = s.fibTrend;
  if (typeof s.fibTrendColor === "string" && s.fibTrendColor.length <= 40) style.fibTrendColor = s.fibTrendColor;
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
      .map((l) => ({ v: Math.min(100, Math.max(-100, l.v)), on: l.on, ...(typeof l.c === "string" && l.c.length <= 40 ? { c: l.c } : {}) }));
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
    ? (r.indicators as IndicatorConfig[]).filter((i) => i && typeof i.id === "string" && typeof i.kind === "string" && i.params && typeof i.params === "object").slice(0, 40)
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
