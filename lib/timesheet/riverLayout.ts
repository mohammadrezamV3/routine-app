// منطق خالص «رود زمان» (تایم‌لاین روزانه): گرد کردن به 15 دقیقه، جابه‌جایی و تغییر اندازه با مرز،
// چیدمان بلوک‌های هم‌پوشان در لاین‌های کنار هم و تشخیص تداخل. هیچ وابستگی‌ای به UI ندارد.

export const SNAP_MIN = 15;
export const MIN_BLOCK_MIN = 15;

export type RiverBlock = { id: string; startMin: number; endMin: number };
export type RiverPlaced = RiverBlock & { lane: number; lanes: number };

export function snap(min: number, step = SNAP_MIN): number {
  return Math.round(min / step) * step;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** جابه‌جایی کل بلوک (مدت ثابت) با مرز روز */
export function moveRange(start: number, end: number, deltaMin: number, lo: number, hi: number, step = SNAP_MIN): { startMin: number; endMin: number } {
  const dur = Math.max(MIN_BLOCK_MIN, end - start);
  let s = snap(start + deltaMin, step);
  s = clamp(s, lo, Math.max(lo, hi - dur));
  return { startMin: s, endMin: s + dur };
}

/** تغییر اندازه از لبه‌ی شروع یا پایان؛ حداقل 15 دقیقه */
export function resizeRange(start: number, end: number, edge: "start" | "end", deltaMin: number, lo: number, hi: number, step = SNAP_MIN): { startMin: number; endMin: number } {
  if (edge === "start") {
    const s = clamp(snap(start + deltaMin, step), lo, end - MIN_BLOCK_MIN);
    return { startMin: s, endMin: end };
  }
  const e = clamp(snap(end + deltaMin, step), start + MIN_BLOCK_MIN, hi);
  return { startMin: start, endMin: e };
}

/** ساخت بازه با کشیدن روی فضای خالی (a و b هر ترتیبی) */
export function createRange(a: number, b: number, lo: number, hi: number, step = SNAP_MIN): { startMin: number; endMin: number } {
  let s = snap(Math.min(a, b), step);
  let e = snap(Math.max(a, b), step);
  if (e - s < MIN_BLOCK_MIN) e = s + 30;
  s = clamp(s, lo, hi - MIN_BLOCK_MIN);
  e = clamp(e, s + MIN_BLOCK_MIN, hi);
  return { startMin: s, endMin: e };
}

export function overlaps(a: { startMin: number; endMin: number }, b: { startMin: number; endMin: number }): boolean {
  return a.startMin < b.endMin && b.startMin < a.endMin;
}

/** شناسه‌ی بلوک‌هایی که با یک بلوک دیگر هم‌پوشانی دارن */
export function findConflicts(blocks: RiverBlock[]): Set<string> {
  const out = new Set<string>();
  const sorted = [...blocks].sort((x, y) => x.startMin - y.startMin || x.endMin - y.endMin);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[j].startMin >= sorted[i].endMin) break;
      out.add(sorted[i].id); out.add(sorted[j].id);
    }
  }
  return out;
}

/** هر بلوک یک لاین می‌گیره؛ تعداد لاین هر خوشه‌ی هم‌پوشان برای عرض برابر */
export function layoutLanes(blocks: RiverBlock[]): RiverPlaced[] {
  const sorted = [...blocks].sort((x, y) => x.startMin - y.startMin || y.endMin - x.endMin);
  const placed: RiverPlaced[] = [];
  let cluster: RiverPlaced[] = [];
  let clusterEnd = -1;
  let laneEnds: number[] = [];
  const flush = () => {
    const lanes = laneEnds.length || 1;
    for (const p of cluster) p.lanes = lanes;
    cluster = []; laneEnds = []; clusterEnd = -1;
  };
  for (const b of sorted) {
    if (cluster.length && b.startMin >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= b.startMin);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(b.endMin); } else laneEnds[lane] = b.endMin;
    const p: RiverPlaced = { ...b, lane, lanes: 1 };
    cluster.push(p); placed.push(p);
    clusterEnd = Math.max(clusterEnd, b.endMin);
  }
  flush();
  return placed;
}

/** دقیقه‌ی روز <-> پیکسل */
export function minToPx(min: number, dayStart: number, pxPerMin: number): number {
  return (min - dayStart) * pxPerMin;
}
export function pxToMin(px: number, dayStart: number, pxPerMin: number): number {
  return px / pxPerMin + dayStart;
}

/** ساعت‌های خط‌کش: هر ساعت بین شروع و پایان نما */
export function hourTicks(dayStart: number, dayEnd: number): number[] {
  const out: number[] = [];
  for (let m = Math.ceil(dayStart / 60) * 60; m <= dayEnd; m += 60) out.push(m);
  return out;
}

/** بازه‌ی سوابق واقعی یک روز؛ زمان ISO، روز YYYY-MM-DD به وقت محلی مرورگر */
export function entryToRange(startedAt: string, endedAt: string | null, day: string, nowMs: number): { startMin: number; endMin: number } | null {
  const s = new Date(startedAt);
  const e = endedAt ? new Date(endedAt) : new Date(nowMs);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return null;
  const [y, m, d] = day.split("-").map(Number);
  const base = new Date(y, m - 1, d).getTime();
  const sm = Math.round((s.getTime() - base) / 60000);
  const em = Math.round((e.getTime() - base) / 60000);
  const a = clamp(sm, 0, 1440), b = clamp(em, 0, 1440);
  if (b - a < 1) return null;
  return { startMin: a, endMin: b };
}

/** اولین جای خالی به طول dur از from به بعد بین lo و hi (برای «بذار توی رود»)؛ null اگه جا نبود */
export function findFreeSlot(blocks: { startMin: number; endMin: number }[], dur: number, from: number, lo: number, hi: number, step = SNAP_MIN): { startMin: number; endMin: number } | null {
  let s = Math.max(lo, Math.ceil(from / step) * step);
  const sorted = [...blocks].sort((a, b) => a.startMin - b.startMin);
  for (let guard = 0; guard < 200 && s + dur <= hi; guard++) {
    const hit = sorted.find((b) => overlaps({ startMin: s, endMin: s + dur }, b));
    if (!hit) return { startMin: s, endMin: s + dur };
    s = Math.ceil(hit.endMin / step) * step;
  }
  return null;
}
