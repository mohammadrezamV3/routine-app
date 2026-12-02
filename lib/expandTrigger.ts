// Remembers the element the user last pressed, so a popup that opens a moment later can grow out of it
// (lib/useExpandFrom.ts, lib/sharedExpand.ts) without the opener having to pass a ref down.
// Installed once from BoxHoverTracker (app layout). Records on pointerdown / Enter / Space, capture phase,
// so it is set before any click handler re-renders. No state, no re-render, no timers.

const GENERIC = "button, a[href], [role='button'], summary, [tabindex]:not([tabindex='-1'])";
const MAX_AGE_MS = 10000;

let last: { el: Element; at: number } | null = null;

/** Nearest explicit marker (data-expand-source), else the nearest interactive ancestor */
export function pickTrigger(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  return target.closest("[data-expand-source]") ?? target.closest(GENERIC);
}

/** Pure: is a recording from `at` still a plausible source at `now` */
export function triggerFresh(at: number, now: number, maxAge = MAX_AGE_MS): boolean {
  return now - at >= 0 && now - at <= maxAge;
}

/** The last pressed element if it is still in the page and recent enough, else null (callers then fade) */
export function lastExpandTrigger(maxAge = MAX_AGE_MS): Element | null {
  if (!last || !last.el.isConnected || !triggerFresh(last.at, Date.now(), maxAge)) return null;
  return last.el;
}

export function installExpandTrigger(): () => void {
  if (typeof document === "undefined") return () => {};
  const rec = (target: EventTarget | null) => {
    const el = pickTrigger(target);
    if (el) last = { el, at: Date.now() };
  };
  const onPointer = (e: PointerEvent) => rec(e.target);
  const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") rec(e.target); };
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("keydown", onKey, true);
  return () => {
    document.removeEventListener("pointerdown", onPointer, true);
    document.removeEventListener("keydown", onKey, true);
  };
}
