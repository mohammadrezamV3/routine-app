// Shared motion helpers of the chart terminal (English-only, ltr). Durations/easings live in components/pro-motion.css as --tv-* tokens;
// the helpers here only need a few JS-side numbers (kept equal to the tokens) for work CSS cannot do: the exit of a dialog that is
// unmounted by React, and the eased scroll-back to the real-time edge. Everything is skipped with prefers-reduced-motion and on weak devices.

export const TV_DUR_FAST = 120;
export const TV_DUR = 180;

/** true when motion must be off: reduced motion preference or a weak device (html[data-perf-weak]) */
export function motionOff(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.hasAttribute("data-perf-weak")) return true;
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

/**
 * Plays the exit of the topmost chart dialog + its backdrop (CSS `.is-closing`), then calls `onClose` (which unmounts it).
 * A second call while the exit is running is ignored, so Escape + click on the backdrop never close twice.
 */
export function closeWithExit(onClose: () => void): void {
  if (typeof document === "undefined" || motionOff()) { onClose(); return; }
  const dlgs = document.querySelectorAll<HTMLElement>(".pc-dialog");
  const dlg = dlgs[dlgs.length - 1];
  if (!dlg) { onClose(); return; }
  if (dlg.classList.contains("is-closing")) return;
  dlg.classList.add("is-closing");
  const ovs = document.querySelectorAll<HTMLElement>(".pc-ov, .tvd-ov");
  ovs[ovs.length - 1]?.classList.add("is-closing");
  window.setTimeout(onClose, TV_DUR_FAST);
}

type ScaleChart = { timeScale(): { scrollPosition(): number; scrollToPosition(p: number, animated: boolean): void; scrollToRealTime(): void; options(): { rightOffset: number } } };
const running = new WeakMap<object, number>();

/** stops a running eased scroll of this chart (called on any user gesture) */
export function cancelScrollAnim(chart: object | null): void {
  if (!chart) return;
  const id = running.get(chart);
  if (id != null) { cancelAnimationFrame(id); running.delete(chart); }
}

/** true when the newest bar is scrolled out of its resting place (more than ~1 bar away from the right-offset edge) */
export function isScrolledAway(chart: ScaleChart): boolean {
  try {
    const ts = chart.timeScale();
    return ts.scrollPosition() < ts.options().rightOffset - 1;
  } catch { return false; }
}

/**
 * Eased scroll back to the real-time edge (TradingView's "jump to latest" button): ease-out cubic, 220..520ms by distance, driven per frame with
 * scrollToPosition(.., false) so a wheel/touch gesture can interrupt it at any moment. Reduced motion / weak device = instant jump.
 */
export function animateToRealTime(chart: ScaleChart | null): void {
  if (!chart) return;
  cancelScrollAnim(chart);
  const ts = chart.timeScale();
  const from = ts.scrollPosition();
  const to = ts.options().rightOffset;
  const dist = Math.abs(to - from);
  if (motionOff() || dist < 0.5) { ts.scrollToRealTime(); return; }
  const dur = Math.max(220, Math.min(520, 160 + Math.sqrt(dist) * 22));
  const t0 = performance.now();
  const step = (now: number) => {
    const p = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    try {
      if (p >= 1) { ts.scrollToRealTime(); running.delete(chart); return; }
      ts.scrollToPosition(from + (to - from) * e, false);
    } catch { running.delete(chart); return; }
    running.set(chart, requestAnimationFrame(step));
  };
  running.set(chart, requestAnimationFrame(step));
}
