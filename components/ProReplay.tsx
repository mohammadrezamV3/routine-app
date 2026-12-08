"use client";

// بازپخش کندل (Bar Replay): نقطه‌ی شروع با کلیک روی چارت یا تاریخ، بعد چارت فقط کندل‌ها تا مکان‌نما رو نشون می‌ده.
// خود چارت (ProChart) باید `replayCandles` رو به‌جای کندل‌های واقعی رندر کنه؛ اینجا فقط وضعیت و کنترل‌هاست.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SkipForward, Square, Crosshair } from "lucide-react";
import "./pro-panels.css";
import { SegmentedTabs } from "./SegmentedTabs";
import type { ProChartApi } from "./ProChart";
import type { Candle } from "@/lib/marketData/types";
import { REPLAY_MIN_CANDLES, REPLAY_SPEEDS, clampStart, indexAtTime, nextCursor, sliceTo, type ReplaySpeed } from "@/lib/proPanels/replayLogic";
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
};

export function useProReplay(api: ProChartApi | null): ReplayCtrl {
  const [full, setFull] = useState<Candle[] | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>("1");
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  // انتخاب نقطه با کلیک روی چارت (یک‌بار، قبل از رسیدن رویداد به خود چارت)
  useEffect(() => {
    if (!picking || !api) return;
    const el = api.container;
    const onDown = (e: PointerEvent) => {
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const t = api.chart.timeScale().coordinateToTime(e.clientX - rect.left);
      if (typeof t === "number") startAtTime(t);
      else setPicking(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPicking(false); };
    el.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    const prev = el.style.cursor;
    el.style.cursor = "crosshair";
    return () => { el.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey); el.style.cursor = prev; };
  }, [picking, api, startAtTime]);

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

  const stop = useCallback(() => { setFull(null); setPlaying(false); setPicking(false); setCursor(0); }, []);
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
    beginPick: () => { setError(null); setPicking(true); }, cancelPick: () => setPicking(false),
    startAtTime, setPlaying, setSpeed, step, stop,
  };
}

/** نوار کنترل بازپخش (برای overlaySlot، پایین-وسط چارت) */
export function ProReplayBar({ ctrl }: { ctrl: ReplayCtrl }) {
  const [date, setDate] = useState("");
  if (!ctrl.active && !ctrl.picking) return ctrl.error ? <div className="pp-replay"><span className="pp-err">{ctrl.error}</span></div> : null;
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
    <div className="pp-replay" role="group" aria-label={tr("بازپخش", "Replay")}>
      <button type="button" className="btn btn-icon btn-tonal btn-sm" aria-label={ctrl.playing ? tr("توقف", "Pause") : tr("پخش", "Play")} disabled={atEnd} onClick={() => ctrl.setPlaying(!ctrl.playing)}>
        {ctrl.playing ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("یک کندل جلو", "Step forward")} disabled={atEnd} onClick={ctrl.step}><SkipForward size={15} /></button>
      <SegmentedTabs className="pp-seg" ariaLabel={tr("سرعت", "Speed")} active={ctrl.speed} onChange={ctrl.setSpeed} options={REPLAY_SPEEDS.map((s) => ({ value: s, label: `${s}x` }))} />
      <span className="pp-replay-pos" dir="ltr">{ctrl.cursor + 1}/{ctrl.total}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={ctrl.stop}><Square size={13} />{tr("خروج", "Exit")}</button>
    </div>
  );
}
