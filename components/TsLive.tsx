"use client";

// اجزای زنده‌ی صفحه‌ی امروز: هرکدوم فقط خودش رو رندر می‌کنه (ساعت هر ثانیه، بقیه هر 15 ثانیه)
// تا خود صفحه هیچ‌وقت با تیک ساعت دوباره رندر نشه. تب مخفی = تایمر خاموش (useTickDate).
import { Check } from "lucide-react";
import { GradientRing } from "@/components/GradientRing";
import { useTickDate } from "@/lib/useTick";
import { tr } from "@/lib/i18n";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsEntry, TsToday } from "@/lib/timesheet/types";

const RING_STEPS = 240;
const RING: [string, string] = ["var(--accent)", "var(--secondary, var(--accent))"];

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

const TICKS = 60;
const PAD = 16;

/** حاشیه‌ی تیک‌دار ثابت پشت حلقه: تیک‌های گذشته به رنگ اکسنت، بقیه کم‌رنگ */
function TickHalo({ size, raw }: { size: number; raw: number }) {
  const c = size / 2, r1 = c - 1, r2 = c - 7;
  const on = Math.round(raw * TICKS);
  const ticks = [];
  for (let i = 0; i < TICKS; i++) {
    const a = (i / TICKS) * 2 * Math.PI, sn = Math.sin(a), cs = Math.cos(a);
    const major = i % 5 === 0;
    const rin = major ? r2 - 2 : r2;
    ticks.push(<line key={i} x1={c + r1 * sn} y1={c - r1 * cs} x2={c + rin * sn} y2={c - rin * cs} className={i < on ? "th-tk is-on" : "th-tk"} />);
  }
  return <svg className="th-halo" viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden>{ticks}</svg>;
}

/** حلقه‌ی هدف روزانه (بدون هدف: دور یک‌ساعته‌ی تایمر روی موبایل) */
export function LiveRing({ today, size, stroke }: { today: TsToday; size: number; stroke: number }) {
  const run = today.running;
  const now = useLiveNow(15000, !!run);
  const goal = today.goalMinutes;
  const raw = goal ? Math.min(1, totalSecToday(today, now) / (goal * 60)) : run ? (secOf(run, now) % 3600) / 3600 : 0;
  const progress = Math.round(raw * RING_STEPS) / RING_STEPS;
  const met = !!goal && raw >= 1;
  const inner = size - PAD * 2;
  return (
    <span className="th-ring" style={{ inlineSize: size, blockSize: size }} aria-hidden>
      <TickHalo size={size} raw={raw} />
      <span className="th-disc" style={{ inset: PAD + stroke / 2 + 2 }} />
      <span className="th-ringin" style={{ inset: PAD }}>
        <GradientRing value={progress} size={inner} stroke={stroke} grad={RING}>
          {goal ? (
            <span className="th-pctbox">
              {met ? <Check className="th-pop" size={44} strokeWidth={3} /> : <span className="th-pct ts-num">{Math.round(raw * 100)}%</span>}
              <span className="th-pct-l">{met ? tr("هدف امروز کامل شد", "Goal complete") : tr("از هدف امروز", "of today's goal")}</span>
            </span>
          ) : null}
        </GradientRing>
      </span>
    </span>
  );
}

/** «2h 10m از 4h» زیر حلقه؛ زدنش پنجره‌ی هدف رو باز می‌کنه */
export function GoalCaption({ today, onEdit }: { today: TsToday; onEdit: () => void }) {
  const run = today.running;
  const now = useLiveNow(15000, !!run);
  const goal = today.goalMinutes;
  if (!goal) return null;
  const done = fmtHM(Math.floor(totalSecToday(today, now) / 60));
  const met = totalSecToday(today, now) >= goal * 60;
  const text = met ? tr("به هدفت رسیدی", "Goal reached") : tr(`${done} از ${fmtHM(goal)}`, `${done} of ${fmtHM(goal)}`);
  return (
    <button type="button" className={`btn btn-ghost btn-sm th-cap${met ? " is-met" : ""}`} disabled={!today.canWrite} onClick={onEdit} aria-label={`${text}. ${tr("ویرایش هدف روزانه", "Edit daily goal")}`}>
      {met ? <Check size={14} aria-hidden /> : null}
      {met ? <span>{text}</span> : <span className="ts-num"><bdi>{done}</bdi> {tr("از", "of")} <bdi>{fmtHM(goal)}</bdi></span>}
    </button>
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
