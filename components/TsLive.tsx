"use client";

// اجزای زنده‌ی صفحه‌ی امروز: هرکدوم فقط خودش رو رندر می‌کنه (ساعت هر ثانیه، بقیه هر 15 ثانیه)
// تا خود صفحه هیچ‌وقت با تیک ساعت دوباره رندر نشه. تب مخفی = تایمر خاموش (useTickDate).
import { useEffect, useRef, useState } from "react";
import { TsRings, type TsRingSpec } from "@/components/TsRings";
import { useTickDate } from "@/lib/useTick";
import { tr } from "@/lib/i18n";
import { weekDaysElapsed, weekRange } from "@/lib/timesheet/days";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsEntry, TsToday } from "@/lib/timesheet/types";


/** زمان حال؛ تا اولین تیک (و وقتی غیرفعاله) Date.now() همون لحظه‌ی رندر */
export function useLiveNow(stepMs: number, active = true): number {
  const d = useTickDate(stepMs, active);
  return d ? d.getTime() : Date.now();
}

const secOf = (run: TsEntry | null, now: number) => (run ? Math.max(0, Math.floor((now - Date.parse(run.startedAt)) / 1000)) : 0);

/** جمع امروز به ثانیه: جمع سرور منهای دقیقه‌ی تایمر در لحظه‌ی پاسخ + ثانیه‌ی فعلی تایمر */
export function totalSecToday(today: TsToday, now: number): number {
  const run = today.running;
  const runToday = !!run && run.day === today.day;
  return Math.max(0, today.totalMinutes * 60 - (runToday && run ? run.minutes * 60 : 0)) + (runToday ? secOf(run, now) : 0);
}

/** ساعت بزرگ: H:MM و ثانیه‌ی کوچک و کم‌رنگ */
export function LiveClock({ run }: { run: TsEntry | null }) {
  const now = useLiveNow(1000, !!run);
  const sec = secOf(run, now);
  const hh = Math.floor(sec / 3600);
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return (
    <div key={run?.id ?? "idle"} className={`th-clock ts-num m-swap${run ? "" : " is-idle"}`} role="timer" aria-label={tr("زمان سپری‌شده", "Elapsed time")}>
      <span className="th-hm">{hh}:{mm}</span><span className="th-ss">:{ss}</span>
    </div>
  );
}

/** برنامه‌ی ساعت‌دار امروز روتین: مدت برنامه‌ریزی‌شده (دقیقه) */
export type TsPlanItem = { id: string; planned: number };

/** مقیاس نرم هفته وقتی هدف روزانه نیست */
export const SOFT_WEEK_MIN = 40 * 60;

/** ثانیه‌ی هفته: جمع سرور (با تایمر روشن تا لحظه‌ی پاسخ) با جایگزینی ثانیه‌ی زنده‌ی تایمر */
export function weekSecToday(today: TsToday, now: number): number {
  const run = today.running;
  const inWeek = !!run && run.day >= weekRange(today.day).from;
  return Math.max(0, (today.weekMinutes ?? today.totalMinutes) * 60 - (inWeek && run ? run.minutes * 60 : 0)) + (inWeek ? secOf(run, now) : 0);
}

/** ثانیه‌ی صرف‌شده روی برنامه‌های ساعت‌دار (هر برنامه حداکثر تا مدت خودش، تا یکی بقیه رو نپوشونه) */
export function planSecToday(today: TsToday, plan: TsPlanItem[], now: number): number {
  const run = today.running;
  return plan.reduce((sum, p) => {
    const isRun = !!run && run.day === today.day && run.routineKey === p.id;
    const spent = Math.max(0, (today.byRoutine[p.id] ?? 0) * 60 - (isRun && run ? run.minutes * 60 : 0)) + (isRun ? secOf(run, now) : 0);
    return sum + Math.min(spent, p.planned * 60);
  }, 0);
}

/** سه حلقه‌ی هم‌مرکز هیرو: امروز، برنامه‌ها، هفته + فهرست رنگی. هر 15 ثانیه (فقط با تایمر روشن) */
export function LiveRings({ today, plan, size, onGoal }: { today: TsToday; plan: TsPlanItem[]; size: number; onGoal: () => void }) {
  const run = today.running;
  const now = useLiveNow(15000, !!run);
  const goal = today.goalMinutes;
  const todaySec = totalSecToday(today, now);
  const rawToday = goal ? todaySec / (goal * 60) : 0;
  const met = !!goal && rawToday >= 1;

  const planTotal = plan.reduce((s, p) => s + p.planned, 0);
  const planSec = planSecToday(today, plan, now);
  const weekSec = weekSecToday(today, now);
  const weekTarget = goal ? goal * weekDaysElapsed(today.day) : SOFT_WEEK_MIN;

  // یک بار جهیدن وقتی همین الان به هدف رسید (نه وقتی صفحه با هدف کامل باز می‌شه)
  const prevMet = useRef(met);
  const [pop, setPop] = useState(false);
  useEffect(() => {
    if (met && !prevMet.current) {
      setPop(true);
      const t = window.setTimeout(() => setPop(false), 900);
      prevMet.current = met;
      return () => window.clearTimeout(t);
    }
    prevMet.current = met;
  }, [met]);

  const min = (sec: number) => Math.floor(sec / 60);
  const rings: TsRingSpec[] = [
    {
      key: "today", label: tr("امروز", "Today"), value: rawToday,
      display: goal ? <>{fmtHM(min(todaySec))} <u>/ {fmtHM(goal)}</u></> : fmtHM(min(todaySec)),
    },
    {
      key: "plan", label: tr("برنامه‌ها", "Programs"), value: planTotal ? planSec / (planTotal * 60) : 0,
      display: planTotal ? <>{fmtHM(min(planSec))} <u>/ {fmtHM(planTotal)}</u></> : <u>-</u>,
      title: planTotal ? undefined : tr("امروز برنامه‌ی ساعت‌دار نداری", "No timed programs today"),
    },
    {
      key: "week", label: tr("هفته", "Week"), value: weekSec / (weekTarget * 60),
      display: <>{fmtHM(min(weekSec))} <u>/ {fmtHM(weekTarget)}</u></>,
      title: goal ? tr("هدف روزانه ضرب‌در روزهای گذشته‌ی هفته", "Daily goal times days elapsed this week") : tr("بدون هدف، نسبت به 40 ساعت در هفته", "No goal, measured against 40 hours a week"),
    },
  ];

  const pct = Math.min(999, Math.round(rawToday * 100));
  const center = goal ? (
    <button type="button" className="btn btn-ghost tsr-centerbtn" disabled={!today.canWrite} onClick={onGoal} aria-label={tr(`${pct}% از هدف امروز. ویرایش هدف`, `${pct}% of today's goal. Edit goal`)}>
      <span className="tsr-pct">{pct}%</span>
      <span className={`tsr-cap${met ? " is-met" : ""}`}>{met ? tr("هدف کامل شد", "Goal reached") : tr("از هدف امروز", "of today's goal")}</span>
    </button>
  ) : today.canWrite ? (
    <button type="button" className="btn btn-ghost btn-sm tsr-set" onClick={onGoal}>{tr("هدف بذار", "Set goal")}</button>
  ) : null;

  return <TsRings rings={rings} size={size} center={center} pop={pop} ariaLabel={tr("حلقه‌های امروز، برنامه‌ها و هفته", "Today, programs and week rings")} />;
}

/** مدت زنده‌ی یک ثبت در حال اجرا (دقیقه‌ای) */
export function LiveDur({ startedAt }: { startedAt: string }) {
  const now = useLiveNow(15000);
  return <>{fmtHM(Math.floor(Math.max(0, now - Date.parse(startedAt)) / 60000))}</>;
}

/** «صرف‌شده / برنامه‌ریزی‌شده» ردیف برنامه‌ی روتین؛ برای ردیف در حال اجرا زنده */
export function LiveSpent({ spent, planned, run }: { spent: number; planned: number | null; run: TsEntry | null }) {
  const now = useLiveNow(15000, !!run);
  const live = run ? Math.max(0, spent - run.minutes + Math.floor(Math.max(0, now - Date.parse(run.startedAt)) / 60000)) : spent;
  const pct = planned ? Math.min(1, live / planned) : live > 0 ? 1 : 0;
  return (
    <>
      <span className="th-pspent ts-num">{planned ? `${fmtHM(live)} / ${fmtHM(planned)}` : fmtHM(live)}</span>
      <span className="th-pbar2" aria-hidden><i style={{ ["--p" as string]: pct }} /></span>
    </>
  );
}

/** جمع امروز در سرتیتر «ثبت‌های امروز» (زنده با تایمر روشن) */
export function LiveTotal({ today }: { today: TsToday }) {
  const now = useLiveNow(15000, !!today.running);
  return <b className="ts-num ts-gradtext ts-box-total">{fmtHM(Math.floor(totalSecToday(today, now) / 60))}</b>;
}
