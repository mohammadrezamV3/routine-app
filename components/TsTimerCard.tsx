"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Focus, Play, Square, Target } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { LiveClock, LiveLegend, LiveRing } from "@/components/TsLive";
import type { StartRoutineTask } from "@/components/TsStartSheet";
import { colorVar, errMsg, useMq } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsToday } from "@/lib/timesheet/types";

const TsGoalSheet = dynamic(() => import("@/components/TsGoalSheet").then((m) => m.TsGoalSheet), { ssr: false });
const TsFocus = dynamic(() => import("@/components/TsFocus").then((m) => m.TsFocus), { ssr: false });
const TsStartSheet = dynamic(() => import("@/components/TsStartSheet").then((m) => m.TsStartSheet), { ssr: false });

// هیرو: ساعت بزرگ زنده و دکمه‌ی شروع/توقف سمت ابتدا؛ حلقه‌ی هدف + راهنمای زمان (مثل داشبورد) سمت انتها
// focusRequest: هر بار که والد این عدد رو زیاد کنه (مثلا بعد از شروع از ردیف روتین) حالت تمرکز باز می‌شه
export function TsTimerCard({ today, tasks, onChanged, past = false, future = false, onBackToToday, focusRequest = 0 }: { today: TsToday; tasks: StartRoutineTask[]; onChanged: () => void; past?: boolean; future?: boolean; onBackToToday?: () => void; focusRequest?: number }) {
  const run = today.running;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  // حالت تمرکز: wantFocus = «وقتی تایمر تازه (غیر از prev) اومد باز کن»، mounted تا پایان جمع‌شدن می‌مونه
  const heroRef = useRef<HTMLElement>(null);
  const [wantFocus, setWantFocus] = useState<{ prev: string | null } | null>(null);
  const [focusMounted, setFocusMounted] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const noteCache = useRef<{ id: string; note: string } | null>(null);
  const lastReq = useRef(focusRequest);
  // اندازه‌ی حلقه: موبایل جمع‌وجور (کوچک‌تر زیر 400px)، دسکتاپ هم‌اندازه‌ی حلقه‌ی هیرو داشبورد
  const desk = useMq("(min-width:1024px)");
  const tiny = useMq("(max-width:399px)");
  const ringSize = desk ? 176 : tiny ? 104 : 120;

  const groupColor = run?.groupId ? today.groups.find((g) => g.id === run.groupId)?.color ?? null : null;

  useEffect(() => {
    if (focusRequest !== lastReq.current) { lastReq.current = focusRequest; setWantFocus({ prev: run?.id ?? null }); }
  }, [focusRequest, run?.id]);
  useEffect(() => {
    if (!wantFocus) return;
    if (run && run.id !== wantFocus.prev) { setWantFocus(null); setFocusMounted(true); setFocusOpen(true); return; }
    const t = window.setTimeout(() => setWantFocus(null), 6000);
    return () => window.clearTimeout(t);
  }, [wantFocus, run]);
  // چانک حالت تمرکز از قبل گرم می‌شه تا باز شدنش بدون تاخیر باشه
  useEffect(() => { if (run) void import("@/components/TsFocus"); }, [run]);
  const openFocus = () => { setFocusMounted(true); setFocusOpen(true); };

  async function stop() {
    setBusy(true); setErr(null);
    try { await tsApi.stop(); onChanged(); } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  }

  return (
    <section ref={heroRef} className={`ts-card ts-hero th-hero m-rise${past || future ? " is-past" : run ? " is-running" : " is-idle"}`}>
      <i className="th-glow" aria-hidden />
      {(past || future || run) && <div className="th-status">
        {future ? (
          <span className="th-pill">{tr("روز آینده", "Future day")}</span>
        ) : past ? (
          <span className="th-pill is-past">{tr("روز گذشته", "Past day")}</span>
        ) : run ? (
          <span className="th-pill is-live"><i className="ts-live-dot" aria-hidden />{tr("در حال ثبت", "Tracking")}</span>
        ) : null}
        {past && run && onBackToToday && (
          <button type="button" className="th-pill is-link" onClick={onBackToToday}><i className="ts-live-dot" aria-hidden />{tr("تایمر روشنه، برو به امروز", "Timer running, go to today")}</button>
        )}
      </div>}
      {today.canWrite && (
        <button type="button" className="btn btn-ghost btn-icon btn-sm th-goalbtn" aria-label={tr("هدف روزانه", "Daily goal")} onClick={() => setGoalOpen(true)}>
          <Target size={18} aria-hidden />
        </button>
      )}
      {run && !past && !future && (
        <button type="button" className="btn btn-ghost btn-icon btn-sm th-goalbtn th-focusbtn" aria-label={tr("حالت تمرکز", "Focus mode")} onClick={openFocus}>
          <Focus size={18} aria-hidden />
        </button>
      )}
      <div className="th-top">
        <div className="th-main">
          {past || future ? <StaticClock minutes={today.totalMinutes} /> : <LiveClock run={run} />}
          {(past || future) && <p className="th-caption">{future ? tr("این روز هنوز نرسیده", "This day is not here yet") : tr("مجموع ثبت‌شده در این روز", "Total tracked on this day")}</p>}
          {!past && !future && run && (
            <div className="th-body">
              <p className="th-title">{run.title}</p>
              <div className="th-chips">
                {run.groupName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(groupColor) }}><i aria-hidden />{run.groupName}</span>}
                {run.projectName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(run.projectColor) }}><i aria-hidden />{run.projectName}</span>}
                {run.routineTitle && <span className="ts-chip is-plain">{tr("از روتین", "Routine")}: {run.routineTitle}</span>}
              </div>
            </div>
          )}
        </div>
        <div className="th-orbit">
          <div className="th-ring"><LiveRing today={today} size={ringSize} past={past || future} /></div>
          <LiveLegend today={today} past={past || future} onGoal={today.canWrite ? () => setGoalOpen(true) : undefined} />
        </div>
        {past || future ? null : run ? (
          <button type="button" className={`btn btn-danger btn-lg th-act${busy ? " is-loading" : ""}`} disabled={busy || !today.canWrite} onClick={stop}>
            {busy ? <Spinner size={18} label={null} /> : <Square size={16} fill="currentColor" aria-hidden />}{tr("توقف و ذخیره", "Stop and save")}
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-lg th-act th-start" disabled={!today.canWrite} onClick={() => setStartOpen(true)}>
            <Play size={16} fill="currentColor" aria-hidden />{tr("شروع", "Start")}
          </button>
        )}
      </div>

      {err && <p className="ts-error th-err" role="alert">{err}</p>}

      {goalOpen && <TsGoalSheet current={today.goalMinutes} onClose={() => setGoalOpen(false)} onSaved={() => { setGoalOpen(false); onChanged(); }} />}
      {startOpen && <TsStartSheet today={today} tasks={tasks} onClose={() => setStartOpen(false)} onStarted={() => { setStartOpen(false); setWantFocus({ prev: null }); onChanged(); }} />}
      {focusMounted && (
        <TsFocus
          open={focusOpen} today={today}
          getSource={() => heroRef.current} getClockSource={() => heroRef.current?.querySelector(".th-clock")}
          onClose={() => setFocusOpen(false)} onClosed={() => { setFocusMounted(false); setFocusOpen(false); onChanged(); }}
          onNoteSaved={(id, note) => { noteCache.current = { id, note }; }}
          initialNote={noteCache.current && noteCache.current.id === run?.id ? noteCache.current.note : null}
        />
      )}
    </section>
  );
}

// ساعت ثابت روز گذشته: مجموع روز، هم‌قالب ساعت زنده
function StaticClock({ minutes }: { minutes: number }) {
  const hh = Math.floor(minutes / 60);
  const mm = String(minutes % 60).padStart(2, "0");
  return (
    <div dir="ltr" className="th-clock ts-num is-past" role="img" aria-label={fmtHM(minutes)}>
      <span className="th-hm">{hh}:{mm}</span>
    </div>
  );
}
