"use client";

// کج‌شدن کم‌ژرفای کارت زیر ماوس (فقط transform، با rAF)؛ روی لمس، حرکت‌کاهی و دستگاه ضعیف هیچ کاری نمی‌کنه.
import { useEffect, useRef } from "react";

export function useCardTilt<T extends HTMLElement>(max = 4) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      if (!window.matchMedia("(hover:hover) and (pointer:fine)").matches) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    } catch { return; }
    if (document.documentElement.hasAttribute("data-perf-weak")) return;
    let raf = 0, nx = 0, ny = 0;
    const apply = () => {
      raf = 0;
      el.style.setProperty("--hub-rx", `${(-ny * max).toFixed(2)}deg`);
      el.style.setProperty("--hub-ry", `${(nx * max).toFixed(2)}deg`);
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      nx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const leave = () => { nx = 0; ny = 0; if (!raf) raf = requestAnimationFrame(apply); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [max]);
  return ref;
}
