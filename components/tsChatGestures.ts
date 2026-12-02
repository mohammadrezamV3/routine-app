"use client";

// حرکت‌های گفت‌وگوی تیم: نگه‌داشتن (منوی پیام) و کشیدن به چپ (پاسخ).
// فقط pointer events؛ حرکت مستقیم روی transform عنصر (بدون state و بدون رندر دوباره).
import { useCallback, useEffect, useRef } from "react";

export const LONG_PRESS_MS = 420;
export const SWIPE_ARM_PX = 64;
const SWIPE_MAX_PX = 96;
const MOVE_SLOP = 9;
const AXIS_LOCK_PX = 10;

/** کشش با مقاومت: نزدیک سقف کند می‌شه */
export function swipeResistance(dx: number, max = SWIPE_MAX_PX): number {
  const d = Math.max(0, dx);
  return max * (1 - Math.exp(-d / max));
}

/** عبور از آستانه‌ی پاسخ (با مقاومت اعمال‌شده) */
export function swipeArmed(dx: number): boolean {
  return swipeResistance(dx) >= SWIPE_ARM_PX * 0.72;
}

export const prefersReducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

type Opts = {
  /** نگه‌داشتن طولانی یا کلیک راست */
  onMenu: (el: HTMLElement) => void;
  /** رها کردن بعد از آستانه */
  onReply?: () => void;
  /** کشیدن مجازه؟ (پیام حذف‌شده/در حال ارسال نه) */
  canSwipe: boolean;
  /** منو مجازه؟ */
  canMenu: boolean;
};

/**
 * هوک حرکت یک ردیف پیام. `swipeRef` = عنصری که جابه‌جا می‌شه، `iconRef` = آیکون پاسخ پشتش.
 * کشیدن فقط به سمت چپ صفحه (مثل تلگرام، در هر دو زبان).
 */
export function useMessageGestures({ onMenu, onReply, canSwipe, canMenu }: Opts) {
  const swipeRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);
  const st = useRef<{ id: number; x: number; y: number; axis: "" | "x" | "y"; timer: number; armed: boolean; fired: boolean; raf: number; dx: number } | null>(null);
  const cb = useRef({ onMenu, onReply, canSwipe, canMenu });
  cb.current = { onMenu, onReply, canSwipe, canMenu };

  const clearTimer = () => { if (st.current?.timer) { window.clearTimeout(st.current.timer); st.current.timer = 0; } };

  const paint = useCallback(() => {
    const s = st.current;
    if (!s) return;
    s.raf = 0;
    const eff = swipeResistance(s.dx);
    const el = swipeRef.current;
    if (el) el.style.transform = eff > 0 ? `translate3d(${-eff}px,0,0)` : "";
    const ic = iconRef.current;
    if (ic) {
      const k = Math.min(1, eff / (SWIPE_ARM_PX * 0.72));
      ic.style.opacity = String(k);
      ic.style.transform = `translate3d(0,0,0) scale(${(0.5 + 0.5 * k + (s.armed ? 0.18 : 0)).toFixed(3)})`;
    }
  }, []);

  const settle = useCallback((fromPx: number) => {
    const el = swipeRef.current;
    const ic = iconRef.current;
    if (el) {
      if (fromPx > 0 && !prefersReducedMotion() && el.animate) {
        const a = el.animate([{ transform: `translate3d(${-fromPx}px,0,0)` }, { transform: "translate3d(0,0,0)" }], { duration: 340, easing: "cubic-bezier(.34,1.56,.64,1)" });
        a.onfinish = () => { a.cancel(); };
      }
      el.style.transform = "";
      el.style.willChange = "";
    }
    if (ic) { ic.style.opacity = ""; ic.style.transform = ""; }
  }, []);

  const reset = useCallback((release: boolean) => {
    const s = st.current;
    if (!s) return;
    clearTimer();
    if (s.raf) cancelAnimationFrame(s.raf);
    const eff = swipeResistance(s.dx);
    const fire = release && s.axis === "x" && s.armed;
    st.current = null;
    if (s.axis === "x") settle(eff);
    if (fire) cb.current.onReply?.();
  }, [settle]);

  useEffect(() => () => { clearTimer(); if (st.current?.raf) cancelAnimationFrame(st.current.raf); }, []);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, a, audio, input, textarea, [data-tsc-nogesture]")) return;
    clearTimer();
    const host = e.currentTarget;
    const inBubble = !!(e.target as HTMLElement).closest(".tsc-bubble");
    const timer = cb.current.canMenu && inBubble && e.pointerType !== "mouse"
      ? window.setTimeout(() => {
          const s = st.current;
          if (!s || s.axis) return;
          s.fired = true;
          if (navigator.vibrate) { try { navigator.vibrate(10); } catch { /* بی‌صدا */ } }
          cb.current.onMenu(host);
        }, LONG_PRESS_MS)
      : 0;
    st.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: "", timer, armed: false, fired: false, raf: 0, dx: 0 };
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const s = st.current;
    if (!s || s.id !== e.pointerId || s.fired) return;
    const dx = s.x - e.clientX; // مثبت = کشیدن به چپ
    const dy = e.clientY - s.y;
    if (!s.axis) {
      const ax = Math.abs(e.clientX - s.x), ay = Math.abs(dy);
      if (ax > MOVE_SLOP || ay > MOVE_SLOP) clearTimer();
      if (ax < AXIS_LOCK_PX && ay < AXIS_LOCK_PX) return;
      if (ax > ay * 1.2 && cb.current.canSwipe && e.pointerType !== "mouse") {
        s.axis = "x";
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* بی‌صدا */ }
        if (swipeRef.current) swipeRef.current.style.willChange = "transform";
      } else { s.axis = "y"; return; }
    }
    if (s.axis !== "x") return;
    s.dx = Math.max(0, dx);
    const armed = swipeArmed(s.dx);
    if (armed !== s.armed) {
      s.armed = armed;
      if (armed && navigator.vibrate) { try { navigator.vibrate(8); } catch { /* بی‌صدا */ } }
    }
    if (!s.raf) s.raf = requestAnimationFrame(paint);
  }, [paint]);

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (!st.current || st.current.id !== e.pointerId) return;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* بی‌صدا */ }
    reset(true);
  }, [reset]);

  const onPointerCancel = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (!st.current || st.current.id !== e.pointerId) return;
    reset(false);
  }, [reset]);

  const onContextMenu = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (!cb.current.canMenu) return;
    if ((e.target as HTMLElement).closest("a, audio, input, textarea")) return;
    if (!(e.target as HTMLElement).closest(".tsc-bubble")) return;
    e.preventDefault();
    // نگه‌داشتن لمسی هم contextmenu می‌سازه؛ اگه تایمر خودش منو رو باز کرده دوباره باز نکن
    if (st.current?.fired) return;
    cb.current.onMenu(e.currentTarget);
  }, []);

  return { swipeRef, iconRef, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onContextMenu } };
}
