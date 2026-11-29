"use client";

import "./ts-sheet.css";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useSheetFocus } from "@/lib/useSheetFocus";
import { isEn, tr } from "@/lib/i18n";

// پوسته‌ی مشترک پنجره‌های تایم‌شیت: موبایل برگه‌ی پایینی، دسکتاپ پنجره‌ی وسط.
export function TsSheet({ open, onClose, title, children, footer, wide = false, label }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean; label?: string }) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<Body onClose={onClose} title={title} footer={footer} wide={wide} label={label}>{children}</Body>, document.body);
}

function Body({ onClose, title, children, footer, wide, label }: Omit<Parameters<typeof TsSheet>[0], "open">) {
  useLockBodyScroll();
  const ref = useRef<HTMLDivElement>(null);
  useSheetFocus(ref);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="modal-overlay open ts-ov" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className={`modal-panel modal-panel-notransform open ts-sheet${wide ? " is-wide" : ""}`} role="dialog" aria-modal="true" aria-label={label || (typeof title === "string" ? title : tr("پنجره", "Dialog"))} dir={isEn() ? "ltr" : "rtl"}>
        <div className="ts-sheet-head">
          <div className="ts-sheet-title">{title}</div>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label={tr("بستن", "Close")}><X size={18} /></button>
        </div>
        <div className="ts-sheet-body">{children}</div>
        {footer && <div className="ts-sheet-foot">{footer}</div>}
      </div>
    </>
  );
}
