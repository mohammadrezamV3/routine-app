// برچسب‌های مشترک رابط زمان: نوع سابقه و عنوان روز
import { formatJalali, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { dayToDate, jalaliOf } from "./timeUtil";
import type { TsEntryKind } from "./types";

export const kindLabel = (k: TsEntryKind) => (k === "WORK" ? tr("کار", "Work") : k === "FOCUS" ? tr("تمرکز", "Focus") : tr("استراحت", "Break"));

export function dayLabel(day: string) {
  return `${weekdayName(dayToDate(day).getDay())} ${formatJalali(jalaliOf(day))}`;
}
