"use client";

// اجزای زنده‌ی صفحه‌ی امروز: هرکدوم فقط خودش رو رندر می‌کنه (ساعت هر ثانیه، بقیه هر 15 ثانیه)
// تا خود صفحه هیچ‌وقت با تیک ساعت دوباره رندر نشه. تب مخفی = تایمر خاموش (useTickDate).
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { TsRing } from "@/components/TsRings";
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
    <div key={run?.id ?? "idle"} className={`th-clock ts-num m-swap${run ? "" : " is-idle"}`} role="timer" aria-label={tr("زمان سپری‌شده", "Elapsed time")}>
      <span className="th-hm">{hh}:{mm}</span><span className="th-ss">:{ss}</span>
    </div>
  );
}

/** حلقه‌ی تکی هیرو: زمان امروز نسبت به هدف روزانه. هر 15 ثانیه (فقط با تایمر روشن) */
export function LiveRing({ today, size, onGoal }: { today: TsToday; size: number; onGoal: () => void }) {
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
  const center = goal ? (
    <button type="button" className="btn btn-ghost tsr-centerbtn" disabled={!today.canWrite} onClick={onGoal} aria-label={tr(`${pct}% از هدف امروز. ویرایش هدف`, `${pct}% of today's goal. Edit goal`)}>
      {met ? <Check size={Math.round(size * 0.3)} strokeWidth={3} className="tsr-check" aria-hidden /> : <span className="tsr-pct">{pct}%</span>}
    </button>
  ) : today.canWrite ? (
    <button type="button" className="btn btn-ghost btn-sm tsr-set" onClick={onGoal}>{tr("هدف بذار", "Set goal")}</button>
  ) : null;
  const caption = goal ? (met ? tr("به هدفت رسیدی", "You hit your goal") : <><bdi>{fmtHM(todayMin)}</bdi> <u>{tr("از", "of")}</u> <bdi>{fmtHM(goal)}</bdi></>) : null;

  return <TsRing value={raw} size={size} center={center} caption={caption} pop={pop} ariaLabel={tr("حلقه‌ی هدف امروز", "Today's goal ring")} />;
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
