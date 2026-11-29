// محاسبه‌ی ساعت کاری (خالص): ناخالص، استراحت، خالص، اضافه‌کاری و زمان هر پروژه.
// همه‌چیز با لحظه‌ها (Date) حساب می‌شه، پس عبور از نیمه‌شب مشکلی نداره؛ روز هر ورودی = روز clockIn.
// خروج فراموش‌شده: ورود بدون خروج هیچ‌وقت بیشتر از MAX_OPEN_MIN دقیقه حساب نمی‌شه.
import type { TsWorkBreak, TsWorkDay } from "./types";

export const MAX_OPEN_MIN = 24 * 60;
const MIN_MS = 60_000;

export type WorkInput = {
  clockIn: Date | null;
  clockOut: Date | null;
  breaks: { startedAt: Date; endedAt: Date | null }[];
};
export type WorkTotals = { grossMin: number; breakMin: number; netMin: number; overtimeMin: number };

type Span = [number, number];

/** ادغام بازه‌های هم‌پوشان تا استراحت دوبار شمرده نشه */
export function mergeSpans(spans: Span[]): Span[] {
  const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Span[] = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

export function computeWork(w: WorkInput, standardDayMin: number, now: Date): WorkTotals {
  if (!w.clockIn) return { grossMin: 0, breakMin: 0, netMin: 0, overtimeMin: 0 };
  const start = w.clockIn.getTime();
  const rawEnd = (w.clockOut ?? now).getTime();
  const end = Math.min(rawEnd, start + MAX_OPEN_MIN * MIN_MS);
  if (end <= start) return { grossMin: 0, breakMin: 0, netMin: 0, overtimeMin: 0 };
  const spans: Span[] = w.breaks.map((b) => {
    const bs = Math.max(start, b.startedAt.getTime());
    const be = Math.min(end, (b.endedAt ?? new Date(end)).getTime());
    return [bs, be];
  });
  const breakMs = mergeSpans(spans).reduce((n, [a, b]) => n + (b - a), 0);
  const gross = Math.round((end - start) / MIN_MS);
  const brk = Math.min(gross, Math.round(breakMs / MIN_MS));
  const net = Math.max(0, gross - brk);
  return { grossMin: gross, breakMin: brk, netMin: net, overtimeMin: Math.max(0, net - Math.max(0, standardDayMin)) };
}

/** دقیقه‌ی یک سابقه‌ی زمان؛ در حال اجرا تا now (با همان سقف) */
export function entryMinutes(e: { startedAt: Date; endedAt: Date | null }, now: Date): number {
  const s = e.startedAt.getTime();
  const end = Math.min((e.endedAt ?? now).getTime(), s + MAX_OPEN_MIN * MIN_MS);
  return end > s ? Math.round((end - s) / MIN_MS) : 0;
}

/** دقیقه‌ی هر پروژه از سوابق کار (فقط kind=WORK با پروژه) */
export function projectMinutes(
  entries: { kind: string; projectId: string | null; startedAt: Date; endedAt: Date | null }[],
  now: Date,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) {
    if (e.kind !== "WORK" || !e.projectId) continue;
    const m = entryMinutes(e, now);
    if (m > 0) out[e.projectId] = (out[e.projectId] ?? 0) + m;
  }
  return out;
}

export type RawWorkDay = {
  id: string; day: string; clockIn: Date | null; clockOut: Date | null; note: string | null; manual: boolean;
  breaks: { id: string; startedAt: Date; endedAt: Date | null }[];
};

export function toTsWorkDay(w: RawWorkDay, standardDayMin: number, projectMin: Record<string, number>, now: Date): TsWorkDay {
  const t = computeWork(w, standardDayMin, now);
  const breaks: TsWorkBreak[] = [...w.breaks]
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
    .map((b) => ({ id: b.id, startedAt: b.startedAt.toISOString(), endedAt: b.endedAt ? b.endedAt.toISOString() : null }));
  return {
    id: w.id, day: w.day,
    clockIn: w.clockIn ? w.clockIn.toISOString() : null,
    clockOut: w.clockOut ? w.clockOut.toISOString() : null,
    note: w.note, manual: w.manual, breaks, ...t, projectMin,
  };
}

/** اعتبارسنجی ویرایش دستی یک روز کاری؛ null = درسته، وگرنه ماجرا */
export type ManualWorkProblem = "out_before_in" | "too_long" | "break_outside" | "break_order" | "break_without_in" | null;
export function validateManualWork(w: WorkInput): ManualWorkProblem {
  if (!w.clockIn) return w.breaks.length ? "break_without_in" : null;
  if (w.clockOut && w.clockOut.getTime() <= w.clockIn.getTime()) return "out_before_in";
  if (w.clockOut && w.clockOut.getTime() - w.clockIn.getTime() > MAX_OPEN_MIN * MIN_MS) return "too_long";
  const end = (w.clockOut ?? new Date(w.clockIn.getTime() + MAX_OPEN_MIN * MIN_MS)).getTime();
  for (const b of w.breaks) {
    const bs = b.startedAt.getTime();
    const be = b.endedAt ? b.endedAt.getTime() : null;
    if (be !== null && be < bs) return "break_order";
    if (bs < w.clockIn.getTime() || bs > end || (be !== null && be > end)) return "break_outside";
  }
  return null;
}
