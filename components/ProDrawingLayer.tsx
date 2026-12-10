"use client";

import "./pro-draw.css";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { Eye } from "lucide-react";
import type { IChartApi, ISeriesApi, Logical, SeriesType } from "lightweight-charts";
import { TF_SECONDS, type Candle, type Drawing, type DrawingTool, type DrawPoint, type Timeframe } from "@/lib/marketData/types";
import {
  applyHandleDrag, axisMarks, buildShapes, handlesFor, hitShapes, labelBox, indexToTime, isFreehand, isMultiTool, makeDrawing, moveDrawing, simplifyRDP,
  snapOHLC, timeToIndex, TOOL_DEFAULT_COLOR, TOOL_POINTS, TV_BLUE, type Ctx, type Pt,
} from "@/lib/proChart/drawGeom";
import { AXIS_TAG_RADIUS, DRAW_FONT, HANDLE_TOUCH_RADIUS, renderHandles, renderShapes, roundBox, spreadLabels } from "@/lib/proChart/drawRender";
import { fmtCrossTime, fmtCrossTimeShort, fmtPriceTv } from "@/lib/proChart/tvFormat";
import { composeColor, parseColor } from "@/lib/proChart/chartSettings";
import { newDrawingId, type DrawingStore } from "@/lib/proChart/drawStore";
import dynamic from "next/dynamic";
import type { OpenTab } from "./ProDrawContextBar";
import { loadTemplates } from "@/lib/proChart/drawStyle";


export type DrawLayerProps = {
  store: DrawingStore;
  tool: DrawingTool | null;
  keep: boolean;
  magnet: boolean;
  /** فاصله‌ی چسبیدن مغناطیس به پیکسل (ضعیف کم، قوی زیاد) */
  magnetPx?: number;
  /** مقیاس قیمت چپ: بوم باید به اندازه‌ی عرض محور جابه‌جا بشه */
  side?: "right" | "left";
  /** دابل‌کلیک روی ترسیم → پنجره‌ی تنظیمات */
  onOpenSettings?: (id: string) => void;
  /** راست‌کلیک روی ترسیم (مختصات نسبت به ظرف چارت) */
  onContextHit?: (id: string, x: number, y: number) => void;
  /** میزبان پنجره‌های شناور (حالت تمام‌صفحه) */
  host?: HTMLElement | null;
  /** ساخت هشدار قیمت روی قیمت ترسیم (اختیاری) */
  onAlert?: (price: number) => void;
  /** هشدار روی خط (روند / نیم‌خط / امتدادی / افقی)؛ اختیاری */
  onAlertLine?: (d: Drawing) => void;
  tf: Timeframe;
  digits: number;
  pip: number;
  color: string;
  getChart: () => IChartApi | null;
  getSeries: () => ISeriesApi<SeriesType> | null;
  getCandles: () => Candle[];
  onToolDone: () => void;
  /** با هر تغییر نمای چارت (برای هم‌گام‌سازی اجباری) */
  version?: number;
  /** منطقه‌ی زمانی برچسب‌های محور زمان */
  tz?: string;
};

type Creating = { tool: DrawingTool; pts: DrawPoint[]; px: Pt[]; brush?: boolean };
type Drag = { kind: "handle" | "move"; id: string; i: number; orig: Drawing; startIdx: number; startPrice: number };
const HIT_TOL = 7;
/** internal clipboard (Ctrl+C / Ctrl+V) */
let drawClip: Drawing | null = null;
/** chart context menu: is there a copied drawing, and paste it with its first point at (time, price) */
export const hasDrawingClip = () => !!drawClip;
export function pasteDrawingClipAt(store: DrawingStore, time: number, price: number): boolean {
  const src = drawClip;
  if (!src || !src.points.length) return false;
  store.clone(src.id, newDrawingId(), time - src.points[0].time, price - src.points[0].price, src);
  return true;
}
const visibleOn = (d: { hidden?: boolean; tfs?: Timeframe[] }, tf: Timeframe) => !d.hidden && (!d.tfs || d.tfs.length === 0 || d.tfs.includes(tf));

// both open only after a user action (selecting a drawing / "Object tree"): loaded on demand
const ProDrawContextBar = dynamic(() => import("./ProDrawContextBar").then((m) => m.ProDrawContextBar), { ssr: false });
const ProObjectTree = dynamic(() => import("./ProObjectTree").then((m) => m.ProObjectTree), { ssr: false });

export function ProDrawingLayer(props: DrawLayerProps) {
  const P = useRef(props); P.current = props;
  const { store } = props;
  useSyncExternalStore(store.subscribe, store.getVersion, () => 0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const creatingRef = useRef<Creating | null>(null);
  const cursorRef = useRef<DrawPoint | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const downRef = useRef<{ x: number; y: number; started: boolean } | null>(null);
  const lpRef = useRef<{ timer: number; x: number; y: number } | null>(null);
  const rafRef = useRef(0);
  const sigRef = useRef("");
  const timesRef = useRef<{ src: Candle[]; n: number; times: number[] }>({ src: [], n: -1, times: [] });
  const hoverRef = useRef(false);
  const hoverIdRef = useRef<string | null>(null);
  const ctrlRef = useRef(false);
  const lastPtRef = useRef<DrawPoint | null>(null);
  const appliedCursor = useRef<{ chart: IChartApi | null; cursor: string }>({ chart: null, cursor: "" });

  // ── هندسه‌ی فعلی چارت ───────────────────────────
  const geom = useCallback((): { c: Ctx; times: number[]; chart: IChartApi; series: ISeriesApi<SeriesType> } | null => {
    const { getChart, getSeries, getCandles, tf, digits, pip } = P.current;
    const chart = getChart(), series = getSeries(), candles = getCandles();
    if (!chart || !series || !candles.length) return null;
    const tc = timesRef.current;
    if (tc.src !== candles || tc.n !== candles.length) { tc.src = candles; tc.n = candles.length; tc.times = candles.map((x) => x.time); }
    const times = tc.times;
    const ts = chart.timeScale();
    const tfSec = TF_SECONDS[tf];
    const w = ts.width();
    let h = 0;
    try { h = chart.paneSize(0).height; } catch { h = 0; }
    if (!w || !h) return null;
    const c: Ctx = {
      m: {
        x: (t) => ts.logicalToCoordinate(timeToIndex(times, tfSec, t) as Logical),
        y: (pr) => series.priceToCoordinate(pr),
      },
      b: { w, h }, digits, pip, idx: (t) => timeToIndex(times, tfSec, t), tfSec,
    };
    return { c, times, chart, series };
  }, []);

  /** عرض محور چپ (فقط وقتی مقیاس قیمت سمت چپه) */
  const offX = (): number => {
    if (P.current.side !== "left") return 0;
    try { return P.current.getChart()?.priceScale("left").width() ?? 0; } catch { return 0; }
  };
  const local = (cx: number, cy: number): Pt => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: cx - r.left - offX(), y: cy - r.top };
  };

  /** نقطه‌ی پیکسلی → زمان/قیمت (با مغناطیس اختیاری) */
  const toPoint = useCallback((p: Pt, snap: boolean): DrawPoint | null => {
    const g = geom();
    if (!g) return null;
    const ts = g.chart.timeScale();
    const lg = ts.coordinateToLogical(p.x);
    let price = g.series.coordinateToPrice(p.y) as number | null;
    if (lg == null || price == null) return null;
    let time = indexToTime(g.times, g.c.tfSec, lg as number);
    if (snap) {
      const candles = P.current.getCandles();
      const i = Math.max(0, Math.min(candles.length - 1, Math.round(lg as number)));
      const cd = candles[i];
      if (cd) {
        time = cd.time;
        const sp = snapOHLC(cd, p.y, (v) => g.series.priceToCoordinate(v), P.current.magnetPx ?? 60);
        if (sp != null) price = sp;
      }
    }
    return { time, price: price as number };
  }, [geom]);

  // ── رسم ──────────────────────────────────────
  const draw = useCallback(() => {
    rafRef.current = 0;
    const cv = canvasRef.current;
    if (!cv) return;
    const parent = cv.parentElement!;
    const W = parent.clientWidth, H = parent.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = `${W}px`; cv.style.height = `${H}px`; }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const g = geom();
    if (!g) return;
    const { items, selectedId, hideAll } = store;
    const ox = offX();
    ctx.save();
    ctx.translate(ox, 0);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, g.c.b.w, g.c.b.h); ctx.clip();
    const hoverId = P.current.tool && P.current.tool !== "eraser" ? null : hoverIdRef.current;
    if (!hideAll) {
      for (const d of items) {
        if (!visibleOn(d, P.current.tf)) continue;
        const shapes = buildShapes(d, g.c);
        renderShapes(ctx, shapes, { color: d.style?.color ?? P.current.color, alpha: P.current.tool === "eraser" && d.id === hoverIdRef.current ? 0.45 : 1 });
      }
    }
    const cr = creatingRef.current;
    if (cr) {
      const pts = [...cr.pts];
      const cur = cursorRef.current;
      if (isMultiTool(cr.tool)) { if (cur) pts.push(cur); }
      else if (!cr.brush && cur && pts.length < Math.max(TOOL_POINTS[cr.tool], 1)) {
        while (pts.length < TOOL_POINTS[cr.tool]) pts.push(cur);
      }
      const ready = cr.brush || isMultiTool(cr.tool) ? pts.length >= 1 : pts.length >= TOOL_POINTS[cr.tool];
      if (pts.length >= 1 && ready) {
        const pd = makeDrawing(cr.tool, pts, "preview", P.current.color);
        renderShapes(ctx, buildShapes(pd, g.c), { color: P.current.color, alpha: 0.85 });
        renderHandles(ctx, handlesFor(pd, g.c).filter((_, i) => i < cr.pts.length), pd.style?.color ?? P.current.color, null, touchUi());
      }
    } else if (P.current.tool && P.current.tool !== "eraser" && cursorRef.current && TOOL_POINTS[P.current.tool] === 1) {
      const pd = makeDrawing(P.current.tool, [cursorRef.current], "preview", P.current.color);
      renderShapes(ctx, buildShapes(pd, g.c), { color: P.current.color, alpha: 0.5 });
    }
    const sel = store.get(selectedId);
    if (sel && visibleOn(sel, P.current.tf) && !hideAll && !store.isLocked(sel)) renderHandles(ctx, handlesFor(sel, g.c), sel.style?.color ?? TOOL_DEFAULT_COLOR[sel.tool] ?? TV_BLUE, dragRef.current?.i, touchUi());
    ctx.restore();
    if (!hideAll) drawAxisMarks(ctx, g, ox, hoverId);
    ctx.restore();
  }, [geom, store]);

  /** touch layout (phone / tablet in the narrow layout or a coarse pointer): bigger hollow handles */
  const touchUi = (): boolean => { try { return window.matchMedia("(max-width: 899px)").matches || window.matchMedia("(pointer: coarse)").matches; } catch { return false; } };

  /** price / time labels and range bands on the axes for the selected or hovered drawing (always for price-labelled lines) */
  const drawAxisMarks = (ctx: CanvasRenderingContext2D, g: NonNullable<ReturnType<typeof geom>>, ox: number, hoverId: string | null) => {
    const { items, selectedId } = store;
    const side = P.current.side === "left" ? "left" : "right";
    let pw = 0, th = 0;
    try { pw = g.chart.priceScale(side).width(); th = g.chart.timeScale().height(); } catch { /* */ }
    if (!pw && !th) return;
    const { b } = g.c;
    const x0 = side === "left" ? -pw : b.w;
    const tag = (cx: number, cy: number, w: number, h: number, text: string, bg: string) => {
      ctx.fillStyle = bg;
      roundBox(ctx, cx, cy, w, h, AXIS_TAG_RADIUS);
      ctx.fill();
      const { hex } = parseColor(bg);
      const n = parseInt(hex.slice(1), 16);
      const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
      ctx.fillStyle = lum > 0.72 ? "#131722" : "#ffffff";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(text, cx + w / 2, cy + h / 2 + 0.5);
    };
    ctx.font = `12px ${DRAW_FONT}`;
    const tz = P.current.tz ?? "UTC";
    for (const d of items) {
      if (!visibleOn(d, P.current.tf)) continue;
      const active = d.id === selectedId || d.id === hoverId;
      const m = axisMarks(d);
      // selected / hovered drawings use the terminal blue on the axes (bands and labels), always-on price tags keep the drawing colour
      const col = active ? TV_BLUE : parseColor(d.style?.color ?? TOOL_DEFAULT_COLOR[d.tool] ?? TV_BLUE).hex;
      if (active && m.pBand && pw) {
        const ya = g.series.priceToCoordinate(m.pBand[0]), yb = g.series.priceToCoordinate(m.pBand[1]);
        if (ya != null && yb != null) { ctx.fillStyle = composeColor(TV_BLUE, 0.2); roundBox(ctx, x0, Math.min(ya, yb), pw, Math.abs(yb - ya), 2); ctx.fill(); }
      }
      if (active && m.tBand && th) {
        const xa = g.c.m.x(m.tBand[0]), xb = g.c.m.x(m.tBand[1]);
        if (xa != null && xb != null) { ctx.fillStyle = composeColor(TV_BLUE, 0.2); roundBox(ctx, Math.min(xa, xb), b.h, Math.abs(xb - xa), th, 2); ctx.fill(); }
      }
      if (pw) {
        // price tags of one drawing never overlap: pushed apart vertically and kept inside the pane
        const h = 20;
        const pl: { price: number; y: number }[] = [];
        for (const pr of m.prices) {
          if (!active && !pr.always) continue;
          const y = g.series.priceToCoordinate(pr.price);
          if (y != null) pl.push({ price: pr.price, y });
        }
        const tops = spreadLabels(pl.map((o) => ({ cx: o.y, w: h })), 0, b.h, 2);
        pl.forEach((o, i) => tag(x0, tops[i], pw, h, fmtPriceTv(o.price, P.current.digits), col));
      }
      if (th && active) {
        const ts = m.times.map((t) => ({ t, x: g.c.m.x(t) })).filter((o): o is { t: number; x: number } => o.x != null);
        // narrow axis: full text -> no weekday -> no weekday with a smaller font; whatever still collides is nudged apart and clamped
        const variants: { fmt: (t: number) => string; font: number; pad: number }[] = [
          { fmt: (t) => fmtCrossTime(t, P.current.tf, tz), font: 12, pad: 16 },
          { fmt: (t) => fmtCrossTimeShort(t, P.current.tf, tz), font: 12, pad: 16 },
          { fmt: (t) => fmtCrossTimeShort(t, P.current.tf, tz), font: 10.5, pad: 10 },
        ];
        let labs: { text: string; cx: number; w: number }[] = [];
        for (const v of variants) {
          ctx.font = `${v.font}px ${DRAW_FONT}`;
          labs = ts.map((o) => { const text = v.fmt(o.t); return { text, cx: o.x, w: ctx.measureText(text).width + v.pad }; });
          if (labs.reduce((a2, l) => a2 + l.w + 3, 0) <= b.w) break;
        }
        const lefts = spreadLabels(labs, 0, b.w, 3);
        const h = Math.min(th, 22);
        labs.forEach((l, i) => tag(lefts[i], b.h + (th - h) / 2, l.w, h, l.text, col));
        ctx.font = `12px ${DRAW_FONT}`;
      }
    }
  };

  const schedule = useCallback(() => { if (!rafRef.current) rafRef.current = requestAnimationFrame(draw); }, [draw]);

  // امضای نمای چارت: اگه عوض شده بود دوباره بکش
  const check = useCallback(() => {
    const g = geom();
    let sig = "n";
    if (g) {
      const r = g.chart.timeScale().getVisibleLogicalRange();
      const cs = P.current.getCandles();
      const last = cs[cs.length - 1];
      sig = [r?.from.toFixed(3), r?.to.toFixed(3), g.series.priceToCoordinate(last.close)?.toFixed(1), g.series.priceToCoordinate(last.high * 1.01)?.toFixed(1), g.c.b.w, g.c.b.h, cs.length, last.time].join("|");
    }
    if (sig !== sigRef.current) { sigRef.current = sig; schedule(); }
  }, [geom, schedule]);

  // تغییر state ترسیم‌ها / ابزار / مغناطیس → بازرسم
  useEffect(() => { sigRef.current = ""; schedule(); });

  // اتصال به چارت: دامنه‌ی نمایش، تغییر اندازه، ماوس/لمس (burst) و بررسی دوره‌ای
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const wrap = cv.parentElement as HTMLElement;
    let burstUntil = 0;
    let burstRaf = 0;
    const burst = (ms = 400) => {
      burstUntil = performance.now() + ms;
      if (burstRaf) return;
      const loop = () => {
        check();
        burstRaf = performance.now() < burstUntil ? requestAnimationFrame(loop) : 0;
      };
      burstRaf = requestAnimationFrame(loop);
    };
    let unsub: (() => void) | null = null;
    let attached: IChartApi | null = null;
    const attach = () => {
      const ch = P.current.getChart();
      if (!ch || ch === attached) return;
      unsub?.();
      attached = ch;
      const f = () => check();
      ch.timeScale().subscribeVisibleLogicalRangeChange(f);
      ch.timeScale().subscribeSizeChange(f);
      unsub = () => { try { ch.timeScale().unsubscribeVisibleLogicalRangeChange(f); ch.timeScale().unsubscribeSizeChange(f); } catch { /* */ } };
    };
    attach();
    // periodic safety net: nothing to repaint without drawings, an armed tool or one being created
    const iv = setInterval(() => { attach(); if (!document.hidden && (store.items.length || P.current.tool || creatingRef.current)) check(); }, 700);
    const ro = new ResizeObserver(() => { sigRef.current = ""; schedule(); });
    ro.observe(wrap);
    const onMove = () => burst(300);
    const onDown = () => burst(1200);
    wrap.addEventListener("wheel", onMove, { passive: true });
    wrap.addEventListener("pointermove", onMove, { passive: true });
    wrap.addEventListener("pointerdown", onDown, { passive: true, capture: true });
    return () => {
      clearInterval(iv); ro.disconnect(); unsub?.();
      wrap.removeEventListener("wheel", onMove); wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerdown", onDown, true);
      cancelAnimationFrame(burstRaf); cancelAnimationFrame(rafRef.current); rafRef.current = 0;
    };
  }, [check, schedule, store]);

  // ── تعامل ─────────────────────────────────────
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const wrap = cv.parentElement as HTMLElement;

    const inPlot = (p: Pt) => {
      const g = geom();
      return !!g && p.x >= 0 && p.y >= 0 && p.x <= g.c.b.w && p.y <= g.c.b.h;
    };

    const hitTest = (p: Pt): { id: string; handle: number | null } | null => {
      const g = geom();
      if (!g || store.hideAll) return null;
      const sel = store.get(store.selectedId);
      if (sel && visibleOn(sel, P.current.tf) && !store.isLocked(sel)) {
        for (const h of handlesFor(sel, g.c)) if (Math.hypot(h.x - p.x, h.y - p.y) <= (touchUi() ? HANDLE_TOUCH_RADIUS + 6 : 10)) return { id: sel.id, handle: h.i };
      }
      const items = store.items;
      for (let i = items.length - 1; i >= 0; i--) {
        const d = items[i];
        if (!visibleOn(d, P.current.tf)) continue;
        if (hitShapes(buildShapes(d, g.c), p, HIT_TOL)) return { id: d.id, handle: null };
      }
      return null;
    };

    const claim = (e: Event, cx: number, cy: number): boolean => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.(".pd-ui, .pp-replay, .pp-menu, .pc-nav, .pc-axisbtns")) return false;
      const p = local(cx, cy);
      if (!inPlot(p)) return false;
      if (P.current.tool) return true;
      return !!hitTest(p);
    };

    const finish = (tool: DrawingTool, pts: DrawPoint[]) => {
      const made = makeDrawing(tool, pts, newDrawingId(), P.current.color);
      const tpl = loadTemplates()[tool];
      const d = tpl ? { ...made, style: { ...made.style, ...tpl } } : made;
      creatingRef.current = null;
      store.add(d);
      if (tool === "text" || tool === "pricenote" || tool === "note" || tool === "callout") P.current.onOpenSettings?.(d.id);
      if (!P.current.keep) P.current.onToolDone();
      schedule();
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.(".pd-ui, .pp-replay, .pp-menu, .pc-nav, .pc-axisbtns")) return;
      const p = local(e.clientX, e.clientY);
      if (!claim(e, e.clientX, e.clientY)) {
        // کلیک روی جای خالی: انتخاب برداشته می‌شه ولی پن چارت کار می‌کنه
        if (inPlot(p) && !P.current.tool && store.selectedId) store.select(null);
        return;
      }
      e.stopPropagation();
      e.preventDefault();
      const tool = P.current.tool;
      ctrlRef.current = e.ctrlKey || e.metaKey;
      downRef.current = { x: p.x, y: p.y, started: false };
      if (tool === "eraser") {
        const h = hitTest(p);
        const d = h && store.get(h.id);
        if (d && !store.isLocked(d)) { store.remove(d.id); hoverIdRef.current = null; }
        downRef.current = null;
        schedule();
        return;
      }
      if (tool) {
        const pt = toPoint(p, P.current.magnet || ctrlRef.current);
        if (!pt) return;
        if (isFreehand(tool)) { creatingRef.current = { tool, pts: [pt], px: [p], brush: true }; schedule(); return; }
        if (!creatingRef.current) {
          if (TOOL_POINTS[tool] === 1) { finish(tool, [pt]); downRef.current = null; return; }
          creatingRef.current = { tool, pts: [pt], px: [p] };
          downRef.current.started = true;
        }
        schedule();
        return;
      }
      const hit = hitTest(p);
      if (!hit) return;
      store.select(hit.id);
      let d = store.get(hit.id)!;
      if (store.isLocked(d)) return;
      // Ctrl (Cmd) + drag on the body = clone: the copy (same place) is selected and dragged, the original stays
      if (hit.handle == null && (e.ctrlKey || e.metaKey)) {
        const nid = newDrawingId();
        store.clone(d.id, nid, 0, 0);
        const c = store.get(nid);
        if (c) { d = c; hit.id = nid; }
      }
      const g = geom();
      const lg = g?.chart.timeScale().coordinateToLogical(p.x);
      const pr = g?.series.coordinateToPrice(p.y);
      if (lg == null || pr == null) return;
      dragRef.current = { kind: hit.handle != null ? "handle" : "move", id: hit.id, i: hit.handle ?? -1, orig: d, startIdx: lg as number, startPrice: pr as number };
      store.beginTx();
      schedule();
      // لمس طولانی روی رسم = منوی رسم (iOS رویداد contextmenu نمی‌ده)
      if (e.pointerType === "touch" && P.current.onContextHit) {
        const id = hit.id, cx = e.clientX, cy = e.clientY;
        const timer = window.setTimeout(() => {
          lpRef.current = null;
          if (!dragRef.current || dragRef.current.id !== id) return;
          dragRef.current = null;
          store.endTx();
          const r = wrap.getBoundingClientRect();
          P.current.onContextHit?.(id, cx - r.left, cy - r.top);
          schedule();
        }, 520);
        lpRef.current = { timer, x: e.clientX, y: e.clientY };
      }
    };

    // نسخه‌های سازگاری (mouse/touch) رو هم می‌بندیم تا چارت پن نشه
    const onCompat = (e: Event) => {
      const te = e as TouchEvent;
      const pt = te.touches?.[0] ?? (e as MouseEvent);
      if (claim(e, pt.clientX, pt.clientY) || dragRef.current || creatingRef.current) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }
    };

    const clearLp = () => { if (lpRef.current) { window.clearTimeout(lpRef.current.timer); lpRef.current = null; } };
    const onWinMove = (e: PointerEvent) => {
      if (lpRef.current && Math.hypot(e.clientX - lpRef.current.x, e.clientY - lpRef.current.y) > 8) clearLp();
      ctrlRef.current = e.ctrlKey || e.metaKey;
      const p = local(e.clientX, e.clientY);
      const cr = creatingRef.current;
      if (dragRef.current) {
        const dr = dragRef.current;
        const g = geom();
        if (!g) return;
        if (dr.kind === "handle") {
          const pt = toPoint(p, P.current.magnet || ctrlRef.current);
          if (pt) store.live(store.items.map((d) => (d.id === dr.id ? applyHandleDrag(dr.orig, dr.i, pt) : d)));
        } else {
          const lg = g.chart.timeScale().coordinateToLogical(p.x);
          const pr = g.series.coordinateToPrice(p.y);
          if (lg != null && pr != null) {
            const dIdx = (lg as number) - dr.startIdx, dPrice = (pr as number) - dr.startPrice;
            const moved = moveDrawing(dr.orig, (t) => indexToTime(g.times, g.c.tfSec, timeToIndex(g.times, g.c.tfSec, t) + dIdx), (v) => v + dPrice);
            store.live(store.items.map((d) => (d.id === dr.id ? moved : d)));
          }
        }
        schedule();
        return;
      }
      if (cr?.brush) {
        const last = cr.px[cr.px.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) >= 2) {
          const pt = toPoint(p, false);
          if (pt) { cr.pts.push(pt); cr.px.push(p); schedule(); }
        }
        return;
      }
      if (P.current.tool && P.current.tool !== "eraser" && hoverRef.current) {
        const pt = toPoint(p, P.current.magnet || ctrlRef.current);
        if (pt) { cursorRef.current = pt; if (cr || TOOL_POINTS[P.current.tool] === 1) schedule(); }
      }
    };

    const onWinUp = (e: PointerEvent) => {
      clearLp();
      if (dragRef.current) { dragRef.current = null; store.endTx(); schedule(); return; }
      const cr = creatingRef.current;
      const dn = downRef.current;
      downRef.current = null;
      if (!cr || !dn) return;
      const p = local(e.clientX, e.clientY);
      if (cr.brush) {
        const idx = simplifyRDP(cr.px, 1.5);
        const pts = idx.map((i) => cr.pts[i]);
        creatingRef.current = null;
        if (pts.length >= 2) finish(cr.tool, pts);
        else schedule();
        return;
      }
      const need = TOOL_POINTS[cr.tool];
      const moved = Math.hypot(p.x - dn.x, p.y - dn.y) > 8;
      const snap = P.current.magnet || e.ctrlKey || e.metaKey;
      if (dn.started) {
        // the first point was just placed: when dragged, the second point is right here
        if (moved) {
          const pt = toPoint(p, snap);
          if (pt) { cr.pts.push(pt); cr.px.push(p); }
        }
      } else {
        const pt = toPoint(p, snap);
        if (pt) { cr.pts.push(pt); cr.px.push(p); }
      }
      if (isMultiTool(cr.tool)) { schedule(); return; }
      if (cr.pts.length >= need) finish(cr.tool, cr.pts.slice(0, need));
      else schedule();
    };

    const onWrapMove = (e: PointerEvent) => {
      hoverRef.current = true;
      if (dragRef.current || creatingRef.current?.brush) return;
      const p = local(e.clientX, e.clientY);
      const t = e.target as HTMLElement | null;
      if (t?.closest?.(".pd-ui, .pp-replay, .pp-menu, .pc-nav, .pc-axisbtns")) { wrap.classList.remove("pd-hit"); return; }
      ctrlRef.current = e.ctrlKey || e.metaKey;
      if (P.current.tool && P.current.tool !== "eraser") {
        const pt = inPlot(p) ? toPoint(p, P.current.magnet || ctrlRef.current) : null;
        cursorRef.current = pt;
        if (pt) lastPtRef.current = pt;
        if (creatingRef.current || TOOL_POINTS[P.current.tool] === 1) schedule();
        return;
      }
      const hit = inPlot(p) ? hitTest(p) : null;
      wrap.classList.toggle("pd-hit", !!hit);
      if (!P.current.tool) { const pt = inPlot(p) ? toPoint(p, false) : null; if (pt) lastPtRef.current = pt; }
      const hid = hit?.id ?? null;
      if (hid !== hoverIdRef.current) { hoverIdRef.current = hid; schedule(); }
    };
    const onLeave = () => { hoverRef.current = false; cursorRef.current = null; wrap.classList.remove("pd-hit"); if (hoverIdRef.current) { hoverIdRef.current = null; schedule(); } if (creatingRef.current || P.current.tool) schedule(); };

    /** multi-click tools (Path, Polyline) end with a double click or Enter */
    const finishMulti = (dropLast: boolean) => {
      const cr = creatingRef.current;
      if (!cr || !isMultiTool(cr.tool)) return false;
      const pts: DrawPoint[] = [], px: Pt[] = [];
      cr.pts.forEach((q, i) => { const pp = cr.px[i]; const prev = px[px.length - 1]; if (!prev || Math.hypot(pp.x - prev.x, pp.y - prev.y) > 5) { pts.push(q); px.push(pp); } });
      void dropLast;
      if (pts.length >= 2) finish(cr.tool, pts);
      else { creatingRef.current = null; schedule(); }
      return true;
    };

    const onDbl = (e: MouseEvent) => {
      const p = local(e.clientX, e.clientY);
      if (finishMulti(true)) { e.stopPropagation(); return; }
      if (P.current.tool || !inPlot(p)) return;
      const hit = hitTest(p);
      const d = hit && store.get(hit.id);
      if (d && P.current.onOpenSettings) { store.dialogTab = null; P.current.onOpenSettings(d.id); }
    };

    wrap.addEventListener("pointerdown", onDown, true);
    wrap.addEventListener("mousedown", onCompat, true);
    wrap.addEventListener("touchstart", onCompat, { capture: true, passive: false });
    wrap.addEventListener("pointermove", onWrapMove);
    wrap.addEventListener("pointerleave", onLeave);
    wrap.addEventListener("dblclick", onDbl);
    const onCtx = (e: MouseEvent) => {
      const p = local(e.clientX, e.clientY);
      if (P.current.tool || !inPlot(p) || !P.current.onContextHit) return;
      const hit = hitTest(p);
      if (!hit) return;
      e.preventDefault(); e.stopPropagation();
      store.select(hit.id);
      const r = wrap.getBoundingClientRect();
      P.current.onContextHit(hit.id, e.clientX - r.left, e.clientY - r.top);
    };
    wrap.addEventListener("contextmenu", onCtx, true);
    window.addEventListener("pointermove", onWinMove);
    window.addEventListener("pointerup", onWinUp);
    window.addEventListener("pointercancel", onWinUp);

    const paste = () => {
      const src = drawClip;
      if (!src || !src.points.length) return;
      const g = geom();
      const at = lastPtRef.current;
      let dT = P.current.tf ? TF_SECONDS[P.current.tf] * 2 : 600, dP = 0;
      if (at) { dT = at.time - src.points[0].time; dP = at.price - src.points[0].price; }
      else if (g) { const y = g.series.priceToCoordinate(src.points[0].price); const p2 = y != null ? g.series.coordinateToPrice(y + 18) : null; if (p2 != null) dP = (p2 as number) - src.points[0].price; }
      store.clone(src.id, newDrawingId(), dT, dP, src);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      // a dialog (drawing settings, chart settings, indicators, ...) owns the keyboard: Delete / Escape / undo must not touch the chart behind it
      if (document.querySelector(".pc-root .tvd-dlg, .pc-root .pc-dialog, .tvd-dlg, .pc-dialog")) return;
      const active = hoverRef.current || !!store.selectedId || !!P.current.tool || !!creatingRef.current;
      if (!active) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Enter" && creatingRef.current && finishMulti(false)) { e.preventDefault(); return; }
      if (e.key === "Escape") {
        if (creatingRef.current && isMultiTool(creatingRef.current.tool) && creatingRef.current.pts.length >= 2) { finishMulti(false); return; }
        if (creatingRef.current) { creatingRef.current = null; schedule(); }
        else if (P.current.tool) P.current.onToolDone();
        else if (store.selectedId) store.select(null);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && store.selectedId) {
        const d = store.get(store.selectedId);
        if (d && !store.isLocked(d)) { e.preventDefault(); store.remove(d.id); }
        return;
      }
      if (mod && (e.key === "c" || e.key === "C") && store.selectedId) { const d = store.get(store.selectedId); if (d) { e.preventDefault(); drawClip = d; } return; }
      if (mod && (e.key === "v" || e.key === "V") && drawClip) { e.preventDefault(); paste(); return; }
      if (mod && (e.key === "z" || e.key === "Z") && !e.shiftKey) { e.preventDefault(); store.undo(); return; }
      if (mod && (e.key === "y" || e.key === "Y" || ((e.key === "z" || e.key === "Z") && e.shiftKey))) { e.preventDefault(); store.redo(); }
    };
    document.addEventListener("keydown", onKey);

    return () => {
      wrap.removeEventListener("pointerdown", onDown, true);
      wrap.removeEventListener("mousedown", onCompat, true);
      wrap.removeEventListener("touchstart", onCompat, true);
      wrap.removeEventListener("pointermove", onWrapMove);
      wrap.removeEventListener("pointerleave", onLeave);
      wrap.removeEventListener("dblclick", onDbl);
      wrap.removeEventListener("contextmenu", onCtx, true);
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onWinUp);
      window.removeEventListener("pointercancel", onWinUp);
      document.removeEventListener("keydown", onKey);
    };
  }, [geom, schedule, store, toPoint]);

  // کلاس‌های وضعیت روی ظرف (نشانگر و touch-action)
  useEffect(() => {
    const wrap = canvasRef.current?.parentElement;
    if (!wrap) return;
    wrap.classList.toggle("pd-tool", !!props.tool && props.tool !== "eraser");
    wrap.classList.toggle("pd-eraser", props.tool === "eraser");
    wrap.classList.toggle("pd-cur-dot", !props.tool && store.cursor === "dot");
    wrap.classList.toggle("pd-cur-arrow", !props.tool && store.cursor === "arrow");
    if (!props.tool || props.tool === "eraser") creatingRef.current = null;
  }, [props.tool, store.cursor, store]);

  // cursor type: Cross shows the crosshair lines, Dot and Arrow hide them (price / time labels stay)
  useEffect(() => {
    const ch = props.getChart();
    const key = store.cursor;
    if (!ch || (appliedCursor.current.chart === ch && appliedCursor.current.cursor === key)) return;
    appliedCursor.current = { chart: ch, cursor: key };
    const v = key === "cross";
    try { ch.applyOptions({ crosshair: { vertLine: { visible: v }, horzLine: { visible: v } } }); } catch { /* chart not ready yet */ }
  });

  // ── نوار کوچک ترسیم انتخاب‌شده ─────────────────────
  const sel = store.get(store.selectedId);
  /** selection bounding box in the wrap's coordinates (the floating bar avoids it) */
  const getAvoid = (): { l: number; t: number; r: number; b: number }[] | null => {
    const g = geom();
    if (!g || !sel) return null;
    const hs = handlesFor(sel, g.c);
    if (!hs.length) return null;
    const ox = offX();
    const xs = hs.map((h) => h.x), ys = hs.map((h) => h.y);
    const rects = [{ l: Math.min(...xs) + ox, r: Math.max(...xs) + ox, t: Math.min(...ys), b: Math.max(...ys) }];
    // boxed labels (stats / measure / position) must stay readable too
    for (const s of buildShapes(sel, g.c)) {
      if (s.k !== "label" || !s.box) continue;
      const lb = labelBox(s);
      rects.push({ l: lb.x + ox, r: lb.x + lb.w + ox, t: lb.y, b: lb.y + lb.h });
    }
    return rects;
  };
  const copySel = () => { if (sel) drawClip = sel; };
  const clone = () => {
    if (!sel) return;
    const g = geom();
    let dPrice = 0;
    if (g && sel.points[0]) {
      const y = g.series.priceToCoordinate(sel.points[0].price);
      const p2 = y != null ? g.series.coordinateToPrice(y + 18) : null;
      if (p2 != null) dPrice = (p2 as number) - sel.points[0].price;
    }
    store.clone(sel.id, newDrawingId(), TF_SECONDS[P.current.tf] * 2, dPrice);
  };
  return (
    <>
      <canvas ref={canvasRef} className="pd-canvas" aria-hidden />
      {sel && !store.hideAll && visibleOn(sel, props.tf) && (
        <ProDrawContextBar
          store={store}
          sel={sel}
          host={props.host ?? null}
          tf={props.tf}
          getAvoid={getAvoid}
          onClone={clone}
          onCopy={copySel}
          onAlert={props.onAlert}
          onAlertLine={props.onAlertLine}
          onOpenSettings={(id, tab?: OpenTab) => { store.dialogTab = tab ?? null; props.onOpenSettings?.(id); }}
        />
      )}
      {store.objectTree && <ProObjectTree store={store} tf={props.tf} host={props.host ?? null} />}
      {store.items.some((d) => d.hidden) && !store.hideAll && (
        <button type="button" className="pd-ui pd-unhide btn btn-outline btn-sm" onClick={() => store.commit(store.items.map((d) => (d.hidden ? { ...d, hidden: false } : d)))}>
          <Eye size={14} />Show hidden
        </button>
      )}
    </>
  );
}
