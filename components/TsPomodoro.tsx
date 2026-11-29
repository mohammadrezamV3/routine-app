"use client";

import "./ts-focus.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Maximize2, Play, Settings2 } from "lucide-react";
import { GradientRing, RING_AMBER, RING_BLUE } from "./GradientRing";
import { NumberInput } from "./NumberInput";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { errMsg, notifyTimerChanged, startTimer, stopTimer, useNow, useTsBase } from "@/lib/timesheet/timerStore";
import { clockOf, colorVar, entryMin, fmtHM, fmtMS, todayIso } from "@/lib/timesheet/timeUtil";
import { nextBreak, peakRanges, progress, remainingSec } from "@/lib/timesheet/pomodoro";
import { playChime, primeAudio } from "@/lib/timesheet/chime";
import type { TsSettings, TsTimeEntry } from "@/lib/timesheet/types";
import type { FocusLive } from "./TsFocusMode";

const TsFocusMode = dynamic(() => import("./TsFocusMode").then((m) => m.TsFocusMode), { ssr: false });

type Pomo = TsSettings["pomodoro"];
const DEFAULT_POMO: Pomo = { focusMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4 };
const L = (min: number, max: number, fa: string, en: string) => ({ min, max, decimals: 0, fa, en });
const LIM = { focusMin: L(1, 180, "مدت تمرکز", "Focus length"), breakMin: L(1, 60, "استراحت کوتاه", "Short break"), longBreakMin: L(1, 120, "استراحت بلند", "Long break"), longEvery: L(2, 12, "تعداد جلسه تا استراحت بلند", "Sessions before long break") };

export function TsPomodoro() {
  const base = useTsBase();
  const pomo = base.settings?.pomodoro ?? DEFAULT_POMO;
  const [entries, setEntries] = useState<TsTimeEntry[]>([]);
  const [peak, setPeak] = useState<number[]>([]);
  const [taskId, setTaskId] = useState("");
  const [immersive, setImmersive] = useState(false);
  const [showSet, setShowSet] = useState(false);
  const [draft, setDraft] = useState<Record<keyof Pomo, string>>({ focusMin: "25", breakMin: "5", longBreakMin: "15", longEvery: "4" });
  const [savingSet, setSavingSet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ kind: "FOCUS" | "BREAK"; breakMin: number; long: boolean } | null>(null);
  const handled = useRef<string | null>(null);

  // تسک از آدرس (?task=id)
  useEffect(() => { try { const t = new URLSearchParams(location.search).get("task"); if (t) setTaskId(t); } catch { /* ignore */ } }, []);
  useEffect(() => { setDraft({ focusMin: String(pomo.focusMin), breakMin: String(pomo.breakMin), longBreakMin: String(pomo.longBreakMin), longEvery: String(pomo.longEvery) }); }, [pomo.focusMin, pomo.breakMin, pomo.longBreakMin, pomo.longEvery]);

  const load = useCallback(() => {
    const t = todayIso();
    tsApi.entries(t, t).then((r) => setEntries(r.slice().sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)))).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load, base.running?.id]);
  useEffect(() => { tsApi.report("week", todayIso()).then((r) => setPeak(r.focus.peakHours)).catch(() => {}); }, []);

  const run = base.running;
  const isPomo = !!run && run.source === "POMODORO" && !!run.plannedMin && (run.kind === "FOCUS" || run.kind === "BREAK");
  const other = !!run && !isPomo;
  const now = useNow(isPomo, 500);
  const focusEntries = useMemo(() => entries.filter((e) => e.kind === "FOCUS"), [entries]);
  const completedCount = focusEntries.filter((e) => e.completed && e.endedAt).length;
  const totalFocus = focusEntries.reduce((s, e) => s + entryMin(e, now), 0);
  const rem = isPomo ? remainingSec(run!.startedAt, run!.plannedMin!, now) : 0;
  const taskOf = (id: string | null) => (id ? base.tasks.find((t) => t.id === id) : undefined);

  // پایان خودکار: وقتی شمارش به صفر رسید جلسه کامل ثبت می‌شه (حتی اگه صفحه بعدا باز شده باشه، پایان به زمان برنامه‌ریزی‌شده برمی‌گرده)
  useEffect(() => {
    if (!isPomo || rem > 0 || handled.current === run!.id) return;
    handled.current = run!.id;
    const e = run!;
    const live = (Date.now() - Date.parse(e.startedAt)) / 1000 - e.plannedMin! * 60 < 15;
    void (async () => {
      try {
        await stopTimer(true);
        const plannedEnd = new Date(Date.parse(e.startedAt) + e.plannedMin! * 60000).toISOString();
        if (!live) await tsApi.updateEntry(e.id, { endedAt: plannedEnd }).catch(() => {});
        if (live) playChime();
        const count = e.kind === "FOCUS" ? completedCount + 1 : completedCount;
        const nb = nextBreak(count, pomo);
        setDone({ kind: e.kind as "FOCUS" | "BREAK", breakMin: nb.min, long: !!nb.long });
        setImmersive(false);
        notifyTimerChanged(); load();
      } catch (er) { setErr(errMsg(er, tr("ثبت پایان انجام نشد", "Could not record the end"))); }
    })();
  }, [isPomo, rem, run, completedCount, pomo, load]);

  // شمارش معکوس روی عنوان تب
  useEffect(() => {
    if (!isPomo) return;
    const prev = document.title;
    document.title = `${fmtMS(rem)} · ${run!.kind === "FOCUS" ? tr("تمرکز", "Focus") : tr("استراحت", "Break")}`;
    return () => { document.title = prev; };
  }, [isPomo, rem, run]);

  const begin = async (kind: "FOCUS" | "BREAK", min: number) => {
    setBusy(true); setErr(null); setDone(null); primeAudio();
    try {
      const t = kind === "FOCUS" ? taskOf(taskId || null) : null;
      await startTimer({ kind, source: "POMODORO", plannedMin: min, taskId: kind === "FOCUS" ? taskId || null : null, categoryId: t?.categoryId ?? null, projectId: t?.projectId ?? null });
      load();
    } catch (e) { setErr(errMsg(e, tr("شروع نشد", "Could not start"))); }
    setBusy(false);
  };
  const finish = async (completed: boolean) => {
    setBusy(true); setErr(null);
    try { handled.current = run?.id ?? null; await stopTimer(completed); setImmersive(false); if (completed && run?.kind === "FOCUS") { const nb = nextBreak(completedCount + 1, pomo); setDone({ kind: "FOCUS", breakMin: nb.min, long: !!nb.long }); } load(); }
    catch (e) { setErr(errMsg(e, tr("انجام نشد", "Failed"))); }
    setBusy(false);
  };
  const saveSet = async () => {
    const v = (k: keyof Pomo) => Math.round(Number(draft[k]));
    const next: Pomo = { focusMin: v("focusMin"), breakMin: v("breakMin"), longBreakMin: v("longBreakMin"), longEvery: v("longEvery") };
    if (Object.entries(next).some(([k, n]) => !Number.isFinite(n) || n < LIM[k as keyof Pomo].min || n > LIM[k as keyof Pomo].max)) return setErr(tr("عددها خارج از بازه‌ن", "Some numbers are out of range"));
    setSavingSet(true); setErr(null);
    try { await tsApi.saveSettings({ pomodoro: next }); notifyTimerChanged(); setShowSet(false); } catch (e) { setErr(errMsg(e, tr("ذخیره نشد", "Could not save"))); }
    setSavingSet(false);
  };
  const dirty = (Object.keys(draft) as (keyof Pomo)[]).some((k) => String(pomo[k]) !== draft[k]);

  const cycleDone = (() => { const c = completedCount; const m = c % pomo.longEvery; return run?.kind === "BREAK" && c > 0 && m === 0 ? pomo.longEvery : m; })();
  const liveInfo: FocusLive | null = isPomo ? { kind: run!.kind as "FOCUS" | "BREAK", startedAt: run!.startedAt, plannedMin: run!.plannedMin!, label: taskOf(run!.taskId)?.title || (run!.kind === "FOCUS" ? tr("تمرکز", "Focus") : tr("استراحت", "Break")), cycleDone, longEvery: pomo.longEvery } : null;
  const isFocus = run?.kind === "FOCUS";

  return (
    <div className="tsf-root">
      <section className="tsf-card tsf-stage" data-phase={isPomo ? run!.kind : "idle"}>
        <GradientRing value={isPomo ? progress(run!.startedAt, run!.plannedMin!, now) : 0} size={264} stroke={11} grad={isPomo && !isFocus ? RING_AMBER : RING_BLUE} className="tsf-bigring">
          <span className="tsf-center">
            <b className="tsf-clock" dir="ltr">{isPomo ? fmtMS(rem) : fmtMS(pomo.focusMin * 60)}</b>
            <span>{isPomo ? (isFocus ? tr("در حال تمرکز", "Focusing") : tr("استراحت", "On break")) : tr("آماده", "Ready")}</span>
          </span>
        </GradientRing>

        <div className="tsf-side">
          <div className="tsf-dots tsf-dots-lg" aria-label={tr("جلسه‌های این دور", "Sessions this cycle")}>
            {Array.from({ length: pomo.longEvery }, (_, i) => <i key={i} className={i < cycleDone ? "is-done" : ""} />)}
          </div>
          {isPomo && isFocus && taskOf(run!.taskId) && <div className="tsf-task">{taskOf(run!.taskId)!.title}</div>}
          {other && <div className="tsf-note" role="status">{tr("یک تایمر دیگه در حال اجراست؛ با شروع، جایگزینش می‌شه.", "Another timer is running; starting will replace it.")}</div>}
          {done && (
            <div className="tsf-note is-good" role="status">
              {done.kind === "FOCUS" ? tr("آفرین، یک جلسه‌ی تمرکز کامل شد.", "Nice, a focus session is complete.") : tr("استراحت تموم شد.", "Break is over.")}
            </div>
          )}
          <div className="tsf-launch">
            {!isPomo && (
              <label className="tsf-field"><span>{tr("تسک", "Task")}</span>
                <select className="wsearch-newform-name" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                  <option value="">{tr("بدون تسک", "No task")}</option>
                  {base.tasks.filter((t) => t.status !== "DONE" || t.id === taskId).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
              </label>
            )}
          <div className="tsf-btns">
            {!isPomo && done?.kind === "FOCUS" && (
              <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => begin("BREAK", done.breakMin)}>{done.long ? tr(`استراحت بلند ${done.breakMin} دقیقه`, `Long break ${done.breakMin} min`) : tr(`استراحت ${done.breakMin} دقیقه`, `Break ${done.breakMin} min`)}</button>
            )}
            {!isPomo && (
              <button type="button" className={`btn ${done?.kind === "FOCUS" ? "btn-tonal" : "btn-primary"} btn-lg${busy ? " is-loading" : ""}`} disabled={busy} onClick={() => begin("FOCUS", pomo.focusMin)}>
                {busy ? <Spinner size={18} /> : <Play size={18} />}{tr(`شروع تمرکز ${pomo.focusMin} دقیقه‌ای`, `Start ${pomo.focusMin} min focus`)}
              </button>
            )}
            {isPomo && (
              <>
                <button type="button" className="btn btn-primary btn-lg" onClick={() => setImmersive(true)}><Maximize2 size={18} />{tr("حالت تمرکز", "Focus mode")}</button>
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => finish(true)}>{isFocus ? tr("پایان جلسه", "Finish") : tr("رد کردن استراحت", "Skip break")}</button>
                {isFocus && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => finish(false)}>{tr("رها کردن", "Abandon")}</button>}
              </>
            )}
          </div>
          </div>
          {err && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{err}</div>}
        </div>
      </section>

      <div className="tsf-grid">
        <section className="tsf-card">
          <div className="tsf-kpis">
            <div><b dir="ltr">{completedCount}</b><span>{tr("جلسه‌ی کامل امروز", "Sessions today")}</span></div>
            <div><b dir="ltr">{fmtHM(totalFocus)}</b><span>{tr("زمان تمرکز", "Focus time")}</span></div>
          </div>
          {peak.length > 0 && <p className="tsf-hint">{tr("بهترین ساعت‌های تمرکز تو", "Your best focus hours")}: <b dir="ltr">{peakRanges(peak).join("، ")}</b></p>}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowSet((v) => !v)} aria-expanded={showSet}><Settings2 size={15} />{tr("تنظیمات پومودورو", "Pomodoro settings")}</button>
          {showSet && (
            <div className="tsf-settings">
              {(Object.keys(LIM) as (keyof Pomo)[]).map((k) => (
                <label key={k} className="tsf-field"><span>{tr(LIM[k].fa, LIM[k].en)}</span>
                  <NumberInput className="wsearch-newform-name" limit={LIM[k]} value={draft[k]} onChange={(v) => setDraft({ ...draft, [k]: v })} />
                </label>
              ))}
              <button type="button" className={`btn btn-primary${savingSet ? " is-loading" : ""}`} disabled={!dirty || savingSet} onClick={saveSet}>{savingSet && <Spinner size={14} />}{tr("ذخیره", "Save")}</button>
            </div>
          )}
        </section>

        <section className="tsf-card">
          <h3 className="tsf-h">{tr("جلسه‌های امروز", "Today's sessions")}</h3>
          {focusEntries.length === 0 ? <div className="tsf-empty">{tr("هنوز جلسه‌ای نداشتی", "No sessions yet")}</div> : (
            <ul className="tsf-hist">
              {focusEntries.map((e) => {
                const cat = base.categories.find((c) => c.id === e.categoryId);
                return (
                  <li key={e.id} style={{ "--c": colorVar(cat?.color) } as React.CSSProperties}>
                    <i aria-hidden />
                    <span className="tsf-hist-main"><b>{taskOf(e.taskId)?.title || e.note || tr("تمرکز", "Focus")}</b><span dir="ltr">{clockOf(e.startedAt)}{e.endedAt ? ` - ${clockOf(e.endedAt)}` : ""}</span></span>
                    <span className={`tsf-badge${!e.endedAt ? " is-run" : e.completed ? " is-ok" : ""}`}>{!e.endedAt ? tr("در جریان", "Running") : e.completed ? tr("کامل", "Done") : tr("نیمه‌کاره", "Stopped")}</span>
                    <b dir="ltr" className="tsf-hist-dur">{fmtHM(entryMin(e, now))}</b>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {immersive && liveInfo && <TsFocusMode live={liveInfo} onExit={() => setImmersive(false)} onFinish={() => finish(true)} onAbandon={() => finish(false)} />}
    </div>
  );
}
