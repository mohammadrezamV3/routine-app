"use client";

import "./ts-today.css";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { TsHabitStrip } from "@/components/TsHabitStrip";
import { TsHead } from "@/components/TsHead";
import { TsMood } from "@/components/TsMood";
import { TsNowCard } from "@/components/TsNowCard";
import { TsTaskRows } from "@/components/TsTaskRows";
import { TsTimeRiver } from "@/components/TsTimeRiver";
import { tr } from "@/lib/i18n";
import { tsApi, type TsTaskInput } from "@/lib/timesheet/client";
import { addDays, tickStatus, todayLocal } from "@/lib/timesheet/planUtil";
import { parseQuick } from "@/lib/timesheet/quickParse";
import { habitsOfDay } from "@/lib/timesheet/todayList";
import { startTimer, stopTimer } from "@/lib/timesheet/timerStore";
import { dayLabel } from "@/lib/timesheet/timeUi";
import { fmtHM } from "@/lib/timesheet/timeUtil";
import { useNow, useTsDay } from "@/lib/timesheet/useTsDay";
import type { TsCategory, TsHabit, TsTask } from "@/lib/timesheet/types";
import type { TaskPreset } from "@/components/TsTaskSheet";

const TsTaskSheet = dynamic(() => import("@/components/TsTaskSheet").then((m) => m.TsTaskSheet), { ssr: false });
const TsHabitManage = dynamic(() => import("@/components/TsHabitManage").then((m) => m.TsHabitManage), { ssr: false });

type SheetState = { task: TsTask | null; preset: TaskPreset | null };
type View = "list" | "timeline";

const DESKTOP = "(min-width:1024px)";
function useDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(DESKTOP); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}

export function TsToday() {
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => { setDay(todayLocal()); }, []);
  if (!day) return <><TsHead sub="" /><div className="ts-skel" style={{ height: 150 }} /><div className="ts-skel" /></>;
  return <Today day={day} setDay={setDay} />;
}

function Today({ day, setDay }: { day: string; setDay: (d: string) => void }) {
  const { data, setData, error, reload } = useTsDay(day);
  // ثانیه‌شمار فقط داخل TsNowCard است؛ این‌جا فقط خط «الان» و دقیقه‌ها لازمه، پس کل صفحه هر ثانیه رندر نمی‌شه
  const now = useNow(15_000);
  const desktop = useDesktop();
  const [view, setView] = useState<View>("list");
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [manage, setManage] = useState(false);
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastT = useRef<number | null>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const today = data?.today ?? todayLocal();

  const say = useCallback((m: string) => {
    setToast(m);
    if (toastT.current) window.clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToast(null), 3200);
  }, []);
  const fail = useCallback((e: unknown) => { say((e as Error)?.message || tr("خطایی پیش اومد", "Something went wrong")); void reload(true); }, [say, reload]);
  const quiet = useCallback(() => { void reload(true); }, [reload]);

  // Ctrl/Cmd K فقط فوکوس روی کادر افزودن
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); addRef.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const patchLocal = useCallback((id: string, patch: Partial<TsTask>) => {
    setData((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)), overdue: p.overdue.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  }, [setData]);
  const patchTask = useCallback(async (id: string, patch: TsTaskInput) => {
    patchLocal(id, patch as Partial<TsTask>);
    try { patchLocal(id, await tsApi.updateTask(id, patch)); } catch (e) { fail(e); }
  }, [patchLocal, fail]);
  const tick = useCallback((t: TsTask) => { void patchTask(t.id, { status: tickStatus(t.status) }); }, [patchTask]);

  const saveTask = useCallback(async (input: TsTaskInput, id?: string) => {
    if (id) { patchLocal(id, await tsApi.updateTask(id, input)); void reload(true); }
    else { await tsApi.createTask(input); await reload(true); }
  }, [patchLocal, reload]);
  const deleteTask = useCallback(async (t: TsTask, scope: "one" | "series") => {
    await tsApi.deleteTask(t.id, scope);
    setData((p) => ({ ...p, tasks: p.tasks.filter((x) => x.id !== t.id), overdue: p.overdue.filter((x) => x.id !== t.id) }));
    void reload(true);
  }, [setData, reload]);

  const carry = useCallback(async () => {
    const ids = (data?.overdue ?? []).map((t) => t.id);
    if (!ids.length) return;
    const to = day < today ? today : day;
    try { await tsApi.carryTasks(ids, to); say(tr("منتقل شد", "Moved")); if (to !== day) setDay(to); else await reload(true); } catch (e) { fail(e); }
  }, [data?.overdue, day, today, say, setDay, reload, fail]);

  const runningTaskId = data?.running?.taskId ?? null;
  const playTask = useCallback(async (t: TsTask) => {
    try {
      if (data?.running?.taskId === t.id) await stopTimer(true);
      else await startTimer({ kind: "WORK", taskId: t.id, categoryId: t.categoryId, projectId: t.projectId, plannedMin: t.estimateMin, source: "TIMER" });
      await reload(true);
    } catch (e) { fail(e); }
  }, [data?.running?.taskId, reload, fail]);

  const toggleHabit = useCallback(async (h: TsHabit, v: boolean) => {
    setData((p) => ({ ...p, habitDone: v ? [...new Set([...p.habitDone, h.id])] : p.habitDone.filter((x) => x !== h.id) }));
    try {
      const r = await tsApi.logHabit(h.id, day, v);
      setData((p) => ({ ...p, habitStats: p.habitStats.map((s) => (s.habitId === h.id ? { ...s, ...r.stats } : s)) }));
    } catch (e) { fail(e); }
  }, [day, setData, fail]);

  const cats = useMemo(() => data?.categories.filter((c) => !c.archived) ?? [], [data?.categories]);
  const submitAdd = async () => {
    const p = parseQuick(text, { today: day, categories: cats.map((c) => ({ id: c.id, name: c.name })) });
    if (!p.title || adding) return;
    setAdding(true);
    try {
      await tsApi.createTask({
        title: p.title, day: p.day ?? day, startMin: p.startMin, endMin: p.startMin != null ? (p.endMin ?? p.startMin + (p.estimateMin || 30)) : null,
        categoryId: p.categoryId, priority: p.priority ?? 1, estimateMin: p.estimateMin,
      });
      setText("");
      await reload(true);
      say(tr("اضافه شد", "Added"));
    } catch (e) { say((e as Error).message || tr("خطایی پیش اومد", "Something went wrong")); }
    setAdding(false);
  };

  const setCats = (list: TsCategory[]) => setData((p) => ({ ...p, categories: list }));
  const openTask = useCallback((t: TsTask) => setSheet({ task: t, preset: null }), []);
  const openNew = useCallback((preset: TaskPreset = {}) => setSheet({ task: null, preset: { day, ...preset } }), [day]);

  const head = (
    <TsHead
      sub={dayLabel(day)}
      end={(
        <div className="ts-daynav">
          <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("روز قبل", "Previous day")} onClick={() => setDay(addDays(day, -1))}><ChevronRight size={18} className="dir-flip" /></button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={day === today} onClick={() => setDay(todayLocal())}>{tr("امروز", "Today")}</button>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("روز بعد", "Next day")} onClick={() => setDay(addDays(day, 1))}><ChevronLeft size={18} className="dir-flip" /></button>
        </div>
      )}
    />
  );

  if (!data) {
    return (
      <>
        {head}
        {error
          ? <div className="ts-card"><div className="ts-error" role="alert">{error}</div><button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => void reload(false)}>{tr("تلاش دوباره", "Retry")}</button></div>
          : <><div className="ts-skel" style={{ height: 150 }} /><div className="ts-skel" style={{ height: 70 }} /><div className="ts-skel" style={{ height: 300 }} /></>}
      </>
    );
  }

  const tasks = data.tasks.filter((t) => !t.isTemplate);
  const doneN = tasks.filter((t) => t.status === "DONE").length;
  const habitList = habitsOfDay(data.habits, day);
  const habitDone = habitList.filter((h) => data.habitDone.includes(h.id)).length;
  const trackedMin = data.entries.filter((e) => e.kind !== "BREAK").reduce((s, e) => s + (Date.parse(e.endedAt ?? new Date(now).toISOString()) - Date.parse(e.startedAt)) / 60000, 0);

  const tasksBlock = (
    <section className="ts-tasks" aria-label={tr("کارهای امروز", "Today's tasks")}>
      <div className="ts-sec-head">
        <h2>{tr("کارهای امروز", "Today's tasks")}</h2>
        {!desktop && (
          <SegmentedTabs<View> ariaLabel={tr("نما", "View")} className="ts-viewtabs" active={view} onChange={setView}
            options={[{ value: "list", label: tr("فهرست", "List") }, { value: "timeline", label: tr("زمان‌بندی", "Timeline") }]} />
        )}
      </div>
      <div className={`ts-panes${desktop ? " is-split" : ""}`}>
        {(desktop || view === "list") && (
          <TsTaskRows tasks={tasks} categories={cats} runningTaskId={runningTaskId} overdueCount={data.overdue.length} onCarry={() => void carry()} onTick={tick} onOpen={openTask} onTimer={(t) => void playTask(t)} />
        )}
        {(desktop || view === "timeline") && (
          <div className="ts-pane-tl">
            {desktop && <h3 className="ts-pane-h">{tr("زمان‌بندی", "Timeline")}</h3>}
            <TsTimeRiver day={day} today={today} now={now} tasks={tasks} categories={cats} dayStartMin={data.settings.dayStartMin} dayEndMin={data.settings.dayEndMin}
              onChange={(id, r) => void patchTask(id, r)} onCreate={(r) => openNew(r)} onOpen={openTask} />
          </div>
        )}
      </div>
    </section>
  );

  return (
    <div className="ts-today">
      {head}
      <div className="ts-today-grid">
        <div className="ts-side">
          <TsNowCard data={data} tasks={tasks} categories={cats} onChanged={quiet} />
          <div className="ts-stats">
            <div className="ts-stat"><b className="ts-num">{doneN}/{tasks.length}</b><span>{tr("کار انجام شده", "Tasks done")}</span></div>
            <div className="ts-stat"><b className="ts-num">{fmtHM(trackedMin)}</b><span>{tr("زمان ثبت شده", "Time tracked")}</span></div>
            <div className="ts-stat"><b className="ts-num">{habitDone}/{habitList.length}</b><span>{tr("عادت", "Habits")}</span></div>
          </div>
          {desktop && <TsHabitStrip day={day} habits={data.habits} done={data.habitDone} stats={data.habitStats} onToggle={(h, v) => void toggleHabit(h, v)} onManage={() => setManage(true)} />}
          {desktop && <TsMood day={day} review={data.review} onSaved={(r) => setData((p) => ({ ...p, review: r }))} onError={say} />}
        </div>
        <div className="ts-main">
          <form className="ts-add" onSubmit={(e) => { e.preventDefault(); void submitAdd(); }}>
            <label className="sr-only" htmlFor="ts-add-input">{tr("کار تازه", "New task")}</label>
            <input ref={addRef} id="ts-add-input" className="wsearch-newform-name ts-add-input" value={text} maxLength={200} autoComplete="off" disabled={adding}
              placeholder={tr("کار تازه... مثلا «گزارش 10 تا 11»", "New task... e.g. \"report 10-11\"")} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-icon ts-add-btn" disabled={adding} aria-label={tr("افزودن", "Add")}><Plus size={20} /></button>
          </form>
          {tasksBlock}
          {!desktop && <TsHabitStrip day={day} habits={data.habits} done={data.habitDone} stats={data.habitStats} onToggle={(h, v) => void toggleHabit(h, v)} onManage={() => setManage(true)} />}
          {!desktop && <TsMood day={day} review={data.review} onSaved={(r) => setData((p) => ({ ...p, review: r }))} onError={say} />}
        </div>
      </div>
      {toast && <div className="ts-toast" role="status">{toast}</div>}
      {sheet && <TsTaskSheet open onClose={() => setSheet(null)} task={sheet.task} preset={sheet.preset} day={day} today={today} categories={data.categories} projects={data.projects} habits={data.habits} onCategories={setCats} onSave={saveTask} onDelete={deleteTask} />}
      {manage && <TsHabitManage today={today} onClose={() => setManage(false)} onChanged={quiet} />}
    </div>
  );
}
