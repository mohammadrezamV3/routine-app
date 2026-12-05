"use client";

import "./ts-sheet.css";
import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useSheetFocus } from "@/lib/useSheetFocus";
import { useExpandFrom } from "@/lib/useExpandFrom";
import { isEn, tr } from "@/lib/i18n";

// پوسته‌ی مشترک پنجره‌های تایم‌شیت: موبایل برگه‌ی پایینی، دسکتاپ پنجره‌ی وسط.
export function TsSheet({ onClose, title, icon, children, footer, wide }: { onClose: () => void; title: string; icon?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  if (typeof document === "undefined") return null;
  return createPortal(<Body onClose={onClose} title={title} icon={icon} footer={footer} wide={wide}>{children}</Body>, document.body);
}

const openSheets: object[] = [];

function Body({ onClose, title, icon, children, footer, wide }: Parameters<typeof TsSheet>[0]) {
  useLockBodyScroll();
  const ref = useRef<HTMLDivElement>(null);
  useSheetFocus(ref);
  // از دکمه‌ای که باز کرده رشد می‌کنه و به همون برمی‌گرده (lib/sharedExpand.ts)
  const { panelRef, backdropRef, close } = useExpandFrom({ onClose, mode: "fit" });
  const setPanel = useCallback((el: HTMLDivElement | null) => {
    (ref as { current: HTMLDivElement | null }).current = el;
    (panelRef as { current: HTMLDivElement | null }).current = el;
  }, [panelRef]);
  useEffect(() => {
    // فقط بالاترین پنجره با Escape بسته می‌شه (پنجره‌ی روی پنجره)
    const token = {};
    openSheets.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || openSheets[openSheets.length - 1] !== token) return;
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = openSheets.indexOf(token);
      if (i >= 0) openSheets.splice(i, 1);
    };
  }, [close]);
  return (
    <>
      <div ref={backdropRef} className="modal-overlay open ts-ov" onClick={() => close()} />
      <div ref={setPanel} tabIndex={-1} className={`modal-panel modal-panel-notransform open ts-sheet${wide ? " ts-sheet-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} dir={isEn() ? "ltr" : "rtl"}>
        <div className="ts-sheet-head">
          <div className="ts-sheet-title">
            {icon && <span className="ts-sheet-ico" aria-hidden="true">{icon}</span>}
            <span>{title}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => close()} aria-label={tr("بستن", "Close")}><X size={18} /></button>
        </div>
        <div className="ts-sheet-body">{children}</div>
        {footer && <div className="ts-sheet-foot">{footer}</div>}
      </div>
    </>
  );
}
