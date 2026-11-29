// محاسبه‌های خالص عادت‌ها برای نمای جزئیات: شبکه‌ی گرمایی 365 روزه، ستون‌های هفتگی و ماهانه
import { addDays, jalaliParts, weekdayIdx } from "./planUtil";

export type HeatCell = { day: string; done: boolean; scheduled: boolean; future: boolean };

/** ستون‌های هفته (شنبه تا جمعه)، هر ستون 7 سلول؛ آخرین ستون هفته‌ی جاری */
export function heatColumns(doneDays: Set<string>, today: string, weeks: number, schedule: number[]): HeatCell[][] {
  const startOfThisWeek = addDays(today, -weekdayIdx(today));
  const first = addDays(startOfThisWeek, -7 * (weeks - 1));
  const cols: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(first, w * 7 + d);
      col.push({ day, done: doneDays.has(day), scheduled: schedule.length === 0 || schedule.includes(d), future: day > today });
    }
    cols.push(col);
  }
  return cols;
}

/** انجام‌های هر هفته برای n هفته‌ی اخیر (قدیمی به جدید) */
export function weekBuckets(doneDays: Set<string>, today: string, n: number): { start: string; done: number }[] {
  const startOfThisWeek = addDays(today, -weekdayIdx(today));
  const out: { start: string; done: number }[] = [];
  for (let w = n - 1; w >= 0; w--) {
    const start = addDays(startOfThisWeek, -7 * w);
    let done = 0;
    for (let d = 0; d < 7; d++) if (doneDays.has(addDays(start, d))) done++;
    out.push({ start, done });
  }
  return out;
}

/** انجام‌های هر ماه جلالی برای n ماه اخیر (قدیمی به جدید) */
export function monthBuckets(doneDays: Set<string>, today: string, n: number): { jy: number; jm: number; done: number }[] {
  const t = jalaliParts(today);
  const keys: { jy: number; jm: number }[] = [];
  let y = t.jy, m = t.jm;
  for (let i = 0; i < n; i++) { keys.unshift({ jy: y, jm: m }); m--; if (m < 1) { m = 12; y--; } }
  const counts = new Map<string, number>();
  for (const day of doneDays) { const p = jalaliParts(day); const k = `${p.jy}-${p.jm}`; counts.set(k, (counts.get(k) ?? 0) + 1); }
  return keys.map((k) => ({ ...k, done: counts.get(`${k.jy}-${k.jm}`) ?? 0 }));
}

/** روزهای هفته‌ی جاری (شنبه تا جمعه) برای نقطه‌های هفته */
export function weekDays(today: string): string[] {
  const s = addDays(today, -weekdayIdx(today));
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}

export function isScheduled(days: number[], day: string): boolean {
  return days.length === 0 || days.includes(weekdayIdx(day));
}
