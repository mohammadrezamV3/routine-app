"use client";

// بازپخش کندل (Bar Replay): نقطه‌ی شروع با کلیک روی چارت یا تاریخ، بعد چارت فقط کندل‌ها تا مکان‌نما رو نشون می‌ده.
// خود چارت (ProChart) باید `replayCandles` رو به‌جای کندل‌های واقعی رندر کنه؛ اینجا فقط وضعیت و کنترل‌هاست.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SkipForward, Square, Crosshair, FastForward, MousePointerClick, CalendarClock, ChevronsRight } from "lucide-react";
import "./pro-panels.css";
import { SegmentedTabs } from "./SegmentedTabs";
import type { ProChartApi } from "./ProChart";
import type { Candle } from "@/lib/marketData/types";
import { JUMP_STEPS, REPLAY_MIN_CANDLES, REPLAY_SPEEDS, clampStart, indexAtTime, isIntradayTf, jumpIndex, jumpToTimeIndex, lastIndex, nextCursor, parseJumpInput, sliceTo, type ReplaySpeed } from "@/lib/proPanels/replayLogic";
import { tr } from "@/lib/i18n";

export type ReplayCtrl = {
  /** کندل‌های برش‌خورده برای رندر چارت؛ null = حالت عادی */
  replayCandles: Candle[] | null;
  active: boolean;
  picking: boolean;
  playing: boolean;
  speed: ReplaySpeed;
  cursor: number;
  total: number;
  error: string | null;
  /** حالت انتخاب نقطه‌ی شروع با کلیک روی چارت */
  beginPick: () => void;
  cancelPick: () => void;
  startAtTime: (t: number) => void;
  setPlaying: (p: boolean) => void;
  setSpeed: (s: ReplaySpeed) => void;
  step: () => void;
  stop: () => void;
  /** تایم‌فریم فعلی (برای انتخاب ورودی تاریخ یا تاریخ+ساعت در پرش) */
  timeframe: string;
  /** پیام کوتاه آخرین پرش (مثلا عقب‌رفتن با معامله‌ی باز ممنوعه)؛ null = بدون پیام */
  notice: string | null;
  clearNotice: () => void;
  /** پرش نسبی (مثبت جلو، منفی عقب) */
  jumpBy: (delta: number) => void;
  jumpToTime: (t: number) => void;
  jumpToLast: () => void;
  /** انتخاب کندل مقصد با کلیک روی چارت (فقط وقتی بازپخش فعاله) */
  beginJumpPick: () => void;
  /** بررسی بیرونی عقب‌رفتن: اگه true برگردونه (معامله‌ی باز داریم) پرش به عقب رد می‌شه */
  rewindBlockedRef: React.MutableRefObject<(() => boolean) | null>;
};

export function useProReplay(api: ProChartApi | null): ReplayCtrl {
  const [full, setFull] = useState<Candle[] | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>("1");
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pickMode, setPickMode] = useState<"start" | "jump">("start");
  const rewindBlockedRef = useRef<(() => boolean) | null>(null);
  const cursorRef = useRef(0);
  cursorRef.current = cursor;

  const startAtTime = useCallback((t: number) => {
    if (!api) return;
    const all = api.getCandles();
    if (all.length < REPLAY_MIN_CANDLES + 1) { setError(tr("کندل کافی برای بازپخش نیست", "Not enough candles for replay")); setPicking(false); return; }
    const idx = indexAtTime(all, t);
    setError(null);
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
      setNotice(tr("با معامله‌ی باز نمی‌شه عقب رفت، اول ببندش", "Can't jump back with an open position, close it first"));
      return;
    }
    setNotice(null);
    setPlaying(false);
    setCursor(idx);
  }, [full]);
  const jumpBy = useCallback((delta: number) => { if (full) moveTo(jumpIndex(cursorRef.current, full.length, delta)); }, [full, moveTo]);
  const jumpToLast = useCallback(() => { if (full) moveTo(lastIndex(full.length)); }, [full, moveTo]);
  const jumpToTime = useCallback((t: number) => {
    if (!full) return;
    const r = jumpToTimeIndex(full, t);
    moveTo(r.index);
    if (r.clamped === "before") setNotice(tr("اون تاریخ قبل از اولین کندله، به نزدیک‌ترین نقطه رفتم", "That date is before the first candle, jumped to the nearest point"));
    else if (r.clamped === "after") setNotice(tr("اون تاریخ بعد از آخرین کندله، به آخر رفتم", "That date is after the last candle, jumped to the end"));
  }, [full, moveTo]);
  const beginJumpPick = useCallback(() => { if (!full) return; setNotice(null); setPlaying(false); setPickMode("jump"); setPicking(true); }, [full]);

  // انتخاب نقطه با کلیک روی چارت (یک‌بار، قبل از رسیدن رویداد به خود چارت)
  useEffect(() => {
    if (!picking || !api) return;
    const el = api.container;
    const onDown = (e: PointerEvent) => {
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const t = api.chart.timeScale().coordinateToTime(e.clientX - rect.left);
      if (typeof t === "number") { if (pickMode === "jump") { setPicking(false); jumpToTime(t); } else startAtTime(t); }
      else setPicking(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPicking(false); };
    el.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    const prev = el.style.cursor;
    el.style.cursor = "crosshair";
    return () => { el.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey); el.style.cursor = prev; };
  }, [picking, api, startAtTime, pickMode, jumpToTime]);

  const total = full?.length ?? 0;
  useEffect(() => {
    if (!playing || !full) return;
    const t = setInterval(() => {
      setCursor((c) => {
        const n = nextCursor(c, full.length, 1);
        if (n >= full.length - 1) setPlaying(false);
        return n;
      });
    }, Math.max(40, 1000 / Number(speed)));
    return () => clearInterval(t);
  }, [playing, speed, full]);

  const stop = useCallback(() => { setFull(null); setPlaying(false); setPicking(false); setCursor(0); setNotice(null); }, []);

  // میان‌بر Shift+فلش راست = ده کندل جلو
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.shiftKey || e.key !== "ArrowRight" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      jumpBy(10);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full, jumpBy]);
  const step = useCallback(() => { if (full) setCursor((c) => nextCursor(c, full.length, 1)); }, [full]);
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
    replayCandles, active: !!full, picking, playing, speed, cursor, total, error,
    beginPick: () => { setError(null); setPickMode("start"); setPicking(true); }, cancelPick: () => setPicking(false),
    startAtTime, setPlaying, setSpeed, step, stop,
    timeframe: api?.getTimeframe() ?? "1h", notice, clearNotice: () => setNotice(null),
    jumpBy, jumpToTime, jumpToLast, beginJumpPick, rewindBlockedRef,
  };
}

/** پنجره‌ی کوچک پرش: انتخاب کندل، تاریخ، پرش‌های سریع، رفتن به آخر */
function JumpPopover({ ctrl, onClose }: { ctrl: ReplayCtrl; onClose: () => void }) {
  const intraday = isIntradayTf(ctrl.timeframe);
  const [date, setDate] = useState("");
  const [bad, setBad] = useState(false);
  const atEnd = ctrl.cursor >= ctrl.total - 1;
  const go = () => {
    const t = parseJumpInput(date);
    if (t === null) { setBad(true); return; }
    setBad(false);
    ctrl.jumpToTime(t);
  };
  return (
    <div className="pp-jump" role="dialog" aria-label={tr("پرش", "Jump to")} dir={tr("rtl", "ltr")}>
      <div className="pp-jump-sec">
        <button type="button" className="btn btn-tonal btn-sm" onClick={() => { onClose(); ctrl.beginJumpPick(); }}>
          <MousePointerClick size={14} />{tr("انتخاب کندل", "Pick a bar")}
        </button>
      </div>
      <div className="pp-jump-sec">
        <label className="pp-jump-lbl">{tr("تاریخ", "Date")}{intraday ? ` ${tr("و ساعت (UTC)", "and time (UTC)")}` : ""}</label>
        <div className="pp-jump-row">
          <input type={intraday ? "datetime-local" : "date"} className="wsearch-newform-name trade-glass-field pp-date" dir="ltr" value={date}
            aria-label={tr("تاریخ پرش", "Jump date")} onChange={(e) => { setDate(e.target.value); setBad(false); }}
            onKeyDown={(e) => { if (e.key === "Enter") go(); }} />
          <button type="button" className="btn btn-primary btn-sm" disabled={!date} onClick={go}><CalendarClock size={14} />{tr("برو", "Go")}</button>
        </div>
        {bad && <span className="pp-err">{tr("تاریخ معتبر نیست", "Invalid date")}</span>}
      </div>
      <div className="pp-jump-sec">
        <div className="pp-jump-quick" role="group" aria-label={tr("پرش سریع", "Quick jumps")}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => ctrl.jumpBy(-10)}><bdi dir="ltr">-10</bdi></button>
          {JUMP_STEPS.map((n) => (
            <button key={n} type="button" className="btn btn-outline btn-sm" disabled={atEnd} onClick={() => ctrl.jumpBy(n)}><bdi dir="ltr">+{n}</bdi></button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" disabled={atEnd} onClick={() => { ctrl.jumpToLast(); onClose(); }}>
          <ChevronsRight size={14} className="dir-flip" />{tr("رفتن به آخر", "Jump to latest")}
        </button>
      </div>
      {ctrl.notice && <p className="pp-jump-note" role="status">{ctrl.notice}</p>}
    </div>
  );
}

/** نوار کنترل بازپخش (برای overlaySlot، پایین-وسط چارت) */
export function ProReplayBar({ ctrl }: { ctrl: ReplayCtrl }) {
  const [date, setDate] = useState("");
  const [jumpOpen, setJumpOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!jumpOpen) return;
    const down = (e: PointerEvent) => { if (!barRef.current?.contains(e.target as Node)) setJumpOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setJumpOpen(false); };
    document.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); window.removeEventListener("keydown", key); };
  }, [jumpOpen]);
  useEffect(() => { if (!ctrl.active) setJumpOpen(false); }, [ctrl.active]);
  if (!ctrl.active && !ctrl.picking) return ctrl.error ? <div className="pp-replay"><span className="pp-err">{ctrl.error}</span></div> : null;
  if (ctrl.picking && ctrl.active) {
    return (
      <div className="pp-replay" role="status">
        <Crosshair size={15} /><span>{tr("روی کندل مقصد کلیک کن", "Click the target bar")}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={ctrl.cancelPick}>{tr("انصراف", "Cancel")}</button>
      </div>
    );
  }
  if (ctrl.picking) {
    return (
      <div className="pp-replay" role="status">
        <Crosshair size={15} /><span>{tr("روی چارت کلیک کن تا بازپخش از همون کندل شروع بشه", "Click the chart where replay should start")}</span>
        <input type="date" className="wsearch-newform-name trade-glass-field pp-date" value={date} aria-label={tr("تاریخ شروع", "Start date")}
          onChange={(e) => { setDate(e.target.value); if (e.target.value) ctrl.startAtTime(Date.parse(e.target.value + "T00:00:00Z") / 1000); }} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={ctrl.cancelPick}>{tr("انصراف", "Cancel")}</button>
      </div>
    );
  }
  const atEnd = ctrl.cursor >= ctrl.total - 1;
  return (
    <div className="pp-replay" role="group" aria-label={tr("بازپخش", "Replay")} ref={barRef}>
      {jumpOpen && <JumpPopover ctrl={ctrl} onClose={() => setJumpOpen(false)} />}
      <button type="button" className="btn btn-icon btn-tonal btn-sm" aria-label={ctrl.playing ? tr("توقف", "Pause") : tr("پخش", "Play")} disabled={atEnd} onClick={() => ctrl.setPlaying(!ctrl.playing)}>
        {ctrl.playing ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("یک کندل جلو", "Step forward")} disabled={atEnd} onClick={ctrl.step}><SkipForward size={15} /></button>
      <SegmentedTabs className="pp-seg" ariaLabel={tr("سرعت", "Speed")} active={ctrl.speed} onChange={ctrl.setSpeed} options={REPLAY_SPEEDS.map((s) => ({ value: s, label: `${s}x` }))} />
      <button type="button" className={`btn btn-sm ${jumpOpen ? "btn-tonal" : "btn-ghost"}`} aria-expanded={jumpOpen} aria-haspopup="dialog" title={`${tr("پرش", "Jump to")} (Shift+→ = +10)`}
        onClick={() => { ctrl.clearNotice(); setJumpOpen((o) => !o); }}><FastForward size={14} />{tr("پرش", "Jump")}</button>
      <span className="pp-replay-pos" dir="ltr">{ctrl.cursor + 1}/{ctrl.total}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={ctrl.stop}><Square size={13} />{tr("خروج", "Exit")}</button>
      {!jumpOpen && ctrl.notice && <span className="pp-jump-inline pp-err" role="status">{ctrl.notice}</span>}
    </div>
  );
}
