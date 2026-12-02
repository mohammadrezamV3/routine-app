"use client";

import "./sleep-sheet.css";
import "./sleep-log.css";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { SleepNightDetail } from "./SleepNightDetail";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useSheetFocus } from "@/lib/useSheetFocus";
import { isEn, tr } from "@/lib/i18n";
import type { SleepRecord } from "@/lib/sleep";
import { useExpandFrom } from "@/lib/useExpandFrom";

// جزئیات یک شب در پنجره‌ی جمع‌وجور (به‌جای باز شدن داخل کارت هفت شب، تا صفحه‌ی
// خواب توی یک صفحه جا بشه). همون SleepNightDetail با دکمه‌ی ویرایش.

export function SleepNightSheet(props: {
  rec: SleepRecord;
  goalMin: number;
  targetBed: string | null;
  title: string;
  badge: string | null;
  onClose: () => void;
  onEdit: () => void;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(<Body {...props} />, document.body);
}

function Body({ rec, goalMin, targetBed, title, badge, onClose, onEdit }: Parameters<typeof SleepNightSheet>[0]) {
  useLockBodyScroll();
  // از دکمه‌ای که باز کرده رشد می‌کنه و به همون برمی‌گرده (lib/sharedExpand.ts)
  const { panelRef, backdropRef, close } = useExpandFrom<HTMLDivElement>({ onClose, mode: "fit" });
  useSheetFocus(panelRef);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  return (
    <>
      <div ref={backdropRef} className="modal-overlay open sleep-ov" onClick={() => close()} />
      <div ref={panelRef} tabIndex={-1} className="modal-panel liquid-glass-panel open sleep-scope slg-panel" role="dialog" aria-modal="true" aria-label={title} dir={isEn() ? "ltr" : "rtl"}>
        <div className="modal-head">
          <div className="modal-title">{tr("جزئیات شب", "Night details")}</div>
          <button className="nav-close" onClick={() => close()} aria-label={tr("بستن", "Close")}>×</button>
        </div>
        <div className="slg-body">
          <SleepNightDetail rec={rec} goalMin={goalMin} targetBed={targetBed} title={title} badge={badge} onEdit={onEdit} />
        </div>
      </div>
    </>
  );
}
