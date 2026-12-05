// Shared-element expand (FLIP) with the Web Animations API. Reusable site-wide.
//
// Idea: a "stage" element that lives at its natural (final) place is animated FROM the rect of a
// source element (card, tile, thumbnail) to identity on open, and back INTO the source rect on close.
//
// Public API
//   expandFrom(target, source, opts?)   -> SharedExpandRun   open: source rect -> natural place
//   collapseInto(target, source, opts?) -> SharedExpandRun   close: natural place -> (fresh) source rect
//   SharedExpandRun = { finished: Promise<void>; cancel(): void; mode: "flip" | "fade" | "none" }
//   opts: {
//     mode?: "stretch" | "fit"   stretch (default): non-uniform scale from a corner (a surface/panel),
//                                fit: uniform scale around the center (text/clock/image; no distortion)
//     duration?: number          default 520 open / 380 close
//     easing?: string            default SHARED_EXPAND_EASING
//     backdrop?: Element | null  faded 0 -> 1 on open, 1 -> 0 on close
//     staggerRoot?: Element      where the [data-fx] children live (default: target; use a sibling layer when
//                                the target is scaled, so content is not scaled with it)
//     stagger?: boolean          children of target with [data-fx] rise in after the shell lands (open),
//                                and fade out quickly (close). default true
//     radius?: number            px corner radius of the target; compensated with clip-path so a
//                                non-uniform scale does not squash the corners (stretch mode)
//     rtl?: boolean              default: document direction. Corner origin follows the inline start
//     baseTransform?: "auto" | string   transform the target ALREADY has in CSS (e.g. a panel centered with
//                                translate(-50%,-50%)). WAAPI replaces the CSS transform, so without this such a
//                                panel would jump to its untransformed place. "auto" reads getComputedStyle.
//                                Must be translate-only (scale 1). default: none
//   }
// Fallbacks: prefers-reduced-motion -> no animation at all; data-perf-weak, no element.animate,
// missing / zero-size / offscreen source -> plain opacity fade (mode "fade").
// Motion uses only transform, opacity and clip-path.
//
// Pure geometry (flipDelta, radiusCompensation, chooseMode, boxUsable, composeTransform, parseRadiusPx) is
// exported and unit tested.
//
// ── Popups: useExpandFrom (lib/useExpandFrom.ts) ──────────────────────────────────────────────
// For any sheet / popup / drawer opened from a clear trigger (button, tile, row) do NOT hand-roll expandFrom:
//
//   const { panelRef, backdropRef, close } = useExpandFrom({ onClose });          // conditionally rendered popup
//   <div ref={backdropRef} className="modal-overlay open" onClick={() => close()} />
//   <div ref={panelRef} className="modal-panel open" ...>  ... <button onClick={() => close()}>
//
//   const { panelRef, backdropRef, present } = useExpandFrom({ open, onClose }); // popup kept mounted, `open` prop
//   if (!present) return null;                                                   // present stays true while collapsing
//
// The source is the element the user last pressed (lib/expandTrigger.ts records it globally, so the popup does
// not need a ref from its opener); pass `source` (element, ref or getter) to override, or mark a bigger
// container with data-expand-source. mode: "stretch" (default, wide surfaces; direct children rise in after the
// shell lands) or "fit" (small icon/button triggers; uniform zoom). The hook measures with the popup's own CSS
// entrance animation switched off, passes baseTransform "auto" and cleans up after itself. Close with close()
// (or flip `open`) so the collapse can play; unmounting directly still works, it just skips the collapse.

export const SHARED_EXPAND_EASING = "cubic-bezier(.2,.9,.25,1)";
export const SHARED_EXPAND_OPEN_MS = 520;
export const SHARED_EXPAND_CLOSE_MS = 380;
const FADE_MS = 180;
const FX_MS = 360;
const FX_STEP_MS = 55;

export type Box = { left: number; top: number; width: number; height: number };
export type ExpandMode = "stretch" | "fit";
export type RunMode = "flip" | "fade" | "none";

export type FlipDelta = {
  dx: number; dy: number; sx: number; sy: number;
  /** CSS transform-origin to apply to the target while animating */
  origin: string;
};

/**
 * Transform that makes an element sitting at `to` look like it sits at `from`.
 * stretch: scale around the inline-start top corner (top-right in RTL, top-left in LTR), sx and sy independent.
 * fit: uniform scale (the smaller ratio), around the center.
 * All values are in viewport pixels, so the math is direction agnostic; only the origin corner depends on rtl.
 */
export function flipDelta(from: Box, to: Box, opts: { mode?: ExpandMode; rtl?: boolean } = {}): FlipDelta {
  const mode = opts.mode ?? "stretch";
  const tw = to.width || 1, th = to.height || 1;
  if (mode === "fit") {
    const s = Math.min(from.width / tw, from.height / th) || 1;
    return {
      dx: from.left + from.width / 2 - (to.left + to.width / 2),
      dy: from.top + from.height / 2 - (to.top + to.height / 2),
      sx: s, sy: s, origin: "50% 50%",
    };
  }
  const sx = from.width / tw, sy = from.height / th;
  if (opts.rtl) {
    return { dx: from.left + from.width - (to.left + to.width), dy: from.top - to.top, sx, sy, origin: "100% 0" };
  }
  return { dx: from.left - to.left, dy: from.top - to.top, sx, sy, origin: "0 0" };
}

/** CSS transform string for a FlipDelta */
export function flipTransform(d: FlipDelta): string {
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return `translate(${r(d.dx)}px, ${r(d.dy)}px) scale(${r(d.sx)}, ${r(d.sy)})`;
}

/** Corner radius that looks like `radius` px on screen after a (sx, sy) scale: "rx / ry" for clip-path round */
export function radiusCompensation(radius: number, sx: number, sy: number): string {
  const r = (n: number) => Math.round(n * 100) / 100;
  return `${r(radius / (sx || 1))}px / ${r(radius / (sy || 1))}px`;
}

/** `base` (transform already on the element) followed by the flip; base is the outer transform so the flip origin stays at the element's own corner */
export function composeTransform(base: string | null | undefined, flip: string): string {
  const b = (base ?? "").trim();
  return !b || b === "none" ? flip : `${b} ${flip}`;
}

/** px value of a computed border-radius ("26px", "26px 12px" -> 26); fallback when unusable (percent, auto, empty) */
export function parseRadiusPx(css: string | null | undefined, fallback = 0): number {
  const m = /^\s*(-?\d*\.?\d+)px/.exec(css ?? "");
  const v = m ? parseFloat(m[1]) : NaN;
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

/** A box is a usable flip source when it has size and at least partly intersects the viewport */
export function boxUsable(b: Box | null | undefined, vw: number, vh: number): b is Box {
  if (!b || !(b.width > 1) || !(b.height > 1)) return false;
  return b.left + b.width > 0 && b.top + b.height > 0 && b.left < vw && b.top < vh;
}

export function chooseMode(i: { reduced: boolean; weak: boolean; canAnimate: boolean; source: Box | null | undefined; vw: number; vh: number }): RunMode {
  if (i.reduced) return "none";
  if (!i.canAnimate) return "none";
  if (i.weak || !boxUsable(i.source, i.vw, i.vh)) return "fade";
  return "flip";
}

// ───────────────────────── DOM part ─────────────────────────

export type SharedExpandOpts = {
  mode?: ExpandMode;
  duration?: number;
  easing?: string;
  backdrop?: Element | null;
  stagger?: boolean;
  /** where to look for [data-fx] children (default: target itself) */
  staggerRoot?: Element | null;
  radius?: number;
  rtl?: boolean;
  baseTransform?: "auto" | string;
};
export type SharedExpandRun = { finished: Promise<void>; cancel: () => void; mode: RunMode };

const rectOf = (el: Element | null | undefined): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

function env(source: Element | null | undefined) {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const weak = document.documentElement.hasAttribute("data-perf-weak");
  const canAnimate = typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.animate === "function";
  const src = source && source.isConnected ? rectOf(source) : null;
  const vw = window.innerWidth, vh = window.innerHeight;
  const rtl = document.documentElement.dir === "rtl";
  return { reduced, weak, canAnimate, src, vw, vh, rtl };
}

const NOOP: SharedExpandRun = { finished: Promise.resolve(), cancel: () => undefined, mode: "none" };

function fxChildren(target: Element): HTMLElement[] {
  return Array.from(target.querySelectorAll<HTMLElement>("[data-fx]"));
}

function run(dir: "open" | "close", target: HTMLElement, source: Element | null | undefined, opts: SharedExpandOpts): SharedExpandRun {
  const e = env(source);
  if (!e) return NOOP;
  const to = rectOf(target);
  const mode = chooseMode({ reduced: e.reduced, weak: e.weak, canAnimate: e.canAnimate, source: e.src, vw: e.vw, vh: e.vh });
  const open = dir === "open";
  const easing = opts.easing ?? SHARED_EXPAND_EASING;
  const ms = opts.duration ?? (open ? SHARED_EXPAND_OPEN_MS : SHARED_EXPAND_CLOSE_MS);
  const stagger = opts.stagger !== false;
  const anims: Animation[] = [];
  const cleanups: (() => void)[] = [];

  if (mode === "none" || !to) return { ...NOOP, mode: "none" };
  const hold: FillMode = open ? "backwards" : "forwards";
  const fade = (el: Element, from: number, toV: number, d: number, delay = 0) =>
    anims.push((el as HTMLElement).animate([{ opacity: from }, { opacity: toV }], { duration: d, delay, easing: "ease-out", fill: hold }));

  if (opts.backdrop) fade(opts.backdrop, open ? 0 : 1, open ? 1 : 0, open ? Math.min(ms, 360) : Math.min(ms, 300));

  if (mode === "fade") {
    fade(target, open ? 0 : 1, open ? 1 : 0, FADE_MS);
  } else if (e.src && to) {
    const d = flipDelta(e.src, to, { mode: opts.mode, rtl: opts.rtl ?? e.rtl });
    const tf = flipTransform(d);
    const baseRaw = opts.baseTransform === "auto" ? getComputedStyle(target).transform : opts.baseTransform ?? "";
    const base = baseRaw && baseRaw !== "none" ? baseRaw : "";
    const k0: Keyframe = { transform: composeTransform(base, tf) };
    const k1: Keyframe = { transform: base || "none" };
    const stretch = (opts.mode ?? "stretch") === "stretch";
    if (stretch && opts.radius) {
      k0.clipPath = `inset(0 round ${radiusCompensation(opts.radius, d.sx, d.sy)})`;
      k1.clipPath = "inset(0 round 0px)";
    }
    const prevOrigin = target.style.transformOrigin;
    target.style.transformOrigin = d.origin;
    cleanups.push(() => { target.style.transformOrigin = prevOrigin; });
    anims.push(target.animate(open ? [k0, k1] : [k1, k0], { duration: ms, easing, fill: hold }));
    if (open) fade(target, 0, 1, Math.min(160, ms * 0.4));
  }

  if (stagger) {
    const kids = fxChildren(opts.staggerRoot ?? target);
    if (open) {
      // wait for the shell to land (about 55%), then rise in one after another
      kids.forEach((el, i) => anims.push(el.animate(
        [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
        { duration: FX_MS, delay: (mode === "flip" ? ms * 0.55 : 40) + i * FX_STEP_MS, easing, fill: "backwards" },
      )));
    } else {
      kids.forEach((el) => fade(el, 1, 0, 130));
    }
  }

  let done = false;
  const finished = Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(() => {
    done = true;
    cleanups.forEach((c) => c());
    // open: leave no inline residue (fill backwards), close: the caller unmounts, forwards-fill holds the end state
    if (open) anims.forEach((a) => { try { a.cancel(); } catch { /* ignore */ } });
  });
  return {
    mode,
    finished,
    cancel: () => {
      if (done) return;
      anims.forEach((a) => { try { a.cancel(); } catch { /* ignore */ } });
      cleanups.forEach((c) => c());
    },
  };
}

/** Open: grow `target` from `source`'s rect to its natural place (call after target is mounted and laid out) */
export function expandFrom(target: HTMLElement, source: Element | null | undefined, opts: SharedExpandOpts = {}): SharedExpandRun {
  return run("open", target, source, opts);
}

/** Close: shrink `target` back into `source`'s CURRENT rect. Unmount `target` after `finished` */
export function collapseInto(target: HTMLElement, source: Element | null | undefined, opts: SharedExpandOpts = {}): SharedExpandRun {
  return run("close", target, source, opts);
}
