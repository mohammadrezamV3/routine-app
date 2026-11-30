"use client";

import { useMemo, useState } from "react";
import { Clock, FolderKanban, PencilLine } from "lucide-react";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { Spinner } from "@/components/Spinner";
import { TimeInput } from "@/components/TimeInput";
import { TsSheet } from "@/components/TsSheet";
import { clockHM, errMsg } from "@/components/tsShared";
import { faNum, formatJalali, jalaliToIso } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { TS_NOTE_MAX, TS_TITLE_MAX, type TsEntry, type TsToday } from "@/lib/timesheet/types";

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

// ثبت دستی یا ویرایش یک ثبت زمان (حذف فقط در ویرایش)
export function TsEntrySheet({ today, entry, onClose, onSaved }: { today: TsToday; entry: TsEntry | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(entry?.title ?? "");
  const [day, setDay] = useState(entry?.day ?? today.day);
  const [start, setStart] = useState(entry ? clockHM(entry.startedAt) : "");
  const [end, setEnd] = useState(entry?.endedAt ? clockHM(entry.endedAt) : "");
  const [groupId, setGroupId] = useState<string>(entry?.groupId ?? "");
  const [projectId, setProjectId] = useState<string>(entry?.projectId ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [pickDate, setPickDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const projects = useMemo(() => today.projects.filter((p) => (p.groupId ?? "") === groupId), [today.projects, groupId]);

  async function save() {
    setErr(null);
    if (!title.trim()) { setErr(tr("یه عنوان بنویس", "Enter a title")); return; }
    if (!TIME_RE.test(start) || !TIME_RE.test(end)) { setErr(tr("ساعت شروع و پایان رو کامل بنویس (مثل 09:30)", "Enter start and end time (e.g. 09:30)")); return; }
    const s = new Date(`${day}T${start.padStart(5, "0")}:00`);
    const e = new Date(`${day}T${end.padStart(5, "0")}:00`);
    if (e.getTime() <= s.getTime()) { setErr(tr("پایان باید بعد از شروع باشه", "End must be after start")); return; }
    const body = {
      title: title.trim(), note: note.trim() || null,
      groupId: groupId || null, projectId: projectId || null,
      startedAt: s.toISOString(), endedAt: e.toISOString(),
    };
    setBusy(true);
    try {
      if (entry) await tsApi.updateEntry(entry.id, body); else await tsApi.createEntry(body);
      onSaved();
    } catch (x) { setErr(errMsg(x)); setBusy(false); }
  }

  async function del() {
    if (!entry) return;
    if (!confirmDel) { setConfirmDel(true); return; }
    setBusy(true); setErr(null);
    try { await tsApi.deleteEntry(entry.id); onSaved(); } catch (x) { setErr(errMsg(x)); setBusy(false); }
  }

  const j = jalaliOfDay(day);
  const dayLabel = faNum(formatJalali([j[0], j[1], j[2]]));

  return (
    <>
      <TsSheet
        onClose={onClose}
        title={entry ? tr("ویرایش ثبت", "Edit entry") : tr("ثبت دستی زمان", "Add time manually")}
        icon={entry ? <PencilLine size={16} /> : <Clock size={16} />}
        footer={
          <>
            {entry && (
              <button type="button" className="btn btn-danger" disabled={busy} onClick={del}>
                {confirmDel ? tr("مطمئنی؟ حذف", "Sure? Delete") : tr("حذف", "Delete")}
              </button>
            )}
            <span className="ts-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
            <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy} onClick={save}>
              {busy ? <Spinner size={16} label={null} /> : null}{tr("ذخیره", "Save")}
            </button>
          </>
        }
      >
        <div className="ts-field">
          <label htmlFor="tse-title">{tr("روی چی کار کردی؟", "What did you work on?")}</label>
          <input id="tse-title" className="wsearch-newform-name" value={title} maxLength={TS_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="ts-field-row">
          <div className="ts-field">
            <label>{tr("تاریخ", "Date")}</label>
            <button type="button" className="jdate-btn" onClick={() => setPickDate(true)}>{dayLabel}</button>
          </div>
          <div className="ts-field">
            <label htmlFor="tse-s">{tr("شروع", "Start")}</label>
            <span id="tse-s"><TimeInput value={start} onChange={setStart} /></span>
          </div>
          <div className="ts-field">
            <label htmlFor="tse-e">{tr("پایان", "End")}</label>
            <span id="tse-e"><TimeInput value={end} onChange={setEnd} /></span>
          </div>
        </div>
        {today.groups.length > 0 && (
          <div className="ts-field">
            <label htmlFor="tse-g">{tr("گروه", "Group")}</label>
            <select id="tse-g" className="wsearch-newform-name" value={groupId} onChange={(e) => { setGroupId(e.target.value); setProjectId(""); }}>
              <option value="">{tr("شخصی", "Personal")}</option>
              {today.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
        )}
        {projects.length > 0 ? (
          <div className="ts-field">
            <label htmlFor="tse-p">{tr("پروژه", "Project")}</label>
            <select id="tse-p" className="wsearch-newform-name" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">{tr("بدون پروژه", "No project")}</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        ) : (
          <div className="ts-field">
            <span className="ts-label">{tr("پروژه", "Project")}</span>
            <p className="ts-sheet-hint"><FolderKanban size={15} aria-hidden="true" />{tr("هنوز پروژه‌ای برای این بخش نساختی", "No projects here yet")}</p>
          </div>
        )}
        <div className="ts-field">
          <label htmlFor="tse-n">{tr("یادداشت", "Note")}</label>
          <textarea id="tse-n" className="wsearch-newform-name" rows={2} maxLength={TS_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {err && <p className="ts-error" role="alert">{err}</p>}
      </TsSheet>
      {pickDate && (
        <JalaliDatePicker
          title={tr("تاریخ", "Date")}
          initial={[j[0], j[1], j[2]]}
          disableFuture
          onClose={() => setPickDate(false)}
          onPick={(d) => { const iso = jalaliToIso(d[0], d[1], d[2]); if (iso) setDay(iso); setPickDate(false); }}
        />
      )}
    </>
  );
}
