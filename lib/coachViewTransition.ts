// انتقال نرم کارت مربی -> صفحه‌ی مربی با View Transitions API (آواتار و نام عنصر مشترک‌ان).
// بدون پشتیبانی مرورگر، حرکت‌کاهی یا دستگاه ضعیف false برمی‌گردونه و ناوبری عادی انجام می‌شه.

export const vtAvatarName = (id: string) => `hub-av-${id.replace(/[^A-Za-z0-9_-]/g, "")}`;
export const vtNameName = (id: string) => `hub-nm-${id.replace(/[^A-Za-z0-9_-]/g, "")}`;

type Shared = { el: HTMLElement | null; name: string };

export function openWithTransition(go: () => void, shared: Shared[], readySelector: string): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<unknown> } };
  if (typeof doc.startViewTransition !== "function") return false;
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (document.documentElement.hasAttribute("data-perf-weak")) return false;
  } catch { return false; }
  for (const s of shared) s.el?.style.setProperty("view-transition-name", s.name);
  const t = doc.startViewTransition(() => new Promise<void>((resolve) => {
    go();
    const t0 = performance.now();
    const tick = () => {
      if (document.querySelector(readySelector) || performance.now() - t0 > 900) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  const clear = () => { for (const s of shared) s.el?.style.removeProperty("view-transition-name"); };
  t.finished.then(clear, clear);
  return true;
}

/** کلیک ساده با دکمه‌ی چپ، بدون کلید کمکی (وگرنه مرورگر خودش تب جدید و ... رو مدیریت می‌کنه) */
export function isPlainClick(e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean }): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.defaultPrevented;
}
