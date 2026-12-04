"use client";

// اجزای زنده‌ی صفحه‌ی امروز: هرکدوم فقط خودش رو رندر می‌کنه (ساعت هر ثانیه، بقیه هر 15 ثانیه)
// تا خود صفحه هیچ‌وقت با تیک ساعت دوباره رندر نشه. تب مخفی = تایمر خاموش (useTickDate).
import { useEffect, useRef, useState } from "react";
import { TsRing } from "@/components/TsRings";
import { RING_GREEN } from "@/components/GradientRing";
import { useTickDate } from "@/lib/useTick";
import { tr } from "@/lib/i18n";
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
    <div key={run?.id ?? "idle"} dir="ltr" className={`th-clock ts-num m-swap${run ? "" : " is-idle"}`} role="timer" aria-label={tr("زمان سپری‌شده", "Elapsed time")}>
      <span className="th-hm">{hh}:{mm}</span><span className="th-ss">:{ss}</span>
    </div>
  );
}

/** حلقه‌ی تکی هیرو: زمان امروز نسبت به هدف روزانه (وسطش درصد). هر 15 ثانیه (فقط با تایمر روشن) */
export function LiveRing({ today, size, past = false }: { today: TsToday; size: number; past?: boolean }) {
  const now = useLiveNow(15000, !!today.running);
  const goal = today.goalMinutes;
  const todayMin = Math.floor(totalSecToday(today, now) / 60);
  const raw = goal ? todayMin / goal : 0;
  const met = !!goal && raw >= 1;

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

  const pct = Math.min(999, Math.round(raw * 100));
  // بدون هدف: به‌جای درصد، زمان امروز
  const center = goal ? <span className="tsr-pct">{pct}<u>%</u></span> : <span className="tsr-pct is-time">{fmtHM(todayMin)}</span>;
  const label = goal ? (past ? tr(`${pct}% از هدف این روز`, `${pct}% of the day's goal`) : tr(`${pct}% از هدف امروز`, `${pct}% of today's goal`)) : (past ? tr(`این روز ${fmtHM(todayMin)}`, `This day ${fmtHM(todayMin)}`) : tr(`امروز ${fmtHM(todayMin)}`, `Today ${fmtHM(todayMin)}`));
  return <TsRing value={raw} size={size} center={center} pop={pop} ariaLabel={label} />;
}

/**
 * راهنمای کنار حلقه‌ی هیرو، دقیقا هم‌سبک راهنمای حلقه‌های داشبورد (نقطه‌ی گرادیانی، برچسب، عدد):
 * امروز چقدر گذشت، این هفته، و هدف روزانه. هر 15 ثانیه (فقط با تایمر روشن) زنده می‌شه.
 */
export function LiveLegend({ today, onGoal, past = false }: { today: TsToday; onGoal?: () => void; past?: boolean }) {
  const now = useLiveNow(15000, !!today.running);
  const todayMin = Math.floor(totalSecToday(today, now) / 60);
  // تایمر روشن: هفته هم به اندازه‌ی دقیقه‌های گذشته از لحظه‌ی پاسخ سرور جلو می‌ره
  const extra = Math.max(0, todayMin - today.totalMinutes);
  const week = today.weekMinutes != null ? today.weekMinutes + extra : null;
  const dot = { background: `linear-gradient(135deg, ${RING_GREEN[0]}, ${RING_GREEN[1]})`, boxShadow: `0 0 10px color-mix(in srgb, ${RING_GREEN[1]} 55%, transparent)` };
  const goalVal = today.goalMinutes ? fmtHM(today.goalMinutes) : tr("نذاشتی", "Not set");
  return (
    <ul className="th-legend" aria-label={tr("زمان ثبت‌شده", "Time logged")}>
      <li>
        <span className="th-legend-dot" style={dot} aria-hidden />
        <span className="th-legend-label">{past ? tr("این روز", "This day") : tr("امروز", "Today")}</span>
        <b><bdi dir="ltr">{fmtHM(todayMin)}</bdi></b>
      </li>
      {week != null && (
        <li>
          <span className="th-legend-dot is-soft" style={dot} aria-hidden />
          <span className="th-legend-label">{past ? tr("هفته‌ی این روز", "Week of this day") : tr("این هفته", "This week")}</span>
          <b><bdi dir="ltr">{fmtHM(week)}</bdi></b>
        </li>
      )}
      <li>
        {onGoal ? (
          <button type="button" className="th-legend-goal" onClick={onGoal} aria-label={tr("تنظیم هدف روزانه", "Set daily goal")}>
            <span className="th-legend-dot is-ring" aria-hidden />
            <span className="th-legend-label">{tr("هدف روزانه", "Daily goal")}</span>
            <b><bdi dir="ltr">{goalVal}</bdi></b>
          </button>
        ) : (
          <>
            <span className="th-legend-dot is-ring" aria-hidden />
            <span className="th-legend-label">{tr("هدف روزانه", "Daily goal")}</span>
            <b><bdi dir="ltr">{goalVal}</bdi></b>
          </>
        )}
      </li>
    </ul>
  );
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
