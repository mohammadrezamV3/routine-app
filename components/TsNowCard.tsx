"use client";

import "./ts-today.css";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Play, Square } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { TsSheet } from "@/components/TsSheet";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { playChime, primeAudio } from "@/lib/timesheet/chime";
import { nextBreak, progress, remainingSec } from "@/lib/timesheet/pomodoro";
import { errMsg, notifyTimerChanged, startTimer, stopTimer, useNow, useTsBase } from "@/lib/timesheet/timerStore";
import { elapsedSec, fmtHM, fmtHMS, fmtMS } from "@/lib/timesheet/timeUtil";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsCategory, TsDayPayload, TsTask } from "@/lib/timesheet/types";
import type { FocusLive } from "@/components/TsFocusMode";

const TsFocusMode = dynamic(() => import("@/components/TsFocusMode").then((m) => m.TsFocusMode), { ssr: false });

const DEFAULT_POMO = { focusMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4 };

// کارت «الان»: تایمر در حال اجرا (کار یا پومودورو) یا دعوت به شروع. شروع با انتخاب یکی از کارهای امروز یا بدون کار.
export function TsNowCard({ data, tasks, categories, onChanged }: { data: TsDayPayload; tasks: TsTask[]; categories: TsCategory[]; onChanged: () => void }) {
  const base = useTsBase();
  const run = base.loaded ? base.running : data.running;
  const pomo = data.settings.pomodoro ?? DEFAULT_POMO;
  const isPomo = !!run && run.source === "POMODORO" && !!run.plannedMin && (run.kind === "FOCUS" || run.kind === "BREAK");
  const now = useNow(!!run, isPomo ? 500 : 1000);
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [immersive, setImmersive] = useState(false);
  const [done, setDone] = useState<{ breakMin: number; long: boolean } | null>(null);
  const handled = useRef<string | null>(null);

  // تغییر تایمر از جای دیگه (تب دیگه، دکمه‌ی پخش کار) روز رو بی‌صدا تازه می‌کنه
  const lastId = useRef<string | null>(run?.id ?? null);
  useEffect(() => {
    const id = run?.id ?? null;
    if (lastId.current !== id) { lastId.current = id; onChanged(); }
  }, [run?.id, onChanged]);

  const taskOf = (id: string | null | undefined) => (id ? [...tasks, ...base.tasks].find((t) => t.id === id) : undefined);
  const completedFocus = useMemo(() => data.entries.filter((e) => e.kind === "FOCUS" && e.completed && e.endedAt).length, [data.entries]);
  const rem = isPomo ? remainingSec(run!.startedAt, run!.plannedMin!, now) : 0;

  // پایان خودکار پومودورو وقتی شمارش به صفر می‌رسه
  useEffect(() => {
    if (!isPomo || rem > 0 || handled.current === run!.id) return;
    handled.current = run!.id;
    const e = run!;
    const live = (Date.now() - Date.parse(e.startedAt)) / 1000 - e.plannedMin! * 60 < 15;
    void (async () => {
      try {
        await stopTimer(true);
        if (!live) await tsApi.updateEntry(e.id, { endedAt: new Date(Date.parse(e.startedAt) + e.plannedMin! * 60000).toISOString() }).catch(() => {});
        if (live) playChime();
        if (e.kind === "FOCUS") { const nb = nextBreak(completedFocus + 1, pomo); setDone({ breakMin: nb.min, long: !!nb.long }); } else setDone(null);
        setImmersive(false);
        notifyTimerChanged(); onChanged();
      } catch (er) { setErr(errMsg(er, tr("ثبت پایان انجام نشد", "Could not record the end"))); }
    })();
  }, [isPomo, rem, run, completedFocus, pomo, onChanged]);

  useEffect(() => {
    if (!isPomo) return;
    const prev = document.title;
    document.title = `${fmtMS(rem)} · ${run!.kind === "FOCUS" ? tr("تمرکز", "Focus") : tr("استراحت", "Break")}`;
    return () => { document.title = prev; };
  }, [isPomo, rem, run]);

  const go = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setErr(null);
    try { await fn(); onChanged(); } catch (e) { setErr(errMsg(e, tr("انجام نشد", "Failed"))); }
    setBusy(null);
  };
  const startWork = (t: TsTask | null) => go("start", async () => {
    await startTimer({ kind: "WORK", taskId: t?.id ?? null, categoryId: t?.categoryId ?? null, projectId: t?.projectId ?? null, plannedMin: t?.estimateMin ?? null, source: "TIMER" });
    setPick(false);
  });
  const startPomo = (kind: "FOCUS" | "BREAK", min: number) => go("pomo", async () => {
    primeAudio(); setDone(null);
    await startTimer({ kind, source: "POMODORO", plannedMin: min, taskId: null });
    if (kind === "FOCUS") setImmersive(true);
  });
  const stop = (completed: boolean) => go("stop", async () => { handled.current = run?.id ?? null; await stopTimer(completed); setImmersive(false); if (completed && run?.kind === "FOCUS") { const nb = nextBreak(completedFocus + 1, pomo); setDone({ breakMin: nb.min, long: !!nb.long }); } });

  const task = taskOf(run?.taskId);
  const cat = categories.find((c) => c.id === (run?.categoryId ?? task?.categoryId));
  const title = task?.title || run?.note || cat?.name || (run?.kind === "FOCUS" ? tr("تمرکز", "Focus") : run?.kind === "BREAK" ? tr("استراحت", "Break") : tr("کار", "Work"));
  const elapsed = run ? elapsedSec(run.startedAt, now) : 0;
  const planned = run?.plannedMin ?? task?.estimateMin ?? null;
  const pct = isPomo ? progress(run!.startedAt, run!.plannedMin!, now) : planned ? Math.min(1, elapsed / 60 / planned) : 0;
  const cycleDone = (() => { const c = completedFocus; const m = c % pomo.longEvery; return run?.kind === "BREAK" && c > 0 && m === 0 ? pomo.longEvery : m; })();
  const live: FocusLive | null = isPomo ? { kind: run!.kind as "FOCUS" | "BREAK", startedAt: run!.startedAt, plannedMin: run!.plannedMin!, label: title, cycleDone, longEvery: pomo.longEvery } : null;
  const open = tasks.filter((t) => t.status !== "DONE" && !t.isTemplate);

  return (
    <section className="ts-card ts-now" data-state={run ? (isPomo ? "pomo" : "run") : "idle"} aria-label={tr("الان", "Now")}>
      {run ? (
        <>
          <div className="ts-now-tag"><i className="ts-live-dot" />{isPomo ? (run.kind === "FOCUS" ? tr("در حال تمرکز", "Focusing") : tr("استراحت", "On break")) : tr("در حال کار روی", "Working on")}</div>
          <div className="ts-now-title">{title}</div>
          <div className="ts-now-row">
            <b className="ts-now-clock ts-num" role="timer" aria-live="off">{isPomo ? fmtMS(rem) : fmtHMS(elapsed)}</b>
            <div className="ts-now-btns">
              {isPomo && live && <button type="button" className="btn btn-outline" onClick={() => setImmersive(true)}>{tr("حالت تمرکز", "Focus mode")}</button>}
              <button type="button" className={`btn btn-primary btn-lg${busy === "stop" ? " is-loading" : ""}`} disabled={!!busy} onClick={() => stop(true)}>
                {busy === "stop" ? <Spinner size={16} /> : <Square size={15} />}{isPomo ? (run.kind === "FOCUS" ? tr("پایان", "Finish") : tr("رد کردن", "Skip")) : tr("توقف", "Stop")}
              </button>
            </div>
          </div>
          {(isPomo || planned) && (
            <>
              <div className="ts-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}><i style={{ inlineSize: `${pct * 100}%` }} /></div>
              <div className="ts-now-foot ts-num">
                <span>{isPomo ? tr(`${run.plannedMin} دقیقه`, `${run.plannedMin} min`) : tr(`تخمین ${fmtHM(planned!)}`, `Estimate ${fmtHM(planned!)}`)}</span>
                <span>{tr(`تا الان ${fmtHM(elapsed / 60)}`, `So far ${fmtHM(elapsed / 60)}`)}</span>
              </div>
            </>
          )}
          {isPomo && run.kind === "FOCUS" && <button type="button" className="btn btn-ghost btn-sm ts-now-aux" disabled={!!busy} onClick={() => stop(false)}>{tr("رها کردن", "Abandon")}</button>}
        </>
      ) : (
        <>
          <div className="ts-now-ask">{done ? tr("آفرین، یک جلسه‌ی تمرکز کامل شد.", "Nice, a focus session is complete.") : tr("الان روی چی کار می‌کنی؟", "What are you working on?")}</div>
          <div className="ts-now-idle-btns">
            {done
              ? <button type="button" className="btn btn-primary btn-lg ts-grow" disabled={!!busy} onClick={() => startPomo("BREAK", done.breakMin)}>{done.long ? tr(`استراحت بلند ${done.breakMin} دقیقه`, `Long break ${done.breakMin} min`) : tr(`استراحت ${done.breakMin} دقیقه`, `Break ${done.breakMin} min`)}</button>
              : <button type="button" className="btn btn-primary btn-lg ts-grow" disabled={!!busy} onClick={() => setPick(true)}><Play size={17} fill="currentColor" />{tr("شروع", "Start")}</button>}
            <button type="button" className={`btn btn-ghost btn-lg${busy === "pomo" ? " is-loading" : ""}`} disabled={!!busy} onClick={() => startPomo("FOCUS", pomo.focusMin)}>
              {busy === "pomo" && <Spinner size={16} />}{tr(`تمرکز ${pomo.focusMin}`, `Focus ${pomo.focusMin}`)}
            </button>
          </div>
        </>
      )}
      {err && <div className="ts-error" role="alert">{err}</div>}

      <TsSheet open={pick} onClose={() => setPick(false)} title={tr("روی چی کار می‌کنی؟", "What are you working on?")}>
        <div className="ts-picks">
          <button type="button" className="ts-pick" disabled={!!busy} onClick={() => void startWork(null)}>
            <i className="ts-dot" style={{ ["--c" as string]: "var(--muted2)" }} /><span>{tr("بدون کار، فقط زمان", "No task, just time")}</span>
          </button>
          {open.map((t) => (
            <button key={t.id} type="button" className="ts-pick" disabled={!!busy} onClick={() => void startWork(t)}>
              <i className="ts-dot" style={{ ["--c" as string]: tsColorVar(categories.find((c) => c.id === t.categoryId)?.color) }} />
              <span>{t.title}</span>
              {t.estimateMin ? <small className="ts-num">{fmtHM(t.estimateMin)}</small> : null}
            </button>
          ))}
        </div>
      </TsSheet>
      {immersive && live && <TsFocusMode live={live} onExit={() => setImmersive(false)} onFinish={() => void stop(true)} onAbandon={() => void stop(false)} />}
    </section>
  );
}
