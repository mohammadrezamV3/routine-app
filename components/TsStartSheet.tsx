"use client";

import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { TsSheet } from "@/components/TsSheet";
import { errMsg } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { TS_TITLE_MAX, type TsToday } from "@/lib/timesheet/types";

export type StartRoutineTask = { id: string; name: string; time: string };

// پنجره‌ی کوچک شروع تایمر: اسم دلخواه یا یکی از برنامه‌های امروز، بعد شخصی/گروه و پروژه
export function TsStartSheet({ today, tasks, onClose, onStarted, lockGroupId }: { today: TsToday; tasks: StartRoutineTask[]; onClose: () => void; onStarted: () => void; lockGroupId?: string }) {
  const [mode, setMode] = useState<"name" | "routine">("name");
  const [title, setTitle] = useState("");
  const [routineId, setRoutineId] = useState("");
  const [groupId, setGroupId] = useState(lockGroupId ?? "");
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const projects = useMemo(() => today.projects.filter((p) => (p.groupId ?? "") === groupId), [today.projects, groupId]);
  const groupOpts = [{ value: "", label: tr("شخصی", "Personal") }, ...today.groups.map((g) => ({ value: g.id, label: g.name }))];
  const picked = tasks.find((t) => t.id === routineId) ?? null;

  async function start() {
    if (mode === "routine" ? !picked : !title.trim()) { setErr(mode === "routine" ? tr("یه برنامه انتخاب کن", "Pick a program") : tr("یه اسم بنویس", "Enter a name")); return; }
    setBusy(true); setErr(null);
    try {
      await tsApi.start({
        title: mode === "routine" && picked ? picked.name : title.trim(),
        groupId: groupId || null, projectId: projectId || null,
        ...(mode === "routine" && picked ? { routineKey: picked.id, routineTitle: picked.name } : {}),
      });
      onStarted();
    } catch (e) { setErr(errMsg(e)); setBusy(false); }
  }

  return (
    <TsSheet
      onClose={onClose}
      title={tr("شروع تایمر", "Start timer")}
      icon={<Play size={16} fill="currentColor" />}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
          <span className="ts-spacer" />
          <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy} onClick={start}>
            {busy ? <Spinner size={16} label={null} /> : <Play size={14} fill="currentColor" aria-hidden />}{tr("شروع", "Start")}
          </button>
        </>
      }
    >
      {tasks.length > 0 && (
        <SegmentedTabs<"name" | "routine">
          className="ts-seg-sm"
          ariaLabel={tr("نوع", "Type")}
          active={mode}
          onChange={(v) => { setMode(v); setErr(null); }}
          options={[{ value: "name", label: tr("اسم دلخواه", "Custom name") }, { value: "routine", label: tr("از روتین امروز", "From routine") }]}
        />
      )}
      {mode === "name" ? (
        <div className="ts-field">
          <label htmlFor="tss-title">{tr("روی چی کار می‌کنی؟", "What are you working on?")}</label>
          <input
            id="tss-title" className="wsearch-newform-name" value={title} maxLength={TS_TITLE_MAX} autoFocus
            onChange={(e) => { setTitle(e.target.value); setErr(null); }} onKeyDown={(e) => { if (e.key === "Enter") start(); }}
          />
        </div>
      ) : (
        <div className="ts-field">
          <span className="ts-label">{tr("کدوم برنامه؟", "Which program?")}</span>
          <div className="tss-list" role="radiogroup" aria-label={tr("برنامه‌های امروز", "Today's programs")}>
            {tasks.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={t.id === routineId} className="tss-row" data-on={t.id === routineId || undefined} onClick={() => { setRoutineId(t.id); setErr(null); }}>
                <span className="tss-name">{t.name}</span>
                {t.time && <span className="tss-time ts-num">{t.time}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      {!lockGroupId && today.groups.length > 0 && (
        <div className="ts-field">
          <span className="ts-label">{tr("برای کجا؟", "For")}</span>
          {groupOpts.length <= 3 ? (
            <SegmentedTabs<string> className="ts-seg-sm" ariaLabel={tr("گروه", "Group")} active={groupId} onChange={(v) => { setGroupId(v); setProjectId(""); }} options={groupOpts} />
          ) : (
            <select aria-label={tr("گروه", "Group")} className="wsearch-newform-name" value={groupId} onChange={(e) => { setGroupId(e.target.value); setProjectId(""); }}>
              {groupOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </div>
      )}
      {projects.length > 0 && (
        <div className="ts-field">
          <label htmlFor="tss-proj">{tr("پروژه", "Project")}</label>
          <select id="tss-proj" className="wsearch-newform-name" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{tr("بدون پروژه", "No project")}</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}
      {err && <p className="ts-error" role="alert">{err}</p>}
    </TsSheet>
  );
}
