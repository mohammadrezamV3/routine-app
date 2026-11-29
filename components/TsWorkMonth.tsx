"use client";

import { Fragment, useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { weekdayShort, jMonthName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { clockOf, dayToDate, fmtHM, jalaliOf, jalaliMonthRange, todayIso, weekdayIdx, plannedWorkMin } from "@/lib/timesheet/timeUtil";
import type { TsSettings, TsWorkDay } from "@/lib/timesheet/types";

// جدول ماه جلالی: هر روز ورود، خروج، استراحت، خالص و اضافه‌کار؛ جمع هفته بعد از هر جمعه؛ برنامه در برابر واقعی
export function TsWorkMonth({ jy, jm, onShift, days, settings, onOpenDay }: {
  jy: number; jm: number; onShift: (d: number) => void; days: TsWorkDay[]; settings: TsSettings; onOpenDay: (day: string) => void;
}) {
  const range = useMemo(() => jalaliMonthRange(jy, jm), [jy, jm]);
  const map = useMemo(() => new Map(days.map((d) => [d.day, d])), [days]);
  const today = todayIso();
  const net = days.reduce((s, d) => s + d.netMin, 0);
  const ot = days.reduce((s, d) => s + d.overtimeMin, 0);
  const upto = range.days.filter((d) => d <= today);
  const planned = plannedWorkMin(upto, settings.workDays, settings.standardDayMin);
  const pct = planned > 0 ? Math.min(150, Math.round((net / planned) * 100)) : 0;

  const weekSums: Record<string, number> = {};
  let acc = 0;
  for (const d of range.days) {
    acc += map.get(d)?.netMin ?? 0;
    if (weekdayIdx(d) === 6 || d === range.to) { weekSums[d] = acc; acc = 0; }
  }

  return (
    <section className="tst-card tst-month">
      <div className="tst-nav tst-month-nav">
        <button type="button" className="btn btn-ghost btn-icon" onClick={() => onShift(-1)} aria-label={tr("ماه قبل", "Previous month")}><ChevronRight size={18} className="dir-flip" /></button>
        <b className="tst-month-title">{jMonthName(jm - 1)} <span dir="ltr">{jy}</span></b>
        <button type="button" className="btn btn-ghost btn-icon" onClick={() => onShift(1)} aria-label={tr("ماه بعد", "Next month")}><ChevronLeft size={18} className="dir-flip" /></button>
      </div>
      <div className="tst-kpis tst-kpis-4">
        <div><b dir="ltr">{fmtHM(net)}</b><span>{tr("جمع خالص ماه", "Month net")}</span></div>
        <div><b dir="ltr">{fmtHM(ot)}</b><span>{tr("اضافه‌کار", "Overtime")}</span></div>
        <div><b dir="ltr">{fmtHM(planned)}</b><span>{tr("برنامه تا امروز", "Planned to date")}</span></div>
        <div><b dir="ltr">{pct}%</b><span>{tr("واقعی به برنامه", "Actual vs plan")}</span></div>
      </div>
      <div className="tst-planbar" aria-hidden><i style={{ inlineSize: `${Math.min(100, pct)}%` }} /></div>
      <div className="tst-table" role="table" aria-label={tr("ساعت کاری ماه", "Month timesheet")}>
        <div className="tst-tr tst-th" role="row">
          <span role="columnheader">{tr("روز", "Day")}</span><span role="columnheader">{tr("ورود", "In")}</span><span role="columnheader">{tr("خروج", "Out")}</span>
          <span role="columnheader">{tr("استراحت", "Break")}</span><span role="columnheader">{tr("خالص", "Net")}</span><span role="columnheader">{tr("اضافه", "Over")}</span>
        </div>
        {range.days.map((d) => {
          const w = map.get(d);
          const future = d > today;
          const off = !settings.workDays.includes(weekdayIdx(d));
          return (
            <Fragment key={d}>
              <button type="button" role="row" disabled={future} className={`tst-tr${d === today ? " is-today" : ""}${off ? " is-off" : ""}${future ? " is-future" : ""}${w ? " has" : ""}`} onClick={() => onOpenDay(d)}>
                <span role="cell" className="tst-td-day"><b dir="ltr">{jalaliOf(d)[2]}</b>{weekdayShort(dayToDate(d).getDay())}{w?.manual && <i className="tst-manual" title={tr("دستی", "Manual")} />}</span>
                <span role="cell" dir="ltr">{w?.clockIn ? clockOf(w.clockIn) : "-"}</span>
                <span role="cell" dir="ltr">{w?.clockOut ? clockOf(w.clockOut) : "-"}</span>
                <span role="cell" dir="ltr">{w ? fmtHM(w.breakMin) : "-"}</span>
                <span role="cell" dir="ltr"><b>{w ? fmtHM(w.netMin) : "-"}</b></span>
                <span role="cell" dir="ltr" className={w && w.overtimeMin > 0 ? "tst-ot-cell" : ""}>{w && w.overtimeMin > 0 ? `+${fmtHM(w.overtimeMin)}` : "-"}</span>
              </button>
              {weekSums[d] != null && <div className="tst-tr tst-weeksum" role="row"><span role="cell">{tr("جمع هفته", "Week total")}</span><span role="cell" dir="ltr">{fmtHM(weekSums[d])}</span></div>}
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}
