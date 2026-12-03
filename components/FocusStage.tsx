"use client";

import { escapePopupOpen } from "@/lib/useExpandFrom";
import "./focus-stage.css";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { collapseInto, expandFrom, type SharedExpandRun } from "@/lib/sharedExpand";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useSheetFocus } from "@/lib/useSheetFocus";
import { isEn } from "@/lib/i18n";

/**
 * FocusStage: full-screen portal stage that grows out of a source element (shared-element expand)
 * and collapses back into it on close. Generic, reuse it for any "open this card full screen" flow.
 *
 *   <FocusStage open={open} label="..." getSource={() => cardRef.current} onClose={() => setOpen(false)}
 *               onClosed={() => cleanup()} flies={{ clock: () => heroClockEl }}>
 *     <div data-fx>...</div>                         // rises in after the shell lands
 *     <div data-fly="clock">...</div>                // flies from flies.clock() to its place (uniform scale)
 *   </FocusStage>
 *
 * - `open` false -> plays the collapse, then unmounts and calls onClosed.
 * - Escape and the focus trap are handled here; onClose is only a request (parent flips `open`).
 * - Sets <html data-focus="1"> while mounted (hides the app header, see focus-stage.css).
 * - Children are laid out in a scrollable, safe-area padded layer ABOVE the frosted panel, so the
 *   panel can be scaled without scaling the content.
 */
export type FocusStageProps = {
  open: boolean;
  label: string;
  getSource: () => Element | null | undefined;
  onClose: () => void;
  onClosed?: () => void;
  flies?: Record<string, () => Element | null | undefined>;
  children: ReactNode;
  className?: string;
};

export function FocusStage(props: FocusStageProps) {
  const [mounted, setMounted] = useState(props.open);
  useEffect(() => { if (props.open) setMounted(true); }, [props.open]);
  if (!mounted || typeof document === "undefined") return null;
  return createPortal(<Inner {...props} onDone={() => { setMounted(false); props.onClosed?.(); }} />, document.body);
}

function radiusOf(el: Element | null | undefined): number {
  if (!el) return 24;
  const v = parseFloat(getComputedStyle(el).borderTopLeftRadius);
  return Number.isFinite(v) && v > 0 ? v : 24;
}

function Inner({ open, label, getSource, onClose, flies, children, className, onDone }: FocusStageProps & { onDone: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const runs = useRef<SharedExpandRun[]>([]);
  const [closing, setClosing] = useState(false);
  const live = useRef({ getSource, flies, onClose, onDone });
  live.current = { getSource, flies, onClose, onDone };
  useLockBodyScroll();
  useSheetFocus(rootRef);

  useEffect(() => {
    document.documentElement.setAttribute("data-focus", "1");
    return () => document.documentElement.removeAttribute("data-focus");
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && open && !e.defaultPrevented && !escapePopupOpen()) { e.stopPropagation(); live.current.onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const flyEls = () => Array.from(contentRef.current?.querySelectorAll<HTMLElement>("[data-fly]") ?? []);

  // open
  useLayoutEffect(() => {
    const panel = panelRef.current, content = contentRef.current;
    if (!panel || !content) return;
    const src = live.current.getSource();
    const mine: SharedExpandRun[] = [expandFrom(panel, src, { backdrop: backRef.current, staggerRoot: content, radius: radiusOf(src) })];
    flyEls().forEach((el) => {
      const from = live.current.flies?.[el.dataset.fly ?? ""]?.();
      if (from) mine.push(expandFrom(el, from, { mode: "fit", stagger: false }));
    });
    runs.current = mine;
    return () => mine.forEach((r) => r.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // close
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (open) return;
    const panel = panelRef.current, content = contentRef.current;
    if (!panel || !content) { live.current.onDone(); return; }
    runs.current.forEach((r) => r.cancel());
    setClosing(true);
    const src = live.current.getSource();
    const mine: SharedExpandRun[] = [collapseInto(panel, src, { backdrop: backRef.current, staggerRoot: content, radius: radiusOf(src) })];
    flyEls().forEach((el) => {
      const from = live.current.flies?.[el.dataset.fly ?? ""]?.();
      if (from) mine.push(collapseInto(el, from, { mode: "fit", stagger: false }));
    });
    runs.current = mine;
    let alive = true;
    Promise.all(mine.map((r) => r.finished)).then(() => { if (alive) live.current.onDone(); });
    return () => { alive = false; };
  }, [open]);

  return (
    <div ref={rootRef} tabIndex={-1} className={`fs-root${closing ? " is-closing" : ""}${className ? ` ${className}` : ""}`} role="dialog" aria-modal="true" aria-label={label} dir={isEn() ? "ltr" : "rtl"}>
      <div ref={backRef} className="fs-backdrop" aria-hidden />
      <div ref={panelRef} className="fs-panel" aria-hidden>
        <div className="fs-aurora"><i className="fs-blob b1" /><i className="fs-blob b2" /><i className="fs-blob b3" /></div>
      </div>
      <div ref={contentRef} className="fs-content">{children}</div>
    </div>
  );
}
