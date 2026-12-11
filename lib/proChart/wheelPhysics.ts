// Pure physics + geometry of the phone chart wheel picker (symbol / interval). Units: positions in ROWS (a float index into the item list),
// velocities in rows per second, time in seconds. No DOM here so it is unit-tested (__tests__/wheelPhysics.test.ts).
//
// Release = iOS style: the finger velocity of the last ~100ms keeps the wheel coasting with exponential friction; once it is slow
// (or the wheel left its ends) a critically damped spring pulls it onto the nearest row. A critically damped spring never overshoots
// its target by more than the incoming velocity allows and settles in a fixed time, which is what makes the snap feel soft, not stiff.

export type WheelMode = "fling" | "snap";
export type WheelState = { pos: number; vel: number; mode: WheelMode; target: number };

export const WHEEL = {
  /** exponential friction time constant of the coast (s): velocity falls to 1/e every tau */
  tau: 0.34,
  /** below this speed (rows/s) the coast hands over to the snap spring */
  snapVel: 5,
  /** natural frequency of the critically damped snap spring (rad/s): settles in ~0.3s */
  omega: 22,
  /** max release speed (rows/s) so a wild flick cannot spin the whole list */
  maxVel: 70,
  /** how far past the ends a finger can pull (rows) */
  rubberMax: 0.55,
  /** the spring is "done" inside these */
  restPos: 0.002,
  restVel: 0.02,
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** rows -> allowed rows while the finger drags: free inside [0, n-1], an elastic band beyond the ends */
export function rubber(pos: number, n: number): number {
  const hi = Math.max(0, n - 1);
  const over = pos < 0 ? pos : pos > hi ? pos - hi : 0;
  if (over === 0) return pos;
  const m = WHEEL.rubberMax;
  const soft = m * (1 - Math.exp(-Math.abs(over) / m));
  return over < 0 ? -soft : hi + soft;
}

export type Sample = { t: number; y: number };

/** finger velocity in px per ms from the samples of the last `windowMs` (0 when the finger rested before lifting) */
export function estimateVelocity(samples: Sample[], now: number, windowMs = 100): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  if (now - last.t > 80) return 0;
  let ref = last;
  for (let i = samples.length - 2; i >= 0; i--) {
    if (last.t - samples[i].t > windowMs) break;
    ref = samples[i];
  }
  const dt = last.t - ref.t;
  return dt < 8 ? 0 : (last.y - ref.y) / dt;
}

/** finger velocity (px/ms, + = down) to wheel velocity (rows/s): dragging up moves to the next row */
export function fingerToRowVel(pxPerMs: number, pitch: number): number {
  return clamp((-pxPerMs * 1000) / pitch, -WHEEL.maxVel, WHEEL.maxVel);
}

export function startRelease(pos: number, vel: number, n: number): WheelState {
  const hi = Math.max(0, n - 1);
  const out = pos < 0 || pos > hi;
  if (out || Math.abs(vel) < WHEEL.snapVel) return { pos, vel, mode: "snap", target: clamp(Math.round(pos), 0, hi) };
  return { pos, vel, mode: "fling", target: 0 };
}

/** where a fling would come to rest if it ran out (before the spring takes over), clamped to the list */
export function flingRest(pos: number, vel: number, n: number): number {
  return clamp(Math.round(pos + vel * WHEEL.tau), 0, Math.max(0, n - 1));
}

/** one integration step of dt seconds (dt is clamped so a dropped frame cannot teleport the wheel) */
export function stepWheel(s: WheelState, dtRaw: number, n: number): WheelState {
  const dt = clamp(dtRaw, 0, 0.05);
  if (dt === 0) return s;
  const hi = Math.max(0, n - 1);
  if (s.mode === "fling") {
    const vel = s.vel * Math.exp(-dt / WHEEL.tau);
    const pos = s.pos + ((s.vel + vel) / 2) * dt;
    if (pos < 0 || pos > hi || Math.abs(vel) < WHEEL.snapVel) {
      return { pos, vel, mode: "snap", target: clamp(Math.round(pos + (pos < 0 || pos > hi ? 0 : vel * 0.06)), 0, hi) };
    }
    return { pos, vel, mode: "fling", target: 0 };
  }
  // exact solution of x'' = -2w x' - w^2 x (critical damping)
  const w = WHEEL.omega;
  const x0 = s.pos - s.target;
  const c2 = s.vel + w * x0;
  const e = Math.exp(-w * dt);
  const x = (x0 + c2 * dt) * e;
  const v = (c2 - w * (x0 + c2 * dt)) * e;
  return { pos: s.target + x, vel: v, mode: "snap", target: s.target };
}

export function isSettled(s: WheelState): boolean {
  return s.mode === "snap" && Math.abs(s.pos - s.target) < WHEEL.restPos && Math.abs(s.vel) < WHEEL.restVel;
}

/** the 3D cylinder look of one row of the floating wheel; d = row index - wheel position (rows) */
export const CYL = { pitch: 48, ang: 0.3, radius: 48 / 0.3, cut: 4.4 } as const;
export function cylinder(d: number): { y: number; rot: number; scale: number; opacity: number; hidden: boolean } {
  const ad = Math.abs(d);
  const th = clamp(d, -5.2, 5.2) * CYL.ang;
  const y = CYL.radius * Math.sin(th);
  return {
    y,
    rot: th === 0 ? 0 : -th * (180 / Math.PI),
    scale: Math.max(0.4, 1 - 0.2 * ad),
    opacity: ad >= CYL.cut ? 0 : Math.max(0.15, 1 - 0.28 * ad),
    hidden: ad > CYL.cut + 0.6,
  };
}

/** the tiny vertical wheel inside the toolbar chip (neighbours faded, smaller and clipped by the bar) */
export const MINI_PITCH = 25;
export function miniRow(d: number): { y: number; scale: number; opacity: number } {
  const ad = Math.abs(d);
  const opacity = ad <= 1 ? 1 - 0.65 * ad : Math.max(0, 0.35 - 0.35 * (ad - 1));
  return { y: d * MINI_PITCH, scale: ad <= 1 ? 1 - 0.3 * ad : 0.7, opacity };
}
