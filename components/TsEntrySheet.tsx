"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, FolderKanban, PencilLine, Square } from "lucide-react";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { Spinner } from "@/components/Spinner";
import { TimeInput } from "@/components/TimeInput";
import { TsSheet } from "@/components/TsSheet";
import { clockHM, errMsg } from "@/components/tsShared";
import { faNum, formatJalali, isoLocal, jalaliToIso } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { TS_NOTE_MAX, TS_TITLE_MAX, type TsEntry, type TsEntryCreateBody, type TsEntryPatchBody, type TsGroupLite, type TsProject, type TsToday } from "@/lib/timesheet/types";

const clockDay = (iso: string) => isoLocal(new Date(iso));
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

type Ctx = { day: string; groups: TsGroupLite[]; projects: TsProject[] };

/**
 * ثبت دستی (entry = null) یا ویرایش/حذف یک ثبت. قابل استفاده از هر صفحه: اگه `today` ندیم گروه‌ها و پروژه‌ها رو خودش می‌گیره.
 * ثبت در حال اجرا ویرایش نمی‌شه؛ به‌جاش «توقف» داره.
 */
export function TsEntrySheet({ today, entry, onClose, onSaved, onDeleted }: { today?: TsToday; entry: TsEntry | null; onClose: () => void; onSaved: (e?: TsEntry) => void; onDeleted?: () => void }) {
  const [ctx, setCtx] = useState<Ctx | null>(today ? { day: today.day, groups: today.groups, projects: today.projects } : null);
  useEffect(() => {
    if (ctx) return;
    let live = true;
    tsApi.today().then((t) => { if (live) setCtx({ day: t.day, groups: t.groups, projects: t.projects }); }).catch(() => { if (live) setCtx({ day: isoLocal(new Date()), groups: [], projects: [] }); });
    return () => { live = false; };
  }, [ctx]);
  const c: Ctx = ctx ?? { day: isoLocal(new Date()), groups: [], projects: [] };
  if (entry && !entry.endedAt) return <RunningSheet entry={entry} onClose={onClose} onSaved={onSaved} />;
  return <EntryForm key={ctx ? "ready" : "wait"} ctx={c} entry={entry} onClose={onClose} onSaved={onSaved} onDeleted={onDeleted} />;
}

function RunningSheet({ entry, onClose, onSaved }: { entry: TsEntry; onClose: () => void; onSaved: (e?: TsEntry) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function stop() {
    setBusy(true); setErr(null);
    try { const r = await tsApi.stop(); onSaved(r.entry ?? undefined); } catch (x) { setErr(errMsg(x)); setBusy(false); }
  }
  return (
    <TsSheet
      onClose={onClose}
      title={tr("ثبت در حال اجرا", "Running entry")}
      icon={<Clock size={16} />}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("بستن", "Close")}</button>
          <span className="ts-spacer" />
          <button type="button" className={`btn btn-danger${busy ? " is-loading" : ""}`} disabled={busy} onClick={stop}>
            {busy ? <Spinner size={16} label={null} /> : <Square size={14} fill="currentColor" aria-hidden />}{tr("توقف و ذخیره", "Stop and save")}
          </button>
        </>
      }
    >
      <p className="ts-sheet-hint">{entry.title}</p>
      <p className="ts-sheet-hint">{tr("تا متوقفش نکنی ویرایش نمی‌شه.", "Stop it first to edit.")}</p>
      {err && <p className="ts-error" role="alert">{err}</p>}
    </TsSheet>
  );
}

function EntryForm({ ctx, entry, onClose, onSaved, onDeleted }: { ctx: Ctx; entry: TsEntry | null; onClose: () => void; onSaved: (e?: TsEntry) => void; onDeleted?: () => void }) {
  const [title, setTitle] = useState(entry?.title ?? "");
  const [day, setDay] = useState(entry?.day ?? ctx.day);
  const [start, setStart] = useState(entry ? clockHM(entry.startedAt) : "");
  const [end, setEnd] = useState(entry?.endedAt ? clockHM(entry.endedAt) : "");
  const [groupId, setGroupId] = useState<string>(entry?.groupId ?? "");
  const [projectId, setProjectId] = useState<string>(entry?.projectId ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [pickDate, setPickDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // گروه/پروژه‌ی خود ثبت همیشه در فهرست هست، حتی اگه گروه رو ترک کرده یا پروژه آرشیو شده
  const groups = useMemo(() => {
    const g = ctx.groups;
    return entry?.groupId && !g.some((x) => x.id === entry.groupId) ? [...g, { id: entry.groupId, name: entry.groupName ?? "", color: "gray" } as TsGroupLite] : g;
  }, [ctx.groups, entry]);
  const projects = useMemo(() => {
    const p = ctx.projects.filter((x) => (x.groupId ?? "") === groupId);
    return entry?.projectId && (entry.groupId ?? "") === groupId && !p.some((x) => x.id === entry.projectId)
      ? [...p, { id: entry.projectId, name: entry.projectName ?? "", color: entry.projectColor ?? "gray", groupId: entry.groupId } as TsProject]
      : p;
  }, [ctx.projects, groupId, entry]);

  async function save() {
    setErr(null);
    if (!title.trim()) { setErr(tr("یه عنوان بنویس", "Enter a title")); return; }
    if (!TIME_RE.test(start) || !TIME_RE.test(end)) { setErr(tr("ساعت شروع و پایان رو کامل بنویس (مثل 09:30)", "Enter start and end time (e.g. 09:30)")); return; }
    const s = new Date(`${day}T${start.padStart(5, "0")}:00`);
    const e = new Date(`${day}T${end.padStart(5, "0")}:00`);
    // ثبتی که از نیمه‌شب رد شده، پایانش روز بعده
    if (e.getTime() <= s.getTime() && entry?.endedAt && clockDay(entry.endedAt) !== clockDay(entry.startedAt)) e.setDate(e.getDate() + 1);
    if (e.getTime() <= s.getTime()) { setErr(tr("پایان باید بعد از شروع باشه", "End must be after start")); return; }
    const body: TsEntryPatchBody = { title: title.trim(), note: note.trim() || null };
    // گروه و پروژه فقط وقتی عوض شدن رفتن (گروهی که ترکش کردی نباید ذخیره رو رد کنه)
    if (!entry || (entry.groupId ?? "") !== groupId) body.groupId = groupId || null;
    if (!entry || (entry.projectId ?? "") !== projectId) body.projectId = projectId || null;
    if (!entry || Date.parse(entry.startedAt) !== s.getTime() || Date.parse(entry.endedAt ?? "") !== e.getTime()) {
      body.startedAt = s.toISOString(); body.endedAt = e.toISOString();
    }
    setBusy(true);
    try {
      const r = entry ? await tsApi.updateEntry(entry.id, body) : await tsApi.createEntry(body as TsEntryCreateBody);
      onSaved(r.entry);
    } catch (x) { setErr(errMsg(x)); setBusy(false); }
  }

  async function del() {
    if (!entry) return;
    if (!confirmDel) { setConfirmDel(true); return; }
    setBusy(true); setErr(null);
    try { await tsApi.deleteEntry(entry.id); (onDeleted ?? onSaved)(); } catch (x) { setErr(errMsg(x)); setBusy(false); }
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
        {groups.length > 0 && (
          <div className="ts-field">
            <label htmlFor="tse-g">{tr("گروه", "Group")}</label>
            <select id="tse-g" className="wsearch-newform-name" value={groupId} onChange={(e) => { setGroupId(e.target.value); setProjectId(""); }}>
              <option value="">{tr("شخصی", "Personal")}</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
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
