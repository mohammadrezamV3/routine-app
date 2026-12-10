// تنظیمات ظاهری چارت حرفه‌ای (پنجره‌ی «تنظیمات چارت»): خالص، بدون وابستگی به DOM.
// ذخیره: کاربر واردشده در UserSetting (lib/storage.ts → کلید proChartSettings)، مهمان در localStorage؛ سراسری، نه برای هر نماد.
// رنگ null یعنی «رنگ تم/پیش‌فرض». همه‌ی رنگ‌ها hex یا rgba.

import type { DrawingTool } from "@/lib/marketData/types";
import { sanitizeFavorites, sanitizeFloatPos, type FloatPos } from "./drawStyle";

export const CHART_SETTINGS_KEY = "proChartSettings";

export type LineStyleName = "solid" | "dashed" | "dotted";
export type ScaleMode = "auto" | "log" | "percent";
export type MagnetMode = "off" | "weak" | "strong";
export type TitleMode = "description" | "ticker";

export type ChartSettings = {
  candle: {
    bodyOn: boolean; borderOn: boolean; wickOn: boolean;
    upBody: string; downBody: string; upBorder: string; downBorder: string; upWick: string; downWick: string;
    /** color bars by the close versus the previous close (instead of open versus close) */
    colorByPrev: boolean;
  };
  lineColor: string | null;
  /** null = خودکار از نماد */
  precision: number | null;
  status: {
    /** symbol logo in the status line */
    logo: boolean;
    /** title block (name, interval, source) */
    symbol: boolean; titleMode: TitleMode; marketStatus: boolean;
    ohlc: boolean; change: boolean; volume: boolean;
    indTitles: boolean; indArgs: boolean; indValues: boolean;
  };
  scale: {
    side: "right" | "left"; mode: ScaleMode;
    /** the %, log and auto buttons in the bottom toolbar */
    buttons: boolean;
    /** symbol name next to the last price label */
    nameLabel: boolean; lastLabel: boolean; closeTimer: boolean;
  };
  canvas: {
    bgType: "solid" | "gradient";
    bg1: string | null; bg2: string | null;
    vGrid: boolean; vGridColor: string | null;
    hGrid: boolean; hGridColor: string | null;
    crossColor: string | null; crossStyle: LineStyleName;
    textColor: string | null; fontSize: number;
    watermark: boolean; wmColor: string | null;
    crossOn: boolean;
    /** axis and pane separator lines */
    linesColor: string | null;
    /** top and bottom margins in percent of the pane, right margin in bars */
    marginTop: number; marginBottom: number; marginRight: number;
  };
  magnet: MagnetMode;
  /** ابزارهای ترسیم محبوب (نوار شناور روی چارت) */
  drawFavorites: DrawingTool[];
  /** جای نوار محبوب‌ها به‌صورت نسبت 0 تا 1 از فضای چارت؛ null = جای پیش‌فرض */
  favBarPos: FloatPos | null;
  /** نمایش نوار محبوب‌ها */
  favBarShow: boolean;
};

/** پالت پیش‌فرض فعلی TradingView (بالا/پایین)؛ رنگ‌های قدیمی lightweight-charts در normalize به این مهاجرت می‌کنن */
export const UP = "#089981";
export const DOWN = "#F23645";
const OLD_UP = "#26a69a";
const OLD_DOWN = "#ef5350";
const migrateCol = (v: string): string => (v.toLowerCase() === OLD_UP ? UP : v.toLowerCase() === OLD_DOWN ? DOWN : v);

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  candle: { bodyOn: true, borderOn: true, wickOn: true, upBody: UP, downBody: DOWN, upBorder: UP, downBorder: DOWN, upWick: UP, downWick: DOWN, colorByPrev: false },
  lineColor: null,
  precision: null,
  status: { logo: true, symbol: true, titleMode: "description", marketStatus: true, ohlc: true, change: true, volume: true, indTitles: true, indArgs: true, indValues: true },
  scale: { side: "right", mode: "auto", buttons: true, nameLabel: false, lastLabel: true, closeTimer: true },
  canvas: {
    bgType: "solid", bg1: null, bg2: null, vGrid: true, vGridColor: null, hGrid: true, hGridColor: null, crossOn: true, crossColor: null, crossStyle: "dashed",
    textColor: null, fontSize: 12, watermark: false, wmColor: null, linesColor: null, marginTop: 8, marginBottom: 8, marginRight: 6,
  },
  magnet: "off",
  drawFavorites: [],
  favBarPos: null,
  favBarShow: true,
};

/** بازنشانی ظاهر چارت بدون پاک‌کردن ابزارهای محبوب و جای نوارشون */
export function resetAppearance(cur: ChartSettings): ChartSettings {
  return { ...DEFAULT_CHART_SETTINGS, drawFavorites: cur.drawFavorites, favBarPos: cur.favBarPos, favBarShow: cur.favBarShow };
}

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i;
export const isColor = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && COLOR_RE.test(v.trim());
const col = (v: unknown, d: string): string => (isColor(v) ? v.trim() : d);
const colN = (v: unknown, d: string | null): string | null => (v === null ? null : isColor(v) ? v.trim() : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const pick = <T extends string>(v: unknown, all: readonly T[], d: T): T => ((all as readonly string[]).includes(v as string) ? (v as T) : d);

export function normalizeChartSettings(raw: unknown): ChartSettings {
  const d = DEFAULT_CHART_SETTINGS;
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown> | unknown>;
  const o = (k: string) => ((r[k] && typeof r[k] === "object" ? r[k] : {}) as Record<string, unknown>);
  const c = o("candle"), s = o("status"), sc = o("scale"), cv = o("canvas");
  return {
    candle: {
      bodyOn: bool(c.bodyOn, d.candle.bodyOn), borderOn: bool(c.borderOn, d.candle.borderOn), wickOn: bool(c.wickOn, d.candle.wickOn),
      upBody: migrateCol(col(c.upBody, d.candle.upBody)), downBody: migrateCol(col(c.downBody, d.candle.downBody)),
      upBorder: migrateCol(col(c.upBorder, d.candle.upBorder)), downBorder: migrateCol(col(c.downBorder, d.candle.downBorder)),
      upWick: migrateCol(col(c.upWick, d.candle.upWick)), downWick: migrateCol(col(c.downWick, d.candle.downWick)),
      colorByPrev: bool(c.colorByPrev, false),
    },
    lineColor: colN((r as { lineColor?: unknown }).lineColor, null),
    precision: typeof (r as { precision?: unknown }).precision === "number" ? Math.round(num((r as { precision?: unknown }).precision, 4, 0, 8)) : null,
    status: {
      logo: bool(s.logo, true), symbol: bool(s.symbol, true), titleMode: pick(s.titleMode, ["description", "ticker"] as const, "description"), marketStatus: bool(s.marketStatus, true),
      ohlc: bool(s.ohlc, true), change: bool(s.change, true), volume: bool(s.volume, true),
      indTitles: bool(s.indTitles, true), indArgs: bool(s.indArgs, true), indValues: bool(s.indValues, true),
    },
    scale: {
      side: pick(sc.side, ["right", "left"] as const, "right"), mode: pick(sc.mode, ["auto", "log", "percent"] as const, "auto"),
      buttons: bool(sc.buttons, true), nameLabel: bool(sc.nameLabel, false), lastLabel: bool(sc.lastLabel, true), closeTimer: bool(sc.closeTimer, true),
    },
    canvas: {
      bgType: pick(cv.bgType, ["solid", "gradient"] as const, "solid"), bg1: colN(cv.bg1, null), bg2: colN(cv.bg2, null),
      vGrid: bool(cv.vGrid, true), vGridColor: colN(cv.vGridColor, null), hGrid: bool(cv.hGrid, true), hGridColor: colN(cv.hGridColor, null),
      crossColor: colN(cv.crossColor, null), crossStyle: pick(cv.crossStyle, ["solid", "dashed", "dotted"] as const, "dashed"),
      textColor: colN(cv.textColor, null), fontSize: cv.fontSize === 11 ? 12 : Math.round(num(cv.fontSize, 12, 9, 16)), watermark: bool(cv.watermark, false),
      wmColor: colN(cv.wmColor, null), crossOn: bool(cv.crossOn, true), linesColor: colN(cv.linesColor, null),
      marginTop: Math.round(num(cv.marginTop, 8, 0, 40)), marginBottom: Math.round(num(cv.marginBottom, 8, 0, 40)), marginRight: Math.round(num(cv.marginRight, 6, 0, 50)),
    },
    magnet: pick((r as { magnet?: unknown }).magnet, ["off", "weak", "strong"] as const, "off"),
    drawFavorites: sanitizeFavorites((r as { drawFavorites?: unknown }).drawFavorites),
    favBarPos: sanitizeFloatPos((r as { favBarPos?: unknown }).favBarPos),
    favBarShow: bool((r as { favBarShow?: unknown }).favBarShow, true),
  };
}

/** رنگ hex/rgba را به rgba با آلفای جدید می‌بره (برای اسلایدر شفافیت) */
export function parseColor(c: string): { hex: string; alpha: number } {
  const m = c.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split("").map((x) => x + x).join("");
    const a = h.length === 8 ? Math.round((parseInt(h.slice(6), 16) / 255) * 100) / 100 : 1;
    return { hex: `#${h.slice(0, 6).toLowerCase()}`, alpha: a };
  }
  const r = c.trim().match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?\s*\)$/i);
  if (r) {
    const hx = [r[1], r[2], r[3]].map((x) => Math.max(0, Math.min(255, Number(x))).toString(16).padStart(2, "0")).join("");
    return { hex: `#${hx}`, alpha: r[4] != null ? Math.max(0, Math.min(1, Number(r[4]))) : 1 };
  }
  return { hex: "#000000", alpha: 1 };
}
export function composeColor(hex: string, alpha: number): string {
  const { hex: h } = parseColor(hex);
  if (alpha >= 0.995) return h;
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.round(alpha * 100) / 100})`;
}

/** رنگ‌های نهایی کندل با احترام به کلیدهای روشن/خاموش (خاموش = شفاف) */
export function candleColors(s: ChartSettings) {
  const c = s.candle;
  const T = "rgba(0,0,0,0)";
  return {
    upColor: c.bodyOn ? c.upBody : T, downColor: c.bodyOn ? c.downBody : T,
    borderUpColor: c.borderOn ? c.upBorder : T, borderDownColor: c.borderOn ? c.downBorder : T,
    wickUpColor: c.wickOn ? c.upWick : T, wickDownColor: c.wickOn ? c.downWick : T,
  };
}

/** گرادیان/رنگ پس‌زمینه برای لایه‌ی پشت چارت؛ null = تم */
export function backgroundCss(s: ChartSettings): string | null {
  const { bgType, bg1, bg2 } = s.canvas;
  if (!bg1 && !bg2) return null;
  if (bgType === "gradient") return `linear-gradient(180deg, ${bg1 ?? bg2}, ${bg2 ?? bg1})`;
  return bg1 ?? bg2;
}

/** per-bar colors when "color bars based on previous close" is on: up when close >= previous close (the first bar compares with its own open) */
export function prevCloseColors(bars: { open: number; close: number }[], i: number, s: ChartSettings) {
  const cc = candleColors(s);
  const ref = i > 0 ? bars[i - 1].close : bars[i].open;
  const up = bars[i].close >= ref;
  return up
    ? { color: cc.upColor, borderColor: cc.borderUpColor, wickColor: cc.wickUpColor, barColor: s.candle.upBody }
    : { color: cc.downColor, borderColor: cc.borderDownColor, wickColor: cc.wickDownColor, barColor: s.candle.downBody };
}

// ── الگوهای تنظیمات (فقط همین دستگاه) ─────────────────────────────
export type AppearanceTemplate = Pick<ChartSettings, "candle" | "lineColor" | "precision" | "status" | "scale" | "canvas">;
export type NamedAppearance = { name: string; settings: AppearanceTemplate };
export const APPEARANCE_TEMPLATES_KEY = "arion:proChartSettingsTpl";
export const MAX_APPEARANCE_TEMPLATES = 30;
export const MAX_APPEARANCE_NAME = 40;

export function appearanceOf(s: ChartSettings): AppearanceTemplate {
  return { candle: s.candle, lineColor: s.lineColor, precision: s.precision, status: s.status, scale: s.scale, canvas: s.canvas };
}
/** apply a template on top of the current settings; favorites, their bar and the magnet are not part of a template */
export function applyAppearance(cur: ChartSettings, tpl: AppearanceTemplate): ChartSettings {
  return normalizeChartSettings({ ...cur, ...tpl });
}
export function cleanAppearanceName(raw: unknown): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, MAX_APPEARANCE_NAME) : "";
}
const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
export function sanitizeAppearanceTemplates(raw: unknown): NamedAppearance[] {
  if (!Array.isArray(raw)) return [];
  const out: NamedAppearance[] = [];
  for (const it of raw) {
    if (!it || typeof it !== "object") continue;
    const name = cleanAppearanceName((it as { name?: unknown }).name);
    if (!name || out.some((x) => sameName(x.name, name))) continue;
    out.push({ name, settings: appearanceOf(normalizeChartSettings((it as { settings?: unknown }).settings)) });
    if (out.length >= MAX_APPEARANCE_TEMPLATES) break;
  }
  return out;
}
/** add or replace by name (case-insensitive); an empty name changes nothing */
export function upsertAppearance(list: NamedAppearance[], name: string, s: ChartSettings): NamedAppearance[] {
  const n = cleanAppearanceName(name);
  if (!n) return list;
  const entry = { name: n, settings: appearanceOf(s) };
  const i = list.findIndex((x) => sameName(x.name, n));
  if (i >= 0) return list.map((x, j) => (j === i ? entry : x));
  return [...list, entry].slice(-MAX_APPEARANCE_TEMPLATES);
}
export function removeAppearance(list: NamedAppearance[], name: string): NamedAppearance[] {
  return list.filter((x) => !sameName(x.name, name));
}
export function loadAppearanceTemplates(): NamedAppearance[] {
  try { return sanitizeAppearanceTemplates(JSON.parse(localStorage.getItem(APPEARANCE_TEMPLATES_KEY) || "[]")); } catch { return []; }
}
export function saveAppearanceTemplates(list: NamedAppearance[]): void {
  try { localStorage.setItem(APPEARANCE_TEMPLATES_KEY, JSON.stringify(list)); } catch { /* optional */ }
}
