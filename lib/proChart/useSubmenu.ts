"use client";

// One shared hover-submenu controller for every nested menu of the chart terminal (context menu, drawing "More" menu).
// TradingView behaviour: hover (or click / ArrowRight) on a trigger opens its list; hovering another item of the parent closes it after
// ~150ms unless the pointer travels towards the submenu (safe triangle); leaving both menus closes it; ArrowLeft / Escape close only the
// submenu; outside clicks stay with the parent menu, which closes everything.
import { useCallback, useEffect, useRef, useState } from "react";
import { closeDelay, type Pt } from "./submenuIntent";

export function useSubmenu<K extends string>() {
  const [open, setOpen] = useState<K | null>(null);
  const openRef = useRef<K | null>(null);
  const timer = useRef(0);
  const last = useRef<Pt | null>(null);
  const origin = useRef<Pt | null>(null);
  const subEl = useRef<HTMLElement | null>(null);
  const triggerEl = useRef<HTMLElement | null>(null);

  const set = useCallback((k: K | null) => { openRef.current = k; setOpen(k); }, []);
  const cancel = useCallback(() => { if (timer.current) { window.clearTimeout(timer.current); timer.current = 0; } }, []);
  const close = useCallback(() => { cancel(); set(null); }, [cancel, set]);
  const schedule = useCallback(() => {
    cancel();
    if (!openRef.current) return;
    const r = subEl.current?.getBoundingClientRect() ?? null;
    const ms = closeDelay(last.current, origin.current, r);
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      // still travelling inside the safe triangle: wait once more instead of closing under the pointer
      const rr = subEl.current?.getBoundingClientRect() ?? null;
      if (rr && last.current && origin.current && closeDelay(last.current, origin.current, rr) > ms) { schedule(); return; }
      set(null);
    }, ms);
  }, [cancel, set]);

  useEffect(() => cancel, [cancel]);

  // pointer position for the safe triangle (document level, so portal menus are covered too)
  useEffect(() => {
    if (!open) return;
    const mv = (e: PointerEvent) => { last.current = { x: e.clientX, y: e.clientY }; };
    document.addEventListener("pointermove", mv, true);
    return () => document.removeEventListener("pointermove", mv, true);
  }, [open]);

  // ArrowLeft / Escape close only the submenu (window capture runs before the parent menu's own key handlers)
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key !== "ArrowLeft") return;
      const tg = e.target as HTMLElement | null;
      if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.isContentEditable)) return;
      e.stopImmediatePropagation(); e.stopPropagation(); e.preventDefault();
      const t = triggerEl.current;
      close();
      t?.focus?.();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open, close]);

  const track = (e: { clientX: number; clientY: number }) => { last.current = { x: e.clientX, y: e.clientY }; };

  return {
    open,
    close,
    /** spread on the root element of the parent menu */
    root: {
      onPointerEnter: () => cancel(),
      onPointerLeave: () => schedule(),
      // hovering any other item of the parent (not the trigger, not inside the submenu) starts the close timer
      onPointerOver: (e: React.PointerEvent) => {
        if (!openRef.current || timer.current) return;
        const t = e.target as HTMLElement;
        if (subEl.current?.contains(t) || t.closest?.("[data-submenu-trigger]")) return;
        track(e);
        schedule();
      },
    },
    /** spread on the item that opens submenu `key` */
    trigger: (key: K) => ({
      "data-submenu-trigger": "",
      onPointerEnter: (e: React.PointerEvent) => { track(e); cancel(); triggerEl.current = e.currentTarget as HTMLElement; set(key); },
      onPointerLeave: (e: React.PointerEvent) => { track(e); origin.current = { x: e.clientX, y: e.clientY }; },
      onClick: (e: React.MouseEvent) => { triggerEl.current = e.currentTarget as HTMLElement; cancel(); set(key); },
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "ArrowRight") { e.preventDefault(); triggerEl.current = e.currentTarget as HTMLElement; set(key); } },
    }),
    /** spread on the submenu element (React child of the parent menu, so the parent's enter/leave keep working) */
    sub: {
      ref: (el: HTMLElement | null) => { subEl.current = el; },
      onPointerEnter: () => cancel(),
    },
  };
}
