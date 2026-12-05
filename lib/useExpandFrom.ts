import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { collapseInto, expandFrom, parseRadiusPx, type ExpandMode, type SharedExpandRun } from "@/lib/sharedExpand";
import { lastExpandTrigger } from "@/lib/expandTrigger";

// Popup helper for the shared-element expand (docs in the header of lib/sharedExpand.ts).
// Opens the panel from the pressed element and collapses it back into it on close.

type SourceLike = Element | null | undefined | RefObject<Element | null> | (() => Element | null | undefined);

export type UseExpandFromOpts = {
  /** element to grow from; default: the element the user last pressed (lib/expandTrigger.ts) */
  source?: SourceLike;
  /** controlled popups (kept mounted, shown by a prop): pass the prop, the hook keeps `present` true while collapsing */
  open?: boolean;
  /** called when the user asks to close (after the collapse for uncontrolled popups) */
  onClose?: () => void;
  /** false: no motion at all, close() just calls onClose (lets one component opt in per use) */
  enabled?: boolean;
  /** stretch (default): wide surface from a corner; fit: uniform zoom for small icon/button triggers */
  mode?: ExpandMode;
  /** rise in the panel's direct children after the shell lands. default: true for stretch, false for fit */
  stagger?: boolean;
  /** Escape closes (with the collapse). Only the topmost such popup reacts; a date picker or photo viewer above it
   *  takes the key first. Popups that already handle Escape themselves leave this off. */
  escape?: boolean;
};

// open popups that listen for Escape, newest last (only the last one reacts)
const escStack: object[] = [];
/** true while an expand popup that listens for Escape is open (a focus stage underneath must not take the key) */
export function escapePopupOpen() { return escStack.length > 0; }
const ESC_OVER = ".jdate-popup, .jdate-overlay.open, .trade-lightbox, .photo-lightbox";

export type UseExpandFrom<P extends HTMLElement, B extends HTMLElement> = {
  panelRef: RefObject<P | null>;
  backdropRef: RefObject<B | null>;
  /** ask to close: plays the collapse, then calls `after` (default onClose). Controlled popups: just calls onClose */
  close: (after?: () => void) => void;
  /** render the popup while true (always true for uncontrolled popups) */
  present: boolean;
  /** true once the open motion has finished (or there is none). Use it to hold late-arriving content
   *  (fetched data) back until the shell has landed, so it is never shown squashed mid-flight */
  settled: boolean;
};

/** after the collapse: give focus back to the pressed element (keyboard users land where they were).
 *  Only when focus is still inside the popup or lost on <body>, and the element can take focus. */
function restoreFocus(src: Element | null, panel: HTMLElement | null) {
  if (typeof document === "undefined" || !(src instanceof HTMLElement) || !src.isConnected) return;
  const a = document.activeElement;
  if (a && a !== document.body && !(panel && panel.contains(a))) return;
  if (!src.matches('button,a[href],input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')) return;
  try { src.focus({ preventScroll: true }); } catch { /* ignore */ }
}

function resolve(s: SourceLike): Element | null {
  if (!s) return null;
  if (typeof s === "function") return s() ?? null;
  if ("current" in s) return s.current;
  return s;
}

const useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useExpandFrom<P extends HTMLElement = HTMLDivElement, B extends HTMLElement = HTMLDivElement>(
  o: UseExpandFromOpts = {},
): UseExpandFrom<P, B> {
  const panelRef = useRef<P>(null);
  const backdropRef = useRef<B>(null);
  const live = useRef(o);
  live.current = o;
  const src = useRef<Element | null>(null);
  const run = useRef<SharedExpandRun | null>(null);
  const closing = useRef(false);
  const closeRef = useRef<() => void>(() => {});
  const alive = useRef(true);
  const enabled = o.enabled !== false;
  const controlled = o.open !== undefined;
  const open = controlled ? !!o.open : true;

  // controlled: keep the panel mounted for the collapse (state derived during render, no unmounted frame)
  const [prevOpen, setPrevOpen] = useState(open);
  const [leaving, setLeaving] = useState(false);
  if (prevOpen !== open) {
    setPrevOpen(open);
    setLeaving(controlled && !open && enabled);
  }
  const present = open || leaving;
  const [landed, setLanded] = useState(false);

  useEffect(() => {
    if (!o.escape || !open) return;
    const token = {};
    escStack.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || escStack[escStack.length - 1] !== token) return;
      if (document.querySelector(ESC_OVER)) return;
      closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = escStack.indexOf(token);
      if (i >= 0) escStack.splice(i, 1);
    };
  }, [o.escape, open]);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const optsFor = useCallback((panel: HTMLElement) => {
    const mode = live.current.mode ?? "stretch";
    return {
      mode,
      backdrop: backdropRef.current,
      stagger: live.current.stagger ?? mode === "stretch",
      radius: mode === "stretch" ? parseRadiusPx(getComputedStyle(panel).borderTopLeftRadius, 24) : undefined,
      baseTransform: "auto" as const,
    };
  }, []);

  // open: as soon as the panel element exists (it may mount a render later than the hook), once per element
  const started = useRef<HTMLElement | null>(null);
  useIsoLayout(() => {
    if (!open || !enabled) { started.current = null; return; }
    const panel = panelRef.current;
    if (!panel || started.current === panel) return;
    started.current = panel;
    closing.current = false;
    src.current = resolve(live.current.source) ?? lastExpandTrigger();
    // the popup's own CSS entrance (translate/scale keyframes) would skew the measurement and fight the flip;
    // not reset afterwards (that would restart it on a collapsing panel)
    const back = backdropRef.current;
    panel.style.animation = "none";
    if (back) back.style.animation = "none";
    const opts = optsFor(panel);
    if (opts.stagger) {
      Array.from(panel.children).forEach((c) => {
        if (!(c instanceof HTMLElement) || c.hasAttribute("data-fx")) return;
        const cs = getComputedStyle(c);
        if (cs.transform === "none" && cs.position !== "fixed") c.setAttribute("data-fx", "");
      });
    }
    const r = expandFrom(panel, src.current, opts);
    run.current = r;
    if (r.mode === "none") { panel.style.animation = ""; if (back) back.style.animation = ""; setLanded(true); }
    else void r.finished.then(() => { if (alive.current) setLanded(true); });
  });
  useEffect(() => () => { started.current = null; run.current?.cancel(); }, []);

  // controlled collapse
  useIsoLayout(() => {
    if (!leaving) return;
    const panel = panelRef.current;
    if (!panel) { setLeaving(false); return; }
    run.current?.cancel();
    const r = collapseInto(panel, src.current, optsFor(panel));
    run.current = r;
    let live2 = true;
    if (r.mode === "none") { restoreFocus(src.current, panel); setLeaving(false); }
    else void r.finished.then(() => { if (live2) { restoreFocus(src.current, panel); setLeaving(false); } });
    return () => { live2 = false; r.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const close = useCallback((after?: () => void) => {
    const cb = after ?? live.current.onClose;
    if (controlled) { (after ?? live.current.onClose)?.(); return; }
    if (closing.current) return;
    closing.current = true;
    const panel = panelRef.current;
    if (!enabled || !panel) { cb?.(); return; }
    run.current?.cancel();
    const r = collapseInto(panel, src.current, optsFor(panel));
    run.current = r;
    if (r.mode === "none") { restoreFocus(src.current, panel); cb?.(); return; }
    void r.finished.then(() => { if (alive.current) { restoreFocus(src.current, panel); cb?.(); } });
  }, [controlled, enabled, optsFor]);

  closeRef.current = close;
  return { panelRef, backdropRef, close, present, settled: !enabled || landed };
}
