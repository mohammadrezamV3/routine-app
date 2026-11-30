"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Check, Pencil, Play, Plus, Square, Target } from "lucide-react";
import { GradientRing } from "@/components/GradientRing";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { colorVar, elapsedSec, errMsg, useNow } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_TITLE_MAX, type TsProject, type TsToday } from "@/lib/timesheet/types";

const RING_STEPS = 240;
const TsGoalSheet = dynamic(() => import("@/components/TsGoalSheet").then((m) => m.TsGoalSheet), { ssr: false });
const TsProjectSheet = dynamic(() => import("@/components/TsProjectSheet").then((m) => m.TsProjectSheet), { ssr: false });

// کارت تایمر: ساعت زنده، عنوان، انتخاب گروه/پروژه و شروع/توقف
export function TsTimerCard({ today, plannedMin, onChanged, onProjectAdded }: { today: TsToday; plannedMin: number | null; onChanged: () => void; onProjectAdded: (p: TsProject) => void }) {
  const run = today.running;
  const now = useNow(!!run);
  const [title, setTitle] = useState("");
  const [groupId, setGroupId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [newProject, setNewProject] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  // حلقه روی دسکتاپ کوچیک‌تره
  const [ringSize, setRingSize] = useState(196);
  useEffect(() => {
    const mq = window.matchMedia("(min-width:1024px)");
    const apply = () => setRingSize(mq.matches ? 164 : 196);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const projects = useMemo(() => today.projects.filter((p) => (p.groupId ?? "") === groupId), [today.projects, groupId]);
  const groupOpts = [{ value: "", label: tr("شخصی", "Personal") }, ...today.groups.map((g) => ({ value: g.id, label: g.name }))];

  async function start() {
    if (!title.trim()) { setErr(tr("یه عنوان بنویس", "Enter a title")); return; }
    setBusy(true); setErr(null);
    try {
      await tsApi.start({ title: title.trim(), groupId: groupId || null, projectId: projectId || null });
      setTitle("");
      onChanged();
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  }
  async function stop() {
    setBusy(true); setErr(null);
    try { await tsApi.stop(); onChanged(); } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  }

  const RING: [string, string] = ["var(--accent)", "var(--secondary, var(--accent))"];
  const sec = run ? elapsedSec(run.startedAt, now) : 0;
  const hh = Math.floor(sec / 3600);
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  const goal = today.goalMinutes;
  // جمع امروز زنده: جمع سرور منهای دقیقه‌ی تایمر در لحظه‌ی پاسخ، به‌علاوه‌ی ثانیه‌ی فعلی تایمر
  const runToday = !!run && run.day === today.day;
  const totalSec = Math.max(0, today.totalMinutes * 60 - (runToday && run ? run.minutes * 60 : 0)) + (runToday ? sec : 0);
  const goalMet = !!goal && totalSec >= goal * 60;
  const useGoalRing = !!goal && !(run && plannedMin);
  const rawProgress = useGoalRing && goal ? Math.min(1, totalSec / (goal * 60)) : plannedMin && run ? Math.min(1, sec / (plannedMin * 60)) : (sec % 3600) / 3600;
  // حلقه فقط وقتی حدود 2px جلو می‌ره حرکت می‌کنه (نه هر ثانیه)؛ انیمیشن 1.4 ثانیه‌ای حلقه هر ثانیه ری‌استارت نشه
  const progress = Math.round(rawProgress * RING_STEPS) / RING_STEPS;
  const doneHM = fmtHM(Math.floor(totalSec / 60));
  const goalHM = goal ? fmtHM(goal) : "";
  const goalText = goalMet ? tr("به هدفت رسیدی", "Goal reached") : tr(`${doneHM} از ${goalHM}`, `${doneHM} of ${goalHM}`);
  const goalNode = goalMet ? goalText : <><bdi>{doneHM}</bdi> {tr("از", "of")} <bdi>{goalHM}</bdi></>;
  const sub = !run && !useGoalRing ? "" : useGoalRing ? "" : plannedMin ? tr(`${Math.round(rawProgress * 100)}% از هدف ${fmtHM(plannedMin)}`, `${Math.round(rawProgress * 100)}% of ${fmtHM(plannedMin)} goal`) : tr("هر دور 60 دقیقه", "60 min per lap");
  const groupColor = run?.groupId ? today.groups.find((g) => g.id === run.groupId)?.color ?? null : null;

  const ring = (
    <div className="ts-ringwrap">
      <GradientRing value={progress} size={ringSize} stroke={ringSize < 180 ? 10 : 12} grad={RING}>
        <span className="ts-ring-in">
          <span className="ts-ring-tag">
            {run ? <span className="ts-pulse" aria-hidden><i /><i /></span> : null}
            {run ? tr("در حال ثبت", "Recording") : tr("آماده‌ی ثبت", "Ready")}
          </span>
          <span className="ts-clock ts-num" role="timer" aria-label={tr("زمان سپری‌شده", "Elapsed time")}>
            {hh}:{mm}<span className="ts-sec-dim">:<span key={run ? ss : "idle"} className={run ? "ts-tick" : undefined}>{ss}</span></span>
          </span>
          {useGoalRing ? (
            <button type="button" className={`ts-goal-cap${goalMet ? " is-met" : ""}`} disabled={!today.canWrite} onClick={() => setGoalOpen(true)} aria-label={`${goalText}. ${tr("ویرایش هدف روزانه", "Edit daily goal")}`}>
              {goalMet ? <Check size={12} aria-hidden className="m-pop" /> : null}
              <span key={goalMet ? "met" : "prog"} className={`ts-num${goalMet ? " m-pop" : ""}`}>{goalNode}</span>
              <Pencil size={11} aria-hidden />
            </button>
          ) : <span className="ts-ring-sub">{sub}</span>}
        </span>
      </GradientRing>
    </div>
  );

  const goalBtn = !useGoalRing && today.canWrite ? (
    <button type="button" className="btn btn-ghost btn-sm ts-goal-set" onClick={() => setGoalOpen(true)}>
      <Target size={14} aria-hidden />{goal ? tr(`هدف روزانه: ${fmtHM(goal)}`, `Daily goal: ${fmtHM(goal)}`) : tr("هدف روزانه بذار", "Set daily goal")}
    </button>
  ) : null;

  const running = run ? (
    <>
      {ring}
      {goalBtn}
      <p key="r-title" className="ts-timer-title m-rise-soft">{run.title}</p>
      <div key="r-chips" className="ts-chips m-stagger">
        {run.groupName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(groupColor) }}><i aria-hidden />{run.groupName}</span>}
        {run.projectName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(run.projectColor) }}><i aria-hidden />{run.projectName}</span>}
        {run.routineTitle && <span className="ts-chip is-plain">{tr("از روتین", "Routine")}: {run.routineTitle}</span>}
      </div>
      <button key="r-stop" type="button" className={`btn btn-danger ts-wide ts-stop m-pop${busy ? " is-loading" : ""}`} disabled={busy || !today.canWrite} onClick={stop}>
        {busy ? <Spinner size={18} label={null} /> : <Square size={16} fill="currentColor" aria-hidden />}{tr("توقف و ذخیره", "Stop and save")}
      </button>
    </>
  ) : (
    <>
      {ring}
      {goalBtn}
      <div key="i-title" className="ts-field m-rise-soft">
        <label htmlFor="tst-title">{tr("روی چی کار می‌کنی؟", "What are you working on?")}</label>
        <input id="tst-title" className="wsearch-newform-name" value={title} maxLength={TS_TITLE_MAX} disabled={!today.canWrite}
          onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") start(); }} />
      </div>
      {today.groups.length > 0 && (
        <div key="i-group" className="ts-field m-rise-soft" style={{ ["--i" as string]: 1 }}>
          <span className="ts-label">{tr("برای", "For")}</span>
          {groupOpts.length <= 3 ? (
            <SegmentedTabs<string> className="ts-seg-sm" ariaLabel={tr("گروه", "Group")} active={groupId} onChange={(v) => { setGroupId(v); setProjectId(""); }} options={groupOpts} />
          ) : (
            <select aria-label={tr("گروه", "Group")} className="wsearch-newform-name" value={groupId} onChange={(e) => { setGroupId(e.target.value); setProjectId(""); }}>
              {groupOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </div>
      )}
      <div key="i-proj" className="ts-proj-row m-rise-soft" style={{ ["--i" as string]: 2 }}>
        <select aria-label={tr("پروژه", "Project")} className="wsearch-newform-name" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">{tr("بدون پروژه", "No project")}</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button type="button" className="btn btn-outline btn-sm" disabled={!today.canWrite} onClick={() => setNewProject(true)}>
          <Plus size={14} aria-hidden />{tr("پروژه", "Project")}
        </button>
      </div>
      <button key="i-start" type="button" className={`btn btn-primary ts-wide m-pop${busy ? " is-loading" : ""}`} disabled={busy || !today.canWrite} onClick={start}>
        {busy ? <Spinner size={18} label={null} /> : <Play size={16} fill="currentColor" aria-hidden />}{tr("شروع", "Start")}
      </button>
    </>
  );

  return (
    <section className={`ts-card ts-hero ts-timer${run ? " is-running" : " is-idle"}`}>
      {running}
      {err && <p className="ts-error" role="alert">{err}</p>}
      {goalOpen && <TsGoalSheet current={goal} onClose={() => setGoalOpen(false)} onSaved={() => { setGoalOpen(false); onChanged(); }} />}
      {newProject && (
        <TsProjectSheet
          groupId={groupId || null}
          onClose={() => setNewProject(false)}
          onSaved={(p) => { setNewProject(false); setProjectId(p.id); onProjectAdded(p); }}
        />
      )}
    </section>
  );
}
