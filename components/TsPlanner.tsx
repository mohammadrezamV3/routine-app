"use client";

import "./ts-planner.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { TsBig3 } from "@/components/TsBig3";
import { TsHabitToday } from "@/components/TsHabitToday";
import { TsMissionClock } from "@/components/TsMissionClock";
import { TsTaskList } from "@/components/TsTaskList";
import { TsTaskSearchBar, TsTaskSearchResults } from "@/components/TsTaskSearch";
import { TsTimeRiver } from "@/components/TsTimeRiver";
import { isEn, tr } from "@/lib/i18n";
import { tsApi, type TsTaskInput } from "@/lib/timesheet/client";
import { addDays, big3Of, groupTasks, nowMinOf, tickStatus, todayLocal } from "@/lib/timesheet/planUtil";
import { findFreeSlot } from "@/lib/timesheet/riverLayout";
import { useNow, useTsDay } from "@/lib/timesheet/useTsDay";
import type { TsCategory, TsHabit, TsStatus, TsTask } from "@/lib/timesheet/types";
import type { TaskPreset } from "@/components/TsTaskSheet";

const TsTaskSheet = dynamic(() => import("@/components/TsTaskSheet").then((m) => m.TsTaskSheet), { ssr: false });
const TsQuickAdd = dynamic(() => import("@/components/TsQuickAdd").then((m) => m.TsQuickAdd), { ssr: false });
const TsShortcutsSheet = dynamic(() => import("@/components/TsShortcutsSheet").then((m) => m.TsShortcutsSheet), { ssr: false });

type SheetState = { task: TsTask | null; preset: TaskPreset | null };

export function TsPlanner() {
  const router = useRouter();
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => { setDay(todayLocal()); }, []);
  if (!day) return <><div className="ts-skel" /><div className="ts-skel" style={{ height: 260 }} /></>;
  return <Planner day={day} setDay={setDay} router={router} />;
}

function Planner({ day, setDay, router }: { day: string; setDay: (d: string) => void; router: ReturnType<typeof useRouter> }) {
  const { data, setData, error, reload, loading } = useTsDay(day);
  const now = useNow(1000);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [quick, setQuick] = useState(false);
  const [keys, setKeys] = useState(false);
  const [filterCat, setFilterCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [history, setHistory] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastT = useRef<number | null>(null);
  const en = isEn();
  const localToday = todayLocal();
  const today = data?.today ?? localToday;

  const say = useCallback((m: string) => {
    setToast(m);
    if (toastT.current) window.clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToast(null), 3200);
  }, []);
  const fail = useCallback((e: unknown) => { say((e as Error)?.message || tr("خطایی پیش اومد", "Something went wrong")); void reload(true); }, [say, reload]);

  const shift = useCallback((n: number) => setDay(addDays(day, n)), [day, setDay]);

  // ---- عملیات روی کارها (خوش‌بینانه + هم‌گام‌سازی با پاسخ سرور) ----
  const patchLocal = useCallback((id: string, patch: Partial<TsTask>) => {
    setData((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)), overdue: p.overdue.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  }, [setData]);

  const patchTask = useCallback(async (id: string, patch: TsTaskInput) => {
    patchLocal(id, patch as Partial<TsTask>);
    try {
      const u = await tsApi.updateTask(id, patch);
      patchLocal(id, u);
    } catch (e) { fail(e); }
  }, [patchLocal, fail]);

  const setStatus = useCallback((t: TsTask, s: TsStatus) => { void patchTask(t.id, { status: s }); }, [patchTask]);
  const tick = useCallback((t: TsTask) => { void patchTask(t.id, { status: tickStatus(t.status) }); }, [patchTask]);

  const saveTask = useCallback(async (input: TsTaskInput, id?: string) => {
    if (id) { const u = await tsApi.updateTask(id, input); patchLocal(id, u); void reload(true); }
    else { await tsApi.createTask(input); await reload(true); }
  }, [patchLocal, reload]);

  const deleteTask = useCallback(async (t: TsTask, scope: "one" | "series") => {
    await tsApi.deleteTask(t.id, scope);
    setData((p) => ({ ...p, tasks: p.tasks.filter((x) => x.id !== t.id), overdue: p.overdue.filter((x) => x.id !== t.id) }));
    void reload(true);
  }, [setData, reload]);

  const carry = useCallback(async (ids: string[]) => {
    const to = day < today ? today : day;
    try { await tsApi.carryTasks(ids, to); say(tr("منتقل شد", "Moved")); if (to !== day) setDay(to); else await reload(true); } catch (e) { fail(e); }
  }, [day, today, say, setDay, reload, fail]);

  const startTimer = useCallback(async (t: TsTask | null) => {
    try {
      if (t && data?.running?.taskId === t.id) await tsApi.stopTimer(true);
      else if (!t && data?.running) await tsApi.stopTimer(true);
      else await tsApi.startTimer({ kind: "WORK", taskId: t?.id ?? null, categoryId: t?.categoryId ?? null, projectId: t?.projectId ?? null, plannedMin: t?.estimateMin ?? null, source: "TIMER" });
      window.dispatchEvent(new CustomEvent("ts-timer-change"));
      await reload(true);
    } catch (e) { fail(e); }
  }, [data?.running, reload, fail]);

  const tasks = data?.tasks ?? [];
  const order = useMemo(() => { const g = groupTasks(tasks); return [...g.big3, ...g.scheduled, ...g.unscheduled]; }, [tasks]);
  const moveTask = useCallback((t: TsTask, dir: -1 | 1) => {
    const i = order.findIndex((x) => x.id === t.id), j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    const ids = order.map((x) => x.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setData((p) => ({ ...p, tasks: p.tasks.map((x) => { const k = ids.indexOf(x.id); return k >= 0 ? { ...x, sortOrder: k } : x; }) }));
    tsApi.reorderTasks(day, ids).catch(fail);
  }, [order, day, setData, fail]);

  const toggleBig3 = useCallback((t: TsTask) => {
    if (!t.big3 && big3Of(tasks).filter((x) => x.status !== "DONE").length >= 3) { say(tr("حداکثر سه کار اصلی", "Maximum 3 main tasks")); return; }
    void patchTask(t.id, { big3: !t.big3 });
  }, [tasks, patchTask, say]);

  const settings = data?.settings;
  const putOnRiver = useCallback((t: TsTask) => {
    if (!settings) return;
    const dur = t.estimateMin || 30;
    const busy = tasks.filter((x) => x.startMin != null && x.id !== t.id).map((x) => ({ startMin: x.startMin as number, endMin: (x.endMin ?? (x.startMin as number) + 30) }));
    const from = day === today ? Math.max(settings.dayStartMin, Math.ceil(nowMinOf(new Date()) / 15) * 15) : settings.dayStartMin;
    const slot = findFreeSlot(busy, dur, from, settings.dayStartMin, Math.max(settings.dayEndMin, 1440)) ?? findFreeSlot(busy, dur, 0, 0, 1440);
    if (!slot) { say(tr("جای خالی پیدا نشد", "No free slot")); return; }
    void patchTask(t.id, { startMin: slot.startMin, endMin: slot.endMin });
  }, [settings, tasks, day, today, patchTask, say]);

  const toggleHabit = useCallback(async (h: TsHabit, v: boolean) => {
    setData((p) => ({ ...p, habitDone: v ? [...new Set([...p.habitDone, h.id])] : p.habitDone.filter((x) => x !== h.id) }));
    try {
      const r = await tsApi.logHabit(h.id, day, v);
      setData((p) => ({ ...p, habitStats: p.habitStats.map((s) => (s.habitId === h.id ? { ...s, ...r.stats } : s)) }));
    } catch (e) { fail(e); }
  }, [day, setData, fail]);

  const openNew = useCallback((preset: TaskPreset = {}) => setSheet({ task: null, preset: { day, ...preset } }), [day]);
  const openTask = useCallback((t: TsTask) => setSheet({ task: t, preset: null }), []);

  // ---- کیبورد ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setQuick(true); return; }
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector(".ts-sheet,.ts-qa")) return;
      const k = e.key;
      if (k === "n" || k === "N") { e.preventDefault(); openNew(); }
      else if (k === "t" || k === "T") { e.preventDefault(); void startTimer(null); }
      else if (k === "f" || k === "F") { e.preventDefault(); router.push("/timesheet/focus"); }
      else if (k === "g" || k === "G") setDay(todayLocal());
      else if (k === "?") setKeys(true);
      else if (k === "/") { e.preventDefault(); document.getElementById("ts-search-input")?.focus(); }
      else if (k === "ArrowRight") shift(en ? 1 : -1);
      else if (k === "ArrowLeft") shift(en ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openNew, startTimer, router, setDay, shift, en]);

  // ---- کشیدن افقی برای عوض‌کردن روز (موبایل) ----
  const sw = useRef<{ x: number; y: number; ok: boolean } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    sw.current = { x: t.clientX, y: t.clientY, ok: !(e.target as HTMLElement).closest(".ts-river, input, textarea, select, .ts-sheet") };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = sw.current; sw.current = null;
    if (!s?.ok) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) > 90 && Math.abs(dy) < 45) shift((dx > 0) === en ? -1 : 1);
  };

  if (!data) {
    return error
      ? <div className="ts-card ts-rise"><div className="ts-error" role="alert">{error}</div><button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => void reload(false)}>{tr("تلاش دوباره", "Retry")}</button></div>
      : <><div className="ts-skel" /><div className="ts-skel" style={{ height: 120 }} /><div className="ts-skel" style={{ height: 340 }} /></>;
  }

  const real = tasks.filter((t) => !t.isTemplate);
  const doneN = real.filter((t) => t.status === "DONE").length;
  const big3 = big3Of(tasks);
  const candidates = real.filter((t) => !t.big3 && t.status !== "DONE");
  const searching = history || q.trim().length >= 2;
  const carryLabel = (day < today ? today : day) === today ? tr("انتقال به امروز", "Move to today") : tr("انتقال به این روز", "Move to this day");
  const setCats = (list: TsCategory[]) => setData((p) => ({ ...p, categories: list }));
  const activeCats = data.categories;

  return (
    <div className="ts-planner" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} data-loading={loading ? "1" : undefined}>
      <div className="ts-area-clock">
        <TsMissionClock day={day} today={today} now={now} dayStartMin={data.settings.dayStartMin} dayEndMin={data.settings.dayEndMin} done={doneN} total={real.length}
          onShift={shift} onToday={() => setDay(todayLocal())} onPlanTomorrow={() => { const tm = addDays(today, 1); setDay(tm); setQuick(true); }} onAdd={() => setQuick(true)} onHelp={() => setKeys(true)} />
      </div>
      <div className="ts-area-big3">
        <TsBig3 big3={big3} candidates={candidates} categories={activeCats} onTick={tick} onOpen={openTask} onPick={(id) => void patchTask(id, { big3: true })} onUnpick={(id) => void patchTask(id, { big3: false })} onNew={() => openNew({ big3: true })} onTimer={(t) => void startTimer(t)} />
      </div>
      <div className="ts-area-river">
        <TsTimeRiver day={day} today={today} now={now} tasks={tasks} routine={data.routineBlocks} entries={data.entries} running={data.running} categories={activeCats} dayStartMin={data.settings.dayStartMin} dayEndMin={data.settings.dayEndMin}
          onChange={(id, r) => void patchTask(id, r)} onCreate={(r) => openNew(r)} onOpen={openTask} onTick={tick} />
      </div>
      <div className="ts-area-tasks">
        <TsTaskSearchBar q={q} onQ={setQ} history={history} onHistory={setHistory} />
        {searching
          ? <TsTaskSearchResults q={q} history={history} categories={activeCats} categoryId={filterCat} today={today} onOpen={openTask} />
          : <TsTaskList tasks={tasks} categories={activeCats} habits={data.habits} runningTaskId={data.running?.taskId ?? null} filterCat={filterCat} onFilterCat={setFilterCat}
              overdue={data.overdue} onCarry={(ids) => void carry(ids)} carryLabel={carryLabel}
              onTick={tick} onStatus={setStatus} onOpen={openTask} onTimer={(t) => void startTimer(t)} onMove={moveTask} onBig3={toggleBig3} onSchedule={putOnRiver} onDelete={(t) => { if (t.parentId || t.recurrence) openTask(t); else void deleteTask(t, "one").catch(fail); }} />}
      </div>
      <div className="ts-area-habits">
        <TsHabitToday day={day} habits={data.habits} done={data.habitDone} stats={data.habitStats} onToggle={(h, v) => void toggleHabit(h, v)} />
      </div>

      <button type="button" className="btn btn-primary btn-icon ts-fab" onClick={() => setQuick(true)} aria-label={tr("کار جدید", "New task")}><Plus size={22} /></button>
      {toast && <div className="ts-toast" role="status">{toast}</div>}

      {sheet && <TsTaskSheet open onClose={() => setSheet(null)} task={sheet.task} preset={sheet.preset} day={day} today={today} categories={data.categories} projects={data.projects} habits={data.habits} onCategories={setCats} onSave={saveTask} onDelete={deleteTask} />}
      {quick && <TsQuickAdd open onClose={() => setQuick(false)} day={day} today={today} categories={data.categories} onCreate={async (input) => { await tsApi.createTask(input); await reload(true); }} onMore={(preset) => openNew(preset)} />}
      {keys && <TsShortcutsSheet open onClose={() => setKeys(false)} />}
    </div>
  );
}
