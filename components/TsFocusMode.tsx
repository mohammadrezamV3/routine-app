"use client";

import "./ts-focus.css";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GradientRing, RING_AMBER, RING_BLUE } from "./GradientRing";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useSheetFocus } from "@/lib/useSheetFocus";
import { isEn, tr } from "@/lib/i18n";
import { useNow } from "@/lib/timesheet/timerStore";
import { fmtMS } from "@/lib/timesheet/timeUtil";
import { progress, remainingSec } from "@/lib/timesheet/pomodoro";

export interface FocusLive { kind: "FOCUS" | "BREAK"; startedAt: string; plannedMin: number; label: string; cycleDone: number; longEvery: number }

// لایه‌ی تمام‌صفحه‌ی تمرکز: حلقه‌ی بزرگ شمارش معکوس، شفق محیطی (فقط transform/opacity)، کنترل‌های کم، Escape = خروج
export function TsFocusMode({ live, onExit, onFinish, onAbandon }: { live: FocusLive; onExit: () => void; onFinish: () => void; onAbandon: () => void }) {
  useLockBodyScroll();
  const ref = useRef<HTMLDivElement>(null);
  useSheetFocus(ref);
  const now = useNow(true, 500);
  const [size, setSize] = useState(360);
  const rem = remainingSec(live.startedAt, live.plannedMin, now);

  useEffect(() => {
    const fit = () => setSize(Math.round(Math.max(220, Math.min(window.innerWidth * 0.82, window.innerHeight * 0.52, 520))));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onExit(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onExit]);
  // قفل نمایشگر (اگه مرورگر پشتیبانی کنه)؛ با برگشتن به تب دوباره گرفته می‌شه
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let dead = false;
    const get = async () => {
      try {
        const nav = navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
        if (nav.wakeLock && document.visibilityState === "visible") { const l = await nav.wakeLock.request("screen"); if (dead) void l.release(); else lock = l; }
      } catch { /* ignore */ }
    };
    void get();
    const vis = () => { if (document.visibilityState === "visible") void get(); };
    document.addEventListener("visibilitychange", vis);
    return () => { dead = true; document.removeEventListener("visibilitychange", vis); void lock?.release().catch(() => {}); };
  }, []);

  if (typeof document === "undefined") return null;
  const isFocus = live.kind === "FOCUS";
  return createPortal(
    <div ref={ref} tabIndex={-1} className={`tsf-immersive${isFocus ? "" : " is-break"}`} role="dialog" aria-modal="true" aria-label={tr("حالت تمرکز", "Focus mode")} dir={isEn() ? "ltr" : "rtl"}>
      <div className="tsf-aurora" aria-hidden><i /><i /><i /></div>
      <div className="tsf-top">
        <span className="tsf-chip">{isFocus ? tr("تمرکز", "Focus") : tr("استراحت", "Break")}</span>
        <b className="tsf-label">{live.label}</b>
        <span className="tsf-dots" aria-label={tr("جلسه", "Session")}>
          {Array.from({ length: live.longEvery }, (_, i) => <i key={i} className={i < live.cycleDone ? "is-done" : ""} />)}
        </span>
      </div>
      <div className="tsf-center">
        <GradientRing value={progress(live.startedAt, live.plannedMin, now)} size={size} stroke={Math.max(8, Math.round(size / 28))} grad={isFocus ? RING_BLUE : RING_AMBER} className="tsf-ring">
          <span className="tsf-time" dir="ltr" role="timer" aria-live="off">{fmtMS(rem)}</span>
        </GradientRing>
      </div>
      <div className="tsf-controls">
        <button type="button" className="btn btn-primary btn-lg" onClick={onFinish}>{isFocus ? tr("پایان جلسه", "Finish session") : tr("رد کردن استراحت", "Skip break")}</button>
        {isFocus && <button type="button" className="btn btn-ghost btn-lg" onClick={onAbandon}>{tr("رها کردن", "Abandon")}</button>}
        <button type="button" className="btn btn-outline btn-lg" onClick={onExit}>{tr("خروج از حالت تمرکز", "Exit focus mode")}<kbd className="tsf-kbd">Esc</kbd></button>
      </div>
    </div>,
    document.body,
  );
}
