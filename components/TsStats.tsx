"use client";

// ردیف چیپ‌های آمار زیر هیرو: زمان این روز، هفته و تعداد ثبت‌ها. فقط این کامپوننت با تایمر روشن هر 15 ثانیه رندر می‌شه.
import { CalendarRange, Clock, ListChecks } from "lucide-react";
import { useLiveNow, totalSecToday } from "@/components/TsLive";
import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsToday } from "@/lib/timesheet/types";

export function TsStats({ today, past }: { today: TsToday; past: boolean }) {
  const now = useLiveNow(15000, !!today.running && !past);
  const min = Math.floor(totalSecToday(today, now) / 60);
  const extra = Math.max(0, min - today.totalMinutes);
  const week = today.weekMinutes != null ? today.weekMinutes + extra : null;
  const count = today.entries.filter((e) => e.endedAt).length + (today.running && today.running.day === today.day ? 1 : 0);
  const items = [
    { icon: <Clock />, label: past ? tr("این روز", "This day") : tr("امروز", "Today"), value: fmtHM(min), num: true },
    { icon: <CalendarRange />, label: past ? tr("هفته‌ی این روز", "Week of this day") : tr("این هفته", "This week"), value: week == null ? "-" : fmtHM(week), num: true },
    { icon: <ListChecks />, label: tr("تعداد ثبت", "Entries"), value: faNum(count), num: true },
  ];
  return (
    <ul className="th-stats m-stagger" aria-label={tr("آمار", "Stats")}>
      {items.map((it, i) => (
        <li key={i} className="ts-card th-stat">
          <span className="th-stat-ico" aria-hidden>{it.icon}</span>
          <span className="th-stat-body">
            <small>{it.label}</small>
            <b className="ts-num"><bdi dir="ltr">{it.value}</bdi></b>
          </span>
        </li>
      ))}
    </ul>
  );
}
