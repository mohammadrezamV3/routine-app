"use client";

import { useEffect, useState } from "react";
import { TsSheet } from "./TsSheet";
import { SegmentedTabs } from "./SegmentedTabs";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";
import { errMsg, startTimer, useTsBase } from "@/lib/timesheet/timerStore";
import type { TsEntryKind } from "@/lib/timesheet/types";

export const kindLabel = (k: TsEntryKind) => (k === "WORK" ? tr("کار", "Work") : k === "FOCUS" ? tr("تمرکز", "Focus") : tr("استراحت", "Break"));

// پنجره‌ی شروع/تعویض سریع تایمر (داک و صفحه‌ی زمان). تعویض = شروع تازه؛ سرور تایمر قبلی رو خودش می‌بنده.
export function TsStartSheet({ open, onClose, defaults }: { open: boolean; onClose: () => void; defaults?: { kind?: TsEntryKind; taskId?: string | null } }) {
  const base = useTsBase();
  const [kind, setKind] = useState<TsEntryKind>("WORK");
  const [categoryId, setCategoryId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(defaults?.kind ?? "WORK"); setTaskId(defaults?.taskId ?? ""); setCategoryId(""); setProjectId(""); setNote(""); setErr(null);
    const t = defaults?.taskId ? base.tasks.find((x) => x.id === defaults.taskId) : null;
    if (t) { setCategoryId(t.categoryId ?? ""); setProjectId(t.projectId ?? ""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pickTask = (id: string) => {
    setTaskId(id);
    const t = base.tasks.find((x) => x.id === id);
    if (t) { if (t.categoryId) setCategoryId(t.categoryId); if (t.projectId) setProjectId(t.projectId); }
  };
  const go = async () => {
    setBusy(true); setErr(null);
    try {
      await startTimer({ kind, categoryId: categoryId || null, projectId: projectId || null, taskId: taskId || null, note: note.trim() || null, source: "TIMER" });
      onClose();
    } catch (e) { setErr(errMsg(e, tr("شروع نشد", "Could not start"))); }
    setBusy(false);
  };
  const title = base.running ? tr("تعویض تایمر", "Switch timer") : tr("شروع تایمر", "Start timer");
  return (
    <TsSheet open={open} onClose={onClose} title={title}
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
        <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} onClick={go} disabled={busy}>{busy && <Spinner size={14} />}{base.running ? tr("تعویض و شروع", "Switch and start") : tr("شروع", "Start")}</button>
      </>}>
      <SegmentedTabs ariaLabel={tr("نوع", "Kind")} active={kind} onChange={setKind} options={(["WORK", "FOCUS", "BREAK"] as TsEntryKind[]).map((k) => ({ value: k, label: kindLabel(k) }))} />
      {kind !== "BREAK" && (
        <label className="tst-field"><span>{tr("تسک", "Task")}</span>
          <select className="wsearch-newform-name" value={taskId} onChange={(e) => pickTask(e.target.value)}>
            <option value="">{tr("بدون تسک", "No task")}</option>
            {base.tasks.filter((t) => t.status !== "DONE").map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
      )}
      <label className="tst-field"><span>{tr("دسته", "Category")}</span>
        <select className="wsearch-newform-name" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">{tr("بدون دسته", "No category")}</option>
          {base.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {kind === "WORK" && (
        <label className="tst-field"><span>{tr("پروژه", "Project")}</span>
          <select className="wsearch-newform-name" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{tr("بدون پروژه", "No project")}</option>
            {base.projects.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <label className="tst-field"><span>{tr("یادداشت", "Note")}</span>
        <input className="wsearch-newform-name" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={tr("اختیاری", "Optional")} />
      </label>
      {err && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{err}</div>}
    </TsSheet>
  );
}
