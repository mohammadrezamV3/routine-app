"use client";

import "./pro-draw.css";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Copy, Eye, EyeOff, Lock, LockOpen, Minus, Trash2 } from "lucide-react";
import type { IChartApi, ISeriesApi, Logical, SeriesType } from "lightweight-charts";
import { TF_SECONDS, type Candle, type Drawing, type DrawingTool, type DrawPoint, type Timeframe } from "@/lib/marketData/types";
import {
  applyHandleDrag, buildShapes, handlesFor, hitShapes, indexToTime, makeDrawing, moveDrawing, shapesBBox, simplifyRDP,
  snapOHLC, timeToIndex, TOOL_POINTS, type Ctx, type Pt, type Shape,
} from "@/lib/proChart/drawGeom";
import { renderHandles, renderShapes } from "@/lib/proChart/drawRender";
import { newDrawingId, type DrawingStore } from "@/lib/proChart/drawStore";
import { SegmentedTabs } from "./SegmentedTabs";
import { tr } from "@/lib/i18n";

export const DRAW_COLORS = ["#4C9AFF", "#F5B83D", "#16C79A", "#E05252", "#C77DFF", "#FF7A59", "#D1D4DC"];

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
};

type Creating = { tool: DrawingTool; pts: DrawPoint[]; px: Pt[]; brush?: boolean };
type Drag = { kind: "handle" | "move"; id: string; i: number; orig: Drawing; startIdx: number; startPrice: number };
const HIT_TOL = 7;
const visibleOn = (d: { hidden?: boolean; tfs?: Timeframe[] }, tf: Timeframe) => !d.hidden && (!d.tfs || d.tfs.length === 0 || d.tfs.includes(tf));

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
  // نوار کوچک: موقعیت در ref و مستقیم روی DOM تا کشیدن رسم هر حرکت یک رندر React نسازه؛ state فقط نمایش/پنهان‌شدنه
  const [barOn, setBarOn] = useState(false);
  const barPos = useRef({ x: 0, y: 0 });
  const barEl = useRef<HTMLDivElement | null>(null);
  const [focusText, setFocusText] = useState(false);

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
    if (!g) { setBarOn((b) => (b ? false : b)); return; }
    const { items, selectedId, hideAll } = store;
    const ox = offX();
    ctx.save();
    ctx.translate(ox, 0);
    ctx.beginPath(); ctx.rect(0, 0, g.c.b.w, g.c.b.h); ctx.clip();
    let selShapes: Shape[] | null = null;
    if (!hideAll) {
      for (const d of items) {
        if (!visibleOn(d, P.current.tf)) continue;
        const shapes = buildShapes(d, g.c);
        renderShapes(ctx, shapes, { color: d.style?.color ?? P.current.color });
        if (d.id === selectedId) selShapes = shapes;
      }
    }
    const cr = creatingRef.current;
    if (cr) {
      const pts = [...cr.pts];
      if (!cr.brush && cursorRef.current && pts.length < Math.max(TOOL_POINTS[cr.tool], 1)) {
        while (pts.length < TOOL_POINTS[cr.tool]) pts.push(cursorRef.current);
      }
      if (pts.length >= 1 && (cr.brush || pts.length >= TOOL_POINTS[cr.tool])) {
        const pd = makeDrawing(cr.tool, pts, "preview", P.current.color);
        renderShapes(ctx, buildShapes(pd, g.c), { color: P.current.color, alpha: 0.85 });
        renderHandles(ctx, handlesFor(pd, g.c).filter((_, i) => i < cr.pts.length), P.current.color);
      }
    } else if (P.current.tool && cursorRef.current && TOOL_POINTS[P.current.tool] === 1) {
      const pd = makeDrawing(P.current.tool, [cursorRef.current], "preview", P.current.color);
      renderShapes(ctx, buildShapes(pd, g.c), { color: P.current.color, alpha: 0.5 });
    }
    const sel = store.get(selectedId);
    if (sel && visibleOn(sel, P.current.tf) && !hideAll && !sel.locked) renderHandles(ctx, handlesFor(sel, g.c), sel.style?.color ?? P.current.color, dragRef.current?.i);
    ctx.restore();
    // جای نوار کوچک
    if (sel && selShapes && !hideAll) {
      const bb = shapesBBox(selShapes, g.c.b);
      if (bb) {
        const half = Math.min((barEl.current?.offsetWidth ?? 220) / 2, W / 2 - 4);
        const nx = Math.round(Math.max(half + 4, Math.min(W - half - 4, ox + bb.x + bb.w / 2)));
        let ny = bb.y - 46;
        if (ny < 4) ny = bb.y + bb.h + 10;
        ny = Math.round(Math.max(4, Math.min(H - 48, ny)));
        barPos.current = { x: nx, y: ny };
        if (barEl.current) { barEl.current.style.left = `${nx}px`; barEl.current.style.top = `${ny}px`; }
        setBarOn((b) => (b ? b : true));
      }
    } else setBarOn((b) => (b ? false : b));
  }, [geom, store]);

  const schedule = useCallback(() => { if (!rafRef.current) rafRef.current = requestAnimationFrame(draw); }, [draw]);
  useEffect(() => { if (barOn) schedule(); }, [barOn, schedule]);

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
    const iv = setInterval(() => { attach(); if (!document.hidden) check(); }, 700);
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
  }, [check, schedule]);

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
      if (sel && visibleOn(sel, P.current.tf) && !sel.locked) {
        for (const h of handlesFor(sel, g.c)) if (Math.hypot(h.x - p.x, h.y - p.y) <= 10) return { id: sel.id, handle: h.i };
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
      const d = makeDrawing(tool, pts, newDrawingId(), P.current.color);
      creatingRef.current = null;
      store.add(d);
      if (tool === "text" || tool === "pricenote") setFocusText(true);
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
      downRef.current = { x: p.x, y: p.y, started: false };
      if (tool) {
        const pt = toPoint(p, P.current.magnet);
        if (!pt) return;
        if (tool === "brush") { creatingRef.current = { tool, pts: [pt], px: [p], brush: true }; schedule(); return; }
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
      const d = store.get(hit.id)!;
      if (d.locked) return;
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
      const p = local(e.clientX, e.clientY);
      const cr = creatingRef.current;
      if (dragRef.current) {
        const dr = dragRef.current;
        const g = geom();
        if (!g) return;
        if (dr.kind === "handle") {
          const pt = toPoint(p, P.current.magnet);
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
      if (P.current.tool && hoverRef.current) {
        const pt = toPoint(p, P.current.magnet);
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
        if (pts.length >= 2) finish("brush", pts);
        else schedule();
        return;
      }
      const need = TOOL_POINTS[cr.tool];
      const moved = Math.hypot(p.x - dn.x, p.y - dn.y) > 8;
      if (dn.started) {
        // اولین نقطه همین الان گذاشته شد: اگه کشیده شده، نقطه‌ی دوم همین‌جاست
        if (moved) {
          const pt = toPoint(p, P.current.magnet);
          if (pt) { cr.pts.push(pt); cr.px.push(p); }
        }
      } else {
        const pt = toPoint(p, P.current.magnet);
        if (pt) { cr.pts.push(pt); cr.px.push(p); }
      }
      if (cr.pts.length >= need) finish(cr.tool, cr.pts.slice(0, need));
      else schedule();
    };

    const onWrapMove = (e: PointerEvent) => {
      hoverRef.current = true;
      if (dragRef.current || creatingRef.current?.brush) return;
      const p = local(e.clientX, e.clientY);
      const t = e.target as HTMLElement | null;
      if (t?.closest?.(".pd-ui, .pp-replay, .pp-menu, .pc-nav, .pc-axisbtns")) { wrap.classList.remove("pd-hit"); return; }
      if (P.current.tool) {
        const pt = inPlot(p) ? toPoint(p, P.current.magnet) : null;
        cursorRef.current = pt;
        if (creatingRef.current || TOOL_POINTS[P.current.tool] === 1) schedule();
        return;
      }
      wrap.classList.toggle("pd-hit", inPlot(p) && !!hitTest(p));
    };
    const onLeave = () => { hoverRef.current = false; cursorRef.current = null; wrap.classList.remove("pd-hit"); if (creatingRef.current || P.current.tool) schedule(); };

    const onDbl = (e: MouseEvent) => {
      const p = local(e.clientX, e.clientY);
      if (P.current.tool || !inPlot(p)) return;
      const hit = hitTest(p);
      const d = hit && store.get(hit.id);
      if (d && (d.tool === "text" || d.tool === "pricenote")) setFocusText(true);
      else if (d && P.current.onOpenSettings) P.current.onOpenSettings(d.id);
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

    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const active = hoverRef.current || !!store.selectedId || !!P.current.tool || !!creatingRef.current;
      if (!active) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        if (creatingRef.current) { creatingRef.current = null; schedule(); }
        else if (P.current.tool) P.current.onToolDone();
        else if (store.selectedId) store.select(null);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && store.selectedId) {
        const d = store.get(store.selectedId);
        if (d && !d.locked) { e.preventDefault(); store.remove(d.id); }
        return;
      }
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
    wrap.classList.toggle("pd-tool", !!props.tool);
    if (!props.tool) creatingRef.current = null;
  }, [props.tool]);

  // ── نوار کوچک ترسیم انتخاب‌شده ─────────────────────
  const sel = store.get(store.selectedId);
  const patchStyle = (st: Partial<NonNullable<Drawing["style"]>>) => { if (sel) store.update(sel.id, (d) => ({ ...d, style: { ...d.style, ...st } })); };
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
  const hasText = sel && (sel.tool === "text" || sel.tool === "pricenote");
  const curColor = sel?.style?.color ?? props.color;

  return (
    <>
      <canvas ref={canvasRef} className="pd-canvas" aria-hidden />
      {sel && barOn && !store.hideAll && visibleOn(sel, props.tf) && (
        <div ref={barEl} className="pd-ui pd-bar" style={{ left: barPos.current.x, top: barPos.current.y }} dir="ltr" role="toolbar" aria-label={tr("ویرایش ترسیم", "Edit drawing")}>
          <div className="pd-swatches">
            {DRAW_COLORS.map((c) => (
              <button key={c} type="button" className={`pd-sw${curColor === c ? " is-on" : ""}`} style={{ background: c }} aria-label={tr("رنگ", "Color") + " " + c} title={tr("رنگ", "Color")} onClick={() => patchStyle({ color: c })} />
            ))}
          </div>
          <SegmentedTabs<string>
            className="pd-width"
            options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))}
            active={String(Math.round(sel.style?.width ?? 2))}
            onChange={(v) => patchStyle({ width: Number(v) })}
            ariaLabel={tr("ضخامت", "Width")}
          />
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-pressed={!!sel.style?.dash} aria-label={tr("خط‌چین", "Dashed")} title={tr("خط‌چین", "Dashed")} onClick={() => patchStyle({ dash: !sel.style?.dash })}><Minus size={15} strokeDasharray="3 2" /></button>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-pressed={!!sel.locked} aria-label={tr("قفل", "Lock")} title={tr("قفل", "Lock")} onClick={() => store.update(sel.id, { locked: !sel.locked })}>{sel.locked ? <Lock size={15} /> : <LockOpen size={15} />}</button>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("پنهان کردن", "Hide")} title={tr("پنهان کردن", "Hide")} onClick={() => store.update(sel.id, { hidden: true })}><EyeOff size={15} /></button>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("کپی", "Duplicate")} title={tr("کپی", "Duplicate")} onClick={clone}><Copy size={15} /></button>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("حذف", "Delete")} title={tr("حذف", "Delete")} onClick={() => store.remove(sel.id)}><Trash2 size={15} /></button>
          {hasText && (
            <input
              className="wsearch-newform-name pd-text"
              dir="auto"
              maxLength={200}
              autoFocus={focusText}
              value={sel.style?.text ?? ""}
              placeholder={tr("متن", "Text")}
              aria-label={tr("متن", "Text")}
              onChange={(e) => patchStyle({ text: e.target.value })}
              onBlur={() => setFocusText(false)}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); e.stopPropagation(); }}
            />
          )}
        </div>
      )}
      {store.items.some((d) => d.hidden) && !store.hideAll && (
        <button type="button" className="pd-ui pd-unhide btn btn-outline btn-sm" onClick={() => store.commit(store.items.map((d) => (d.hidden ? { ...d, hidden: false } : d)))}>
          <Eye size={14} />{tr("نمایش پنهان‌ها", "Show hidden")}
        </button>
      )}
    </>
  );
}
