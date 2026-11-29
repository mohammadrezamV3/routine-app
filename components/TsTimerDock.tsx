"use client";

// داک تایمر شناور تایم‌شیت (مالک: بخش زمان). layout تایم‌شیت این رو mount می‌کنه.
import "./ts-time.css";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Play, Square, Repeat } from "lucide-react";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";
import { elapsedSec, fmtHMS, colorVar } from "@/lib/timesheet/timeUtil";
import { errMsg, stopTimer, useNow, useTsBase } from "@/lib/timesheet/timerStore";
import { kindLabel } from "./TsStartSheet";

const TsStartSheet = dynamic(() => import("./TsStartSheet").then((m) => m.TsStartSheet), { ssr: false });

export default function TsTimerDock() {
  const base = useTsBase();
  const run = base.running;
  const now = useNow(!!run);
  const [sheet, setSheet] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!base.loaded || base.failed) return null;

  const stop = async () => {
    setStopping(true); setErr(null);
    try { await stopTimer(true); } catch (e) { setErr(errMsg(e, tr("توقف نشد", "Could not stop"))); }
    setStopping(false);
  };
  const cat = run ? base.categories.find((c) => c.id === run.categoryId) : null;
  const task = run?.taskId ? base.tasks.find((t) => t.id === run.taskId) : null;
  const label = task?.title || cat?.name || run?.note || kindLabel(run?.kind ?? "WORK");

  return (
    <>
      <div className={`tst-dock${run ? " is-run" : ""}`} role="region" aria-label={tr("تایمر", "Timer")} data-kind={run?.kind}>
        {run ? (
          <>
            <span className="tst-dock-dot" aria-hidden style={{ background: colorVar(cat?.color) }} />
            <span className="tst-dock-info">
              <b className="tst-dock-time" dir="ltr" aria-live="off">{fmtHMS(elapsedSec(run.startedAt, now))}</b>
              <span className="tst-dock-label">{kindLabel(run.kind)} · {label}</span>
            </span>
            <button type="button" className="btn btn-tonal btn-icon" onClick={() => setSheet(true)} aria-label={tr("تعویض", "Switch")} title={tr("تعویض", "Switch")}><Repeat size={16} /></button>
            <button type="button" className={`btn btn-danger btn-icon${stopping ? " is-loading" : ""}`} onClick={stop} disabled={stopping} aria-label={tr("توقف", "Stop")} title={tr("توقف", "Stop")}>
              {stopping ? <Spinner size={16} /> : <Square size={16} />}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary tst-dock-start" onClick={() => setSheet(true)} aria-label={tr("شروع تایمر", "Start timer")}>
            <Play size={16} /><span>{tr("تایمر", "Timer")}</span>
          </button>
        )}
        {err && <span className="tst-dock-err" role="alert">{err}</span>}
      </div>
      {sheet && <TsStartSheet open onClose={() => setSheet(false)} />}
    </>
  );
}
