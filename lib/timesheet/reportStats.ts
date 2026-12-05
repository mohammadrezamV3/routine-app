// آمار خالص نمایشی گزارش تایم‌شیت (بدون وابستگی به UI)

export type DayMin = { day: string; minutes: number };

/** بلندترین زنجیره‌ی روزهای پشت‌هم‌ی که زمان ثبت شده */
export function bestStreak(days: DayMin[]): number {
  let best = 0;
  let cur = 0;
  for (const d of days) {
    if (d.minutes > 0) { cur += 1; if (cur > best) best = cur; } else cur = 0;
  }
  return best;
}

/** بهترین روز (اولین روز با بیشترین زمان)؛ null اگه چیزی ثبت نشده */
export function bestDay(days: DayMin[]): DayMin | null {
  let b: DayMin | null = null;
  for (const d of days) if (d.minutes > 0 && (!b || d.minutes > b.minutes)) b = d;
  return b;
}

/** درصد سهم هر ردیف از جمع همون دسته (جمع درصدها حداکثر 100 و هر مقدار صحیح) */
export function sharePct(minutes: number, total: number): number {
  if (!(total > 0) || !(minutes > 0)) return 0;
  return Math.min(100, Math.round((minutes / total) * 100));
}
