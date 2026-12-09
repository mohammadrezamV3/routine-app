// هندسه‌ی خالص ابزارهای ترسیم چارت حرفه‌ای: تبدیل زمان/قیمت به شکل‌های پیکسلی،
// تشخیص برخورد، فیبوناچی، اندازه‌گیری، پوزیشن. بدون DOM و canvas (تست‌دار).
import type { Candle, Drawing, DrawingTool, DrawPoint } from "@/lib/marketData/types";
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
const FIB_COLORS = ["#9AA5B1", "#E05252", "#F5B83D", "#16C79A", "#2DD4BF", "#4C9AFF", "#9AA5B1"];
const WIN = "#16C79A";
const LOSS = "#E05252";

/** تعداد نقطه‌ی لازم برای ساخت هر ابزار (brush = رها، با کشیدن) */
export const TOOL_POINTS: Record<DrawingTool, number> = {
  trend: 2, ray: 2, extended: 2, hline: 1, vline: 1, hray: 1, channel: 3, rect: 2, ellipse: 2, triangle: 3,
  fib: 2, fibExt: 3, pitchfork: 3, long: 2, short: 2, measure: 2, text: 1, arrow: 2, brush: 0, pricenote: 1,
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
  | { k: "label"; x: number; y: number; text: string; align?: "start" | "middle" | "end"; baseline?: "top" | "middle" | "bottom"; box?: boolean; bg?: string; fg?: string; size?: number; bold?: boolean };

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

const fp = (v: number, d: number) => v.toFixed(d);

function pxPt(c: Ctx, p: DrawPoint): Pt | null {
  const x = c.m.x(p.time), y = c.m.y(p.price);
  return x == null || y == null ? null : { x, y };
}

export function buildShapes(d: Drawing, c: Ctx): Shape[] {
  const reach = (c.b.w + c.b.h) * 3 + 2000;
  const st = d.style ?? {};
  const color = st.color ?? "#4C9AFF";
  const w = st.width ?? 2;
  const ls = lineStyleOf(st);
  const dash: Look["dash"] = ls === "dashed" ? true : ls === "dotted" ? "dot" : undefined;
  const look: Look = { color, w, dash };
  const showPrice = st.showPrice !== false;
  const fillOn = st.fillOn !== false;
  /** رنگ پرکردن: انتخاب کاربر (با شفافیت خودش) یا رنگ خط با شفافیت پیش‌فرض */
  const fillOf = (defAlpha: number): { fillColor?: string; fillAlpha: number } =>
    !fillOn ? { fillAlpha: 0 } : st.fill ? { fillColor: st.fill, fillAlpha: 1 } : { fillColor: color, fillAlpha: defAlpha };
  const pts = d.points;
  const out: Shape[] = [];
  const tool = d.tool;

  if (tool === "hline" || tool === "pricenote" && false) {
    const y = c.m.y(pts[0].price);
    if (y == null) return [];
    const hl: Shape[] = [{ k: "seg", a: { x: 0, y }, b: { x: c.b.w, y }, ...look }];
    if (showPrice) hl.push({ k: "label", x: c.b.w - 4, y, text: fp(pts[0].price, c.digits), align: "end", baseline: "bottom", size: 11 });
    return hl;
  }
  if (tool === "vline") {
    const x = c.m.x(pts[0].time);
    if (x == null) return [];
    return [{ k: "seg", a: { x, y: 0 }, b: { x, y: c.b.h }, ...look }];
  }

  const P: Pt[] = [];
  for (const p of pts) { const q = pxPt(c, p); if (!q) return []; P.push(q); }
  if (!P.length) return [];
  const [a, b, e] = P;

  switch (tool) {
    case "hray":
      out.push({ k: "seg", a, b: { x: c.b.w, y: a.y }, ...look });
      if (showPrice) out.push({ k: "label", x: c.b.w - 4, y: a.y, text: fp(pts[0].price, c.digits), align: "end", baseline: "bottom", size: 11 });
      break;
    case "trend": case "ray": case "extended": {
      const ex = extendOf(tool, st);
      const [s, t] = extendSeg(a, b, ex.l && ex.r ? "both" : ex.r ? "fwd" : "none", reach);
      if (ex.l && !ex.r) {
        const [, left] = extendSeg(b, a, "fwd", reach);
        out.push({ k: "seg", a: left, b, ...look });
      } else out.push({ k: "seg", a: s, b: t, ...look });
      break;
    }
    case "arrow": {
      out.push({ k: "seg", a, b, ...look });
      const ang = Math.atan2(b.y - a.y, b.x - a.x), hs = 9 + w * 2;
      out.push({ k: "poly", close: true, fill: true, fillAlpha: 1, color, w: 1, pts: [b, { x: b.x - hs * Math.cos(ang - 0.4), y: b.y - hs * Math.sin(ang - 0.4) }, { x: b.x - hs * Math.cos(ang + 0.4), y: b.y - hs * Math.sin(ang + 0.4) }] });
      break;
    }
    case "rect": out.push({ k: "rect", x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w2: Math.abs(b.x - a.x), h2: Math.abs(b.y - a.y), ...fillOf(0.12), ...look }); break;
    case "ellipse": out.push({ k: "ell", cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, rx: Math.abs(b.x - a.x) / 2, ry: Math.abs(b.y - a.y) / 2, ...fillOf(0.1), ...look }); break;
    case "triangle": out.push({ k: "poly", pts: [a, b, e ?? b], close: true, fill: true, hitFill: true, ...fillOf(0.12), ...look }); break;
    case "brush": out.push({ k: "poly", pts: P, ...look }); break;
    case "channel": {
      const third = e ?? b;
      const baseY = Math.abs(b.x - a.x) < 1e-6 ? a.y : a.y + ((b.y - a.y) * (third.x - a.x)) / (b.x - a.x);
      const off = third.y - baseY;
      const a2 = { x: a.x, y: a.y + off }, b2 = { x: b.x, y: b.y + off };
      out.push({ k: "poly", pts: [a, b, b2, a2], close: true, fill: true, color, w: 0, ...fillOf(0.08) });
      out.push({ k: "seg", a, b, ...look }, { k: "seg", a: a2, b: b2, ...look });
      out.push({ k: "seg", a: { x: a.x, y: a.y + off / 2 }, b: { x: b.x, y: b.y + off / 2 }, color, w: 1, dash: true, alpha: 0.6 });
      break;
    }
    case "fib": {
      const xa = Math.min(a.x, b.x), xb = Math.max(a.x, b.x);
      const lv = levelsOf(tool, st).map((l, i) => ({ ...l, y: c.m.y(fibPrice(pts[0].price, pts[1].price, l.v)), col: levelColor(l, i) })).filter((l) => l.on);
      for (let i = 0; i < lv.length - 1; i++) {
        const y1 = lv[i].y, y2 = lv[i + 1].y;
        if (y1 == null || y2 == null || !fillOn) continue;
        out.push({ k: "rect", x: xa, y: Math.min(y1, y2), w2: xb - xa, h2: Math.abs(y2 - y1), fillColor: lv[i + 1].col, fillAlpha: 0.07, noStroke: true });
      }
      for (const L of lv) {
        if (L.y == null) continue;
        out.push({ k: "seg", a: { x: xa, y: L.y }, b: { x: xb, y: L.y }, color: L.col, w: Math.min(w, 2), dash });
        out.push({ k: "label", x: xa - 4, y: L.y, text: `${L.v} (${fp(fibPrice(pts[0].price, pts[1].price, L.v), c.digits)})`, align: "end", baseline: "middle", size: 11, fg: L.col });
      }
      out.push({ k: "seg", a, b, color: color ?? "#9AA5B1", w: 1, dash: true });
      break;
    }
    case "fibExt": {
      const third = e ?? b;
      const xa = Math.min(a.x, b.x, third.x), xb = Math.max(a.x, b.x, third.x) + 80;
      levelsOf(tool, st).forEach((l, i) => {
        if (!l.on) return;
        const price = fibExtPrice(pts[0].price, pts[1].price, (pts[2] ?? pts[1]).price, l.v);
        const y = c.m.y(price);
        if (y == null) return;
        const col = levelColor(l, i);
        out.push({ k: "seg", a: { x: xa, y }, b: { x: xb, y }, color: col, w: Math.min(w, 2), dash });
        out.push({ k: "label", x: xa - 4, y, text: `${l.v} (${fp(price, c.digits)})`, align: "end", baseline: "middle", size: 11, fg: col });
      });
      out.push({ k: "seg", a, b, color: color ?? "#9AA5B1", w: 1, dash: true }, { k: "seg", a: b, b: third, color: color ?? "#9AA5B1", w: 1, dash: true });
      break;
    }
    case "pitchfork": {
      const t2 = e ?? b;
      const mid = { x: (b.x + t2.x) / 2, y: (b.y + t2.y) / 2 };
      const dir = { x: mid.x - a.x, y: mid.y - a.y };
      const len = Math.hypot(dir.x, dir.y) || 1;
      const k = reach / len;
      const far = (p: Pt): Pt => ({ x: p.x + dir.x * k, y: p.y + dir.y * k });
      out.push({ k: "seg", a, b: far(a), ...look });
      out.push({ k: "seg", a: b, b: far(b), ...look }, { k: "seg", a: t2, b: far(t2), ...look });
      out.push({ k: "seg", a: b, b: t2, color, w: 1, dash: true });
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
      out.push({ k: "seg", a: { x: xl, y: yE }, b: { x: xl + ww, y: yE }, color: color ?? "#9AA5B1", w: 1.5 });
      out.push({ k: "seg", a: { x: xl, y: yT }, b: { x: xl + ww, y: yT }, color: WIN, w: 1.5 });
      out.push({ k: "seg", a: { x: xl, y: ySl }, b: { x: xl + ww, y: ySl }, color: LOSS, w: 1.5 });
      const tpTxt = `TP ${fp(info.tp, c.digits)}  ${info.tpPct.toFixed(2)}%  ${info.tpPips.toFixed(1)}p`;
      const slTxt = `SL ${fp(info.sl, c.digits)}  ${info.slPct.toFixed(2)}%  ${info.slPips.toFixed(1)}p`;
      const tpAbove = yT < yE;
      out.push({ k: "label", x: xl + ww / 2, y: yT + (tpAbove ? -4 : 4), text: tpTxt, align: "middle", baseline: tpAbove ? "bottom" : "top", size: 11, box: true, bg: WIN, fg: "#04140f" });
      out.push({ k: "label", x: xl + ww / 2, y: ySl + (tpAbove ? 4 : -4), text: slTxt, align: "middle", baseline: tpAbove ? "top" : "bottom", size: 11, box: true, bg: LOSS, fg: "#fff" });
      out.push({ k: "label", x: xl + ww / 2, y: yE, text: `${tool === "long" ? "Long" : "Short"}  R:R ${info.rr.toFixed(2)}`, align: "middle", baseline: "middle", size: 11, box: true, bg: "rgba(60,66,76,.92)", fg: "#fff" });
      break;
    }
    case "measure": {
      const info = measureInfo(pts[0], pts[1], c);
      const up = info.dp >= 0;
      const col = up ? "#4C9AFF" : LOSS;
      out.push({ k: "rect", x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w2: Math.abs(b.x - a.x), h2: Math.abs(b.y - a.y), fillColor: col, fillAlpha: 0.12, color: col, w: 1, dash: true });
      out.push({ k: "seg", a, b, color: col, w: 1.5 });
      const text = `${info.dp >= 0 ? "+" : ""}${fp(info.dp, c.digits)} (${info.pct.toFixed(2)}%)  ${info.pips.toFixed(1)}p\n${info.bars} bars, ${fmtDuration(info.seconds)}`;
      out.push({ k: "label", x: (a.x + b.x) / 2, y: up ? Math.min(a.y, b.y) - 6 : Math.max(a.y, b.y) + 6, text, align: "middle", baseline: up ? "bottom" : "top", size: 11, box: true, bg: col, fg: "#fff" });
      break;
    }
    case "text":
      out.push({ k: "label", x: a.x, y: a.y, text: st.text || "Text", align: "start", baseline: "middle", size: st.fontSize ?? 14, fg: st.textColor ?? color, bold: st.bold !== false });
      break;
    case "pricenote": {
      out.push({ k: "seg", a, b: { x: c.b.w, y: a.y }, color, w: 1, dash: true, alpha: 0.7 });
      out.push({ k: "label", x: a.x, y: a.y, text: st.text || "", align: "start", baseline: "bottom", size: st.fontSize ?? 12, box: !!st.text, bg: color, fg: st.textColor ?? "#0b0e11", bold: st.bold });
      if (showPrice) out.push({ k: "label", x: c.b.w - 4, y: a.y, text: fp(pts[0].price, c.digits), align: "end", baseline: "top", size: 11, box: true, bg: color, fg: "#0b0e11" });
      break;
    }
    default: break;
  }
  return out;
}

// ── برخورد ────────────────────────────────────────
export function hitShape(s: Shape, p: Pt, tol: number): boolean {
  switch (s.k) {
    case "seg": return distToSeg(p, s.a, s.b) <= tol;
    case "poly": {
      if ((s.w ?? 2) === 0) return false;
      const n = s.pts.length;
      const last = s.close ? n : n - 1;
      for (let i = 0; i < last; i++) if (distToSeg(p, s.pts[i], s.pts[(i + 1) % n]) <= tol) return true;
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
  if (d.tool === "brush") return out;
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
  const style: Drawing["style"] = { width: 2 };
  if (color) style.color = color;
  if (tool === "text") style.text = "Text";
  if (tool === "pricenote") style.text = "";
  return { id, tool, points: pts, style };
}
