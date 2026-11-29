// توابع خالص زمان برای صفحه‌های «زمان و کار»، «تمرکز» و «مرور روز» تایم‌شیت.
// روزها رشته‌ی YYYY-MM-DD به وقت محلی؛ هفته شنبه تا جمعه؛ دقیقه‌ی روز از نیمه‌شب.
import type { TsColor, TsDayPayload, TsHabit, TsTimeEntry, TsWorkDay } from "./types";
import { isoLocal, jalaliMonthLength, jalaliToIso, toJalali, type JalaliDate } from "@/lib/jalali";

export const DAY_MS = 86400000;
export const COLOR_FALLBACK: Record<TsColor, string> = {
  violet: "#8b7cf6", blue: "#4c8dff", cyan: "#22c7e6", teal: "#1fb5a3", green: "#3ec97a", lime: "#a6d936",
  amber: "#f5b83d", orange: "#f58a3d", rose: "#f0577a", pink: "#e86bc0", slate: "#8a93a6",
};
export const colorVar = (c: TsColor | null | undefined) => `var(--ts-c-${c ?? "slate"}, ${COLOR_FALLBACK[c ?? "slate"]})`;

/** تاریخ محلی از رشته‌ی روز (ظهر، تا DST مزاحم نشه) */
export function dayToDate(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}
export const todayIso = () => isoLocal(new Date());
export function addDays(day: string, n: number): string {
  const d = dayToDate(day);
  d.setDate(d.getDate() + n);
  return isoLocal(d);
}
/** اندیس روز هفته: 0=شنبه .. 6=جمعه */
export function weekdayIdx(day: string): number {
  return (dayToDate(day).getDay() + 1) % 7;
}
export function weekStart(day: string): string {
  return addDays(day, -weekdayIdx(day));
}
export function weekDays(day: string): string[] {
  const s = weekStart(day);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}
export function jalaliOf(day: string): JalaliDate {
  const d = dayToDate(day);
  return toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
export function dayFromJalali(j: JalaliDate): string {
  return jalaliToIso(j[0], j[1], j[2]) ?? todayIso();
}
/** بازه‌ی یک ماه جلالی (ماه 1..12) */
export function jalaliMonthRange(jy: number, jm: number): { from: string; to: string; days: string[] } {
  const from = jalaliToIso(jy, jm, 1) ?? todayIso();
  let len = jalaliMonthLength(jm);
  if (jm === 12 && jalaliToIso(jy, 12, 30)) len = 30;
  const days = Array.from({ length: len }, (_, i) => addDays(from, i));
  return { from, to: days[days.length - 1], days };
}
export function shiftJalaliMonth(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  const t = jy * 12 + (jm - 1) + delta;
  return { jy: Math.floor(t / 12), jm: (t % 12 + 12) % 12 + 1 };
}

export const pad2 = (n: number) => (n < 10 ? "0" + n : String(n));
/** ثانیه → hh:mm:ss */
export function fmtHMS(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
}
/** ثانیه → mm:ss (شمارش معکوس) */
export function fmtMS(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
}
/** دقیقه → h:mm */
export function fmtHM(min: number): string {
  const m = Math.max(0, Math.round(min));
  return `${Math.floor(m / 60)}:${pad2(m % 60)}`;
}
/** ISO → HH:MM محلی */
export function clockOf(iso: string | null | undefined): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "--:--" : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function minOfDayOf(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}
/** "HH:MM" → دقیقه یا null */
export function parseClock(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]), mm = Number(m[2]);
  if (h > 23 || mm > 59) return null;
  return h * 60 + mm;
}
/** روز + "HH:MM" → ISO (لحظه‌ی محلی) */
export function isoFromDayClock(day: string, clock: string, plusDays = 0): string | null {
  const min = parseClock(clock);
  if (min == null) return null;
  const d = dayToDate(day);
  d.setDate(d.getDate() + plusDays);
  d.setHours(Math.floor(min / 60), min % 60, 0, 0);
  return d.toISOString();
}
export function dayOfIso(iso: string): string {
  return isoLocal(new Date(iso));
}

/** مدت یک سابقه به دقیقه (اگه در حال اجراست تا now) */
export function entryMin(e: Pick<TsTimeEntry, "startedAt" | "endedAt">, nowMs = Date.now()): number {
  const s = Date.parse(e.startedAt);
  const t = e.endedAt ? Date.parse(e.endedAt) : nowMs;
  if (Number.isNaN(s) || Number.isNaN(t)) return 0;
  return Math.max(0, (t - s) / 60000);
}
export function elapsedSec(startedAt: string, nowMs = Date.now()): number {
  const s = Date.parse(startedAt);
  return Number.isNaN(s) ? 0 : Math.max(0, (nowMs - s) / 1000);
}

export interface StripSeg { id: string; kind: TsTimeEntry["kind"]; categoryId: string | null; left: number; width: number; running: boolean }
/** قطعه‌های نوار زمانی یک روز (درصد از بازه‌ی [fromMin,toMin]) */
export function stripSegments(entries: TsTimeEntry[], day: string, fromMin = 0, toMin = 1440, nowMs = Date.now()): StripSeg[] {
  const dayStart = dayToDate(day);
  dayStart.setHours(0, 0, 0, 0);
  const base = dayStart.getTime();
  const span = Math.max(1, toMin - fromMin);
  const out: StripSeg[] = [];
  for (const e of entries) {
    const s = (Date.parse(e.startedAt) - base) / 60000;
    const t = ((e.endedAt ? Date.parse(e.endedAt) : nowMs) - base) / 60000;
    const a = Math.max(fromMin, s), b = Math.min(toMin, t);
    if (!(b > a)) continue;
    out.push({ id: e.id, kind: e.kind, categoryId: e.categoryId, left: ((a - fromMin) / span) * 100, width: Math.max(0.4, ((b - a) / span) * 100), running: !e.endedAt });
  }
  return out;
}

export interface CatTotal { id: string | null; min: number }
/** جمع دقیقه‌ها به تفکیک دسته (فقط کار و تمرکز؛ استراحت جدا) */
export function totalsOf(entries: TsTimeEntry[], nowMs = Date.now()) {
  const byCat = new Map<string | null, number>();
  let work = 0, brk = 0, productive = 0;
  for (const e of entries) {
    const m = entryMin(e, nowMs);
    if (e.kind === "BREAK") { brk += m; continue; }
    work += m;
    if (e.productive) productive += m;
    byCat.set(e.categoryId, (byCat.get(e.categoryId) ?? 0) + m);
  }
  const cats: CatTotal[] = Array.from(byCat, ([id, min]) => ({ id, min })).sort((a, b) => b.min - a.min);
  return { work, brk, productive, cats };
}

/** زمان زنده‌ی روز کاری: ناخالص، استراحت، خالص، اضافه‌کار (دقیقه) */
export function liveWork(w: TsWorkDay | null, standardDayMin: number, nowMs = Date.now()) {
  if (!w || !w.clockIn) return { gross: 0, brk: 0, net: 0, overtime: 0, state: "idle" as const };
  const start = Date.parse(w.clockIn);
  const end = w.clockOut ? Date.parse(w.clockOut) : nowMs;
  const gross = Math.max(0, (end - start) / 60000);
  let brk = 0, onBreak = false;
  for (const b of w.breaks) {
    const bs = Date.parse(b.startedAt);
    const be = b.endedAt ? Date.parse(b.endedAt) : (w.clockOut ? end : nowMs);
    if (!b.endedAt && !w.clockOut) onBreak = true;
    brk += Math.max(0, (Math.min(be, end) - bs) / 60000);
  }
  const net = Math.max(0, gross - brk);
  return { gross, brk, net, overtime: Math.max(0, net - standardDayMin), state: w.clockOut ? ("done" as const) : onBreak ? ("break" as const) : ("working" as const) };
}

/** پایبندی روز: انجام‌شده‌ی تسک‌های زمان‌دار / کل زمان‌دار (اگه هیچ‌کدوم زمان‌دار نبود، همه‌ی تسک‌ها). null = تسکی نیست */
export function dayAdherence(tasks: TsDayPayload["tasks"]): { done: number; total: number; pct: number | null } {
  const real = tasks.filter((t) => !t.isTemplate);
  const timed = real.filter((t) => t.startMin != null);
  const base = timed.length ? timed : real;
  const done = base.filter((t) => t.status === "DONE").length;
  return { done, total: base.length, pct: base.length ? Math.round((done / base.length) * 100) : null };
}
/** عادت‌های برنامه‌دار همون روز */
export function habitsScheduled(habits: TsHabit[], day: string): TsHabit[] {
  const w = weekdayIdx(day);
  return habits.filter((h) => !h.archived && (h.days.length === 0 || h.days.includes(w)));
}

/** دقیقه‌ی کار روز برنامه‌دار بودن (روزهای کاری تنظیمات) در یک فهرست روز */
export function plannedWorkMin(days: string[], workDays: number[], standardDayMin: number): number {
  return days.filter((d) => workDays.includes(weekdayIdx(d))).length * standardDayMin;
}

/** چند ساعت پشت‌سرهم ("HH:MM") در یک روز → ISOهایی که هر کدوم بعد از قبلیه (اگه ساعت کمتر شد یعنی روز بعد). خالی/نامعتبر = null */
export function sequenceIso(day: string, clocks: string[]): (string | null)[] {
  let plus = 0, prev = -1;
  return clocks.map((c) => {
    const m = parseClock(c);
    if (m == null) return null;
    if (prev >= 0 && m < prev) plus++;
    prev = m;
    return isoFromDayClock(day, c, plus);
  });
}
