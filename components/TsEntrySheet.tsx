"use client";

import { useEffect, useState } from "react";
import { TsSheet } from "./TsSheet";
import { SegmentedTabs } from "./SegmentedTabs";
import { TickOption } from "./TickOption";
import { TimeInput } from "./TimeInput";
import { JalaliDatePicker } from "./JalaliDatePicker";
import { Spinner } from "./Spinner";
import { kindLabel } from "@/lib/timesheet/timeUi";
import { formatJalali } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { clockOf, dayFromJalali, dayOfIso, isoFromDayClock, jalaliOf, parseClock, todayIso } from "@/lib/timesheet/timeUtil";
import { notifyTimerChanged, errMsg } from "@/lib/timesheet/timerStore";
import { tsApi } from "@/lib/timesheet/client";
import type { TsCategory, TsEntryKind, TsProject, TsTask, TsTimeEntry } from "@/lib/timesheet/types";

// ثبت دستی/ویرایش یک سابقه‌ی زمان. `entry` = null یعنی سابقه‌ی تازه.
export function TsEntrySheet({ entry, day, initialKind, categories, projects, tasks, onClose, onSaved }: {
  entry: TsTimeEntry | null; day: string; initialKind?: TsEntryKind; categories: TsCategory[]; projects: TsProject[]; tasks: TsTask[]; onClose: () => void; onSaved: () => void;
}) {
  const running = !!entry && !entry.endedAt;
  const [kind, setKind] = useState<TsEntryKind>(entry?.kind ?? initialKind ?? "WORK");
  const [d, setD] = useState(entry ? dayOfIso(entry.startedAt) : day);
  const [from, setFrom] = useState(entry ? clockOf(entry.startedAt) : "09:00");
  const [to, setTo] = useState(entry ? (entry.endedAt ? clockOf(entry.endedAt) : "") : "10:00");
  const [categoryId, setCategoryId] = useState(entry?.categoryId ?? "");
  const [projectId, setProjectId] = useState(entry?.projectId ?? "");
  const [taskId, setTaskId] = useState(entry?.taskId ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [productive, setProductive] = useState(entry?.productive ?? initialKind !== "BREAK");
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (kind === "BREAK") setProductive(false); }, [kind]);

  const save = async () => {
    setErr(null);
    const a = parseClock(from);
    const b = to ? parseClock(to) : null;
    if (a == null) return setErr(tr("ساعت شروع درست نیست", "Start time is invalid"));
    if (!running && b == null) return setErr(tr("ساعت پایان درست نیست", "End time is invalid"));
    const startedAt = isoFromDayClock(d, from)!;
    const endedAt = running && !to ? null : isoFromDayClock(d, to, b! <= a ? 1 : 0)!;
    if (endedAt && Date.parse(endedAt) - Date.parse(startedAt) > 24 * 3600000) return setErr(tr("مدت نباید از یک روز بیشتر باشه", "Duration cannot exceed a day"));
    setBusy(true);
    try {
      const body = { kind, startedAt, endedAt, categoryId: categoryId || null, projectId: kind === "WORK" ? projectId || null : null, taskId: kind === "BREAK" ? null : taskId || null, note: note.trim() || null, productive };
      if (entry) await tsApi.updateEntry(entry.id, body);
      else await tsApi.createEntry({ ...body, plannedMin: null, completed: true });
      notifyTimerChanged();
      onSaved();
    } catch (e) { setErr(errMsg(e, tr("ذخیره نشد", "Could not save"))); }
    setBusy(false);
  };
  const del = async () => {
    if (!entry) return;
    if (!confirmDel) { setConfirmDel(true); return; }
    setBusy(true);
    try { await tsApi.deleteEntry(entry.id); notifyTimerChanged(); onSaved(); } catch (e) { setErr(errMsg(e, tr("حذف نشد", "Could not delete"))); }
    setBusy(false);
  };

  return (
    <TsSheet open onClose={onClose} title={entry ? tr("ویرایش سابقه", "Edit entry") : tr("ثبت دستی زمان", "Add time manually")}
      footer={<>
        {entry && <button type="button" className="btn btn-danger tst-foot-start" onClick={del} disabled={busy}>{confirmDel ? tr("مطمئنی؟ حذف", "Sure? Delete") : tr("حذف", "Delete")}</button>}
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
        <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} onClick={save} disabled={busy}>{busy && <Spinner size={14} />}{tr("ذخیره", "Save")}</button>
      </>}>
      <SegmentedTabs ariaLabel={tr("نوع", "Kind")} active={kind} onChange={setKind} options={(["WORK", "FOCUS", "BREAK"] as TsEntryKind[]).map((k) => ({ value: k, label: kindLabel(k) }))} />
      <div className="tst-field"><span>{tr("روز", "Day")}</span>
        <button type="button" className="jdate-btn tst-datebtn" onClick={() => setPick(true)}><span dir="ltr">{formatJalali(jalaliOf(d))}</span></button>
      </div>
      <div className="tst-row2">
        <label className="tst-field"><span>{tr("از", "From")}</span><TimeInput value={from} onChange={setFrom} /></label>
        <label className="tst-field"><span>{tr("تا", "To")}</span><TimeInput value={to} onChange={setTo} placeholder={running ? tr("در حال اجرا", "Running") : undefined} /></label>
      </div>
      <label className="tst-field"><span>{tr("دسته", "Category")}</span>
        <select className="wsearch-newform-name" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">{tr("بدون دسته", "No category")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {kind === "WORK" && (
        <label className="tst-field"><span>{tr("پروژه", "Project")}</span>
          <select className="wsearch-newform-name" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{tr("بدون پروژه", "No project")}</option>
            {projects.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {kind !== "BREAK" && (
        <label className="tst-field"><span>{tr("تسک", "Task")}</span>
          <select className="wsearch-newform-name" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">{tr("بدون تسک", "No task")}</option>
            {entry?.taskId && !tasks.some((t) => t.id === entry.taskId) && <option value={entry.taskId}>{tr("تسک وصل‌شده", "Linked task")}</option>}
            {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
      )}
      <label className="tst-field"><span>{tr("یادداشت", "Note")}</span>
        <input className="wsearch-newform-name" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </label>
      {kind !== "BREAK" && <TickOption checked={productive} onChange={setProductive}>{tr("مفید بود", "Productive")}</TickOption>}
      {err && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{err}</div>}
      {pick && <JalaliDatePicker initial={jalaliOf(d)} disableFuture={d <= todayIso()} onClose={() => setPick(false)} onPick={(j) => { setD(dayFromJalali(j)); setPick(false); }} />}
    </TsSheet>
  );
}
