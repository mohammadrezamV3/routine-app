// قالب‌بندی زمان تایم‌شیت (کلاینت و سرور). ارقام همیشه لاتین.
import { tr } from "@/lib/i18n";

/** "5h 12m" (هر دو زبان) */
export function fmtHM(min: number): string {
  const t = Math.max(0, Math.round(min || 0));
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** شکل بلند: "5 ساعت 12 دقیقه" / "5 hr 12 min" */
export function fmtMinutesLong(min: number): string {
  const t = Math.max(0, Math.round(min || 0));
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (h === 0) return tr(`${m} دقیقه`, `${m} min`);
  if (m === 0) return tr(`${h} ساعت`, `${h} hr`);
  return tr(`${h} ساعت و ${m} دقیقه`, `${h} hr ${m} min`);
}

/** هم‌نام قرارداد: شکل کوتاه */
export const fmtMinutes = fmtHM;

/** "01:24:07" */
export function fmtClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

/** ساعت اعشاری با دو رقم (1.25) */
export function hoursDecimal(min: number): number {
  return Math.round(((min || 0) / 60) * 100) / 100;
}
