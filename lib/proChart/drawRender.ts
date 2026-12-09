// رسم شکل‌های ترسیم روی canvas (فقط زمان اجرا؛ هندسه در drawGeom.ts)
import type { Handle, Shape } from "./drawGeom";

/** فونت برچسب ترسیم‌ها و محور (مثل تریدینگ‌ویو) */
export const DRAW_FONT = '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif';

/** corner radius of in-chart label boxes (text, notes, stats, position / measure labels) and of axis tags */
export const LABEL_RADIUS = 5;
export const AXIS_TAG_RADIUS = 3;

/** path of a rounded rectangle (falls back to a plain rectangle where roundRect is missing) */
export function roundBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = (ctx as unknown as { roundRect?: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect;
  ctx.beginPath();
  if (rr) rr.call(ctx, x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); else ctx.rect(x, y, w, h);
}

export function renderShapes(ctx: CanvasRenderingContext2D, shapes: Shape[], opt: { color: string; alpha?: number }) {
  const base = opt.alpha ?? 1;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const s of shapes) {
    const col = ("color" in s && s.color) || opt.color;
    ctx.globalAlpha = base * (("alpha" in s && s.alpha) || 1);
    const dashV = "dash" in s ? s.dash : undefined;
    const lw = ("w" in s && s.w) || 2;
    ctx.setLineDash(dashV === "dot" ? [0.1, lw * 2 + 2] : dashV ? [6, 5] : []);
    switch (s.k) {
      case "seg":
        ctx.strokeStyle = col; ctx.lineWidth = s.w ?? 2;
        ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke();
        break;
      case "poly": {
        if (!s.pts.length) break;
        ctx.beginPath();
        s.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        if (s.close) ctx.closePath();
        if (s.fill) { ctx.globalAlpha = base * (s.fillAlpha ?? 0.1); ctx.fillStyle = s.fillColor ?? col; ctx.fill(); ctx.globalAlpha = base; }
        if ((s.w ?? 2) > 0) { ctx.strokeStyle = col; ctx.lineWidth = s.w ?? 2; ctx.stroke(); }
        break;
      }
      case "rect":
        if (s.fillColor) { ctx.globalAlpha = base * (s.fillAlpha ?? 0.1); ctx.fillStyle = s.fillColor; ctx.fillRect(s.x, s.y, s.w2, s.h2); ctx.globalAlpha = base; }
        if (!s.noStroke) { ctx.strokeStyle = col; ctx.lineWidth = s.w ?? 2; ctx.strokeRect(s.x, s.y, s.w2, s.h2); }
        break;
      case "ell":
        ctx.beginPath(); ctx.ellipse(s.cx, s.cy, Math.max(s.rx, 0.5), Math.max(s.ry, 0.5), 0, 0, Math.PI * 2);
        if (s.fillAlpha) { ctx.globalAlpha = base * s.fillAlpha; ctx.fillStyle = s.fillColor ?? col; ctx.fill(); ctx.globalAlpha = base; }
        ctx.strokeStyle = col; ctx.lineWidth = s.w ?? 2; ctx.stroke();
        break;
      case "label": {
        const size = s.size ?? 12;
        ctx.font = `${s.italic ? "italic " : ""}${s.bold ? "bold " : ""}${size}px ${DRAW_FONT}`;
        const lines = s.text.split("\n");
        const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const padX = s.plain ? 1 : 6, lh = size + (s.plain ? 3 : 4);
        const w = tw + padX * 2, h = lines.length * lh + (s.plain ? 2 : 6);
        let x = s.x;
        if (s.align === "middle") x -= w / 2; else if (s.align === "end") x -= w;
        let y = s.y;
        if (s.baseline === "middle") y -= h / 2; else if (s.baseline === "bottom") y -= h;
        ctx.setLineDash([]);
        if (s.box) {
          ctx.fillStyle = s.bg ?? col;
          roundBox(ctx, x, y, w, h, LABEL_RADIUS);
          ctx.fill();
        }
        ctx.fillStyle = s.fg ?? (s.box ? "#fff" : col);
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        lines.forEach((l, i) => ctx.fillText(l, x + padX, y + (s.plain ? 1 : 3) + i * lh + lh / 2));
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

/** Handle look: desktop keeps the small dot in the drawing colour; touch uses TV-style hollow-looking rings (white fill, blue stroke) */
export const HANDLE_TOUCH_RADIUS = 10;
export function renderHandles(ctx: CanvasRenderingContext2D, hs: Handle[], color: string, active?: number | null, touch = false, touchStroke = "#2962FF") {
  for (const h of hs) {
    ctx.beginPath();
    if (touch) {
      ctx.arc(h.x, h.y, HANDLE_TOUCH_RADIUS - 1, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = touchStroke;
      ctx.stroke();
      continue;
    }
    ctx.arc(h.x, h.y, h.i === active ? 6 : 5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

/** Left edges for axis labels so they never overlap: sorted by centre, pushed apart by `gap`, kept inside [min, max]. Returns left edges in input order. */
export function spreadLabels(items: { cx: number; w: number }[], min: number, max: number, gap = 3): number[] {
  const order = items.map((_, i) => i).sort((a, b) => items[a].cx - items[b].cx);
  const left = order.map((i) => Math.max(min, Math.min(max - items[i].w, items[i].cx - items[i].w / 2)));
  for (let k = 1; k < order.length; k++) {
    const need = left[k - 1] + items[order[k - 1]].w + gap;
    if (left[k] < need) left[k] = need;
  }
  // if the run overflows the right edge, pull labels back left (they may then only overlap when there is no room at all)
  for (let k = order.length - 1; k >= 0; k--) {
    const lim = k === order.length - 1 ? max - items[order[k]].w : left[k + 1] - gap - items[order[k]].w;
    if (left[k] > lim) left[k] = Math.max(min, lim);
  }
  const out = new Array<number>(items.length);
  order.forEach((i, k) => { out[i] = left[k]; });
  return out;
}
