"use client";

import { useEffect } from "react";
import { tiltAngles } from "@/lib/coachTilt";

/**
 * افکت اشاره‌گر برای کارت‌های مربی (عنصر با data-tilt): کج‌شدن سه‌بعدی ملایم با transform.
 * یک شنونده‌ی واگذارشده روی کل صفحه، rAF، فقط ماوس دقیق، خاموش با کاهش حرکت و دستگاه ضعیف.
 * نور دنبال‌کننده‌ی موس (--mx/--my) رو BoxHoverTracker سایت می‌ده (.ch-card/.ch-row در فهرست مشترک).
 */
export function CoachFx() {
  useEffect(() => {
    const mqFine = window.matchMedia("(hover:hover) and (pointer:fine)");
    const mqReduce = window.matchMedia("(prefers-reduced-motion:reduce)");
    if (!mqFine.matches || mqReduce.matches) return;
    if (document.documentElement.getAttribute("data-perf") === "low" || document.documentElement.hasAttribute("data-perf-weak")) return;

    let el: HTMLElement | null = null;
    let raf = 0;
    let last: { x: number; y: number } | null = null;

    const reset = (t: HTMLElement | null) => {
      if (!t) return;
      t.style.removeProperty("--ch-rx");
      t.style.removeProperty("--ch-ry");
      t.classList.remove("is-tilting");
    };
    const frame = () => {
      raf = 0;
      if (!el || !last) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const { rx, ry } = tiltAngles((last.x - r.left) / r.width, (last.y - r.top) / r.height);
      el.style.setProperty("--ch-rx", `${rx}deg`);
      el.style.setProperty("--ch-ry", `${ry}deg`);
      el.classList.add("is-tilting");
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const t = (e.target as Element | null)?.closest?.("[data-tilt]") as HTMLElement | null;
      if (t !== el) { reset(el); el = t; }
      if (!t) return;
      last = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onLeave = () => { reset(el); el = null; if (raf) { cancelAnimationFrame(raf); raf = 0; } };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
      reset(el);
    };
  }, []);
  return null;
}
