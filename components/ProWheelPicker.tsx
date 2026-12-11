"use client";

// iOS style wheel picker of the phone chart toolbar (English-only terminal, ltr). A press-and-drag on the symbol or interval chip opens a
// floating cylinder wheel over the chart; the finger moves it 1:1, a release coasts with friction and snaps with a critically damped
// spring (physics in lib/proChart/wheelPhysics.ts, no framer-motion). The row transforms are written straight to the DOM every frame
// (transform/opacity only, no React render); React only re-renders when a different set of rows enters the window. The toolbar chip itself
// is a tiny vertical wheel (MiniWheel) that scrolls in sync, so on release the label has already slid to the new value.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CYL, cylinder, estimateVelocity, fingerToRowVel, isSettled, miniRow, rubber, startRelease, stepWheel, type WheelState,
} from "@/lib/proChart/wheelPhysics";
import "./pro-wheelpick.css";

export type WheelItem = { id: string; label: string; /** the small code shown in the toolbar chip (defaults to label) */ short?: string; icon?: React.ReactNode };

export type WheelPickerHandle = {
  /** the finger started dragging: show the wheel */
  begin: () => void;
  /** total vertical finger travel (px, + = down) since the drag started */
  drag: (dy: number) => void;
  /** finger lifted with this vertical velocity (px/ms, + = down) */
  release: (pxPerMs: number) => void;
  /** gesture aborted (pointercancel): spring back to where it started, nothing is picked */
  cancel: () => void;
};

const WINDOW = 6; // rows drawn above and below the centre row
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function lowMotion(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.hasAttribute("data-perf-weak")) return true;
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

/* ------------------------------------------------------------------ floating wheel ------------------------------------------------------------------ */

type PickerProps = {
  items: WheelItem[];
  /** index of the value currently applied to the chart */
  index: number;
  /** the wheel settled on another item */
  onCommit: (id: string) => void;
  /** wheel position in rows, every frame while it moves (drives the chip's mini wheel) */
  onPos?: (pos: number) => void;
  /** element the overlay is portaled into (the .pc-term of the chart) */
  host: HTMLElement | null;
  kind: "sym" | "tf";
  label: string;
};

export const ProWheelPicker = forwardRef<WheelPickerHandle, PickerProps>(function ProWheelPicker({ items, index, onCommit, onPos, host, kind, label }, ref) {
  const [phase, setPhase] = useState<"closed" | "in" | "out">("closed");
  const [center, setCenter] = useState(0);
  const live = useRef({ items, index, onCommit, onPos });
  live.current = { items, index, onCommit, onPos };
  const posRef = useRef(index);
  const startRef = useRef(index);
  const centerRef = useRef(0);
  const lastRound = useRef(-1);
  const rows = useRef(new Map<number, HTMLElement>());
  const raf = useRef(0);
  const outTimer = useRef(0);

  const paintRow = useCallback((i: number, el: HTMLElement, pos: number) => {
    const c = cylinder(i - pos);
    el.style.transform = `translateY(${c.y.toFixed(2)}px) rotateX(${c.rot.toFixed(2)}deg) scale(${c.scale.toFixed(3)})`;
    el.style.opacity = c.opacity.toFixed(3);
    el.style.visibility = c.hidden ? "hidden" : "";
  }, []);

  const paint = useCallback((pos: number) => {
    posRef.current = pos;
    rows.current.forEach((el, i) => paintRow(i, el, pos));
    const r = Math.round(pos);
    if (r !== centerRef.current) { centerRef.current = r; setCenter(r); }
    if (r !== lastRound.current) {
      if (lastRound.current !== -1) { try { navigator.vibrate?.(4); } catch { /* not supported (iOS Safari) */ } }
      lastRound.current = r;
    }
    live.current.onPos?.(pos);
  }, [paintRow]);

  const reg = (i: number, el: HTMLElement | null) => {
    if (el) { rows.current.set(i, el); paintRow(i, el, posRef.current); } else rows.current.delete(i);
  };

  const finish = useCallback((commit: boolean) => {
    const { items: its, index: cur, onCommit: pick } = live.current;
    const i = clamp(Math.round(posRef.current), 0, Math.max(0, its.length - 1));
    paint(i);
    if (commit && i !== cur && its[i]) pick(its[i].id);
    setPhase("out");
    window.clearTimeout(outTimer.current);
    outTimer.current = window.setTimeout(() => { setPhase("closed"); lastRound.current = -1; }, 170);
  }, [paint]);

  const run = useCallback((s0: WheelState, commit: boolean) => {
    cancelAnimationFrame(raf.current);
    let s = s0;
    let last = performance.now();
    const tick = (now: number) => {
      s = stepWheel(s, (now - last) / 1000, live.current.items.length);
      last = now;
      if (isSettled(s)) { finish(commit); return; }
      paint(s.pos);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [finish, paint]);

  useImperativeHandle(ref, () => ({
    begin() {
      cancelAnimationFrame(raf.current);
      window.clearTimeout(outTimer.current);
      // a press during the settle of the last pick grabs the wheel where it is
      const wasOpen = lastRound.current !== -1;
      if (!wasOpen) posRef.current = live.current.index;
      startRef.current = posRef.current;
      centerRef.current = Math.round(posRef.current);
      setCenter(centerRef.current);
      setPhase("in");
      lastRound.current = Math.round(posRef.current);
    },
    drag(dy) {
      const n = live.current.items.length;
      paint(rubber(startRef.current - dy / CYL.pitch, n));
    },
    release(pxPerMs) {
      const n = live.current.items.length;
      if (lowMotion()) { finish(true); return; }
      run(startRelease(posRef.current, fingerToRowVel(pxPerMs, CYL.pitch), n), true);
    },
    cancel() {
      const n = live.current.items.length;
      const back = clamp(live.current.index, 0, Math.max(0, n - 1));
      if (lowMotion()) { paint(back); finish(false); return; }
      run({ pos: posRef.current, vel: 0, mode: "snap", target: back }, false);
    },
  }), [finish, paint, run]);

  useEffect(() => () => { cancelAnimationFrame(raf.current); window.clearTimeout(outTimer.current); }, []);

  if (phase === "closed" || !host) return null;
  const n = items.length;
  const from = Math.max(0, center - WINDOW);
  const to = Math.min(n - 1, center + WINDOW);
  const list: number[] = [];
  for (let i = from; i <= to; i++) list.push(i);
  return createPortal(
    <div className={`pwp-ov is-${phase}`} data-kind={kind} aria-hidden>
      <div className="pwp-card" dir="ltr">
        <div className="pwp-cyl" data-label={label}>
          {list.map((i) => (
            <div key={items[i].id} className="pwp-row" ref={(el) => reg(i, el)}>
              {items[i].icon && <span className="pwp-ico">{items[i].icon}</span>}
              <span className="pwp-txt">{items[i].label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>,
    host,
  );
});

/* ------------------------------------------------------------------ the toolbar chip's own mini wheel ------------------------------------------------------------------ */

export type MiniWheelHandle = { setPos: (pos: number) => void };

export const MiniWheel = forwardRef<MiniWheelHandle, { items: WheelItem[]; index: number }>(function MiniWheel({ items, index }, ref) {
  const slots = useRef<(HTMLSpanElement | null)[]>([]);
  const posRef = useRef(index);
  const raf = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const key = useMemo(() => items.map((i) => i.id).join("|"), [items]);
  const keyRef = useRef("");

  const setPos = useCallback((pos: number) => {
    posRef.current = pos;
    const its = itemsRef.current;
    const c = Math.round(pos);
    for (let s = -2; s <= 2; s++) {
      const el = slots.current[s + 2];
      if (!el) continue;
      const i = c + s;
      const it = its[i];
      const txt = it ? (it.short ?? it.label) : "";
      if (el.textContent !== txt) el.textContent = txt;
      const r = miniRow(i - pos);
      el.style.transform = `translateY(${r.y.toFixed(2)}px) scale(${r.scale.toFixed(3)})`;
      el.style.opacity = it ? r.opacity.toFixed(3) : "0";
    }
  }, []);
  useImperativeHandle(ref, () => ({ setPos: (p) => { cancelAnimationFrame(raf.current); setPos(p); } }), [setPos]);

  useLayoutEffect(() => {
    cancelAnimationFrame(raf.current);
    // another list: jump. Same list, another value (changed from outside): the label slides there on the spring
    if (keyRef.current !== key || lowMotion()) { keyRef.current = key; setPos(index); return; }
    if (Math.abs(posRef.current - index) < 0.001) return;
    let s: WheelState = { pos: posRef.current, vel: 0, mode: "snap", target: index };
    let last = performance.now();
    const tick = (now: number) => {
      s = stepWheel(s, (now - last) / 1000, itemsRef.current.length);
      last = now;
      if (isSettled(s)) { setPos(index); return; }
      setPos(s.pos);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [index, key, setPos]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <span className="pwp-mini" aria-hidden>
      {[0, 1, 2, 3, 4].map((k) => <span key={k} className="pwp-mini-r" ref={(el) => { slots.current[k] = el; }} />)}
    </span>
  );
});

/* ------------------------------------------------------------------ gesture on the chip ------------------------------------------------------------------ */

type Gesture = { id: number; x: number; y: number; oy: number; active: boolean; dead: boolean; samples: { t: number; y: number }[] };

/** press + vertical drag drives the picker; a plain tap (<= 6px) calls onTap; arrows and the mouse wheel step one item */
function useWheelGesture(picker: React.RefObject<WheelPickerHandle | null>, onTap: () => void, step: (dir: 1 | -1) => void) {
  const g = useRef<Gesture | null>(null);
  const cb = useRef({ onTap, step });
  cb.current = { onTap, step };
  const lastWheel = useRef(0);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, oy: e.clientY, active: false, dead: false, samples: [] };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    if (!s.active) {
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) {
        s.active = true;
        s.oy = e.clientY; // rebase so the wheel does not jump by the 6px dead zone
        s.samples = [{ t: performance.now(), y: e.clientY }];
        picker.current?.begin();
      } else if (Math.abs(dx) > 6) s.dead = true; // a sideways drag is neither a tap nor a wheel
      return;
    }
    s.samples.push({ t: performance.now(), y: e.clientY });
    if (s.samples.length > 12) s.samples.shift();
    picker.current?.drag(e.clientY - s.oy);
  };
  const end = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    g.current = null;
    if (s.active) {
      if (e.type === "pointercancel") picker.current?.cancel();
      else picker.current?.release(estimateVelocity(s.samples, performance.now()));
      return;
    }
    if (!s.dead && e.type === "pointerup") cb.current.onTap();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowUp") { e.preventDefault(); cb.current.step(-1); } else if (e.key === "ArrowDown") { e.preventDefault(); cb.current.step(1); }
  };
  const onWheel = (e: React.WheelEvent) => {
    const now = performance.now();
    if (Math.abs(e.deltaY) < 1 || now - lastWheel.current < 90) return;
    lastWheel.current = now;
    cb.current.step(e.deltaY > 0 ? 1 : -1);
  };
  // keyboard activation (Enter / Space) arrives as a click with detail 0; pointer taps are handled on pointerup
  const onClick = (e: React.MouseEvent) => { if (e.detail === 0) cb.current.onTap(); };
  return { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onKeyDown, onWheel, onClick };
}

/* ------------------------------------------------------------------ chip = button + mini wheel + floating wheel ------------------------------------------------------------------ */

export function ProWheelChip({
  kind, className, ariaLabel, haspopup, items, index, onPick, onTap, wheelItems,
}: {
  kind: "sym" | "tf"; className: string; ariaLabel: string; haspopup?: "dialog";
  /** items of the chip itself (the previous / next row peeking above and below the current one) */
  items: WheelItem[];
  index: number;
  onPick: (id: string) => void;
  onTap: () => void;
  /** items of the floating wheel when they differ from the chip's (icons, long labels); same order and ids as `items` */
  wheelItems?: WheelItem[];
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const picker = useRef<WheelPickerHandle>(null);
  const mini = useRef<MiniWheelHandle>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { setHost((btn.current?.closest(".pc-term") as HTMLElement | null) ?? null); }, []);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const idxRef = useRef(index);
  idxRef.current = index;
  const step = useCallback((dir: 1 | -1) => {
    const it = itemsRef.current[idxRef.current + dir];
    if (it) onPick(it.id);
  }, [onPick]);
  const h = useWheelGesture(picker, onTap, step);
  return (
    <>
      <button ref={btn} type="button" className={className} aria-haspopup={haspopup} aria-label={ariaLabel} {...h}>
        <MiniWheel ref={mini} items={items} index={index} />
      </button>
      <ProWheelPicker
        ref={picker} items={wheelItems ?? items} index={index} onCommit={onPick} onPos={(p) => mini.current?.setPos(p)}
        host={host} kind={kind} label={ariaLabel}
      />
    </>
  );
}
