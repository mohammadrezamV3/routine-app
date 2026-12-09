"use client";

// Bottom sheet of the phone chart "app" shell (English-only terminal): slides up with a transform (240ms ease-out), dimmed backdrop,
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
  const drag = useRef<{ y: number; dy: number } | null>(null);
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

  const down = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !sheet.current) return;
    d.dy = Math.max(0, e.clientY - d.y);
    sheet.current.style.transition = "none";
    sheet.current.style.transform = `translateY(${d.dy}px)`;
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    const el = sheet.current;
    if (!d || !el) return;
    if (d.dy > 80) { requestClose(); return; }
    el.style.transition = "transform .18s ease-out";
    el.style.transform = "";
  };

  return (
    <>
      <div className={`pa-ov is-${mode}${out ? " is-out" : ""}`} onPointerDown={(e) => { e.stopPropagation(); requestClose(); }} aria-hidden />
      <div ref={sheet} className={`pa-sheet is-${mode}${out ? " is-out" : ""}`} role="dialog" aria-modal="true" aria-label={title} dir="ltr">
        <div className="pa-grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></div>
        <div className="pa-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {onBack && <button type="button" className="pa-hbtn" aria-label="Back" onPointerDown={(e) => e.stopPropagation()} onClick={onBack}><ChevronLeft size={22} strokeWidth={1.5} /></button>}
          <b className="pa-title">{title}</b>
          <span className="pa-grow" />
          {headExtra}
          <button type="button" className="pa-hbtn" aria-label="Close" onPointerDown={(e) => e.stopPropagation()} onClick={requestClose}><X size={22} strokeWidth={1.5} /></button>
        </div>
        <div className="pa-body">{children}</div>
      </div>
    </>
  );
}
