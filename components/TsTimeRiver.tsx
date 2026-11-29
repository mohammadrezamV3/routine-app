"use client";

import "./ts-river.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Waves } from "lucide-react";
import { TickButton } from "@/components/TickButton";
import { tr } from "@/lib/i18n";
import { fmtClock, fmtClockEnd, fmtDur } from "@/lib/timesheet/planUtil";
import { createRange, entryToRange, findConflicts, hourTicks, layoutLanes, minToPx, moveRange, pxToMin, resizeRange, snap } from "@/lib/timesheet/riverLayout";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsCategory, TsDayPayload, TsTask, TsTimeEntry } from "@/lib/timesheet/types";

const PPM = 1.25; // پیکسل بر دقیقه
const HOLD_MS = 380;

type Drag = { id: string | null; mode: "move" | "start" | "end" | "create"; startMin: number; endMin: number; moved: boolean };
type Press = { id: string | null; mode: Drag["mode"]; pointerId: number; type: string; origStart: number; origEnd: number; pointerMin0: number; x0: number; y0: number; active: boolean; timer: number | null };

export function TsTimeRiver({ day, today, now, tasks, routine, entries, running, categories, dayStartMin, dayEndMin, onChange, onCreate, onOpen, onTick }: {
  day: string; today: string; now: number; tasks: TsTask[]; routine: TsDayPayload["routineBlocks"]; entries: TsTimeEntry[]; running: TsTimeEntry | null;
  categories: TsCategory[]; dayStartMin: number; dayEndMin: number;
  onChange: (id: string, r: { startMin: number; endMin: number }) => void;
  onCreate: (r: { startMin: number; endMin: number }) => void;
  onOpen: (t: TsTask) => void; onTick: (t: TsTask) => void;
}) {
  const scheduled = useMemo(() => tasks.filter((t) => !t.isTemplate && t.startMin != null).map((t) => ({ ...t, startMin: t.startMin as number, endMin: (t.endMin ?? ((t.startMin as number) + (t.estimateMin || 30))) as number })), [tasks]);
  const routineBlocks = useMemo(() => routine.filter((r) => r.startMin != null).map((r) => ({ ...r, startMin: r.startMin as number, endMin: (r.endMin ?? (r.startMin as number) + 30) as number })), [routine]);

  // نما همه‌ی بلوک‌ها رو می‌گیره حتی بیرون از بازه‌ی تنظیمات
  const [lo, hi] = useMemo(() => {
    let a = dayStartMin, b = dayEndMin;
    for (const x of [...scheduled, ...routineBlocks]) { a = Math.min(a, Math.floor(x.startMin / 60) * 60); b = Math.max(b, Math.ceil(x.endMin / 60) * 60); }
    return [Math.max(0, a), Math.min(1440, b)];
  }, [scheduled, routineBlocks, dayStartMin, dayEndMin]);
  const H = (hi - lo) * PPM;

  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const press = useRef<Press | null>(null);
  const cbs = useRef({ onChange, onCreate, onOpen });
  cbs.current = { onChange, onCreate, onOpen };
  const taskById = useRef(new Map<string, TsTask>());
  taskById.current = new Map(scheduled.map((t) => [t.id, t]));
  const lohi = useRef({ lo, hi }); lohi.current = { lo, hi };

  const isToday = day === today;
  const d = new Date(now);
  const nowMin = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

  const conflicts = useMemo(() => {
    const live = drag && drag.id ? scheduled.map((t) => (t.id === drag.id ? { ...t, startMin: drag.startMin, endMin: drag.endMin } : t)) : scheduled;
    return findConflicts([...live.map((t) => ({ id: t.id, startMin: t.startMin, endMin: t.endMin })), ...routineBlocks.map((r) => ({ id: `r:${r.id}`, startMin: r.startMin, endMin: r.endMin }))]);
  }, [scheduled, routineBlocks, drag]);

  const placed = useMemo(() => {
    const live = scheduled.map((t) => (drag && drag.id === t.id ? { ...t, startMin: drag.startMin, endMin: drag.endMin } : t));
    const lanes = layoutLanes(live.map((t) => ({ id: t.id, startMin: t.startMin, endMin: t.endMin })));
    const map = new Map(lanes.map((l) => [l.id, l]));
    return live.map((t) => ({ t, l: map.get(t.id)! }));
  }, [scheduled, drag]);

  const catOf = useCallback((id: string | null) => categories.find((c) => c.id === id), [categories]);

  // اسکرول اولیه به «الان» یا اولین بلوک
  const scrolledFor = useRef("");
  useEffect(() => {
    const key = `${day}|${hi - lo}`;
    if (scrolledFor.current === key) return;
    const sc = scrollRef.current; if (!sc) return;
    scrolledFor.current = key;
    const target = isToday ? nowMin : scheduled.length ? Math.min(...scheduled.map((t) => t.startMin)) : lo;
    sc.scrollTop = Math.max(0, minToPx(target, lo, PPM) - 90);
  }, [day, lo, hi, isToday, nowMin, scheduled]);

  const pointerMin = useCallback((clientY: number) => {
    const r = bodyRef.current!.getBoundingClientRect();
    return pxToMin(clientY - r.top, lohi.current.lo, PPM);
  }, []);

  const cancelPress = useCallback(() => {
    const p = press.current;
    if (p?.timer) window.clearTimeout(p.timer);
    press.current = null;
    setDrag(null);
    document.documentElement.classList.remove("ts-dragging");
  }, []);

  const apply = useCallback((p: Press, clientY: number): Drag => {
    const { lo: L, hi: H2 } = lohi.current;
    const cur = pointerMin(clientY);
    const delta = cur - p.pointerMin0;
    if (p.mode === "create") {
      const r = createRange(p.origStart, cur, L, H2);
      return { id: null, mode: "create", ...r, moved: true };
    }
    const r = p.mode === "move" ? moveRange(p.origStart, p.origEnd, delta, L, H2) : resizeRange(p.origStart, p.origEnd, p.mode, delta, L, H2);
    return { id: p.id, mode: p.mode, ...r, moved: r.startMin !== p.origStart || r.endMin !== p.origEnd };
  }, [pointerMin]);

  // شروع فشار روی بلوک / دسته / فضای خالی
  const begin = (e: React.PointerEvent, id: string | null, mode: Drag["mode"], start: number, end: number) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (mode === "create" && e.target !== e.currentTarget) return;
    const p: Press = { id, mode, pointerId: e.pointerId, type: e.pointerType, origStart: start, origEnd: end, pointerMin0: pointerMin(e.clientY), x0: e.clientX, y0: e.clientY, active: false, timer: null };
    if (mode === "create") p.origStart = snap(p.pointerMin0);
    const activate = () => {
      p.active = true;
      document.documentElement.classList.add("ts-dragging");
      try { navigator.vibrate?.(8); } catch { /* ok */ }
      setDrag({ id, mode, startMin: start, endMin: end, moved: false });
    };
    // لمس: نگه‌داشتن طولانی برای شروع کشیدن (اسکرول آزاد می‌مونه)؛ دسته‌ی تغییر اندازه فوری
    if (e.pointerType === "touch" && mode !== "start" && mode !== "end") p.timer = window.setTimeout(activate, HOLD_MS);
    else if (mode === "start" || mode === "end") activate();
    press.current = p;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== p.pointerId) return;
      const dist = Math.hypot(ev.clientX - p.x0, ev.clientY - p.y0);
      if (!p.active) {
        if (p.type === "touch") { if (dist > 10) { cleanup(); } return; }
        if (dist < 4) return;
        activate();
      }
      ev.preventDefault();
      // اسکرول خودکار کنار لبه‌ها
      const sc = scrollRef.current;
      if (sc) { const r = sc.getBoundingClientRect(); if (ev.clientY < r.top + 36) sc.scrollTop -= 10; else if (ev.clientY > r.bottom - 36) sc.scrollTop += 10; }
      setDrag(apply(p, ev.clientY));
    };
    const onTouchMove = (ev: TouchEvent) => { if (p.active) ev.preventDefault(); };
    const finish = (ev: PointerEvent) => {
      if (ev.pointerId !== p.pointerId) return;
      const was = p.active;
      const res = was ? apply(p, ev.clientY) : null;
      cleanup();
      if (ev.type === "pointercancel") return;
      if (!was) { if (id && mode === "move" && Math.hypot(ev.clientX - p.x0, ev.clientY - p.y0) < 6) { const t = taskById.current.get(id); if (t) cbs.current.onOpen(t); } return; }
      if (!res) return;
      if (mode === "create") cbs.current.onCreate({ startMin: res.startMin, endMin: res.endMin });
      else if (id && res.moved) cbs.current.onChange(id, { startMin: res.startMin, endMin: res.endMin });
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("touchmove", onTouchMove);
      cancelPress();
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
  };

  useEffect(() => () => { document.documentElement.classList.remove("ts-dragging"); }, []);

  const onBlockKey = (e: React.KeyboardEvent, t: TsTask & { startMin: number; endMin: number }) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(t); return; }
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const dir = e.key === "ArrowUp" ? -15 : 15;
    const r = e.shiftKey ? resizeRange(t.startMin, t.endMin, "end", dir, lo, hi) : moveRange(t.startMin, t.endMin, dir, lo, hi);
    onChange(t.id, r);
  };

  const ticks = hourTicks(lo, hi);
  const actual = useMemo(() => entries.filter((en) => en.kind !== "BREAK" || true).map((en) => {
    const r = entryToRange(en.startedAt, en.endedAt, day, now);
    if (!r) return null;
    const task = en.taskId ? taskById.current.get(en.taskId) ?? tasks.find((x) => x.id === en.taskId) : undefined;
    const cid = en.categoryId ?? task?.categoryId ?? null;
    return { en, r, cid, title: task?.title ?? en.note ?? "" };
  }).filter(Boolean) as { en: TsTimeEntry; r: { startMin: number; endMin: number }; cid: string | null; title: string }[], [entries, day, now, tasks]);
  const runningInDay = running && running.day === day ? running : null;
  const actualList = runningInDay && !entries.some((e) => e.id === runningInDay.id) ? [...actual, ...[runningInDay].map((en) => { const r = entryToRange(en.startedAt, null, day, now); return r ? { en, r, cid: en.categoryId, title: en.note ?? "" } : null; }).filter(Boolean) as typeof actual] : actual;

  const empty = scheduled.length === 0 && routineBlocks.length === 0 && actualList.length === 0;
  const showNow = isToday && nowMin >= lo && nowMin <= hi;

  return (
    <section className="ts-card ts-river ts-rise" style={{ ["--i" as string]: 2 }} aria-label={tr("رود زمان", "Time river")}>
      <div className="ts-river-head">
        <h2 className="ts-section-title" style={{ margin: 0 }}><Waves />{tr("رود زمان", "Time river")}</h2>
        <div className="ts-river-legend" aria-hidden="true">
          <span><i className="ts-lg-plan" />{tr("برنامه", "Plan")}</span>
          <span><i className="ts-lg-routine" />{tr("روتین", "Routine")}</span>
          <span><i className="ts-lg-actual" />{tr("واقعی", "Actual")}</span>
        </div>
      </div>
      <div className="ts-river-scroll" ref={scrollRef}>
        <div className="ts-river-body" ref={bodyRef} style={{ height: H }}>
          {ticks.map((m) => (
            <div key={m} className="ts-river-hour" style={{ transform: `translateY(${minToPx(m, lo, PPM)}px)` }}>
              <span className="ts-river-hlabel ts-num">{fmtClockEnd(m)}</span>
            </div>
          ))}
          <div className="ts-river-cols">
            <div className="ts-river-plan" onPointerDown={(e) => begin(e, null, "create", 0, 0)} role="group" aria-label={tr("برنامه", "Plan")}>
              {drag?.mode === "create" && (
                <div className="ts-block is-ghost" style={{ top: minToPx(drag.startMin, lo, PPM), height: (drag.endMin - drag.startMin) * PPM }}>
                  <span className="ts-block-time ts-num">{fmtClock(drag.startMin)} - {fmtClockEnd(drag.endMin)}</span>
                </div>
              )}
              {placed.map(({ t, l }) => {
                const h = (t.endMin - t.startMin) * PPM;
                const cat = catOf(t.categoryId);
                const isDrag = drag?.id === t.id;
                const conflict = conflicts.has(t.id);
                const cls = ["ts-block", t.status === "DONE" ? "is-done" : "", t.status === "MISSED" ? "is-missed" : "", t.status === "DOING" ? "is-doing" : "", conflict ? "is-conflict" : "", isDrag ? "is-drag" : "", t.big3 ? "is-big3" : ""].filter(Boolean).join(" ");
                return (
                  <div
                    key={t.id}
                    className={cls}
                    role="button"
                    tabIndex={0}
                    aria-label={`${t.title} ${fmtClock(t.startMin)} - ${fmtClockEnd(t.endMin)}${conflict ? ` (${tr("تداخل", "overlap")})` : ""}`}
                    style={{ top: minToPx(t.startMin, lo, PPM), height: Math.max(18, h - 2), insetInlineStart: `${(l.lane / l.lanes) * 100}%`, width: `calc(${100 / l.lanes}% - 3px)`, ["--c" as string]: tsColorVar(cat?.color) }}
                    onPointerDown={(e) => begin(e, t.id, "move", t.startMin, t.endMin)}
                    onKeyDown={(e) => onBlockKey(e, t)}
                  >
                    <span className="ts-block-grip ts-block-grip-top" onPointerDown={(e) => { e.stopPropagation(); begin(e, t.id, "start", t.startMin, t.endMin); }} aria-hidden="true" />
                    <div className="ts-block-in">
                      {h >= 40 && (
                        <span onPointerDown={(e) => e.stopPropagation()} className="ts-block-tick">
                          <TickButton checked={t.status === "DONE"} onToggle={() => onTick(t)} size={18} state={t.status === "MISSED" ? "missed" : "idle"} label={tr("انجام شد", "Done")} />
                        </span>
                      )}
                      <div className="ts-block-text">
                        <span className="ts-block-title">{t.title}</span>
                        {h >= 44 && <span className="ts-block-time ts-num">{fmtClock(t.startMin)} - {fmtClockEnd(t.endMin)}{t.trackedMin ? ` · ${fmtDur(t.trackedMin)}` : ""}</span>}
                      </div>
                      {conflict && <span className="ts-block-warn" title={tr("تداخل زمانی", "Time overlap")}><AlertTriangle size={13} /></span>}
                    </div>
                    <span className="ts-block-grip ts-block-grip-bottom" onPointerDown={(e) => { e.stopPropagation(); begin(e, t.id, "end", t.startMin, t.endMin); }} aria-hidden="true" />
                  </div>
                );
              })}
              {empty && <div className="ts-river-empty">{tr("برای ساختن کار، روی رود بکش", "Drag on the river to add a task")}</div>}
            </div>
            <div className="ts-river-routine" aria-label={tr("برنامه‌های روتین", "Routine")}>
              {routineBlocks.map((r) => (
                <div key={r.id} className={`ts-rblock${r.done ? " is-done" : ""}${conflicts.has(`r:${r.id}`) ? " is-conflict" : ""}`} style={{ top: minToPx(r.startMin, lo, PPM), height: Math.max(16, (r.endMin - r.startMin) * PPM - 2) }} title={`${r.title} ${fmtClock(r.startMin)} - ${fmtClockEnd(r.endMin)}`}>
                  <span>{r.title}</span>
                </div>
              ))}
            </div>
            <div className="ts-river-actual" aria-label={tr("زمان واقعی", "Actual time")}>
              {actualList.map(({ en, r, cid, title }) => (
                <div key={en.id} className={`ts-abar${en.endedAt ? "" : " is-run"}${en.kind === "BREAK" ? " is-break" : ""}`} style={{ top: minToPx(r.startMin, lo, PPM), height: Math.max(4, (r.endMin - r.startMin) * PPM), ["--c" as string]: tsColorVar(catOf(cid)?.color) }} title={`${title} ${fmtClock(r.startMin)} - ${fmtClockEnd(r.endMin)}`}>
                  {!en.endedAt && <i className="ts-live-dot" />}
                </div>
              ))}
            </div>
          </div>
          {showNow && (
            <div className="ts-now" style={{ transform: `translateY(${minToPx(nowMin, lo, PPM)}px)` }} aria-hidden="true">
              <span className="ts-now-tag ts-num">{fmtClock(Math.floor(nowMin))}</span>
              <i />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
