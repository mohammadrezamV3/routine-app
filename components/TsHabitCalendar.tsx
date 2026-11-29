"use client";

import { useEffect, useMemo, useRef } from "react";
import { isEn, tr } from "@/lib/i18n";
import { jMonthName } from "@/lib/jalali";
import { heatColumns, monthBuckets, weekBuckets } from "@/lib/timesheet/habitCalc";
import { jalaliLabel } from "@/lib/timesheet/planUtil";

// شبکه‌ی گرمایی 365 روزه‌ی عادت (ستون = هفته از شنبه) + نمودار میله‌ای هفتگی و ماهانه.
// زدن روی یک روز، انجام آن روز را برعکس می‌کند.
export function TsHabitCalendar({ doneDays, today, schedule, onToggle }: { doneDays: Set<string>; today: string; schedule: number[]; onToggle: (day: string, done: boolean) => void }) {
  const en = isEn();
  const cols = useMemo(() => heatColumns(doneDays, today, 53, schedule), [doneDays, today, schedule]);
  const weeks = useMemo(() => weekBuckets(doneDays, today, 12), [doneDays, today]);
  const months = useMemo(() => monthBuckets(doneDays, today, 12), [doneDays, today]);
  const maxW = Math.max(1, ...weeks.map((w) => w.done)), maxM = Math.max(1, ...months.map((m) => m.done));
  const sc = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = sc.current; if (el) el.scrollLeft = en ? el.scrollWidth : -el.scrollWidth; }, [en]);
  return (
    <div className="ts-hcal">
      <div className="ts-hcal-scroll" ref={sc}>
        <div className="ts-hcal-grid" role="grid" aria-label={tr("تقویم عادت", "Habit calendar")}>
          {cols.map((col, ci) => (
            <div key={ci} className="ts-hcal-col" role="row">
              {col.map((c) => (
                <button key={c.day} type="button" role="gridcell" disabled={c.future} className={`ts-hcell${c.done ? " is-done" : ""}${!c.scheduled ? " is-off" : ""}${c.day === today ? " is-today" : ""}`}
                  onClick={() => onToggle(c.day, !c.done)} aria-label={`${jalaliLabel(c.day, en)}: ${c.done ? tr("انجام شده", "done") : tr("انجام نشده", "not done")}`} title={jalaliLabel(c.day, en)} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="ts-hbars">
        <div>
          <div className="ts-label">{tr("هفته‌های اخیر", "Recent weeks")}</div>
          <div className="ts-hbar-row" aria-hidden="true">
            {weeks.map((w) => <span key={w.start} className="ts-hbar" style={{ ["--h" as string]: `${Math.max(4, (w.done / maxW) * 100)}%` }}><b className="ts-num">{w.done || ""}</b></span>)}
          </div>
        </div>
        <div>
          <div className="ts-label">{tr("ماه‌های اخیر", "Recent months")}</div>
          <div className="ts-hbar-row" aria-hidden="true">
            {months.map((m) => <span key={`${m.jy}-${m.jm}`} className="ts-hbar" style={{ ["--h" as string]: `${Math.max(4, (m.done / maxM) * 100)}%` }}><b className="ts-num">{m.done || ""}</b><em>{jMonthName(m.jm - 1).slice(0, 3)}</em></span>)}
          </div>
        </div>
      </div>
    </div>
  );
}
