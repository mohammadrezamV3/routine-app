"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Play, Square, Target } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { LiveClock, LiveRing } from "@/components/TsLive";
import type { StartRoutineTask } from "@/components/TsStartSheet";
import { colorVar, errMsg, useMq } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsToday } from "@/lib/timesheet/types";

const TsGoalSheet = dynamic(() => import("@/components/TsGoalSheet").then((m) => m.TsGoalSheet), { ssr: false });
const TsStartSheet = dynamic(() => import("@/components/TsStartSheet").then((m) => m.TsStartSheet), { ssr: false });

// هیرو: حلقه‌ی هدف (ابتدا) + ساعت بزرگ زنده، دکمه‌ی شروع/توقف، آیکون هدف گوشه
export function TsTimerCard({ today, tasks, onChanged }: { today: TsToday; tasks: StartRoutineTask[]; onChanged: () => void }) {
  const run = today.running;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  // اندازه‌ی حلقه: موبایل جمع‌وجور (کوچک‌تر زیر 400px)، دسکتاپ هم‌اندازه‌ی حلقه‌ی هیرو داشبورد
  const desk = useMq("(min-width:1024px)");
  const tiny = useMq("(max-width:399px)");
  const ringSize = desk ? 176 : tiny ? 104 : 120;

  const groupColor = run?.groupId ? today.groups.find((g) => g.id === run.groupId)?.color ?? null : null;

  async function stop() {
    setBusy(true); setErr(null);
    try { await tsApi.stop(); onChanged(); } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  }

  return (
    <section className={`ts-card ts-hero th-hero${run ? " is-running" : " is-idle"}`}>
      {today.canWrite && (
        <button type="button" className="btn btn-ghost btn-icon btn-sm th-goalbtn" aria-label={tr("هدف روزانه", "Daily goal")} onClick={() => setGoalOpen(true)}>
          <Target size={18} aria-hidden />
        </button>
      )}
      <div className="th-top">
        <div className="th-ring"><LiveRing today={today} size={ringSize} /></div>
        {desk && (
          <dl className="th-stats">
            <div><dt>{tr("امروز", "Today")}</dt><dd className="ts-num">{fmtHM(today.totalMinutes)}</dd></div>
            <div><dt>{tr("هدف", "Goal")}</dt><dd className="ts-num">{today.goalMinutes ? fmtHM(today.goalMinutes) : "-"}</dd></div>
            {typeof today.weekMinutes === "number" && <div><dt>{tr("این هفته", "This week")}</dt><dd className="ts-num">{fmtHM(today.weekMinutes)}</dd></div>}
          </dl>
        )}
        <div className="th-main">
          <LiveClock run={run} />
          {run && (
            <div className="th-body">
              <p className="th-title">{run.title}</p>
              <div className="th-chips">
                {run.groupName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(groupColor) }}><i aria-hidden />{run.groupName}</span>}
                {run.projectName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(run.projectColor) }}><i aria-hidden />{run.projectName}</span>}
                {run.routineTitle && <span className="ts-chip is-plain">{tr("از روتین", "Routine")}: {run.routineTitle}</span>}
              </div>
            </div>
          )}
        </div>
        {run ? (
          <button type="button" className={`btn btn-danger btn-lg th-act${busy ? " is-loading" : ""}`} disabled={busy || !today.canWrite} onClick={stop}>
            {busy ? <Spinner size={18} label={null} /> : <Square size={16} fill="currentColor" aria-hidden />}{tr("توقف و ذخیره", "Stop and save")}
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-lg th-act th-start" disabled={!today.canWrite} onClick={() => setStartOpen(true)}>
            <Play size={16} fill="currentColor" aria-hidden />{tr("شروع", "Start")}
          </button>
        )}
      </div>

      {err && <p className="ts-error th-err" role="alert">{err}</p>}

      {goalOpen && <TsGoalSheet current={today.goalMinutes} onClose={() => setGoalOpen(false)} onSaved={() => { setGoalOpen(false); onChanged(); }} />}
      {startOpen && <TsStartSheet today={today} tasks={tasks} onClose={() => setStartOpen(false)} onStarted={() => { setStartOpen(false); onChanged(); }} />}
    </section>
  );
}
