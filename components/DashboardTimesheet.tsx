"use client";

// کارت «تایم‌شیت» داشبورد بخش روتین: زمان امروز و هفته + تایمر در حال اجرا. داده از همان GET /api/dashboard (data.timesheet).
import { Timer } from "lucide-react";
import { SmartLink as Link } from "@/components/SmartLink";
import type { DashTimesheet } from "@/lib/dashboardTypes";
import { GradientRing } from "@/components/GradientRing";
import { tr } from "@/lib/i18n";
import { fmtClock, fmtHM } from "@/lib/timesheet/format";
import { BentoCard, CardHead, Skel } from "./DashboardKit";
import { elapsedSec, useNow } from "./tsClock";

function RunningChip({ running }: { running: NonNullable<DashTimesheet["running"]> }) {
  const now = useNow(true);
  return (
    <Link href="/timesheet" prefetch={false} className="db-ts-run m-pop" aria-label={tr("تایمر در حال اجراست", "Timer running")}>
      <i className="db-ts-dot" aria-hidden />
      <span className="db-ts-run-t">{running.title}{running.groupName ? ` · ${running.groupName}` : ""}</span>
      <b className="db-num" dir="ltr">{fmtClock(elapsedSec(running.startedAt, now))}</b>
    </Link>
  );
}

function GoalRow({ todayMin, goalMin }: { todayMin: number; goalMin: number }) {
  const pct = Math.min(1, todayMin / goalMin);
  const met = todayMin >= goalMin;
  return (
    <div className={`db-ts-goal m-rise-soft${met ? " is-met" : ""}`}>
      <GradientRing value={pct} size={34} stroke={5} grad={["var(--accent)", "var(--secondary, var(--accent))"]} />
      <div className="db-ts-goal-t">
        <b>{met ? tr("به هدف امروز رسیدی", "Goal reached") : tr("هدف روزانه", "Daily goal")}</b>
        <span className="db-num">{fmtHM(todayMin)} / {fmtHM(goalMin)}</span>
      </div>
    </div>
  );
}

export function DashboardTimesheet({ ts, loading }: { ts: DashTimesheet | null; loading: boolean }) {
  return (
    <BentoCard area="ts" className="db-ts" label={tr("تایم‌شیت", "Timesheet")}>
      <CardHead icon="checklist" title={tr("تایم‌شیت", "Timesheet")} href="/timesheet" hrefLabel={tr("باز کردن", "Open")} />
      {loading || !ts ? (
        <Skel w="100%" h={84} r={12} />
      ) : (
        <div className="db-ts-body">
          {ts.running && <RunningChip running={ts.running} />}
          {!ts.running && ts.todayMin === 0 ? (
            <div className="db-ts-empty">
              <span className="db-ts-empty-ico" aria-hidden="true"><Timer size={20} /></span>
              <p className="db-ts-empty-text">{tr("امروز هنوز زمانی ثبت نشده", "No time logged today")}</p>
              <Link href="/timesheet" prefetch={false} className="btn btn-tonal btn-sm db-ts-empty-btn">{tr("شروع", "Start")}</Link>
            </div>
          ) : (
          <div className="db-ts-stats db-ts-stats2">
            <div className="db-ts-stat">
              <b className="db-ts-val">{fmtHM(ts.todayMin)}</b>
              <span className="db-ts-cap">{tr("امروز", "Today")}</span>
            </div>
            <div className="db-ts-stat">
              <b className="db-ts-val">{fmtHM(ts.weekMin)}</b>
              <span className="db-ts-cap">{tr("این هفته", "This week")}</span>
            </div>
          </div>
          )}
          {!!ts.goalMin && (ts.running || ts.todayMin > 0) ? <GoalRow todayMin={ts.todayMin} goalMin={ts.goalMin} /> : null}
        </div>
      )}
    </BentoCard>
  );
}
