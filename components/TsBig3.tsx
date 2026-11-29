"use client";

import { useState } from "react";
import { Play, Plus, Star, X } from "lucide-react";
import { GradientRing, RING_AMBER, RING_BLUE, RING_GREEN } from "@/components/GradientRing";
import { TickButton } from "@/components/TickButton";
import { tr } from "@/lib/i18n";
import { fmtDur, taskProgress } from "@/lib/timesheet/planUtil";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsCategory, TsTask } from "@/lib/timesheet/types";

const GRADS = [RING_BLUE, RING_AMBER, RING_GREEN];

// سه مأموریت اصلی امروز: کارت بزرگ با حلقه‌ی پیشرفت (زمان ثبت‌شده به تخمین)
export function TsBig3({ big3, candidates, categories, onTick, onOpen, onPick, onUnpick, onNew, onTimer }: {
  big3: TsTask[]; candidates: TsTask[]; categories: TsCategory[];
  onTick: (t: TsTask) => void; onOpen: (t: TsTask) => void; onPick: (id: string) => void; onUnpick: (id: string) => void;
  onNew: () => void; onTimer: (t: TsTask) => void;
}) {
  const [picking, setPicking] = useState(false);
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  const slots = [0, 1, 2];
  const doneCount = big3.filter((t) => t.status === "DONE").length;
  return (
    <section className="ts-card ts-big3 ts-rise" style={{ ["--i" as string]: 1 }} aria-label={tr("سه کار اصلی امروز", "Big 3 for today")}>
      <h2 className="ts-section-title"><Star />{tr("سه کار اصلی امروز", "Big 3")}<span className="ts-count ts-num">{doneCount}/3</span></h2>
      <div className="ts-big3-grid">
        {slots.map((i) => {
          const t = big3[i];
          if (!t) {
            return (
              <button key={`e${i}`} type="button" className="ts-big3-empty" onClick={() => setPicking((v) => !v)} aria-expanded={picking}>
                <Plus size={20} />
                <span>{tr("انتخاب کار", "Pick a task")}</span>
              </button>
            );
          }
          const c = cat(t.categoryId);
          const p = taskProgress(t);
          const done = t.status === "DONE";
          return (
            <div key={t.id} className={`ts-big3-card${done ? " is-done" : ""}`} style={{ ["--c" as string]: tsColorVar(c?.color) }}>
              <GradientRing value={p} size={58} stroke={5} grad={GRADS[i]} className="ts-big3-ring">
                <TickButton checked={done} onToggle={() => onTick(t)} size={26} label={tr("انجام شد", "Done")} />
              </GradientRing>
              <button type="button" className="ts-big3-body" onClick={() => onOpen(t)}>
                <span className="ts-big3-title">{t.title}</span>
                <span className="ts-big3-meta ts-num">
                  {t.estimateMin ? `${fmtDur(t.trackedMin)} / ${fmtDur(t.estimateMin)}` : t.trackedMin ? fmtDur(t.trackedMin) : c?.name ?? tr("بدون تخمین", "No estimate")}
                </span>
              </button>
              <div className="ts-big3-acts">
                {!done && <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => onTimer(t)} aria-label={tr("شروع تایمر", "Start timer")}><Play size={15} /></button>}
                <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => onUnpick(t.id)} aria-label={tr("برداشتن از سه کار اصلی", "Remove from Big 3")}><X size={15} /></button>
              </div>
            </div>
          );
        })}
      </div>
      {picking && big3.length < 3 && (
        <div className="ts-big3-pick">
          <div className="ts-label">{tr("از کارهای امروز انتخاب کن", "Pick from today's tasks")}</div>
          <div className="ts-chips">
            {candidates.slice(0, 12).map((t) => (
              <button key={t.id} type="button" className="ts-chip" style={{ ["--c" as string]: tsColorVar(cat(t.categoryId)?.color) }} onClick={() => { onPick(t.id); if (big3.length >= 2) setPicking(false); }}>{t.title}</button>
            ))}
            <button type="button" className="ts-chip is-on" style={{ ["--c" as string]: "var(--accent)" }} onClick={() => { setPicking(false); onNew(); }}><Plus />{tr("کار جدید", "New task")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
