"use client";

import { useEffect, useRef } from "react";

// A history.back() fired by our own cleanup (a dialog closed from its X button, or React strict mode's mount/unmount/mount in dev) must not be
// taken as the user pressing Back, neither by the dialog that mounted next nor by the sheets of ProMobileChrome. One capture listener decides per event.
let suppress = 0;
let selfPop = false;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => { selfPop = suppress > 0; if (selfPop) suppress--; }, true);
}
/** true while a popstate being dispatched was caused by our own history.back() */
export function isSelfPop(): boolean { return selfPop; }

/**
 * Escape closes the dialog; on phones (<= 899px) the dialog also takes one history entry, so the browser or Android back button closes it
 * instead of leaving the chart (same contract as the bottom sheets in ProMobileChrome).
 */
export function useDialogDismiss(onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", key);
    let pushed = false;
    let narrow = false;
    try { narrow = window.matchMedia("(max-width: 899px)").matches; } catch { /* */ }
    // pushed on the next tick: React strict mode (dev) mounts, unmounts and mounts again synchronously and must not touch history twice
    const timer = narrow ? window.setTimeout(() => {
      try { window.history.pushState({ ...(window.history.state ?? {}), pcDlg: 1 }, "", window.location.href); pushed = true; } catch { /* */ }
    }, 0) : 0;
    const pop = () => { if (isSelfPop()) return; if (pushed) { pushed = false; closeRef.current(); } };
    window.addEventListener("popstate", pop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", key);
      window.removeEventListener("popstate", pop);
      // Next patches pushState and drops custom state keys, so `pushed` (not history.state) says whether our entry is still on top
      try { if (pushed) { suppress++; window.history.back(); } } catch { /* */ }
    };
  }, []);
}
