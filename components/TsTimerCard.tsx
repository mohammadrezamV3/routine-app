"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Play, Plus, Square } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { colorVar, elapsedSec, errMsg, useNow } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtClock } from "@/lib/timesheet/format";
import { TS_TITLE_MAX, type TsProject, type TsToday } from "@/lib/timesheet/types";

const TsProjectSheet = dynamic(() => import("@/components/TsProjectSheet").then((m) => m.TsProjectSheet), { ssr: false });

// کارت تایمر: ساعت زنده، عنوان، انتخاب گروه/پروژه و شروع/توقف
export function TsTimerCard({ today, onChanged, onProjectAdded }: { today: TsToday; onChanged: () => void; onProjectAdded: (p: TsProject) => void }) {
  const run = today.running;
  const now = useNow(!!run);
  const [title, setTitle] = useState("");
  const [groupId, setGroupId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [newProject, setNewProject] = useState(false);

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

  const running = run ? (
    <>
      <div className="ts-timer-tag">
        <span className="ts-live-dot" aria-hidden />
        <span>{tr("در حال ثبت", "Recording")}</span>
        {run.groupName && <span className="ts-chip" style={{ ["--c" as string]: "var(--muted)" }}>{run.groupName}</span>}
      </div>
      <div className="ts-clock ts-num" role="timer" aria-label={tr("زمان سپری‌شده", "Elapsed time")}>{fmtClock(elapsedSec(run.startedAt, now))}</div>
      <p className="ts-timer-title">{run.title}</p>
      {(run.projectName || run.routineTitle) && (
        <div className="ts-chips">
          {run.projectName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(run.projectColor) }}>{run.projectName}</span>}
          {run.routineTitle && <span className="ts-chip is-plain">{tr("از روتین", "Routine")}: {run.routineTitle}</span>}
        </div>
      )}
      <button type="button" className={`btn btn-danger btn-lg ts-wide${busy ? " is-loading" : ""}`} disabled={busy || !today.canWrite} onClick={stop}>
        {busy ? <Spinner size={18} label={null} /> : <Square size={16} fill="currentColor" aria-hidden />}{tr("توقف و ذخیره", "Stop and save")}
      </button>
    </>
  ) : (
    <>
      <div className="ts-timer-tag"><span className="ts-dot" aria-hidden /><span>{tr("آماده‌ی ثبت", "Ready")}</span></div>
      <div className="ts-clock ts-num is-idle">00:00:00</div>
      <div className="ts-field">
        <label htmlFor="tst-title">{tr("روی چی کار می‌کنی؟", "What are you working on?")}</label>
        <input id="tst-title" className="wsearch-newform-name" value={title} maxLength={TS_TITLE_MAX} disabled={!today.canWrite}
          onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") start(); }} />
      </div>
      {today.groups.length > 0 && (
        <div className="ts-field">
          <span className="ts-label">{tr("برای", "For")}</span>
          {groupOpts.length <= 3 ? (
            <SegmentedTabs<string> ariaLabel={tr("گروه", "Group")} active={groupId} onChange={(v) => { setGroupId(v); setProjectId(""); }} options={groupOpts} />
          ) : (
            <select aria-label={tr("گروه", "Group")} className="wsearch-newform-name" value={groupId} onChange={(e) => { setGroupId(e.target.value); setProjectId(""); }}>
              {groupOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </div>
      )}
      <div className="ts-proj-row">
        <select aria-label={tr("پروژه", "Project")} className="wsearch-newform-name" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">{tr("بدون پروژه", "No project")}</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button type="button" className="btn btn-outline btn-sm" disabled={!today.canWrite} onClick={() => setNewProject(true)}>
          <Plus size={14} aria-hidden />{tr("پروژه", "Project")}
        </button>
      </div>
      <button type="button" className={`btn btn-primary btn-lg ts-wide${busy ? " is-loading" : ""}`} disabled={busy || !today.canWrite} onClick={start}>
        {busy ? <Spinner size={18} label={null} /> : <Play size={16} fill="currentColor" aria-hidden />}{tr("شروع", "Start")}
      </button>
    </>
  );

  return (
    <section className={`ts-card ts-timer${run ? " is-running" : ""}`}>
      {running}
      {err && <p className="ts-error" role="alert">{err}</p>}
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
