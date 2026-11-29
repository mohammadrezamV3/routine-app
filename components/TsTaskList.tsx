"use client";

import "./ts-tasks.css";
import { useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, CalendarClock, ChevronDown, Flame, ListChecks, MoreHorizontal, Play, Repeat, Star, Target, Trash2 } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { TickButton } from "@/components/TickButton";
import { isEn, tr } from "@/lib/i18n";
import { fmtClock, fmtClockEnd, fmtDur, groupTasks, isoDayOf, jalaliLabel, nextStatus, PRIORITY_LABEL } from "@/lib/timesheet/planUtil";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsCategory, TsHabit, TsStatus, TsTask } from "@/lib/timesheet/types";

export const statusLabel = (s: TsStatus) => s === "TODO" ? tr("برای انجام", "To do") : s === "DOING" ? tr("در حال انجام", "In progress") : s === "DONE" ? tr("انجام شد", "Done") : tr("جا موند", "Missed");
const PRIO_VAR = ["var(--muted2)", "var(--ts-c-amber)", "var(--ts-c-rose)"];

export function TsTaskRow({ t, cat, habit, first, last, onTick, onStatus, onOpen, onTimer, onMove, onBig3, onSchedule, onDelete, running }: {
  t: TsTask; cat?: TsCategory; habit?: TsHabit; first: boolean; last: boolean; running: boolean;
  onTick: (t: TsTask) => void; onStatus: (t: TsTask, s: TsStatus) => void; onOpen: (t: TsTask) => void; onTimer: (t: TsTask) => void;
  onMove: (t: TsTask, dir: -1 | 1) => void; onBig3: (t: TsTask) => void; onSchedule: (t: TsTask) => void; onDelete: (t: TsTask) => void;
}) {
  const [menu, setMenu] = useState(false);
  const en = isEn();
  const h = tr("س", "h"), m = tr("د", "m");
  const overdue = t.deadline && t.status !== "DONE" && new Date(t.deadline).getTime() < Date.now();
  return (
    <li className={`ts-trow${t.status === "DONE" ? " is-done" : ""}${t.status === "MISSED" ? " is-missed" : ""}`} onKeyDown={(e) => {
      if (e.altKey && e.key === "ArrowUp") { e.preventDefault(); onMove(t, -1); }
      if (e.altKey && e.key === "ArrowDown") { e.preventDefault(); onMove(t, 1); }
    }}>
      <TickButton checked={t.status === "DONE"} state={t.status === "MISSED" ? "missed" : "idle"} onToggle={() => onTick(t)} size={24} label={tr("انجام شد", "Done")} />
      <div className="ts-trow-main">
        <button type="button" className="ts-trow-title" onClick={() => onOpen(t)}>
          <i className="ts-dot" style={{ ["--c" as string]: PRIO_VAR[t.priority] }} title={PRIORITY_LABEL[t.priority][en ? 1 : 0]} />
          <span>{t.title}</span>
          {t.big3 && <Star size={13} className="ts-trow-star" aria-label="Big 3" />}
        </button>
        <div className="ts-trow-meta">
          <button type="button" className={`ts-chip ts-status is-${t.status.toLowerCase()}`} onClick={() => onStatus(t, nextStatus(t.status))} title={tr("تغییر وضعیت", "Change status")}>{statusLabel(t.status)}</button>
          {t.startMin != null && <span className="ts-chip is-plain ts-num"><CalendarClock />{fmtClock(t.startMin)}{t.endMin != null ? `-${fmtClockEnd(t.endMin)}` : ""}</span>}
          {(t.estimateMin || t.trackedMin > 0) && <span className="ts-chip is-plain ts-num">{fmtDur(t.trackedMin)}{t.estimateMin ? ` / ${fmtDur(t.estimateMin)}` : ""}</span>}
          {t.deadline && <span className={`ts-chip ${overdue ? "is-bad" : "is-plain"} ts-num`}><AlertTriangle />{jalaliLabel(isoDayOf(t.deadline), en)}</span>}
          {cat && <span className="ts-chip" style={{ ["--c" as string]: tsColorVar(cat.color) }}>{cat.name}</span>}
          {habit && <span className="ts-chip is-plain"><Flame />{habit.name}</span>}
          {(t.recurrence || t.parentId) && <span className="ts-chip is-plain" title={tr("تکراری", "Recurring")}><Repeat /></span>}
          {t.carriedFromDay && <span className="ts-chip is-warn ts-num">{tr("منتقل‌شده", "Carried")}</span>}
        </div>
      </div>
      <div className="ts-trow-acts">
        {t.status !== "DONE" && (
          <button type="button" className={`btn btn-ghost btn-icon btn-sm${running ? " is-running" : ""}`} onClick={() => onTimer(t)} aria-label={tr("شروع تایمر", "Start timer")} title={tr("شروع تایمر", "Start timer")}>
            {running ? <i className="ts-live-dot" /> : <Play size={15} />}
          </button>
        )}
        <SmartLink href={`/timesheet/focus?task=${t.id}`} className="btn btn-ghost btn-icon btn-sm ts-hide-sm" aria-label={tr("تمرکز روی این", "Focus on this")} title={tr("تمرکز روی این", "Focus on this")}><Target size={15} /></SmartLink>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label={tr("بیشتر", "More")}><MoreHorizontal size={16} /></button>
      </div>
      {menu && (
        <div className="ts-trow-menu" role="menu">
          {t.startMin == null && t.status !== "DONE" && <button type="button" className="btn btn-tonal btn-sm" onClick={() => { setMenu(false); onSchedule(t); }}><CalendarClock size={14} />{tr("بذار توی رود", "Put on the river")}</button>}
          <button type="button" className="btn btn-tonal btn-sm" onClick={() => { setMenu(false); onBig3(t); }}><Star size={14} />{t.big3 ? tr("برداشتن از سه کار اصلی", "Remove from Big 3") : tr("بذار توی سه کار اصلی", "Add to Big 3")}</button>
          <SmartLink href={`/timesheet/focus?task=${t.id}`} className="btn btn-tonal btn-sm"><Target size={14} />{tr("تمرکز روی این", "Focus on this")}</SmartLink>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={first} onClick={() => onMove(t, -1)} aria-label={tr("بالاتر", "Move up")}><ArrowUp size={15} /></button>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={last} onClick={() => onMove(t, 1)} aria-label={tr("پایین‌تر", "Move down")}><ArrowDown size={15} /></button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => { setMenu(false); onDelete(t); }}><Trash2 size={14} />{tr("حذف", "Delete")}</button>
        </div>
      )}
    </li>
  );
}

type Handlers = Omit<Parameters<typeof TsTaskRow>[0], "t" | "cat" | "habit" | "first" | "last" | "running">;

export function TsTaskList({ tasks, categories, habits, runningTaskId, filterCat, onFilterCat, overdue, onCarry, carryLabel, ...h }: Handlers & {
  tasks: TsTask[]; categories: TsCategory[]; habits: TsHabit[]; runningTaskId: string | null; filterCat: string | null; onFilterCat: (id: string | null) => void;
  overdue: TsTask[]; onCarry: (ids: string[]) => void; carryLabel: string;
}) {
  const [doneOpen, setDoneOpen] = useState(false);
  const [ovOpen, setOvOpen] = useState(false);
  const visible = filterCat ? tasks.filter((t) => t.categoryId === filterCat) : tasks;
  const g = groupTasks(visible);
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  const hab = (id: string | null) => habits.find((x) => x.id === id);
  const order = [...g.big3, ...g.scheduled, ...g.unscheduled];
  const rows = (list: TsTask[]) => list.map((t) => {
    const idx = order.findIndex((x) => x.id === t.id);
    return <TsTaskRow key={t.id} t={t} cat={cat(t.categoryId)} habit={hab(t.habitId)} first={idx <= 0} last={idx < 0 || idx === order.length - 1} running={runningTaskId === t.id} {...h} />;
  });
  const used = categories.filter((c) => !c.archived && tasks.some((t) => t.categoryId === c.id));
  const open = g.big3.length + g.scheduled.length + g.unscheduled.length;
  return (
    <section className="ts-card ts-tasks ts-rise" style={{ ["--i" as string]: 3 }}>
      <h2 className="ts-section-title"><ListChecks />{tr("کارهای امروز", "Tasks")}<span className="ts-count ts-num">{g.done.length}/{visible.length}</span></h2>

      {overdue.length > 0 && (
        <div className="ts-overdue" role="status">
          <div className="ts-overdue-row">
            <AlertTriangle size={16} />
            <span>{tr(`${overdue.length} کار از روزهای قبل مونده`, `${overdue.length} unfinished from earlier days`)}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOvOpen((v) => !v)} aria-expanded={ovOpen}>{ovOpen ? tr("بستن", "Hide") : tr("دیدن", "Show")}</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onCarry(overdue.map((t) => t.id))}>{carryLabel}</button>
          </div>
          {ovOpen && (
            <ul className="ts-overdue-list">
              {overdue.map((t) => (
                <li key={t.id}>
                  <span className="ts-overdue-t">{t.title}</span>
                  <span className="ts-num ts-hint">{t.day ? jalaliLabel(t.day, isEn()) : ""}</span>
                  <button type="button" className="btn btn-tonal btn-sm" onClick={() => onCarry([t.id])}>{tr("انتقال", "Move")}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {used.length > 1 && (
        <div className="ts-chips ts-filter" role="group" aria-label={tr("فیلتر دسته", "Category filter")}>
          <button type="button" className={`ts-chip${filterCat == null ? " is-on" : ""}`} style={{ ["--c" as string]: "var(--accent)" }} onClick={() => onFilterCat(null)}>{tr("همه", "All")}</button>
          {used.map((c) => (
            <button key={c.id} type="button" className={`ts-chip${filterCat === c.id ? " is-on" : ""}`} style={{ ["--c" as string]: tsColorVar(c.color) }} onClick={() => onFilterCat(filterCat === c.id ? null : c.id)}>{c.name}</button>
          ))}
        </div>
      )}

      {visible.length === 0 && <div className="ts-empty">{tr("هنوز کاری برای این روز نداری. با دکمه‌ی + یا Ctrl K یک کار اضافه کن.", "No tasks yet. Add one with + or Ctrl K.")}</div>}

      {g.big3.length > 0 && <Group title={tr("سه کار اصلی", "Big 3")}>{rows(g.big3)}</Group>}
      {g.scheduled.length > 0 && <Group title={tr("زمان‌دار", "Scheduled")}>{rows(g.scheduled)}</Group>}
      {g.unscheduled.length > 0 && <Group title={tr("بدون ساعت", "Unscheduled")}>{rows(g.unscheduled)}</Group>}
      {open === 0 && g.done.length > 0 && <div className="ts-empty">{tr("همه‌ی کارها انجام شد. دمت گرم!", "All done. Nice work!")}</div>}
      {g.done.length > 0 && (
        <div className="ts-group">
          <button type="button" className="ts-group-toggle" onClick={() => setDoneOpen((v) => !v)} aria-expanded={doneOpen}>
            <ChevronDown size={15} className={doneOpen ? "is-open" : ""} />{tr("انجام شده", "Done")}<span className="ts-num">{g.done.length}</span>
          </button>
          {doneOpen && <ul className="ts-tlist">{g.done.map((t) => <TsTaskRow key={t.id} t={t} cat={cat(t.categoryId)} habit={hab(t.habitId)} first last running={false} {...h} />)}</ul>}
        </div>
      )}
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="ts-group">
      <div className="ts-group-title">{title}</div>
      <ul className="ts-tlist">{children}</ul>
    </div>
  );
}
