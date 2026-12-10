"use client";

// بازپخش کندل (Bar Replay) مثل TradingView: اول کندل شروع انتخاب می‌شه (خط آبی دنبال موس + برچسب زمان روی محور)،
// بعد چارت فقط کندل‌ها تا مکان‌نما رو نشون می‌ده و نوار کنترل پایین-وسط چارت پخش/قدم/سرعت/پرش به لحظه‌ی واقعی رو می‌ده.
// خود چارت (ProChart) باید `replayCandles` رو به‌جای کندل‌های واقعی رندر کنه؛ اینجا فقط وضعیت و کنترل‌هاست.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Logical } from "lightweight-charts";
import "./pro-replay.css";
import type { ProChartApi } from "./ProChart";
import type { Candle } from "@/lib/marketData/types";
import {
  REPLAY_MIN_CANDLES, REPLAY_SPEEDS, clampStart, fmtReplayLabel, indexAtTime, isIntradayTf, jumpToTimeIndex, lastIndex, nextCursor,
  parseJumpInput, randomStartIndex, replayIntervalMs, sliceTo, speedLabel, type ReplaySpeed,
} from "@/lib/proPanels/replayLogic";

export type ReplayCtrl = {
  /** کندل‌های برش‌خورده برای رندر چارت؛ null = حالت عادی */
  replayCandles: Candle[] | null;
  api: ProChartApi | null;
  /** حالت بازپخش روشنه (نوار دیده می‌شه)، چه شروع شده باشه چه نه */
  open: boolean;
  /** شروع شده: چارت روی کندل‌های برش‌خورده‌ست */
  active: boolean;
  /** منتظر کلیک روی چارت برای کندل شروع (یا مقصد) */
  picking: boolean;
  playing: boolean;
  speed: ReplaySpeed;
  cursor: number;
  total: number;
  error: string | null;
  beginPick: () => void;
  cancelPick: () => void;
  /** اگه شروع نشده باشه شروع می‌کنه، وگرنه می‌پره به اون زمان */
  goToTime: (t: number) => void;
  startAtTime: (t: number) => void;
  startFirst: () => void;
  startRandom: () => void;
  setPlaying: (p: boolean) => void;
  setSpeed: (s: ReplaySpeed) => void;
  step: () => void;
  stop: () => void;
  timeframe: string;
  /** پیام کوتاه آخرین پرش (مثلا عقب‌رفتن با معامله‌ی باز ممنوعه)؛ null = بدون پیام */
  notice: string | null;
  clearNotice: () => void;
  /** پرش به آخرین کندل (لحظه‌ی واقعی) */
  jumpToLast: () => void;
  /** بررسی بیرونی عقب‌رفتن: اگه true برگردونه (معامله‌ی باز داریم) پرش به عقب رد می‌شه */
  rewindBlockedRef: React.MutableRefObject<(() => boolean) | null>;
};

export function useProReplay(api: ProChartApi | null): ReplayCtrl {
  const [full, setFull] = useState<Candle[] | null>(null);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>("1");
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const rewindBlockedRef = useRef<(() => boolean) | null>(null);
  const cursorRef = useRef(0);
  cursorRef.current = cursor;

  const startAtTime = useCallback((t: number) => {
    if (!api) return;
    setOpen(true);
    const all = api.getCandles();
    if (all.length < REPLAY_MIN_CANDLES + 1) { setError("Not enough candles for replay"); setPicking(false); return; }
    const idx = indexAtTime(all, t);
    setError(null);
    setNotice(null);
    setFull(all.slice());
    setCursor(clampStart(all, idx < 0 ? 0 : idx));
    setPlaying(false);
    setPicking(false);
  }, [api]);

  // پرش به یک اندیس: جلو = همه‌ی کندل‌های بینراهی به ترتیب از موتور معامله‌ی تمرینی رد می‌شن (چون replayCandles یک‌جا بلند می‌شه)،
  // عقب = فقط وقتی معامله‌ی بازی نیست
  const moveTo = useCallback((idx: number) => {
    if (!full) return;
    const cur = cursorRef.current;
    if (idx === cur) { setNotice(null); return; }
    if (idx < cur && rewindBlockedRef.current?.()) {
      setNotice("Can't jump back with an open position, close it first");
      return;
    }
    setNotice(null);
    setPlaying(false);
    setCursor(idx);
  }, [full]);
  const jumpToLast = useCallback(() => { if (full) moveTo(lastIndex(full.length)); }, [full, moveTo]);
  const jumpToTime = useCallback((t: number) => {
    if (!full) return;
    const r = jumpToTimeIndex(full, t);
    moveTo(r.index);
    if (r.clamped === "before") setNotice("That date is before the first candle, jumped to the nearest point");
    else if (r.clamped === "after") setNotice("That date is after the last candle, jumped to the end");
  }, [full, moveTo]);
  const goToTime = useCallback((t: number) => { if (full) jumpToTime(t); else startAtTime(t); }, [full, jumpToTime, startAtTime]);

  const startFirst = useCallback(() => {
    const all = full ?? api?.getCandles() ?? [];
    if (all.length) goToTime(all[0].time);
  }, [full, api, goToTime]);
  const startRandom = useCallback(() => {
    const all = full ?? api?.getCandles() ?? [];
    if (all.length > REPLAY_MIN_CANDLES) goToTime(all[randomStartIndex(all.length, Math.random())].time);
    else if (all.length) goToTime(all[0].time);
  }, [full, api, goToTime]);

  // انتخاب نقطه با کلیک روی چارت (یک‌بار، قبل از رسیدن رویداد به خود چارت)
  useEffect(() => {
    if (!picking || !api) return;
    const el = api.container;
    const onDown = (e: PointerEvent) => {
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const t = api.chart.timeScale().coordinateToTime(e.clientX - rect.left);
      setPicking(false);
      if (typeof t === "number") goToTime(t);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPicking(false); };
    el.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    const prev = el.style.cursor;
    el.style.cursor = "crosshair";
    return () => { el.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey); el.style.cursor = prev; };
  }, [picking, api, goToTime]);

  const total = full?.length ?? 0;
  useEffect(() => {
    if (!playing || !full) return;
    const t = setInterval(() => {
      setCursor((c) => {
        const n = nextCursor(c, full.length, 1);
        if (n >= full.length - 1) setPlaying(false);
        return n;
      });
    }, replayIntervalMs(speed));
    return () => clearInterval(t);
  }, [playing, speed, full]);

  const stop = useCallback(() => { setFull(null); setOpen(false); setPlaying(false); setPicking(false); setCursor(0); setNotice(null); setError(null); }, []);
  const step = useCallback(() => { if (full) setCursor((c) => nextCursor(c, full.length, 1)); }, [full]);

  // میان‌بر مثل TradingView: Shift+↓ = پخش/توقف، Shift+→ = یک کندل جلو
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowRight") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      if (e.key === "ArrowRight") { setPlaying(false); step(); return; }
      if (cursorRef.current < full.length - 1) setPlaying((p) => !p);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full, step]);

  // تغییر نماد/تایم‌فریم وسط بازپخش = خروج
  const keyRef = useRef<string>("");
  useEffect(() => {
    if (!api || !full) return;
    keyRef.current = `${api.getSymbol()?.code}|${api.getTimeframe()}`;
    const t = setInterval(() => { if (`${api.getSymbol()?.code}|${api.getTimeframe()}` !== keyRef.current) stop(); }, 1000);
    return () => clearInterval(t);
  }, [api, full, stop]);

  const replayCandles = useMemo(() => (full ? sliceTo(full, cursor) : null), [full, cursor]);
  return {
    replayCandles, api, open, active: !!full, picking, playing, speed, cursor, total, error,
    beginPick: () => { setError(null); setOpen(true); setPicking(true); }, cancelPick: () => setPicking(false),
    goToTime, startAtTime, startFirst, startRandom, setPlaying, setSpeed, step, stop,
    timeframe: api?.getTimeframe() ?? "1h", notice, clearNotice: () => setNotice(null),
    jumpToLast, rewindBlockedRef,
  };
}

// ── آیکون‌ها: خط نازک، ساخت خودمون ─────────────────────────────
const SVG = { width: 28, height: 28, viewBox: "0 0 28 28", fill: "none", stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const IcSelect = () => <svg {...SVG}><path d="M7 7v14" /><path d="M10.5 7v14" /><path d="M24 14H13.5" /><path d="M16.5 10.5 13 14l3.5 3.5" /></svg>;
const IcPlay = () => <svg {...SVG}><path d="M10 7.5v13l11-6.5z" /></svg>;
const IcPause = () => <svg {...SVG}><path d="M10 8v12" /><path d="M18 8v12" /></svg>;
const IcStep = () => <svg {...SVG}><path d="M8.5 7.5v13l10-6.5z" /><path d="M21.5 8v12" /></svg>;
const IcRealtime = () => <svg {...SVG}><path d="M8.5 7.5v13l10-6.5z" /><path d="M21 8v12" /><path d="M23.8 8v12" /></svg>;
const IcClose = () => <svg {...SVG}><path d="M9 9l10 10" /><path d="M19 9 9 19" /></svg>;
const IcChev = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.5 6.5 8 10l3.5-3.5" /></svg>;
const IcCheck = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3.5 8.5 6.5 11.5 12.5 5" /></svg>;

/** خط آبی دنبال موس + برچسب زمان روی محور + محو شدن کندل‌های سمت راست، فقط وقتی منتظر انتخاب کندل هستیم */
function PickGuide({ ctrl }: { ctrl: ReplayCtrl }) {
  const api = ctrl.api;
  const hostRef = useRef<HTMLDivElement>(null);
  const [g, setG] = useState<{ x: number; axisTop: number; axisH: number; right: number; label: string } | null>(null);
  const picking = ctrl.picking;
  const intraday = isIntradayTf(ctrl.timeframe);
  useEffect(() => {
    if (!picking || !api) { setG(null); return; }
    const el = api.container;
    const onMove = (e: PointerEvent) => {
      const host = hostRef.current;
      if (!host) return;
      const ts = api.chart.timeScale();
      const cr = el.getBoundingClientRect(), hr = host.getBoundingClientRect();
      const x0 = e.clientX - cr.left;
      const logical = ts.coordinateToLogical(x0);
      const snapped = logical === null ? null : ts.logicalToCoordinate(Math.round(logical) as Logical);
      const x = snapped ?? x0;
      const t = ts.coordinateToTime(x);
      if (typeof t !== "number") { setG(null); return; }
      const axisH = ts.height();
      const priceW = api.chart.priceScale("right").width();
      setG({ x: cr.left - hr.left + x, axisTop: cr.bottom - hr.top - axisH, axisH, right: cr.right - hr.left - priceW, label: fmtReplayLabel(t, intraday) });
    };
    el.addEventListener("pointermove", onMove, true);
    el.addEventListener("pointerdown", onMove, true);
    return () => { el.removeEventListener("pointermove", onMove, true); el.removeEventListener("pointerdown", onMove, true); };
  }, [picking, api, intraday]);
  if (!picking) return null;
  const w = g ? Math.round(g.label.length * 6.6 + 18) : 0;
  return (
    <div ref={hostRef} className="pp-pick" aria-hidden>
      {g && (
        <>
          <div className="pp-pick-fade" style={{ left: g.x, width: Math.max(0, g.right - g.x), height: g.axisTop }} />
          <div className="pp-pick-line" style={{ left: g.x, height: g.axisTop + g.axisH }} />
          <div className="pp-pick-lbl" style={{ left: Math.max(2, g.x - w / 2), top: g.axisTop, height: g.axisH, width: w }}>{g.label}</div>
        </>
      )}
    </div>
  );
}

type MenuId = "sel" | "date" | "speed" | null;

/** نوار کنترل بازپخش (برای overlaySlot، پایین-وسط چارت) */
export function ProReplayBar({ ctrl }: { ctrl: ReplayCtrl }) {
  const [menu, setMenu] = useState<MenuId>(null);
  const [date, setDate] = useState("");
  const [bad, setBad] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const down = (e: PointerEvent) => { if (!barRef.current?.contains(e.target as Node)) setMenu(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); window.removeEventListener("keydown", key); };
  }, [menu]);
  useEffect(() => { if (!ctrl.open) setMenu(null); }, [ctrl.open]);
  if (!ctrl.open) return null;

  const intraday = isIntradayTf(ctrl.timeframe);
  const atEnd = ctrl.active && ctrl.cursor >= ctrl.total - 1;
  const go = () => {
    const t = parseJumpInput(date);
    if (t === null) { setBad(true); return; }
    setBad(false); setMenu(null); ctrl.goToTime(t);
  };
  const pickItem = (fn: () => void) => () => { setMenu(null); fn(); };
  const msg = ctrl.error ?? ctrl.notice;

  return (
    <>
      <PickGuide ctrl={ctrl} />
      <div className="pp-replay pp-rbar" role="toolbar" aria-label="Bar replay" dir="ltr" ref={barRef}>
        {msg && <div className="pp-rb-msg" role="status">{msg}</div>}
        <div className="pp-rb-wrap">
          <button type="button" className={`pp-rb-btn pp-rb-sel${ctrl.picking ? " is-on" : ""}`} aria-haspopup="menu" aria-expanded={menu === "sel"}
            onClick={() => { ctrl.clearNotice(); setMenu(menu === "sel" ? null : "sel"); }}>
            <IcSelect /><span>Select bar</span><IcChev />
          </button>
          {menu === "sel" && (
            <div className="pp-rb-menu" role="menu">
              <button type="button" role="menuitem" className="pp-rb-item" onClick={pickItem(ctrl.beginPick)}>Select bar</button>
              <button type="button" role="menuitem" className="pp-rb-item" onClick={() => { setBad(false); setMenu("date"); }}>Select date</button>
              <button type="button" role="menuitem" className="pp-rb-item" onClick={pickItem(ctrl.startFirst)}>First available date</button>
              <button type="button" role="menuitem" className="pp-rb-item" onClick={pickItem(ctrl.startRandom)}>Random bar</button>
            </div>
          )}
          {menu === "date" && (
            <div className="pp-rb-menu pp-rb-datebox" role="dialog" aria-label="Select date">
              <input type={intraday ? "datetime-local" : "date"} className="pp-rb-input" value={date} aria-label="Start date" autoFocus
                onChange={(e) => { setDate(e.target.value); setBad(false); }} onKeyDown={(e) => { if (e.key === "Enter") go(); }} />
              <button type="button" className="pp-rb-go" disabled={!date} onClick={go}>Go</button>
              {bad && <span className="pp-rb-err">Invalid date</span>}
            </div>
          )}
        </div>
        <span className="pp-rb-sep" aria-hidden />
        <button type="button" className="pp-rb-btn pp-rb-ic" aria-label={ctrl.playing ? "Pause" : "Play"} title={`${ctrl.playing ? "Pause" : "Play"} (Shift + Down)`}
          disabled={!ctrl.active || atEnd} onClick={() => ctrl.setPlaying(!ctrl.playing)}>
          {ctrl.playing ? <IcPause /> : <IcPlay />}
        </button>
        <button type="button" className="pp-rb-btn pp-rb-ic" aria-label="Forward one bar" title="Forward one bar (Shift + Right)" disabled={!ctrl.active || atEnd}
          onClick={() => { ctrl.setPlaying(false); ctrl.step(); }}>
          <IcStep />
        </button>
        <div className="pp-rb-wrap">
          <button type="button" className="pp-rb-btn pp-rb-txt" aria-haspopup="menu" aria-expanded={menu === "speed"} title="Replay speed"
            onClick={() => setMenu(menu === "speed" ? null : "speed")}>
            {speedLabel(ctrl.speed)}
          </button>
          {menu === "speed" && (
            <div className="pp-rb-menu pp-rb-speed" role="menu">
              {[...REPLAY_SPEEDS].reverse().map((s) => (
                <button key={s} type="button" role="menuitemradio" aria-checked={s === ctrl.speed} className={`pp-rb-item${s === ctrl.speed ? " is-on" : ""}`}
                  onClick={pickItem(() => ctrl.setSpeed(s))}>
                  <span>{speedLabel(s)}</span>{s === ctrl.speed && <IcCheck />}
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="pp-rb-btn pp-rb-txt pp-rb-static" title="Update interval: one bar of the chart timeframe per step">{ctrl.timeframe}</span>
        <button type="button" className="pp-rb-btn pp-rb-ic" aria-label="Jump to real-time" title="Jump to real-time" disabled={!ctrl.active || atEnd} onClick={ctrl.jumpToLast}>
          <IcRealtime />
        </button>
        <span className="pp-rb-sep" aria-hidden />
        <button type="button" className="pp-rb-btn pp-rb-ic" aria-label="Close replay" title="Close replay" onClick={ctrl.stop}><IcClose /></button>
      </div>
    </>
  );
}
