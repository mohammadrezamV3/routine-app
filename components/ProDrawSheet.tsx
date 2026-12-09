"use client";

// Mobile bottom sheet for the selected drawing's "..." menu (English-only chart terminal): dark surface, grabber pill, dimmed chart behind,
// slides up (transform only). Closes on overlay tap, Escape or a swipe down on the grabber area. Submenus are pages of the same sheet with a back arrow.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function ProDrawSheet({ host, onClose, onBack, title, children }: { host: HTMLElement | null; onClose: () => void; onBack?: () => void; title?: string; children: React.ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); if (onBack) onBack(); else onClose(); } };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [onClose, onBack]);
  const down = (e: React.PointerEvent) => { drag.current = { y: e.clientY, dy: 0 }; e.currentTarget.setPointerCapture(e.pointerId); };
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
    if (!d || !sheet.current) return;
    if (d.dy > 70) { onClose(); return; }
    sheet.current.style.transition = "transform .18s ease-out";
    sheet.current.style.transform = "";
  };
  return createPortal(
    <>
      <div className="tvd tvd-sheet2-ov" onPointerDown={(e) => { e.stopPropagation(); onClose(); }} aria-hidden />
      <div ref={sheet} dir="ltr" className="tvd tvd-sheet2 pd-ui" role="dialog" aria-label={title ?? "Drawing menu"}>
        <div className="tvd-sheet2-grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></div>
        {onBack && (
          <button type="button" className="tvd-sheet2-back" onClick={onBack}><ChevronLeft size={22} strokeWidth={1.5} /><span>{title}</span></button>
        )}
        <div className="tvd-sheet2-body">{children}</div>
      </div>
    </>,
    host ?? document.body,
  );
}

export function SheetRow({ label, icon, onClick, chevron, danger, disabled, on, first }: {
  label: string; icon?: React.ReactNode; onClick: () => void; chevron?: boolean; danger?: boolean; disabled?: boolean; on?: boolean; first?: boolean;
}) {
  return (
    <button type="button" className={`tvd-sheet2-row${danger ? " is-danger" : ""}${on ? " is-on" : ""}${first ? " is-first" : ""}`} disabled={disabled} onClick={onClick}>
      <span className="tvd-sheet2-ico">{icon}</span>
      <span className="tvd-sheet2-lbl">{label}</span>
      {chevron && <ChevronRight size={20} strokeWidth={1.5} className="tvd-sheet2-chev" aria-hidden />}
    </button>
  );
}


const NARROW_MQ = "(max-width: 899px)";
/** phone layout (the same breakpoint as the terminal's narrow mode) */
export function useNarrow(): boolean {
  const [n, setN] = useState(() => { try { return window.matchMedia(NARROW_MQ).matches; } catch { return false; } });
  useEffect(() => {
    const mq = window.matchMedia(NARROW_MQ);
    const f = () => setN(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return n;
}
