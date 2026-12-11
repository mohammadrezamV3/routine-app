"use client";

// TradingView-style tooltip for the chart terminal (English-only, ltr): replaces the native `title` bubble on mouse devices with a small dark label that
// appears after ~500ms (almost instantly when the pointer moves between neighbouring buttons) and fades in/out. One imperative element, delegated
// listeners, no React state, no render of the chart. Touch devices and reduced motion keep native behaviour (nothing is intercepted on touch).
import { useEffect } from "react";
import { motionOff } from "@/lib/proChart/motion";

const SCOPE = ".pc-root, .pc-dialog, .pc-pop, .pc-sheet, .tvd, .pcm";
const DELAY = 500;
const WARM = 90;
const WARM_WINDOW = 400;

export function ProTip() {
  useEffect(() => {
    let hover = false;
    try { hover = window.matchMedia("(hover: hover) and (pointer: fine)").matches; } catch { /* */ }
    if (!hover) return;

    let tip: HTMLDivElement | null = null;
    let cur: HTMLElement | null = null;
    let timer = 0;
    let hideTimer = 0;
    let lastHide = 0;

    const restore = (el: HTMLElement | null) => {
      if (!el) return;
      const t = el.getAttribute("data-ptip");
      if (t != null) { el.setAttribute("title", t); el.removeAttribute("data-ptip"); }
    };
    const hide = (instant = false) => {
      window.clearTimeout(timer);
      restore(cur);
      cur = null;
      if (tip && tip.classList.contains("is-on")) {
        tip.classList.remove("is-on");
        lastHide = performance.now();
        if (instant) tip.style.display = "none";
      }
    };
    const show = (el: HTMLElement) => {
      const text = el.getAttribute("data-ptip");
      if (!text) return;
      const root = el.closest<HTMLElement>(".pc-root") ?? document.body;
      if (!tip) { tip = document.createElement("div"); tip.className = "pc-tip"; tip.setAttribute("role", "tooltip"); tip.setAttribute("dir", "ltr"); }
      if (tip.parentElement !== root) root.appendChild(tip);
      window.clearTimeout(hideTimer);
      tip.textContent = text;
      tip.style.display = "block";
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;
      let x = r.left + r.width / 2 - tw / 2;
      let y = r.bottom + 8;
      let side: "above" | "left" | "below" = "below";
      if (el.getAttribute("data-ptip-side") === "left" && r.left - tw - 8 >= 4) {
        // right rail: label sits to the left of the button, vertically centred, never overlapping it
        side = "left";
        x = r.left - tw - 8;
        y = r.top + r.height / 2 - th / 2;
        y = Math.max(4, Math.min(window.innerHeight - th - 4, y));
      } else {
        if (y + th > window.innerHeight - 4) { y = r.top - th - 8; side = "above"; }
        x = Math.max(4, Math.min(window.innerWidth - tw - 4, x));
      }
      tip.style.left = `${Math.round(x)}px`;
      tip.style.top = `${Math.round(y)}px`;
      tip.classList.toggle("is-above", side === "above");
      tip.classList.toggle("is-left", side === "left");
      void tip.offsetWidth;
      tip.classList.add("is-on");
    };

    const over = (e: MouseEvent) => {
      const t = e.target as Element | null;
      const el = t && t.closest ? (t.closest("[title], [data-ptip]") as HTMLElement | null) : null;
      if (!el || !el.closest(SCOPE)) return;
      if (el === cur) return;
      hide();
      const title = el.getAttribute("title");
      if (title) { el.setAttribute("data-ptip", title); el.removeAttribute("title"); }
      if (!el.getAttribute("data-ptip")) return;
      cur = el;
      const warm = performance.now() - lastHide < WARM_WINDOW;
      const wait = motionOff() ? 0 : warm ? WARM : DELAY;
      timer = window.setTimeout(() => { if (cur === el && document.contains(el)) show(el); }, wait);
    };
    const out = (e: MouseEvent) => {
      if (!cur) return;
      const to = e.relatedTarget as Node | null;
      if (to && cur.contains(to)) return;
      hide();
    };
    const gone = () => hide(true);

    document.addEventListener("mouseover", over, true);
    document.addEventListener("mouseout", out, true);
    document.addEventListener("pointerdown", gone, true);
    document.addEventListener("wheel", gone, { passive: true, capture: true });
    window.addEventListener("blur", gone);
    return () => {
      document.removeEventListener("mouseover", over, true);
      document.removeEventListener("mouseout", out, true);
      document.removeEventListener("pointerdown", gone, true);
      document.removeEventListener("wheel", gone, true);
      window.removeEventListener("blur", gone);
      window.clearTimeout(timer);
      window.clearTimeout(hideTimer);
      restore(cur);
      tip?.remove();
      tip = null;
    };
  }, []);
  return null;
}
