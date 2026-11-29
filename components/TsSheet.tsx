"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useSheetFocus } from "@/lib/useSheetFocus";
import { isEn, tr } from "@/lib/i18n";

// پوسته‌ی مشترک پنجره‌های بخش زمان تایم‌شیت (همون ساختار پنجره‌های اپ: پرده + modal-panel).
export function TsSheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<Body onClose={onClose} title={title} footer={footer} wide={wide}>{children}</Body>, document.body);
}

function Body({ onClose, title, children, footer, wide }: { onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useLockBodyScroll();
  const ref = useRef<HTMLDivElement>(null);
  useSheetFocus(ref);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <>
      <div className="modal-overlay open" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className={`modal-panel liquid-glass-panel open tst-sheet${wide ? " tst-sheet-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} dir={isEn() ? "ltr" : "rtl"}>
        <div className="modal-head">
          <div className="modal-title">{title}</div>
          <button type="button" className="nav-close" onClick={onClose} aria-label={tr("بستن", "Close")}>×</button>
        </div>
        <div className="tst-sheet-body">{children}</div>
        {footer && <div className="tst-sheet-foot">{footer}</div>}
      </div>
    </>
  );
}
