// Pure intent logic for hover submenus in the chart terminal (TradingView-style "safe triangle"). No DOM, no React.
export type Pt = { x: number; y: number };
export type Rect = { left: number; top: number; right: number; bottom: number };

/** delay before a submenu closes after the pointer moved to another item of the parent menu or left both menus */
export const SUB_CLOSE_DELAY = 150;
/** longer grace while the pointer is travelling diagonally towards the submenu (inside the safe triangle) */
export const SUB_GRACE_DELAY = 350;

/** which vertical edge of the submenu faces the parent menu, seen from where the pointer left the trigger row */
export function nearEdge(origin: Pt, rect: Rect): "left" | "right" | null {
  if (origin.x <= rect.left) return "left";
  if (origin.x >= rect.right) return "right";
  return null;
}

const cross = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** true when `p` lies inside the triangle formed by `origin` and the two corners of the submenu edge that faces the origin */
export function inSafeTriangle(p: Pt, origin: Pt, rect: Rect): boolean {
  const side = nearEdge(origin, rect);
  if (!side) return false;
  const x = side === "left" ? rect.left : rect.right;
  const a = { x, y: rect.top };
  const b = { x, y: rect.bottom };
  const d1 = cross(origin, a, p), d2 = cross(a, b, p), d3 = cross(b, origin, p);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

export function inRect(p: Pt, r: Rect): boolean {
  return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
}

/**
 * How long to wait before closing an open submenu when the pointer sits over another parent item (or left the menus).
 * Returns 0 never; always a positive delay, longer while the pointer heads into the submenu.
 */
export function closeDelay(p: Pt | null, origin: Pt | null, subRect: Rect | null): number {
  if (p && origin && subRect && inSafeTriangle(p, origin, subRect)) return SUB_GRACE_DELAY;
  return SUB_CLOSE_DELAY;
}
