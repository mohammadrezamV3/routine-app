"use client";

import { ChevronLeft } from "lucide-react";
import { kindLabel } from "./TsStartSheet";
import { tr } from "@/lib/i18n";
import { clockOf, colorVar, entryMin, fmtHM, stripSegments } from "@/lib/timesheet/timeUtil";
import type { TsCategory, TsTask, TsTimeEntry } from "@/lib/timesheet/types";

type Meta = { categories: TsCategory[]; tasks: TsTask[] };

/** نوار زمانی یک روز: هر سابقه یک قطعه به رنگ دسته (استراحت راه‌راه) */
export function TsStrip({ entries, day, categories, now }: { entries: TsTimeEntry[]; day: string; categories: TsCategory[]; now: number }) {
  const segs = stripSegments(entries, day, 0, 1440, now);
  return (
    <div className="tst-strip" role="img" aria-label={tr("نوار زمانی روز", "Day timeline")}>
      <div className="tst-strip-track">
        {segs.map((s) => {
          const cat = categories.find((c) => c.id === s.categoryId);
          return <span key={s.id} className={`tst-strip-seg${s.kind === "BREAK" ? " is-break" : ""}${s.running ? " is-run" : ""}`} style={{ insetInlineStart: `${s.left}%`, inlineSize: `${s.width}%`, "--c": colorVar(cat?.color) } as React.CSSProperties} />;
        })}
      </div>
      <div className="tst-strip-ruler" aria-hidden dir="ltr">
        {[0, 6, 12, 18, 24].map((h) => <span key={h} style={{ insetInlineStart: `${(h / 24) * 100}%` }}>{h}</span>)}
      </div>
    </div>
  );
}

export function TsEntryRow({ e, meta, now, onOpen }: { e: TsTimeEntry; meta: Meta; now: number; onOpen: (e: TsTimeEntry) => void }) {
  const cat = meta.categories.find((c) => c.id === e.categoryId);
  const task = e.taskId ? meta.tasks.find((t) => t.id === e.taskId) : null;
  const title = task?.title || e.note || cat?.name || kindLabel(e.kind);
  return (
    <button type="button" className={`tst-entry${e.kind === "BREAK" ? " is-break" : ""}`} onClick={() => onOpen(e)} style={{ "--c": colorVar(cat?.color) } as React.CSSProperties}>
      <span className="tst-entry-bar" aria-hidden />
      <span className="tst-entry-main">
        <b>{title}</b>
        <span className="tst-entry-sub">
          <span className="tst-chip-kind" data-kind={e.kind}>{kindLabel(e.kind)}</span>
          {cat && <span>{cat.name}</span>}
          <span dir="ltr">{clockOf(e.startedAt)} - {e.endedAt ? clockOf(e.endedAt) : tr("الان", "now")}</span>
        </span>
      </span>
      <span className="tst-entry-dur" dir="ltr">{fmtHM(entryMin(e, now))}</span>
      <ChevronLeft size={16} className="dir-flip tst-entry-go" aria-hidden />
    </button>
  );
}

export function TsEntryList({ entries, meta, now, onOpen }: { entries: TsTimeEntry[]; meta: Meta; now: number; onOpen: (e: TsTimeEntry) => void }) {
  if (!entries.length) return <div className="tst-empty">{tr("هنوز زمانی ثبت نشده", "No time logged yet")}</div>;
  return <div className="tst-entries">{entries.map((e) => <TsEntryRow key={e.id} e={e} meta={meta} now={now} onOpen={onOpen} />)}</div>;
}
