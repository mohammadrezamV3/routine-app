"use client";

// Bottom sheet of the phone chart "app" shell (English-only terminal): springs up with a transform (320ms), drag-to-close is velocity based, dimmed backdrop,
// closes on backdrop tap, the X button or a downward swipe on the grabber/header. History/back-button handling lives in ProMobileChrome
// (one history entry per open sheet, not per sheet component, so switching sheets never races with history.back()).
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, X } from "lucide-react";

export type SheetMode = "full" | "bottom";

export function ProAppSheet({
  title, mode, onClose, onBack, headExtra, children,
}: {
  title: string; mode: SheetMode; onClose: () => void; onBack?: () => void; headExtra?: React.ReactNode; children: React.ReactNode;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const ov = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; s: { t: number; y: number }[] } | null>(null);
  const [out, setOut] = useState(false);
  const closing = useRef(false);

  const requestClose = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setOut(true);
    // matches the 200ms exit transform; reduced motion collapses it to ~0 in CSS but the timer is harmless
    window.setTimeout(onClose, 190);
  }, [onClose]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); if (onBack) onBack(); else requestClose(); } };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [requestClose, onBack]);

  const begin = (y: number) => { drag.current = { y, dy: 0, s: [{ t: performance.now(), y }] }; };
  const down = (e: React.PointerEvent) => {
    begin(e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => dragTo(e.clientY);
  const dragTo = (clientY: number) => {
    const d = drag.current;
    const el = sheet.current;
    if (!d || !el) return;
    d.dy = Math.max(0, clientY - d.y);
    d.s.push({ t: performance.now(), y: clientY });
    if (d.s.length > 8) d.s.shift();
    el.style.transition = "none";
    el.style.transform = `translateY(${d.dy}px)`;
    // the backdrop follows the sheet down
    if (ov.current) ov.current.style.opacity = String(1 - Math.min(1, d.dy / Math.max(1, el.offsetHeight)) * 0.9);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    const el = sheet.current;
    if (!d || !el) return;
    // velocity over the last ~100ms of the gesture (px per ms); a quick flick closes even after a short pull
    const last = d.s[d.s.length - 1];
    const ref = d.s.find((p) => last.t - p.t <= 100) ?? d.s[0];
    const v = last.t > ref.t ? (last.y - ref.y) / (last.t - ref.t) : 0;
    const h = el.offsetHeight;
    if (!closing.current && (d.dy > h * 0.35 || (v > 0.5 && d.dy > 12))) {
      closing.current = true;
      const dur = Math.round(Math.max(110, Math.min(260, (h - d.dy) / Math.max(0.9, v))));
      el.classList.add("is-dragout");
      el.style.transition = `transform ${dur}ms cubic-bezier(.3,.6,.5,1)`;
      el.style.transform = "translateY(100%)";
      if (ov.current) { ov.current.classList.add("is-dragout"); ov.current.style.transition = `opacity ${dur}ms ease-out`; ov.current.style.opacity = "0"; }
      window.setTimeout(onClose, dur);
      return;
    }
    el.style.transition = "transform .32s cubic-bezier(.2,.9,.25,1)";
    el.style.transform = "";
    if (ov.current) { ov.current.style.transition = "opacity .25s ease-out"; ov.current.style.opacity = ""; }
  };

  // pull-to-close from the content (iOS behaviour): a downward drag that starts while the body is scrolled to its top moves the whole sheet,
  // same velocity logic as the grabber. Native non-passive touch listeners are needed to stop the body from scrolling/rubber-banding meanwhile.
  const bodyRef = useRef<HTMLDivElement>(null);
  const upRef = useRef(up); upRef.current = up;
  const dragToRef = useRef(dragTo); dragToRef.current = dragTo;
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    let y0 = 0, armed = false, engaged = false;
    const ts = (e: TouchEvent) => {
      armed = e.touches.length === 1 && body.scrollTop <= 0;
      // a scrolled inner list, a slider or a picker owns the gesture
      for (let n = e.target as HTMLElement | null; armed && n && n !== body; n = n.parentElement) {
        if (n.scrollTop > 0 || n.matches?.('input[type="range"], [data-no-pull], .pwp-card')) armed = false;
      }
      engaged = false; y0 = e.touches[0]?.clientY ?? 0;
    };
    const tm = (e: TouchEvent) => {
      if (!armed || e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      if (!engaged) {
        if (y - y0 > 8 && body.scrollTop <= 0) { engaged = true; begin(y); } else { if (y - y0 < -2) armed = false; return; }
      }
      if (e.cancelable) e.preventDefault();
      dragToRef.current(y);
    };
    const te = () => { if (engaged) upRef.current(); armed = false; engaged = false; };
    body.addEventListener("touchstart", ts, { passive: true });
    body.addEventListener("touchmove", tm, { passive: false });
    body.addEventListener("touchend", te, { passive: true });
    body.addEventListener("touchcancel", te, { passive: true });
    return () => { body.removeEventListener("touchstart", ts); body.removeEventListener("touchmove", tm); body.removeEventListener("touchend", te); body.removeEventListener("touchcancel", te); };
  }, []);

  return (
    <>
      <div ref={ov} className={`pa-ov is-${mode}${out ? " is-out" : ""}`} onPointerDown={(e) => { e.stopPropagation(); requestClose(); }} aria-hidden />
      <div ref={sheet} className={`pa-sheet is-${mode}${out ? " is-out" : ""}`} role="dialog" aria-modal="true" aria-label={title} dir="ltr">
        <div className="pa-grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></div>
        <div className="pa-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {onBack && <button type="button" className="pa-hbtn" aria-label="Back" onPointerDown={(e) => e.stopPropagation()} onClick={onBack}><ChevronLeft size={22} strokeWidth={1.5} /></button>}
          <b className="pa-title">{title}</b>
          <span className="pa-grow" />
          {headExtra}
          <button type="button" className="pa-hbtn" aria-label="Close" onPointerDown={(e) => e.stopPropagation()} onClick={requestClose}><X size={22} strokeWidth={1.5} /></button>
        </div>
        <div ref={bodyRef} className="pa-body">{children}</div>
      </div>
    </>
  );
}
