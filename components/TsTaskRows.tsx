"use client";

import { useState } from "react";
import { ChevronDown, Play, Star } from "lucide-react";
import { TickButton } from "@/components/TickButton";
import { tr } from "@/lib/i18n";
import { fmtClock, fmtClockEnd } from "@/lib/timesheet/planUtil";
import { doneTasks, orderOpenTasks } from "@/lib/timesheet/todayList";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsCategory, TsTask } from "@/lib/timesheet/types";

function Row({ t, cat, running, onTick, onOpen, onTimer }: {
  t: TsTask; cat?: TsCategory; running: boolean; onTick: (t: TsTask) => void; onOpen: (t: TsTask) => void; onTimer: (t: TsTask) => void;
}) {
  const done = t.status === "DONE";
  const time = running ? tr("در حال انجام", "In progress") : t.startMin != null ? `${fmtClock(t.startMin)} - ${fmtClockEnd(t.endMin ?? t.startMin + (t.estimateMin || 30))}` : tr("بدون ساعت", "No time");
  return (
    <li className={`ts-row${done ? " is-done" : ""}${running ? " is-running" : ""}`}>
      <TickButton checked={done} state={t.status === "MISSED" ? "missed" : "idle"} onToggle={() => onTick(t)} size={26} label={tr("انجام شد", "Done")} />
      <button type="button" className="ts-row-main" onClick={() => onOpen(t)}>
        <span className="ts-row-title">{t.title}</span>
        <span className="ts-row-meta">
          <i className="ts-dot" style={{ ["--c" as string]: tsColorVar(cat?.color) }} />
          <span className={t.startMin != null || running ? "ts-num" : ""}>{time}</span>
        </span>
      </button>
      {t.big3 && <Star size={17} className="ts-row-star" fill="currentColor" aria-label={tr("مهم", "Important")} role="img" />}
      {!done && (
        <button type="button" className="btn btn-ghost btn-icon btn-sm ts-row-play" onClick={() => onTimer(t)} aria-label={running ? tr("توقف زمان", "Stop timer") : tr("شروع زمان", "Start timer")}>
          {running ? <i className="ts-live-dot" /> : <Play size={14} fill="currentColor" />}
        </button>
      )}
    </li>
  );
}

// فهرست ساده‌ی امروز: کارهای باز، «انجام شده» جمع‌شده، یک خط برای کارهای مانده از روزهای قبل
export function TsTaskRows({ tasks, categories, runningTaskId, overdueCount, onCarry, onTick, onOpen, onTimer }: {
  tasks: TsTask[]; categories: TsCategory[]; runningTaskId: string | null; overdueCount: number; onCarry: () => void;
  onTick: (t: TsTask) => void; onOpen: (t: TsTask) => void; onTimer: (t: TsTask) => void;
}) {
  const [doneOpen, setDoneOpen] = useState(false);
  const open = orderOpenTasks(tasks);
  const done = doneTasks(tasks);
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  const row = (t: TsTask) => <Row key={t.id} t={t} cat={cat(t.categoryId)} running={runningTaskId === t.id} onTick={onTick} onOpen={onOpen} onTimer={onTimer} />;
  return (
    <div className="ts-rows">
      {overdueCount > 0 && (
        <button type="button" className="ts-link ts-overdue" onClick={onCarry}>
          {tr(`${overdueCount} کار از روزهای قبل مونده`, `${overdueCount} unfinished from earlier days`)} <b>{tr("انتقال به امروز", "Move to today")}</b>
        </button>
      )}
      {open.length === 0 && done.length === 0 && <div className="ts-empty">{tr("هنوز کاری برای این روز نداری. بالا بنویس و + بزن.", "No tasks yet. Type above and press +.")}</div>}
      {open.length === 0 && done.length > 0 && <div className="ts-empty">{tr("همه‌ی کارها انجام شد. دمت گرم!", "All done. Nice work!")}</div>}
      {open.length > 0 && <ul className="ts-rowlist">{open.map(row)}</ul>}
      {done.length > 0 && (
        <div className="ts-group">
          <button type="button" className="ts-group-toggle" onClick={() => setDoneOpen((v) => !v)} aria-expanded={doneOpen}>
            <ChevronDown size={15} className={doneOpen ? "is-open" : ""} />{tr("انجام شده", "Done")}<span className="ts-num">{done.length}</span>
          </button>
          {doneOpen && <ul className="ts-rowlist">{done.map(row)}</ul>}
        </div>
      )}
    </div>
  );
}
