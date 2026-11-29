"use client";

// کارت «تایم‌شیت» داشبورد بخش روتین: سه عدد امروز + تایمر در حال اجرا + لینک. داده از همان GET /api/dashboard (data.timesheet).
import { useEffect, useState } from "react";
import { SmartLink as Link } from "@/components/SmartLink";
import type { DashTimesheet } from "@/lib/dashboardTypes";
import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { BentoCard, CardHead, CountUp, Skel } from "./DashboardKit";

const pad = (n: number) => String(n).padStart(2, "0");
function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
const kindLabel = (k: "WORK" | "FOCUS" | "BREAK") => (k === "FOCUS" ? tr("تمرکز", "Focus") : k === "BREAK" ? tr("استراحت", "Break") : tr("کار", "Work"));

function RunningChip({ running }: { running: NonNullable<DashTimesheet["running"]> }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <Link href="/timesheet/time" prefetch={false} className="db-ts-run" aria-label={tr("تایمر در حال اجراست", "Timer running")}>
      <i className="db-ts-dot" aria-hidden />
      <span>{kindLabel(running.kind)}</span>
      <b className="db-num" dir="ltr">{now === null ? "00:00:00" : clock(now - Date.parse(running.startedAt))}</b>
    </Link>
  );
}

const hours = (min: number) => Math.round((min / 60) * 10) / 10;

export function DashboardTimesheet({ ts, loading }: { ts: DashTimesheet | null; loading: boolean }) {
  return (
    <BentoCard area="ts" className="db-ts" label={tr("تایم‌شیت", "Timesheet")}>
      <CardHead icon="checklist" title={tr("تایم‌شیت", "Timesheet")} href="/timesheet" hrefLabel={tr("باز کردن", "Open")} />
      {loading || !ts ? (
        <Skel w="100%" h={84} r={12} />
      ) : (
        <>
          {ts.running && <RunningChip running={ts.running} />}
          <div className="db-ts-stats">
            <div className="db-ts-stat">
              <b className="db-ts-val"><CountUp value={ts.tasks.done} /><span className="db-ts-of">/{faNum(ts.tasks.total)}</span></b>
              <span className="db-ts-cap">{tr("کار انجام‌شده", "Tasks done")}</span>
            </div>
            <div className="db-ts-stat">
              <b className="db-ts-val"><CountUp value={hours(ts.focusMin)} decimals={1} suffix={tr(" س", " h")} /></b>
              <span className="db-ts-cap">{tr("تمرکز", "Focus")}</span>
            </div>
            <div className="db-ts-stat">
              <b className="db-ts-val"><CountUp value={hours(ts.netWorkMin)} decimals={1} suffix={tr(" س", " h")} /></b>
              <span className="db-ts-cap">{ts.clockedIn ? tr("کار (در حال ثبت)", "Work (clocked in)") : tr("کار خالص", "Net work")}</span>
            </div>
          </div>
        </>
      )}
    </BentoCard>
  );
}
