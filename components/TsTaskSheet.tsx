"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Flame, Settings2, Trash2 } from "lucide-react";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { NumberInput } from "@/components/NumberInput";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { TickOption } from "@/components/TickOption";
import { TimeInput } from "@/components/TimeInput";
import { TsCategoryManager } from "@/components/TsCategoryManager";
import { TsSheet } from "@/components/TsSheet";
import { isEn, tr } from "@/lib/i18n";
import { isoLocal, jalaliToIso, toJalali, type JalaliDate } from "@/lib/jalali";
import type { TsTaskInput } from "@/lib/timesheet/client";
import { addDays, deadlineIso, fmtClock, fmtClockEnd, isoDayOf, jalaliLabel, parseClock, parseDay } from "@/lib/timesheet/planUtil";
import type { TsCategory, TsHabit, TsPriority, TsProject, TsRecurrence, TsTask } from "@/lib/timesheet/types";

export type TaskPreset = Partial<TsTaskInput> & { title?: string };
type RecKind = "none" | "daily" | "weekly" | "monthly";

const WD_FA = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const WD_EN = ["Sa", "Su", "Mo", "Tu", "We", "Th", "Fr"];

function jOf(day: string): JalaliDate { const d = parseDay(day); return toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate()); }

function DateField({ value, onChange, allowEmpty, today, title }: { value: string | null; onChange: (d: string | null) => void; allowEmpty?: boolean; today: string; title: string }) {
  const [open, setOpen] = useState(false);
  const en = isEn();
  return (
    <>
      <button type="button" className="wsearch-newform-name jdate-btn ts-datebtn" onClick={() => setOpen(true)}>
        <span className="ts-num">{value ? jalaliLabel(value, en) : tr("انتخاب روز", "Pick a day")}</span>
        <CalendarDays size={16} />
      </button>
      <div className="ts-chips">
        {[0, 1, 2].map((n) => { const d = addDays(today, n); return <button key={n} type="button" className={`ts-chip${value === d ? " is-on" : ""}`} style={{ ["--c" as string]: "var(--accent)" }} onClick={() => onChange(d)}>{n === 0 ? tr("امروز", "Today") : n === 1 ? tr("فردا", "Tomorrow") : tr("پس‌فردا", "In 2 days")}</button>; })}
        {allowEmpty && value && <button type="button" className="ts-chip is-plain" onClick={() => onChange(null)}>{tr("بدون", "None")}</button>}
      </div>
      {open && (
        <JalaliDatePicker title={title} initial={value ? jOf(value) : null} onClose={() => setOpen(false)} onPick={(j) => { const iso = jalaliToIso(j[0], j[1], j[2]); if (iso) onChange(iso); setOpen(false); }} />
      )}
    </>
  );
}

export function TsTaskSheet({ open, onClose, task, preset, day, today, categories, projects, habits, onCategories, onSave, onDelete }: {
  open: boolean; onClose: () => void; task: TsTask | null; preset: TaskPreset | null; day: string; today: string;
  categories: TsCategory[]; projects: TsProject[]; habits: TsHabit[]; onCategories: (l: TsCategory[]) => void;
  onSave: (input: TsTaskInput, id?: string) => Promise<void>; onDelete: (t: TsTask, scope: "one" | "series") => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<TsPriority>(1);
  const [d, setD] = useState<string | null>(day);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [est, setEst] = useState("");
  const [deadline, setDeadline] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [habitId, setHabitId] = useState("");
  const [big3, setBig3] = useState(false);
  const [recKind, setRecKind] = useState<RecKind>("none");
  const [every, setEvery] = useState("1");
  const [wdays, setWdays] = useState<number[]>([]);
  const [mday, setMday] = useState("1");
  const [catMan, setCatMan] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [delAsk, setDelAsk] = useState(false);
  const en = isEn();

  // پر کردن فرم هر بار که باز می‌شه
  useEffect(() => {
    if (!open) return;
    const src: Partial<TsTask> & TaskPreset = task ?? preset ?? {};
    setTitle(src.title ?? "");
    setNotes((src.notes as string | null | undefined) ?? "");
    setPriority((src.priority as TsPriority | undefined) ?? 1);
    setD((src.day as string | null | undefined) ?? day);
    setStart(src.startMin != null ? fmtClock(src.startMin) : "");
    setEnd(src.endMin != null ? fmtClockEnd(src.endMin) : "");
    setEst(src.estimateMin ? String(src.estimateMin) : "");
    setDeadline(src.deadline ? isoDayOf(src.deadline) : null);
    setCategoryId(src.categoryId ?? "");
    setProjectId(src.projectId ?? "");
    setHabitId(src.habitId ?? "");
    setBig3(!!src.big3);
    const r = src.recurrence as TsRecurrence | null | undefined;
    setRecKind(r ? r.kind : "none");
    setEvery(r?.kind === "daily" ? String(r.every) : "1");
    setWdays(r?.kind === "weekly" ? r.days : []);
    setMday(r?.kind === "monthly" ? String(r.dayOfMonth) : "1");
    setCatMan(false); setErr(null); setBusy(false); setDelAsk(false);
  }, [open, task, preset, day]);

  const isSeriesInstance = !!task && (!!task.parentId || !!task.recurrence);
  const catOptions = useMemo(() => categories.filter((c) => !c.archived || c.id === categoryId), [categories, categoryId]);

  const submit = async () => {
    const t = title.trim();
    if (!t) { setErr(tr("عنوان کار رو بنویس", "Write a task title")); return; }
    const s = start ? parseClock(start) : null, e = end ? parseClock(end) : null;
    if ((start && s == null) || (end && e == null)) { setErr(tr("ساعت درست نیست (مثلا 09:30)", "Time is invalid (e.g. 09:30)")); return; }
    if (s != null && e != null && e <= s) { setErr(tr("پایان باید بعد از شروع باشه", "End must be after start")); return; }
    let recurrence: TsRecurrence | null = null;
    if (!isSeriesInstance) {
      if (recKind === "daily") recurrence = { kind: "daily", every: Math.max(1, Math.min(365, Number(every) || 1)) };
      else if (recKind === "weekly") { if (!wdays.length) { setErr(tr("حداقل یک روز هفته انتخاب کن", "Pick at least one weekday")); return; } recurrence = { kind: "weekly", days: [...wdays].sort() }; }
      else if (recKind === "monthly") recurrence = { kind: "monthly", dayOfMonth: Math.max(1, Math.min(31, Number(mday) || 1)) };
    }
    const input: TsTaskInput = {
      title: t, notes: notes.trim() || null, priority, day: d, startMin: s, endMin: e ?? (s != null && est ? s + Number(est) : s != null ? s + 30 : null),
      estimateMin: est ? Math.max(1, Math.min(1440, Number(est))) : null, deadline: deadline ? deadlineIso(deadline) : null,
      categoryId: categoryId || null, projectId: projectId || null, habitId: habitId || null, big3,
    };
    if (s == null) input.endMin = null;
    if (!isSeriesInstance) input.recurrence = recurrence;
    setBusy(true); setErr(null);
    try { await onSave(input, task?.id); onClose(); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };

  const del = async (scope: "one" | "series") => {
    if (!task) return;
    setBusy(true);
    try { await onDelete(task, scope); onClose(); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };

  const footer = delAsk && task ? (
    <div className="ts-del-choice" style={{ width: "100%" }}>
      <div className="ts-hint">{tr("این کار تکراریه. کدوم رو حذف کنم؟", "This task repeats. Delete which?")}</div>
      <div className="ts-field-row">
        <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => del("one")}>{tr("فقط همین روز", "Only this one")}</button>
        <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => del("series")}>{tr("همه‌ی تکرارها", "Whole series")}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDelAsk(false)}>{tr("انصراف", "Cancel")}</button>
      </div>
    </div>
  ) : (
    <>
      {task && (
        <button type="button" className="btn btn-ghost btn-icon" disabled={busy} onClick={() => (isSeriesInstance ? setDelAsk(true) : void del("one"))} aria-label={tr("حذف کار", "Delete task")}><Trash2 size={18} /></button>
      )}
      <span className="ts-spacer" />
      <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
      <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy} onClick={submit}>{busy && <Spinner size={16} />}{task ? tr("ذخیره", "Save") : tr("افزودن کار", "Add task")}</button>
    </>
  );

  return (
    <TsSheet open={open} onClose={onClose} title={task ? tr("ویرایش کار", "Edit task") : tr("کار جدید", "New task")} footer={footer} wide>
      <div className="ts-field">
        <label htmlFor="tsf-title">{tr("عنوان", "Title")}</label>
        <input id="tsf-title" className="wsearch-newform-name" value={title} maxLength={140} autoFocus={!task} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void submit(); } }} placeholder={tr("چی باید انجام بشه؟", "What needs doing?")} />
      </div>
      <div className="ts-field">
        <label>{tr("اولویت", "Priority")}</label>
        <SegmentedTabs ariaLabel={tr("اولویت", "Priority")} options={[{ value: "2", label: tr("زیاد", "High") }, { value: "1", label: tr("متوسط", "Medium") }, { value: "0", label: tr("کم", "Low") }]} active={String(priority)} onChange={(v) => setPriority(Number(v) as TsPriority)} />
      </div>
      <div className="ts-field">
        <label>{tr("روز", "Day")}</label>
        <DateField value={d} onChange={setD} today={today} title={tr("روز کار", "Task day")} />
      </div>
      <div className="ts-field-row">
        <div className="ts-field"><label>{tr("شروع", "Start")}</label><TimeInput value={start} onChange={setStart} /></div>
        <div className="ts-field"><label>{tr("پایان", "End")}</label><TimeInput value={end} onChange={setEnd} /></div>
        <div className="ts-field"><label>{tr("تخمین (دقیقه)", "Estimate (min)")}</label><NumberInput className="wsearch-newform-name" value={est} onChange={setEst} min={1} max={1440} placeholder="45" /></div>
      </div>
      <div className="ts-field">
        <label>{tr("موعد", "Deadline")}</label>
        <DateField value={deadline} onChange={setDeadline} allowEmpty today={today} title={tr("موعد انجام", "Deadline")} />
      </div>
      <div className="ts-field-row">
        <div className="ts-field">
          <label htmlFor="tsf-cat">{tr("دسته", "Category")}</label>
          <select id="tsf-cat" className="wsearch-newform-name" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{tr("بدون دسته", "No category")}</option>
            {catOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {projects.filter((p) => !p.archived).length > 0 && (
          <div className="ts-field">
            <label htmlFor="tsf-prj">{tr("پروژه", "Project")}</label>
            <select id="tsf-prj" className="wsearch-newform-name" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">{tr("بدون پروژه", "No project")}</option>
              {projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
        {habits.filter((h) => !h.archived).length > 0 && (
          <div className="ts-field">
            <label htmlFor="tsf-hab"><Flame size={12} /> {tr("وصل به عادت", "Linked habit")}</label>
            <select id="tsf-hab" className="wsearch-newform-name" value={habitId} onChange={(e) => setHabitId(e.target.value)}>
              <option value="">{tr("بدون عادت", "No habit")}</option>
              {habits.filter((h) => !h.archived).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </div>
        )}
      </div>
      <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setCatMan((v) => !v)} aria-expanded={catMan}><Settings2 size={15} />{tr("مدیریت دسته‌ها", "Manage categories")}</button>
      {catMan && <TsCategoryManager categories={categories} onChange={onCategories} />}

      {isSeriesInstance ? (
        <div className="ts-hint">{tr("این کار تکراریه؛ تغییرها فقط روی همین روز اعمال می‌شن.", "This task repeats; changes apply to this day only.")}</div>
      ) : (
        <div className="ts-field">
          <label>{tr("تکرار", "Repeat")}</label>
          <SegmentedTabs<RecKind> ariaLabel={tr("تکرار", "Repeat")} options={[{ value: "none", label: tr("نه", "None") }, { value: "daily", label: tr("روزانه", "Daily") }, { value: "weekly", label: tr("هفتگی", "Weekly") }, { value: "monthly", label: tr("ماهانه", "Monthly") }]} active={recKind} onChange={setRecKind} />
          {recKind === "daily" && <div className="ts-field-row ts-rec-days"><div className="ts-field"><label>{tr("هر چند روز؟", "Every N days")}</label><NumberInput className="wsearch-newform-name" value={every} onChange={setEvery} min={1} max={365} /></div></div>}
          {recKind === "weekly" && (
            <div className="ts-daychips ts-rec-days" role="group" aria-label={tr("روزهای هفته", "Weekdays")}>
              {(en ? WD_EN : WD_FA).map((w, i) => <button key={i} type="button" className={`ts-daychip${wdays.includes(i) ? " is-on" : ""}`} aria-pressed={wdays.includes(i)} onClick={() => setWdays((a) => (a.includes(i) ? a.filter((x) => x !== i) : [...a, i]))}>{w}</button>)}
            </div>
          )}
          {recKind === "monthly" && <div className="ts-field-row ts-rec-days"><div className="ts-field"><label>{tr("روز ماه", "Day of month")}</label><NumberInput className="wsearch-newform-name" value={mday} onChange={setMday} min={1} max={31} /></div></div>}
        </div>
      )}

      <TickOption checked={big3} onChange={setBig3}>{tr("جزو سه کار اصلی امروز", "One of today's Big 3")}</TickOption>
      <div className="ts-field">
        <label htmlFor="tsf-notes">{tr("توضیح", "Notes")}</label>
        <textarea id="tsf-notes" className="wsearch-newform-name" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {err && <div className="ts-error" role="alert">{err}</div>}
    </TsSheet>
  );
}
