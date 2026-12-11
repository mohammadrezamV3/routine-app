// هندسه‌ی خالص ابزارهای ترسیم چارت حرفه‌ای: تبدیل زمان/قیمت به شکل‌های پیکسلی،
// تشخیص برخورد، فیبوناچی، اندازه‌گیری، پوزیشن. بدون DOM و canvas (تست‌دار).
import type { Candle, Drawing, DrawingTool, DrawPoint } from "@/lib/marketData/types";
import { statsConfig, statsLines } from "./drawStats";
import { extendOf, levelColor, levelsOf, lineStyleOf } from "./drawStyle";

export type Pt = { x: number; y: number };
export type Bounds = { w: number; h: number };
export type Mapper = { x: (t: number) => number | null; y: (p: number) => number | null };
export type Ctx = {
  m: Mapper;
  b: Bounds;
  digits: number;
  pip: number;
  /** زمان → اندیس کسری کندل */
  idx: (t: number) => number;
  tfSec: number;
};

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
export const FIB_EXT_LEVELS = [0, 0.382, 0.618, 1, 1.272, 1.618, 2.618];
const WIN = "#089981";
const LOSS = "#F23645";
export const TV_BLUE = "#2962FF";

/** تعداد نقطه‌ی لازم برای ساخت هر ابزار (brush = رها، با کشیدن) */
export const TOOL_POINTS: Record<DrawingTool, number> = {
  trend: 2, ray: 2, extended: 2, hline: 1, vline: 1, hray: 1, channel: 3, rect: 2, ellipse: 2, triangle: 3,
  fib: 2, fibExt: 3, pitchfork: 3, long: 2, short: 2, measure: 2, text: 1, arrow: 2, brush: 0, pricenote: 1,
  infoline: 2, crossline: 1, trendangle: 2, flattop: 3, fibtime: 2, fibcircles: 2, abcd: 4, xabcd: 5,
  daterange: 2, pricerange: 2, datepricerange: 2, highlighter: 0, arrowup: 1, arrowdown: 1,
  circle: 2, path: 2, polyline: 2, note: 1, callout: 2, pricelabel: 1, flag: 1, eraser: 0,
};
/** ابزارهایی که با کلیک‌های پشت‌سرهم ساخته می‌شن و با دابل‌کلیک/Enter تموم می‌شن (حداقل TOOL_POINTS نقطه) */
export const MULTI_TOOLS: DrawingTool[] = ["path", "polyline"];
export const isMultiTool = (t: DrawingTool) => MULTI_TOOLS.includes(t);
/** ابزارهای رها (کشیدن آزاد) */
export const isFreehand = (t: DrawingTool) => t === "brush" || t === "highlighter";
/** رنگ پیش‌فرض هر ابزار (مثل تریدینگ‌ویو) */
export const TOOL_DEFAULT_COLOR: Partial<Record<DrawingTool, string>> = {
  rect: "#9C27B0", circle: "#9C27B0", ellipse: "#9C27B0", triangle: "#9C27B0", polyline: "#9C27B0",
  arrowup: "#089981", arrowdown: "#F23645", note: "#F9A825", callout: "#2962FF", flag: "#2962FF",
  daterange: "#2962FF", pricerange: "#2962FF", datepricerange: "#2962FF", highlighter: "#FFEB3B",
  fib: "#787B86", fibExt: "#787B86", fibtime: "#787B86", fibcircles: "#787B86",
  abcd: "#089981", xabcd: "#089981", pricelabel: "#2962FF", pricenote: "#2962FF", text: "#2962FF",
};

// ── تبدیل زمان ↔ اندیس (کندل‌ها یکنواخت فرض می‌شن بیرون از بازه) ───────────
export function timeToIndex(times: number[], tfSec: number, t: number): number {
  const n = times.length;
  if (!n) return 0;
  if (t >= times[n - 1]) return n - 1 + (t - times[n - 1]) / tfSec;
  if (t <= times[0]) return (t - times[0]) / tfSec;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
  const span = times[hi] - times[lo];
  return lo + (span > 0 ? (t - times[lo]) / span : 0);
}

export function indexToTime(times: number[], tfSec: number, idx: number): number {
  const n = times.length;
  if (!n) return 0;
  if (idx >= n - 1) return Math.round(times[n - 1] + (idx - (n - 1)) * tfSec);
  if (idx <= 0) return Math.round(times[0] + idx * tfSec);
  const lo = Math.floor(idx);
  const f = idx - lo;
  return Math.round(times[lo] + (times[lo + 1] - times[lo]) * f);
}

// ── فیبوناچی ──────────────────────────────────────
export const fibPrice = (p1: number, p2: number, level: number) => p2 + (p1 - p2) * level;
export const fibExtPrice = (p1: number, p2: number, p3: number, level: number) => p3 + (p2 - p1) * level;

// ── پایه‌ها ───────────────────────────────────────
export function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function pointInPoly(p: Pt, pts: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** امتداد پاره‌خط از a به سمت b (و در حالت both از b به سمت a) */
export function extendSeg(a: Pt, b: Pt, mode: "none" | "fwd" | "both", reach: number): [Pt, Pt] {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0 || mode === "none") return [a, b];
  const ux = dx / len, uy = dy / len;
  const end = { x: a.x + ux * reach, y: a.y + uy * reach };
  const start = mode === "both" ? { x: a.x - ux * reach, y: a.y - uy * reach } : a;
  return [start, end];
}

/** ساده‌سازی Ramer-Douglas-Peucker؛ اندیس نقطه‌های نگه‌داشته‌شده */
export function simplifyRDP(pts: Pt[], eps: number): number[] {
  if (pts.length <= 2) return pts.map((_, i) => i);
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let max = 0, mi = -1;
    for (let i = s + 1; i < e; i++) {
      const d = distToSeg(pts[i], pts[s], pts[e]);
      if (d > max) { max = d; mi = i; }
    }
    if (mi >= 0 && max > eps) { keep[mi] = true; stack.push([s, mi], [mi, e]); }
  }
  const out: number[] = [];
  keep.forEach((k, i) => { if (k) out.push(i); });
  return out;
}

/** مغناطیس: نزدیک‌ترین قیمت O/H/L/C همان کندل به y اشاره‌گر */
export function snapOHLC(c: Candle, py: number, yOf: (p: number) => number | null, maxDist = Infinity): number | null {
  let best: number | null = null, bd = Infinity;
  for (const p of [c.open, c.high, c.low, c.close]) {
    const y = yOf(p);
    if (y == null) continue;
    const d = Math.abs(y - py);
    if (d < bd) { bd = d; best = p; }
  }
  return best != null && bd <= maxDist ? best : null;
}

// ── آمار اندازه‌گیری و پوزیشن ─────────────────────────
export function fmtDuration(sec: number): string {
  const s = Math.abs(Math.round(sec));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function measureInfo(p1: DrawPoint, p2: DrawPoint, ctx: Pick<Ctx, "idx" | "pip">) {
  const dp = p2.price - p1.price;
  return {
    bars: Math.round(ctx.idx(p2.time) - ctx.idx(p1.time)),
    seconds: p2.time - p1.time,
    dp,
    pct: p1.price ? (dp / p1.price) * 100 : 0,
    pips: ctx.pip ? dp / ctx.pip : 0,
  };
}

export function positionInfo(pts: DrawPoint[], pip: number) {
  const entry = pts[0].price, tp = pts[1].price, sl = (pts[2] ?? pts[1]).price;
  const reward = Math.abs(tp - entry), risk = Math.abs(entry - sl);
  return {
    entry, tp, sl,
    rr: risk > 0 ? reward / risk : 0,
    tpPips: pip ? reward / pip : 0, slPips: pip ? risk / pip : 0,
    tpPct: entry ? (reward / entry) * 100 : 0, slPct: entry ? (risk / entry) * 100 : 0,
  };
}

// ── شکل‌ها ────────────────────────────────────────
type Look = { color?: string; w?: number; dash?: boolean | "dot"; alpha?: number };
export type Shape =
  | ({ k: "seg"; a: Pt; b: Pt } & Look)
  | ({ k: "poly"; pts: Pt[]; close?: boolean; fill?: boolean; fillAlpha?: number; fillColor?: string; hitFill?: boolean } & Look)
  | ({ k: "rect"; x: number; y: number; w2: number; h2: number; fillColor?: string; fillAlpha?: number; noStroke?: boolean } & Look)
  | ({ k: "ell"; cx: number; cy: number; rx: number; ry: number; fillAlpha?: number; fillColor?: string } & Look)
  | { k: "label"; x: number; y: number; text: string; align?: "start" | "middle" | "end"; baseline?: "top" | "middle" | "bottom"; box?: boolean; bg?: string; fg?: string; size?: number; bold?: boolean; italic?: boolean; plain?: boolean };

export function labelBox(s: Extract<Shape, { k: "label" }>): { x: number; y: number; w: number; h: number } {
  const size = s.size ?? 12;
  const lines = s.text.split("\n");
  const w = Math.max(...lines.map((l) => l.length)) * size * 0.58 + 12;
  const h = lines.length * (size + 4) + 4;
  let x = s.x;
  if (s.align === "middle") x -= w / 2; else if (s.align === "end") x -= w;
  let y = s.y;
  if (s.baseline === "middle") y -= h / 2; else if (s.baseline === "bottom") y -= h;
  return { x, y, w, h };
}

export const STATS_BG = "rgba(30,30,30,.94)";
const fp = (v: number, d: number) => v.toFixed(d);

function pxPt(c: Ctx, p: DrawPoint): Pt | null {
  const x = c.m.x(p.time), y = c.m.y(p.price);
  return x == null || y == null ? null : { x, y };
}

const TV_GREY = "#787B86";
const arrowHead = (tip: Pt, from: Pt, size: number, color: string): Shape => {
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  return { k: "poly", close: true, fill: true, fillAlpha: 1, color, w: 1, pts: [tip, { x: tip.x - size * Math.cos(ang - 0.42), y: tip.y - size * Math.sin(ang - 0.42) }, { x: tip.x - size * Math.cos(ang + 0.42), y: tip.y - size * Math.sin(ang + 0.42) }] };
};
export const FIB_NUMS = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
const fmtPct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

export function buildShapes(d: Drawing, c: Ctx): Shape[] {
  const reach = (c.b.w + c.b.h) * 3 + 2000;
  const st = d.style ?? {};
  const tool = d.tool;
  const color = st.color ?? TOOL_DEFAULT_COLOR[tool] ?? TV_BLUE;
  const w = st.width ?? (tool === "highlighter" ? 2 : 1);
  const ls = lineStyleOf(st);
  const dash: Look["dash"] = ls === "dashed" ? true : ls === "dotted" ? "dot" : undefined;
  const look: Look = { color, w, dash };
  const fillOn = st.fillOn !== false;
  /** رنگ پرکردن: انتخاب کاربر (با شفافیت خودش) یا رنگ خط با شفافیت پیش‌فرض */
  const fillOf = (defAlpha: number): { fillColor?: string; fillAlpha: number } =>
    !fillOn ? { fillAlpha: 0 } : st.fill ? { fillColor: st.fill, fillAlpha: 1 } : { fillColor: color, fillAlpha: defAlpha };
  const pts = d.points;
  const out: Shape[] = [];

  const txtSize = st.fontSize ?? 12;
  const txtCol = st.textColor ?? color;
  const txt = (x: number, y: number, align: "start" | "middle" | "end", baseline: "top" | "middle" | "bottom"): Shape[] =>
    st.text ? [{ k: "label", x, y, text: st.text, align, baseline, size: txtSize, fg: txtCol, bold: st.bold, italic: st.italic, plain: true }] : [];
  if (tool === "hline") {
    const y = c.m.y(pts[0].price);
    return y == null ? [] : [{ k: "seg", a: { x: 0, y }, b: { x: c.b.w, y }, ...look }, ...txt(c.b.w / 2, y - 3, "middle", "bottom")];
  }
  if (tool === "vline") {
    const x = c.m.x(pts[0].time);
    return x == null ? [] : [{ k: "seg", a: { x, y: 0 }, b: { x, y: c.b.h }, ...look }];
  }
  if (tool === "crossline") {
    const x = c.m.x(pts[0].time), y = c.m.y(pts[0].price);
    if (x == null || y == null) return [];
    return [{ k: "seg", a: { x, y: 0 }, b: { x, y: c.b.h }, ...look }, { k: "seg", a: { x: 0, y }, b: { x: c.b.w, y }, ...look }];
  }

  const P: Pt[] = [];
  for (const p of pts) { const q = pxPt(c, p); if (!q) return []; P.push(q); }
  if (!P.length) return [];
  const [a, b, e] = P;
  const mid = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;

  switch (tool) {
    case "hray":
      out.push({ k: "seg", a, b: { x: c.b.w, y: a.y }, ...look });
      out.push(...txt((a.x + c.b.w) / 2, a.y - 3, "middle", "bottom"));
      break;
    case "trend": case "ray": case "extended": case "infoline": case "trendangle": {
      const ex = extendOf(tool, st);
      const [s, t] = extendSeg(a, b, ex.l && ex.r ? "both" : ex.r ? "fwd" : "none", reach);
      let l0 = s, l1 = t;
      if (ex.l && !ex.r) { const [, left] = extendSeg(b, a, "fwd", reach); l0 = left; l1 = b; }
      out.push({ k: "seg", a: l0, b: l1, ...look });
      const left = a.x <= b.x ? a : b, right = a.x <= b.x ? b : a;
      const hs = 8 + w * 2;
      if (st.leftEnd === "arrow" && !ex.l) out.push(arrowHead(left, right, hs, color));
      if (st.rightEnd === "arrow" && !ex.r) out.push(arrowHead(right, left, hs, color));
      if (st.midPoint) out.push({ k: "ell", cx: mid.x, cy: mid.y, rx: 3.5, ry: 3.5, fillAlpha: 1, fillColor: color, color, w: 1 });
      if (tool !== "infoline" && tool !== "trendangle") out.push(...txt(mid.x, mid.y - 4, "middle", "bottom"));
      if (tool === "trendangle") {
        const sgn = b.x >= a.x ? 1 : -1;
        out.push({ k: "seg", a, b: { x: a.x + sgn * Math.max(60, Math.abs(b.x - a.x)), y: a.y }, color, w: 1, dash: true, alpha: 0.7 });
        const th = Math.atan2(a.y - b.y, Math.abs(b.x - a.x));
        const R = 30, arc: Pt[] = [];
        for (let i = 0; i <= 14; i++) { const t2 = (th * i) / 14; arc.push({ x: a.x + sgn * R * Math.cos(t2), y: a.y - R * Math.sin(t2) }); }
        out.push({ k: "poly", pts: arc, color, w: 1 });
      }
      {
        const sc = statsConfig(tool, st);
        if (sc.mode !== "hidden") {
          const lp = a.x <= b.x ? pts[0] : pts[1], rp = a.x <= b.x ? pts[1] : pts[0];
          const angleDeg = (Math.atan2(left.y - right.y, Math.max(Math.abs(right.x - left.x), 1e-6)) * 180) / Math.PI;
          const lines = statsLines(sc.mode, sc.flags, { p1: lp, p2: rp, idx: c.idx, pip: c.pip, digits: c.digits, angleDeg });
          if (lines.length) {
            const lab: Extract<Shape, { k: "label" }> = { k: "label", x: right.x + 10, y: right.y, text: lines.join("\n"), align: "start", baseline: "middle", size: 11, box: true, bg: STATS_BG, fg: "#fff" };
            const bx = labelBox(lab);
            // no room on the right of the line end: put the label above (or below) the end, right-aligned, kept inside the pane
            if (bx.x + bx.w > c.b.w - 2) {
              lab.align = "end"; lab.x = Math.max(bx.w + 2, right.x + 6); lab.baseline = "bottom"; lab.y = right.y - 12;
              if (labelBox(lab).y < 2) { lab.baseline = "top"; lab.y = right.y + 12; }
            }
            const fb = labelBox(lab);
            if (fb.y + fb.h > c.b.h - 2) lab.y -= fb.y + fb.h - (c.b.h - 2);
            if (labelBox(lab).y < 2) lab.y += 2 - labelBox(lab).y;
            out.push(lab);
          }
        }
      }
      break;
    }
    case "arrow": {
      out.push({ k: "seg", a, b, ...look });
      out.push(arrowHead(b, a, 9 + w * 2, color));
      break;
    }
    case "rect": out.push({ k: "rect", x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w2: Math.abs(b.x - a.x), h2: Math.abs(b.y - a.y), ...fillOf(0.2), ...look }, ...txt(mid.x, mid.y, "middle", "middle")); break;
    case "ellipse": out.push({ k: "ell", cx: mid.x, cy: mid.y, rx: Math.abs(b.x - a.x) / 2, ry: Math.abs(b.y - a.y) / 2, ...fillOf(0.2), ...look }, ...txt(mid.x, mid.y, "middle", "middle")); break;
    case "circle": { const r = Math.hypot(b.x - a.x, b.y - a.y); out.push({ k: "ell", cx: a.x, cy: a.y, rx: r, ry: r, ...fillOf(0.2), ...look }, ...txt(a.x, a.y, "middle", "middle")); break; }
    case "triangle": out.push({ k: "poly", pts: [a, b, e ?? b], close: true, fill: true, hitFill: true, ...fillOf(0.2), ...look }); break;
    case "brush": out.push({ k: "poly", pts: P, ...look }); break;
    case "highlighter": out.push({ k: "poly", pts: P, color, w: Math.max(1, w) * 5, alpha: 0.4 }); break;
    case "polyline": out.push({ k: "poly", pts: P, close: false, fill: st.fillOn === true, hitFill: st.fillOn === true, ...fillOf(0.2), ...look }); break;
    case "path": {
      out.push({ k: "poly", pts: P, ...look });
      if (P.length >= 2) out.push(arrowHead(P[P.length - 1], P[P.length - 2], 9 + w * 2, color));
      break;
    }
    case "channel": {
      const third = e ?? b;
      const baseY = Math.abs(b.x - a.x) < 1e-6 ? a.y : a.y + ((b.y - a.y) * (third.x - a.x)) / (b.x - a.x);
      const off = third.y - baseY;
      const a2 = { x: a.x, y: a.y + off }, b2 = { x: b.x, y: b.y + off };
      out.push({ k: "poly", pts: [a, b, b2, a2], close: true, fill: true, color, w: 0, ...fillOf(0.1) });
      out.push({ k: "seg", a, b, ...look }, { k: "seg", a: a2, b: b2, ...look });
      out.push({ k: "seg", a: { x: a.x, y: a.y + off / 2 }, b: { x: b.x, y: b.y + off / 2 }, color, w: 1, dash: true, alpha: 0.6 });
      break;
    }
    case "flattop": {
      const third = e ?? b;
      out.push({ k: "poly", pts: [a, b, { x: b.x, y: third.y }, { x: a.x, y: third.y }], close: true, fill: true, color, w: 0, ...fillOf(0.2) });
      out.push({ k: "seg", a, b, ...look }, { k: "seg", a: { x: a.x, y: third.y }, b: { x: b.x, y: third.y }, ...look });
      break;
    }
    case "fib": {
      const xa = Math.min(a.x, b.x), xb = Math.max(a.x, b.x);
      const xl = st.extL ? -reach : xa, xr = st.extR ? reach : xb;
      const pA = st.reverse ? pts[1].price : pts[0].price, pB = st.reverse ? pts[0].price : pts[1].price;
      const lv = levelsOf(tool, st).map((l, i) => ({ ...l, y: c.m.y(fibPrice(pA, pB, l.v)), col: levelColor(l, i) })).filter((l) => l.on);
      const lw = st.lvlWidth ?? 1;
      const lstyle = st.lvlStyle === "dashed" ? true : st.lvlStyle === "dotted" ? ("dot" as const) : undefined;
      for (let i = 0; i < lv.length - 1; i++) {
        const y1 = lv[i].y, y2 = lv[i + 1].y;
        if (y1 == null || y2 == null || !fillOn) continue;
        out.push({ k: "rect", x: xl, y: Math.min(y1, y2), w2: xr - xl, h2: Math.abs(y2 - y1), fillColor: lv[i + 1].col, fillAlpha: st.bgAlpha ?? 0.1, noStroke: true });
      }
      const left = st.lblSide !== "right";
      for (const L of lv) {
        if (L.y == null) continue;
        out.push({ k: "seg", a: { x: xl, y: L.y }, b: { x: xr, y: L.y }, color: L.col, w: lw, dash: lstyle });
        const lvText = st.lvlMode === "percents" ? `${+(L.v * 100).toFixed(1)}%` : String(L.v);
        const price = fibPrice(pA, pB, L.v);
        out.push({ k: "label", x: left ? Math.max(xl, xa) - 4 : Math.min(xr, xb) + 4, y: L.y, text: st.showPrices === false ? lvText : `${lvText} (${fp(price, c.digits)})`, align: left ? "end" : "start", baseline: "middle", size: 12, fg: L.col, plain: true });
      }
      if (st.fibTrend !== false) out.push({ k: "seg", a, b, color: st.fibTrendColor ?? TV_GREY, w: 1, dash: true });
      break;
    }
    case "fibExt": {
      const third = e ?? b;
      const xa = Math.min(a.x, b.x, third.x), xb = Math.max(a.x, b.x, third.x) + 80;
      const lw = st.lvlWidth ?? 1;
      const lstyle = st.lvlStyle === "dashed" ? true : st.lvlStyle === "dotted" ? ("dot" as const) : undefined;
      const left = st.lblSide !== "right";
      const lvs = levelsOf(tool, st).map((l, i) => ({ ...l, i, price: fibExtPrice(pts[0].price, pts[1].price, (pts[2] ?? pts[1]).price, l.v) })).filter((l) => l.on);
      const ys = lvs.map((l) => c.m.y(l.price));
      if (fillOn) for (let i = 0; i < lvs.length - 1; i++) {
        const y1 = ys[i], y2 = ys[i + 1];
        if (y1 == null || y2 == null) continue;
        out.push({ k: "rect", x: xa, y: Math.min(y1, y2), w2: xb - xa, h2: Math.abs(y2 - y1), fillColor: levelColor(lvs[i + 1], lvs[i + 1].i), fillAlpha: st.bgAlpha ?? 0.1, noStroke: true });
      }
      lvs.forEach((l, k) => {
        const y = ys[k];
        if (y == null) return;
        const col = levelColor(l, l.i);
        out.push({ k: "seg", a: { x: xa, y }, b: { x: xb, y }, color: col, w: lw, dash: lstyle });
        const lvText = st.lvlMode === "percents" ? `${+(l.v * 100).toFixed(1)}%` : String(l.v);
        out.push({ k: "label", x: left ? xa - 4 : xb + 4, y, text: st.showPrices === false ? lvText : `${lvText} (${fp(l.price, c.digits)})`, align: left ? "end" : "start", baseline: "middle", size: 12, fg: col, plain: true });
      });
      if (st.fibTrend !== false) out.push({ k: "seg", a, b, color: st.fibTrendColor ?? TV_GREY, w: 1, dash: true }, { k: "seg", a: b, b: third, color: st.fibTrendColor ?? TV_GREY, w: 1, dash: true });
      break;
    }
    case "fibtime": {
      const dt = pts[1].time - pts[0].time;
      if (!dt) break;
      for (const n of FIB_NUMS) {
        const x = c.m.x(pts[0].time + n * dt);
        if (x == null || x < -50 || x > c.b.w + 50) continue;
        out.push({ k: "seg", a: { x, y: 0 }, b: { x, y: c.b.h }, color, w: 1, alpha: 0.9 });
        out.push({ k: "label", x: x + 3, y: 14, text: String(n), align: "start", baseline: "middle", size: 11, fg: color, plain: true });
      }
      out.push({ k: "seg", a, b: { x: b.x, y: a.y }, color: TV_GREY, w: 1, dash: true });
      break;
    }
    case "fibcircles": {
      const r = Math.hypot(b.x - a.x, b.y - a.y);
      levelsOf(tool, st).forEach((l, i) => {
        if (!l.on) return;
        const col = levelColor(l, i);
        out.push({ k: "ell", cx: a.x, cy: a.y, rx: Math.max(0.5, r * l.v), ry: Math.max(0.5, r * l.v), fillAlpha: fillOn ? 0.04 : 0, fillColor: col, color: col, w: 1 });
      });
      if (st.fibTrend !== false) out.push({ k: "seg", a, b, color: st.fibTrendColor ?? TV_GREY, w: 1, dash: true });
      break;
    }
    case "pitchfork": {
      const t2 = e ?? b;
      const mid2 = { x: (b.x + t2.x) / 2, y: (b.y + t2.y) / 2 };
      const dir = { x: mid2.x - a.x, y: mid2.y - a.y };
      const len = Math.hypot(dir.x, dir.y) || 1;
      const k = reach / len;
      const far = (p: Pt): Pt => ({ x: p.x + dir.x * k, y: p.y + dir.y * k });
      out.push({ k: "poly", pts: [b, far(b), far(t2), t2], close: true, fill: true, color, w: 0, ...fillOf(0.08) });
      out.push({ k: "seg", a, b: far(a), ...look });
      out.push({ k: "seg", a: b, b: far(b), ...look }, { k: "seg", a: t2, b: far(t2), ...look });
      out.push({ k: "seg", a: b, b: t2, color, w: 1, dash: true });
      break;
    }
    case "abcd": case "xabcd": {
      const labels = tool === "abcd" ? ["A", "B", "C", "D"] : ["X", "A", "B", "C", "D"];
      const n = labels.length;
      if (P.length < n) break;
      if (tool === "xabcd" && fillOn) {
        out.push({ k: "poly", pts: [P[0], P[1], P[2]], close: true, fill: true, color, w: 0, fillAlpha: 0.14 });
        out.push({ k: "poly", pts: [P[2], P[3], P[4]], close: true, fill: true, color, w: 0, fillAlpha: 0.14 });
      }
      out.push({ k: "poly", pts: P.slice(0, n), ...look });
      const ratio = (u: number, v: number, x: number, y: number) => {
        const d1 = Math.abs(pts[v].price - pts[u].price), d2 = Math.abs(pts[y].price - pts[x].price);
        return d1 ? +(d2 / d1).toFixed(3) : 0;
      };
      const dashLine = (i: number, j: number, text: string) => {
        out.push({ k: "seg", a: P[i], b: P[j], color, w: 1, dash: true, alpha: 0.8 });
        out.push({ k: "label", x: (P[i].x + P[j].x) / 2, y: (P[i].y + P[j].y) / 2, text, align: "middle", baseline: "middle", size: 11, box: true, bg: color, fg: "#fff" });
      };
      dashLine(0, 2, String(ratio(0, 1, 1, 2)));
      dashLine(1, 3, String(ratio(1, 2, 2, 3)));
      if (tool === "xabcd") { dashLine(2, 4, String(ratio(2, 3, 3, 4))); dashLine(0, 4, String(ratio(0, 1, 4, 3))); }
      P.slice(0, n).forEach((q, i) => {
        const prevY = (P[i - 1] ?? q).y, nextY = (P[i + 1] ?? q).y;
        const above = q.y <= prevY && q.y <= nextY;
        out.push({ k: "label", x: q.x, y: q.y + (above ? -8 : 8), text: labels[i], align: "middle", baseline: above ? "bottom" : "top", size: 12, fg: color, bold: true, plain: true });
      });
      break;
    }
    case "long":
    case "short": {
      const info = positionInfo(pts, c.pip);
      const yE = a.y, yT = b.y;
      const ySl = c.m.y(info.sl) ?? yE;
      const xl = Math.min(a.x, b.x), xr = Math.max(a.x, b.x);
      const ww = Math.max(xr - xl, 24);
      out.push({ k: "rect", x: xl, y: Math.min(yE, yT), w2: ww, h2: Math.abs(yT - yE), fillColor: WIN, fillAlpha: 0.2, noStroke: true });
      out.push({ k: "rect", x: xl, y: Math.min(yE, ySl), w2: ww, h2: Math.abs(ySl - yE), fillColor: LOSS, fillAlpha: 0.2, noStroke: true });
      out.push({ k: "seg", a: { x: xl, y: yE }, b: { x: xl + ww, y: yE }, color: st.color ?? TV_GREY, w: 1 });
      out.push({ k: "seg", a: { x: xl, y: yT }, b: { x: xl + ww, y: yT }, color: WIN, w: 1 });
      out.push({ k: "seg", a: { x: xl, y: ySl }, b: { x: xl + ww, y: ySl }, color: LOSS, w: 1 });
      const tpTxt = `Target: ${fp(info.tp, c.digits)} (${info.tpPct.toFixed(2)}%) ${info.tpPips.toFixed(1)}`;
      const slTxt = `Stop: ${fp(info.sl, c.digits)} (${info.slPct.toFixed(2)}%) ${info.slPips.toFixed(1)}`;
      const tpAbove = yT < yE;
      out.push({ k: "label", x: xl + ww / 2, y: yT + (tpAbove ? -4 : 4), text: tpTxt, align: "middle", baseline: tpAbove ? "bottom" : "top", size: 11, box: true, bg: WIN, fg: "#fff" });
      out.push({ k: "label", x: xl + ww / 2, y: ySl + (tpAbove ? 4 : -4), text: slTxt, align: "middle", baseline: tpAbove ? "top" : "bottom", size: 11, box: true, bg: LOSS, fg: "#fff" });
      out.push({ k: "label", x: xl + ww / 2, y: yE, text: `Risk/Reward Ratio: ${info.rr.toFixed(2)}`, align: "middle", baseline: "middle", size: 11, box: true, bg: "rgba(120,123,134,.92)", fg: "#fff" });
      break;
    }
    case "measure": case "datepricerange": case "pricerange": case "daterange": {
      const info = measureInfo(pts[0], pts[1], c);
      const up = info.dp >= 0;
      const col = tool === "measure" ? (up ? TV_BLUE : LOSS) : color;
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
      const priceTxt = `${up ? "+" : ""}${fp(info.dp, c.digits)} (${fmtPct(info.pct)}) ${info.pips.toFixed(1)}`;
      const timeTxt = `${info.bars} bars, ${fmtDuration(info.seconds)}`;
      if (tool === "daterange") {
        out.push({ k: "rect", x: x0, y: 0, w2: x1 - x0, h2: c.b.h, fillColor: col, fillAlpha: 0.1, noStroke: true });
        out.push({ k: "seg", a: { x: x0, y: 0 }, b: { x: x0, y: c.b.h }, color: col, w: 1 }, { k: "seg", a: { x: x1, y: 0 }, b: { x: x1, y: c.b.h }, color: col, w: 1 });
        out.push({ k: "seg", a: { x: x0, y: a.y }, b: { x: x1, y: a.y }, color: col, w: 1 });
        out.push(arrowHead({ x: x1, y: a.y }, { x: x0, y: a.y }, 8, col), arrowHead({ x: x0, y: a.y }, { x: x1, y: a.y }, 8, col));
        out.push({ k: "label", x: (x0 + x1) / 2, y: a.y - 8, text: timeTxt, align: "middle", baseline: "bottom", size: 11, box: true, bg: col, fg: "#fff" });
      } else if (tool === "pricerange") {
        out.push({ k: "rect", x: x0, y: y0, w2: x1 - x0, h2: y1 - y0, fillColor: col, fillAlpha: 0.1, noStroke: true });
        out.push({ k: "seg", a: { x: x0, y: y0 }, b: { x: x1, y: y0 }, color: col, w: 1 }, { k: "seg", a: { x: x0, y: y1 }, b: { x: x1, y: y1 }, color: col, w: 1 });
        out.push({ k: "seg", a: { x: mid.x, y: y0 }, b: { x: mid.x, y: y1 }, color: col, w: 1 });
        out.push(arrowHead({ x: mid.x, y: up ? y0 : y1 }, { x: mid.x, y: up ? y1 : y0 }, 8, col));
        out.push({ k: "label", x: mid.x, y: up ? y0 - 6 : y1 + 6, text: priceTxt, align: "middle", baseline: up ? "bottom" : "top", size: 11, box: true, bg: col, fg: "#fff" });
      } else {
        out.push({ k: "rect", x: x0, y: y0, w2: x1 - x0, h2: y1 - y0, fillColor: col, fillAlpha: 0.12, color: col, w: 1, dash: tool === "measure" ? true : undefined });
        out.push({ k: "seg", a: { x: mid.x, y: y0 }, b: { x: mid.x, y: y1 }, color: col, w: 1 }, { k: "seg", a: { x: x0, y: mid.y }, b: { x: x1, y: mid.y }, color: col, w: 1 });
        out.push(arrowHead({ x: mid.x, y: up ? y0 : y1 }, { x: mid.x, y: up ? y1 : y0 }, 8, col), arrowHead({ x: b.x >= a.x ? x1 : x0, y: mid.y }, { x: b.x >= a.x ? x0 : x1, y: mid.y }, 8, col));
        out.push({ k: "label", x: mid.x, y: up ? y0 - 6 : y1 + 6, text: `${priceTxt}\n${timeTxt}`, align: "middle", baseline: up ? "bottom" : "top", size: 11, box: true, bg: col, fg: "#fff" });
      }
      break;
    }
    case "text":
      out.push({ k: "label", x: a.x, y: a.y, text: st.text || "Text", align: "start", baseline: "middle", size: st.fontSize ?? 14, fg: st.textColor ?? color, bold: st.bold, italic: st.italic, plain: true });
      break;
    case "note": {
      out.push({ k: "ell", cx: a.x, cy: a.y, rx: 3.5, ry: 3.5, fillAlpha: 1, fillColor: color, color, w: 1 });
      out.push({ k: "label", x: a.x, y: a.y - 9, text: st.text || "Note", align: "middle", baseline: "bottom", size: st.fontSize ?? 12, box: true, bg: color, fg: st.textColor ?? "#131722", bold: st.bold, italic: st.italic });
      break;
    }
    case "callout": {
      out.push({ k: "seg", a, b, color, w: Math.max(1, w) });
      out.push({ k: "ell", cx: a.x, cy: a.y, rx: 3, ry: 3, fillAlpha: 1, fillColor: color, color, w: 1 });
      out.push({ k: "label", x: b.x, y: b.y, text: st.text || "Text", align: "start", baseline: "middle", size: st.fontSize ?? 12, box: true, bg: color, fg: st.textColor ?? "#fff", bold: st.bold, italic: st.italic });
      break;
    }
    case "pricenote": {
      out.push({ k: "seg", a, b: { x: c.b.w, y: a.y }, color, w: 1, dash: true, alpha: 0.7 });
      out.push({ k: "label", x: a.x, y: a.y, text: st.text || "", align: "start", baseline: "bottom", size: st.fontSize ?? 12, box: !!st.text, bg: color, fg: st.textColor ?? "#fff", bold: st.bold, italic: st.italic });
      break;
    }
    case "pricelabel": {
      const text = fp(pts[0].price, c.digits);
      out.push({ k: "poly", pts: [a, { x: a.x + 9, y: a.y - 9 }, { x: a.x + 9, y: a.y + 9 }], close: true, fill: true, fillAlpha: 1, color, w: 1 });
      out.push({ k: "label", x: a.x + 8, y: a.y, text, align: "start", baseline: "middle", size: st.fontSize ?? 12, box: true, bg: color, fg: st.textColor ?? "#fff", bold: true });
      break;
    }
    case "flag": {
      const H = 34;
      out.push({ k: "seg", a, b: { x: a.x, y: a.y - H }, color, w: Math.max(1.5, w) });
      out.push({ k: "poly", pts: [{ x: a.x, y: a.y - H }, { x: a.x + 24, y: a.y - H + 6 }, { x: a.x, y: a.y - H + 14 }], close: true, fill: true, fillAlpha: 1, color, w: 1 });
      break;
    }
    case "arrowup": case "arrowdown": {
      const s = tool === "arrowup" ? 1 : -1;
      const rel: [number, number][] = [[0, 0], [-11, 12], [-5, 12], [-5, 28], [5, 28], [5, 12], [11, 12]];
      out.push({ k: "poly", pts: rel.map(([x, y]) => ({ x: a.x + x, y: a.y + s * y })), close: true, fill: true, hitFill: true, fillAlpha: 1, color, w: 1 });
      break;
    }
    default: break;
  }
  return out;
}

// ── علامت‌های محور (قیمت/زمان) ─────────────────────────────────────────
export type AxisMarks = {
  /** هر قیمت لنگر؛ always = حتی وقتی ترسیم انتخاب/هاور نیست */
  prices: { price: number; always?: boolean }[];
  times: number[];
  pBand?: [number, number];
  tBand?: [number, number];
};
const NO_AXIS: DrawingTool[] = ["brush", "highlighter", "eraser"];
export function axisMarks(d: Drawing): AxisMarks {
  const pts = d.points;
  const t = d.tool;
  if (!pts.length || NO_AXIS.includes(t)) return { prices: [], times: [] };
  const uniq = (xs: number[]) => xs.filter((v, i) => xs.indexOf(v) === i);
  const showPrice = d.style?.showPrice !== false;
  if (t === "hline" || t === "hray" || t === "pricenote") return { prices: [{ price: pts[0].price, always: showPrice }], times: [] };
  if (t === "vline") return { prices: [], times: [pts[0].time] };
  if (t === "crossline") return { prices: [{ price: pts[0].price, always: showPrice }], times: [pts[0].time] };
  if (t === "pricelabel") return { prices: [], times: [] };
  const lim = pts.slice(0, 12);
  const mk: AxisMarks = { prices: uniq(lim.map((p) => p.price)).map((price) => ({ price, always: d.style?.showPrice === true })), times: uniq(lim.map((p) => p.time)) };
  const pr = (arr: DrawPoint[]) => [Math.min(...arr.map((p) => p.price)), Math.max(...arr.map((p) => p.price))] as [number, number];
  const tm = (arr: DrawPoint[]) => [Math.min(...arr.map((p) => p.time)), Math.max(...arr.map((p) => p.time))] as [number, number];
  const two = pts.slice(0, 2);
  // every multi-point drawing highlights its price / time extent on the axes (like the reference terminal)
  if (pts.length > 1) {
    const all = pr(lim), tt = tm(lim);
    if (all[0] !== all[1]) mk.pBand = all;
    if (tt[0] !== tt[1]) mk.tBand = tt;
  }
  if (t === "rect" || t === "ellipse" || t === "measure" || t === "datepricerange") { mk.pBand = pr(two); mk.tBand = tm(two); }
  else if (t === "pricerange") mk.pBand = pr(two);
  else if (t === "daterange") mk.tBand = tm(two);
  else if (t === "long" || t === "short") { mk.pBand = pr(pts.slice(0, 3)); mk.tBand = tm(two); }
  return mk;
}

// ── برخورد ────────────────────────────────────────
export function hitShape(s: Shape, p: Pt, tol: number): boolean {
  switch (s.k) {
    case "seg": return distToSeg(p, s.a, s.b) <= tol + Math.max(0, ((s.w ?? 2) - 4) / 2);
    case "poly": {
      if ((s.w ?? 2) === 0) return false;
      const n = s.pts.length;
      const last = s.close ? n : n - 1;
      const tl = tol + Math.max(0, ((s.w ?? 2) - 4) / 2);
      for (let i = 0; i < last; i++) if (distToSeg(p, s.pts[i], s.pts[(i + 1) % n]) <= tl) return true;
      return !!(s.close && s.hitFill && pointInPoly(p, s.pts));
    }
    case "rect": {
      const inside = p.x >= s.x - tol && p.x <= s.x + s.w2 + tol && p.y >= s.y - tol && p.y <= s.y + s.h2 + tol;
      if (!inside) return false;
      if (s.fillColor && s.fillAlpha) return true;
      const edge = Math.min(Math.abs(p.x - s.x), Math.abs(p.x - s.x - s.w2), Math.abs(p.y - s.y), Math.abs(p.y - s.y - s.h2));
      return edge <= tol;
    }
    case "ell": {
      const rx = Math.max(s.rx, 1), ry = Math.max(s.ry, 1);
      const nx = (p.x - s.cx) / rx, ny = (p.y - s.cy) / ry;
      const r = Math.hypot(nx, ny);
      if (s.fillAlpha) return r <= 1 + tol / Math.min(rx, ry);
      return Math.abs(r - 1) * Math.min(rx, ry) <= tol;
    }
    case "label": {
      const bx = labelBox(s);
      return p.x >= bx.x - 2 && p.x <= bx.x + bx.w + 2 && p.y >= bx.y - 2 && p.y <= bx.y + bx.h + 2;
    }
  }
}

export function hitShapes(shapes: Shape[], p: Pt, tol: number): boolean {
  for (const s of shapes) if (hitShape(s, p, tol)) return true;
  return false;
}

export function shapesBBox(shapes: Shape[], b: Bounds): { x: number; y: number; w: number; h: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => {
    const cx = Math.max(-50, Math.min(b.w + 50, x)), cy = Math.max(-50, Math.min(b.h + 50, y));
    x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy);
  };
  for (const s of shapes) {
    if (s.k === "seg") { add(s.a.x, s.a.y); add(s.b.x, s.b.y); }
    else if (s.k === "poly") s.pts.forEach((q) => add(q.x, q.y));
    else if (s.k === "rect") { add(s.x, s.y); add(s.x + s.w2, s.y + s.h2); }
    else if (s.k === "ell") { add(s.cx - s.rx, s.cy - s.ry); add(s.cx + s.rx, s.cy + s.ry); }
    else { const bx = labelBox(s); add(bx.x, bx.y); add(bx.x + bx.w, bx.y + bx.h); }
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// ── دستگیره‌ها و ویرایش ────────────────────────────
export type Handle = { i: number; x: number; y: number };

export function handlesFor(d: Drawing, c: Ctx): Handle[] {
  const out: Handle[] = [];
  const pts = d.points;
  if (d.tool === "brush" || d.tool === "highlighter") return out;
  if (d.tool === "hline") { const y = c.m.y(pts[0].price); return y == null ? [] : [{ i: 0, x: c.b.w / 2, y }]; }
  if (d.tool === "vline") { const x = c.m.x(pts[0].time); return x == null ? [] : [{ i: 0, x, y: c.b.h / 2 }]; }
  pts.forEach((p, i) => {
    const q = pxPt(c, p);
    if (!q) return;
    if ((d.tool === "long" || d.tool === "short") && i === 2) {
      out.push({ i, x: Math.max(q.x, pxPt(c, pts[1])?.x ?? q.x), y: q.y });
    } else out.push({ i, x: q.x, y: q.y });
  });
  return out;
}

/** جابه‌جایی دستگیره‌ی i به نقطه‌ی جدید با قیدهای هر ابزار */
export function applyHandleDrag(d: Drawing, i: number, to: DrawPoint): Drawing {
  const pts = d.points.map((p) => ({ ...p }));
  if (d.tool === "hline") pts[0] = { time: pts[0].time, price: to.price };
  else if (d.tool === "vline") pts[0] = { time: to.time, price: pts[0].price };
  else if (d.tool === "long" || d.tool === "short") {
    if (i === 0) pts[0] = { ...to };
    else if (i === 1) { pts[1] = { ...to }; if (pts[2]) pts[2] = { time: to.time, price: pts[2].price }; }
    else if (i === 2) pts[2] = { time: pts[1].time, price: to.price };
  } else pts[i] = { ...to };
  return { ...d, points: pts };
}

/** جابه‌جایی کل ترسیم با توابع نگاشت زمان و قیمت */
export function moveDrawing(d: Drawing, mapT: (t: number) => number, mapP: (p: number) => number): Drawing {
  return { ...d, points: d.points.map((p) => ({ time: mapT(p.time), price: mapP(p.price) })) };
}

/** ساخت ترسیم تازه از نقطه‌های کلیک‌شده (پوزیشن: SL خودکار با نسبت 2 به 1) */
export function makeDrawing(tool: DrawingTool, points: DrawPoint[], id: string, color?: string): Drawing {
  let pts = points.map((p) => ({ ...p }));
  if ((tool === "long" || tool === "short") && pts.length >= 2) {
    const [e, t] = pts;
    pts = [e, t, { time: t.time, price: e.price - (t.price - e.price) / 2 }];
  }
  const style: Drawing["style"] = { width: 1 };
  const own = TOOL_DEFAULT_COLOR[tool];
  if (own) style.color = own; else if (color) style.color = color;
  if (tool === "text") style.text = "Text";
  if (tool === "note") style.text = "Note";
  if (tool === "callout") style.text = "Text";
  if (tool === "pricenote") style.text = "";
  return { id, tool, points: pts, style };
}
