"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Play, Plus, Square } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { LiveClock, LiveRings, type TsPlanItem } from "@/components/TsLive";
import { colorVar, errMsg } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { TS_TITLE_MAX, type TsProject, type TsToday } from "@/lib/timesheet/types";

const TsGoalSheet = dynamic(() => import("@/components/TsGoalSheet").then((m) => m.TsGoalSheet), { ssr: false });
const TsProjectSheet = dynamic(() => import("@/components/TsProjectSheet").then((m) => m.TsProjectSheet), { ssr: false });

// هیرو: وضعیت، ساعت بزرگ زنده، حلقه‌ی هدف، عنوان/انتخاب‌ها، شروع/توقف
export function TsTimerCard({ today, plan, onChanged, onProjectAdded }: { today: TsToday; plan: TsPlanItem[]; onChanged: () => void; onProjectAdded: (p: TsProject) => void }) {
  const run = today.running;
  const [title, setTitle] = useState("");
  const [groupId, setGroupId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [newProject, setNewProject] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  // اندازه‌ی حلقه‌ها: موبایل کنار فهرست زیر ساعت، دسکتاپ درشت‌تر
  const [ringSize, setRingSize] = useState(152);
  useEffect(() => {
    const mq = window.matchMedia("(min-width:1024px)");
    const apply = () => setRingSize(mq.matches ? 188 : 152);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const projects = useMemo(() => today.projects.filter((p) => (p.groupId ?? "") === groupId), [today.projects, groupId]);
  const groupOpts = [{ value: "", label: tr("شخصی", "Personal") }, ...today.groups.map((g) => ({ value: g.id, label: g.name }))];
  const goal = today.goalMinutes;
  const groupColor = run?.groupId ? today.groups.find((g) => g.id === run.groupId)?.color ?? null : null;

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

  const status = run
    ? <><span className="ts-pulse" aria-hidden><i /><i /></span>{tr("در حال ثبت", "Recording")}{run.groupName ? ` · ${run.groupName}` : ""}</>
    : tr("آماده‌ی ثبت", "Ready to track");

  return (
    <section className={`ts-card ts-hero th-hero${run ? " is-running" : " is-idle"}`}>
      <div className="th-top">
        <div className="th-main">
          <div className="th-status">{status}</div>
          <LiveClock run={run} />
          {run ? (
            <div className="th-body">
              <p className="th-title">{run.title}</p>
              <div className="th-chips">
                {run.groupName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(groupColor) }}><i aria-hidden />{run.groupName}</span>}
                {run.projectName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(run.projectColor) }}><i aria-hidden />{run.projectName}</span>}
                {run.routineTitle && <span className="ts-chip is-plain">{tr("از روتین", "Routine")}: {run.routineTitle}</span>}
              </div>
              <button type="button" className={`btn btn-danger btn-lg th-act${busy ? " is-loading" : ""}`} disabled={busy || !today.canWrite} onClick={stop}>
                {busy ? <Spinner size={18} label={null} /> : <Square size={16} fill="currentColor" aria-hidden />}{tr("توقف و ذخیره", "Stop and save")}
              </button>
            </div>
          ) : (
            <div className="th-body th-form">
              <input
                id="tst-title" className="wsearch-newform-name th-input" value={title} maxLength={TS_TITLE_MAX} disabled={!today.canWrite}
                placeholder={tr("روی چی کار می‌کنی؟", "What are you working on?")} aria-label={tr("روی چی کار می‌کنی؟", "What are you working on?")}
                onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") start(); }}
              />
              <button type="button" className={`btn btn-primary btn-lg th-act th-start${busy ? " is-loading" : ""}`} disabled={busy || !today.canWrite} onClick={start}>
                {busy ? <Spinner size={18} label={null} /> : <Play size={16} fill="currentColor" aria-hidden />}{tr("شروع", "Start")}
              </button>
              <div className="th-pick">
                {today.groups.length > 0 && (groupOpts.length <= 3 ? (
                  <SegmentedTabs<string> className="ts-seg-sm" ariaLabel={tr("گروه", "Group")} active={groupId} onChange={(v) => { setGroupId(v); setProjectId(""); }} options={groupOpts} />
                ) : (
                  <select aria-label={tr("گروه", "Group")} className="wsearch-newform-name" value={groupId} onChange={(e) => { setGroupId(e.target.value); setProjectId(""); }}>
                    {groupOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ))}
                <select aria-label={tr("پروژه", "Project")} className="wsearch-newform-name th-proj" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">{tr("بدون پروژه", "No project")}</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button type="button" className="btn btn-ghost btn-sm" disabled={!today.canWrite} onClick={() => setNewProject(true)}>
                  <Plus size={14} aria-hidden />{tr("پروژه", "Project")}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="th-side">
          <LiveRings today={today} plan={plan} size={ringSize} onGoal={() => setGoalOpen(true)} />
        </div>
      </div>

      {err && <p className="ts-error th-err" role="alert">{err}</p>}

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
