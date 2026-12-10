// One-shot micro-motion of the phone chart (English-only terminal): the last-price label rolls and flashes when the price ticks up or down,
// and a short column grows and fades behind a freshly opened candle. Everything is WAAPI on transform/opacity of tiny elements: no React
// render, no chart re-render, no loop. Nothing runs on desktop, with prefers-reduced-motion, on weak devices (html[data-perf-weak]),
// while the tab is hidden or while the decorative animations are paused (html[data-ambient="paused"]).

export function fxEnabled(): boolean {
  if (typeof document === "undefined" || document.hidden) return false;
  const h = document.documentElement;
  if (h.hasAttribute("data-perf-weak") || h.getAttribute("data-ambient") === "paused") return false;
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    return window.matchMedia("(max-width: 899px)").matches;
  } catch { return false; }
}

type ChartLike = { timeScale(): { timeToCoordinate(t: never): number | null; options(): { barSpacing: number } }; paneSize(i: number): { width: number; height: number } };

/**
 * Called from the close-timer painter (every second and on every chart move). `key` = symbol|tf so a symbol or interval switch never
 * counts as a tick. The previous price and bar time live on the label's dataset, so this needs no refs in the chart.
 */
export function mobileTickFx(el: HTMLElement, pEl: HTMLElement, host: HTMLElement, chart: ChartLike, key: string, price: number, barTime: number, up: boolean): void {
  const prevKey = el.dataset.fxk;
  const prevPrice = el.dataset.fxp != null ? Number(el.dataset.fxp) : null;
  const prevBar = el.dataset.fxb != null ? Number(el.dataset.fxb) : null;
  el.dataset.fxk = key; el.dataset.fxp = String(price); el.dataset.fxb = String(barTime);
  if (prevKey !== key || !fxEnabled()) return;

  if (prevPrice != null && prevPrice !== price && el.style.display !== "none") {
    const dir = price > prevPrice ? 1 : -1;
    try {
      pEl.animate([{ transform: `translateY(${dir * 5}px)`, opacity: 0.35 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "cubic-bezier(.2,.8,.3,1)" });
      el.animate([{ opacity: dir > 0 ? 0.55 : 0.25 }, { opacity: 0 }], { duration: 420, easing: "ease-out", pseudoElement: "::after" } as KeyframeAnimationOptions);
    } catch { /* old engines */ }
  }

  if (prevBar != null && barTime > prevBar) {
    try {
      const ts = chart.timeScale();
      const x = ts.timeToCoordinate(barTime as never);
      const { width, height } = chart.paneSize(0);
      if (x == null || x < 0 || x > width) return;
      const w = Math.max(4, Math.min(40, ts.options().barSpacing));
      let fx = host.querySelector<HTMLElement>(":scope > .pc-newbar");
      if (!fx) {
        fx = document.createElement("div");
        fx.className = "pc-newbar";
        fx.setAttribute("aria-hidden", "true");
        host.appendChild(fx);
      }
      fx.style.left = `${Math.round(x - w / 2)}px`;
      fx.style.width = `${Math.round(w)}px`;
      fx.style.height = `${height}px`;
      fx.style.setProperty("--nb", up ? "var(--tv-up, #089981)" : "var(--tv-down, #f23645)");
      fx.animate([{ transform: "scaleY(.15)", opacity: 0 }, { transform: "scaleY(1)", opacity: 1, offset: 0.35 }, { transform: "scaleY(1)", opacity: 0 }], { duration: 700, easing: "ease-out" });
    } catch { /* */ }
  }
}

/** short slide + fade of a label (interval chip, legend): `from` is the starting x offset in px */
export function slideIn(el: HTMLElement | null, from: number, dur = 180): void {
  if (!el || !fxEnabled()) return;
  try { el.animate([{ transform: `translateX(${from}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: dur, easing: "cubic-bezier(.2,.8,.3,1)" }); } catch { /* */ }
}

export function crossFade(el: Element | null): void {
  if (!el || !fxEnabled()) return;
  try { (el as HTMLElement).animate([{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "ease-out" }); } catch { /* */ }
}
