import { timeEndMinutes, timeStartMinutes } from "@/lib/schedule";

// منطق خالص «نوار روز» صفحه‌ی امروز تایم‌شیت: برنامه‌های روتین (سایه) و ثبت‌ها (پر) روی محور 24 ساعته.
// همه‌ی زمان‌ها دقیقه از ابتدای روز (dayStartMs = نیمه‌شب همون روز) و درصدها نسبت به بازه‌ی نمایش.

export const DAY_MIN = 1440;
/** حداقل بازه‌ی نمایش: از 06:00 تا 24:00 */
export const TAPE_DEFAULT_FROM = 360;
const MAX_LANES = 3;

export type TapeEntryIn = { id: string; startedAt: string; endedAt: string | null };
export type TapeProgramIn = { id: string; startMin: number | null; endMin: number | null };

export type TapeEntry = { id: string; startMin: number; endMin: number; left: number; width: number; lane: number; lanes: number; running: boolean };
export type TapeProgram = { id: string; startMin: number; endMin: number; left: number; width: number };
export type DayTape = {
  fromMin: number;
  toMin: number;
  /** ساعت‌های برچسب‌دار (دقیقه) */
  ticks: { min: number; left: number }[];
  entries: TapeEntry[];
  programs: TapeProgram[];
  /** لحظه‌ی الان؛ null اگه خارج از بازه */
  now: { min: number; left: number } | null;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** درصد یک دقیقه نسبت به بازه */
export function tapePct(min: number, fromMin: number, toMin: number): number {
  const span = toMin - fromMin;
  return span <= 0 ? 0 : clamp(((min - fromMin) / span) * 100, 0, 100);
}

/** ثبت‌ها به دقیقه‌ی روز، بریده‌شده به همین روز (ثبت‌های رد شده از نیمه‌شب) */
export function entryMinutes(e: TapeEntryIn, dayStartMs: number, nowMs: number): { s: number; e: number; running: boolean } | null {
  const st = Date.parse(e.startedAt);
  if (!Number.isFinite(st)) return null;
  const running = !e.endedAt;
  const en = running ? nowMs : Date.parse(e.endedAt as string);
  if (!Number.isFinite(en)) return null;
  const s = clamp((st - dayStartMs) / 60000, 0, DAY_MIN);
  const t = clamp((en - dayStartMs) / 60000, 0, DAY_MIN);
  if (t <= s && !(running && t === s)) return null;
  return { s, e: t, running };
}

export function buildDayTape(input: { dayStartMs: number; nowMs: number; entries: TapeEntryIn[]; programs: TapeProgramIn[] }): DayTape {
  const { dayStartMs, nowMs } = input;
  const nowMin = (nowMs - dayStartMs) / 60000;
  const nowIn = nowMin >= 0 && nowMin <= DAY_MIN;

  const rawEntries: { id: string; s: number; e: number; running: boolean }[] = [];
  for (const e of input.entries) {
    const m = entryMinutes(e, dayStartMs, nowMs);
    if (m) rawEntries.push({ id: e.id, s: m.s, e: m.e, running: m.running });
  }
  const rawPrograms: { id: string; s: number; e: number }[] = [];
  for (const p of input.programs) {
    if (p.startMin == null) continue;
    let end = p.endMin == null ? p.startMin + 30 : p.endMin;
    if (end <= p.startMin) end += DAY_MIN;
    const s = clamp(p.startMin, 0, DAY_MIN);
    const e = clamp(end, 0, DAY_MIN);
    if (e > s) rawPrograms.push({ id: p.id, s, e });
  }

  // آغاز بازه: 06:00 یا ساعت زوج قبل از اولین رویداد
  let first = TAPE_DEFAULT_FROM;
  for (const x of rawEntries) first = Math.min(first, x.s);
  for (const x of rawPrograms) first = Math.min(first, x.s);
  if (nowIn) first = Math.min(first, nowMin);
  const fromMin = first >= TAPE_DEFAULT_FROM ? TAPE_DEFAULT_FROM : Math.max(0, Math.floor(first / 120) * 120);
  const toMin = DAY_MIN;
  const pct = (m: number) => tapePct(m, fromMin, toMin);

  // خط‌ها: ثبت‌های هم‌پوشان در خوشه‌ی خودشون خط جدا می‌گیرن (حداکثر 3)
  const sorted = [...rawEntries].sort((a, b) => a.s - b.s || a.e - b.e);
  const laneOf = new Map<string, { lane: number; lanes: number }>();
  let cluster: typeof sorted = [];
  let clusterEnd = -1;
  const flush = () => {
    if (!cluster.length) return;
    const ends: number[] = [];
    const assigned: { id: string; lane: number }[] = [];
    for (const x of cluster) {
      let lane = ends.findIndex((en) => en <= x.s);
      if (lane === -1) { lane = ends.length; ends.push(x.e); } else ends[lane] = x.e;
      assigned.push({ id: x.id, lane: Math.min(lane, MAX_LANES - 1) });
    }
    const lanes = Math.min(MAX_LANES, ends.length);
    for (const a of assigned) laneOf.set(a.id, { lane: a.lane, lanes });
    cluster = [];
  };
  for (const x of sorted) {
    if (cluster.length && x.s >= clusterEnd) { flush(); clusterEnd = -1; }
    cluster.push(x);
    clusterEnd = Math.max(clusterEnd, x.e);
  }
  flush();

  const entries: TapeEntry[] = sorted.map((x) => {
    const l = laneOf.get(x.id) ?? { lane: 0, lanes: 1 };
    const left = pct(x.s);
    return { id: x.id, startMin: x.s, endMin: x.e, left, width: Math.max(0, pct(x.e) - left), lane: l.lane, lanes: l.lanes, running: x.running };
  });
  const programs: TapeProgram[] = rawPrograms.map((x) => {
    const left = pct(x.s);
    return { id: x.id, startMin: x.s, endMin: x.e, left, width: Math.max(0, pct(x.e) - left) };
  });

  const ticks: DayTape["ticks"] = [];
  for (let h = Math.ceil(fromMin / 60) * 60; h <= toMin; h += 60) ticks.push({ min: h, left: pct(h) });

  return { fromMin, toMin, ticks, entries, programs, now: nowIn ? { min: nowMin, left: pct(nowMin) } : null };
}

/** "08:00 - 09:30" -> دقیقه‌ی شروع/پایان؛ پایان نامشخص = null */
export function slotMinutes(time: string): { start: number | null; end: number | null } {
  return { start: timeStartMinutes(time), end: timeEndMinutes(time) };
}
