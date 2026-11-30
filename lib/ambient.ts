// وضعیت «محیطی» برنامه: انیمیشن‌های تزئینی بی‌پایان (شفق، حلقه‌ی نورانی، گوی نومو، آواتار پیکسلی) فقط
// وقتی کاربر واقعا نگاه می‌کنه باید کار کنن. وقتی تب مخفیه یا کاربر مدتی هیچ ورودی نداده، روی
// <html data-ambient="paused"> گذاشته می‌شه: CSS (بلاک «توقف محیطی» در app/globals.css) انیمیشن‌ها رو
// متوقف می‌کنه و حلقه‌های rAF جاواسکریپتی (AgentAvatar) با `onAmbientChange` خودشون رو می‌خوابونن.
// با اولین ورودی بعدی (لمس، موس، کیبورد، اسکرول) یا برگشت به تب همه از جای قبلی ادامه می‌دن.

export const AMBIENT_ATTR = "data-ambient";
export const AMBIENT_EVENT = "arion-ambient";
/** مدت بی‌ورودی تا توقف: دسکتاپ 20 ثانیه، لمسی کمی بلندتر چون کاربر گوشی معمولا فقط نگاه می‌کنه. */
export const IDLE_MS_FINE = 20_000;
export const IDLE_MS_COARSE = 30_000;

export function idleLimitMs(coarse: boolean): number {
  return coarse ? IDLE_MS_COARSE : IDLE_MS_FINE;
}

export function isAmbientPaused(): boolean {
  if (typeof document === "undefined") return false;
  return document.hidden || document.documentElement.getAttribute(AMBIENT_ATTR) === "paused";
}

/** هر تغییر وضعیت (paused=true یعنی بخوابن). unsubscribe برمی‌گردونه. */
export function onAmbientChange(fn: (paused: boolean) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const h = () => fn(isAmbientPaused());
  window.addEventListener(AMBIENT_EVENT, h);
  document.addEventListener("visibilitychange", h);
  return () => {
    window.removeEventListener(AMBIENT_EVENT, h);
    document.removeEventListener("visibilitychange", h);
  };
}

/** نصب ردیاب بی‌ورودی؛ فقط یک بار، از layout. */
export function installAmbient(): () => void {
  if (typeof window === "undefined") return () => {};
  const root = document.documentElement;
  const coarse = !!window.matchMedia && window.matchMedia("(pointer:coarse)").matches;
  const limit = idleLimitMs(coarse);
  let timer = 0;
  let paused = false;
  const set = (p: boolean) => {
    if (p === paused) return;
    paused = p;
    if (p) root.setAttribute(AMBIENT_ATTR, "paused"); else root.removeAttribute(AMBIENT_ATTR);
    window.dispatchEvent(new Event(AMBIENT_EVENT));
  };
  const arm = () => {
    window.clearTimeout(timer);
    if (!document.hidden) timer = window.setTimeout(() => set(true), limit);
  };
  let last = 0;
  const poke = () => {
    const t = Date.now();
    if (!paused && t - last < 500) return; // ورودی پشت‌سرهم (حرکت موس) فقط هر نیم ثانیه تایمر رو تازه می‌کنه
    last = t; set(false); arm();
  };
  const vis = () => { if (document.hidden) { window.clearTimeout(timer); set(true); } else poke(); };
  const evs = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;
  evs.forEach((e) => window.addEventListener(e, poke, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", vis);
  arm();
  return () => {
    window.clearTimeout(timer);
    evs.forEach((e) => window.removeEventListener(e, poke, { capture: true } as EventListenerOptions));
    document.removeEventListener("visibilitychange", vis);
    root.removeAttribute(AMBIENT_ATTR);
  };
}
