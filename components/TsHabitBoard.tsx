"use client";

import "./ts-habits.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Archive, Flame, Pencil, Plus } from "lucide-react";
import { GradientRing, RING_GREEN } from "@/components/GradientRing";
import { Spinner } from "@/components/Spinner";
import { TickButton } from "@/components/TickButton";
import { TsSheet } from "@/components/TsSheet";
import { isEn, tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { habitIcon } from "@/lib/timesheet/habitIcons";
import { isScheduled, weekDays } from "@/lib/timesheet/habitCalc";
import { todayLocal } from "@/lib/timesheet/planUtil";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsCategory, TsHabit, TsHabitStats } from "@/lib/timesheet/types";
import { TsHabitCalendar } from "@/components/TsHabitCalendar";

const TsHabitSheet = dynamic(() => import("@/components/TsHabitSheet").then((m) => m.TsHabitSheet), { ssr: false });

const emptyStats = (id: string): TsHabitStats => ({ habitId: id, streak: 0, best: 0, successRate30: 0, weekDone: 0, doneDays: [] });

export function TsHabitBoard() {
  const today = useMemo(() => todayLocal(), []);
  const [habits, setHabits] = useState<TsHabit[] | null>(null);
  const [stats, setStats] = useState<Record<string, TsHabitStats>>({});
  const [cats, setCats] = useState<TsCategory[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ habit: TsHabit | null } | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [h, c] = await Promise.all([tsApi.habits(), tsApi.categories().catch(() => [] as TsCategory[])]);
      setHabits(h.habits.filter((x) => !x.archived));
      setStats(Object.fromEntries(h.stats.map((s) => [s.habitId, s])));
      setCats(c);
      setErr(null);
    } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const st = (id: string) => stats[id] ?? emptyStats(id);
  const doneToday = (id: string) => st(id).doneDays.includes(today);

  const toggle = useCallback(async (h: TsHabit, day: string, done: boolean) => {
    setStats((cur) => {
      const s = cur[h.id] ?? emptyStats(h.id);
      const set = new Set(s.doneDays);
      if (done) set.add(day); else set.delete(day);
      return { ...cur, [h.id]: { ...s, doneDays: [...set] } };
    });
    try {
      const r = await tsApi.logHabit(h.id, day, done);
      setStats((cur) => ({ ...cur, [h.id]: { ...r.stats, doneDays: r.stats.doneDays ?? cur[h.id]?.doneDays ?? [] } }));
    } catch (e) { setErr((e as Error).message); void load(); }
  }, [load]);

  if (!habits) {
    return (
      <>
        {err ? <div className="ts-card ts-error" role="alert">{err}<button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}>{tr("تلاش دوباره", "Retry")}</button></div> : [0, 1, 2].map((i) => <div key={i} className="ts-skel" />)}
      </>
    );
  }

  const todays = habits.filter((h) => isScheduled(h.days, today));
  const doneCount = todays.filter((h) => doneToday(h.id)).length;
  const detailHabit = habits.find((h) => h.id === detail) ?? null;

  return (
    <>
      <section className="ts-card ts-hhead ts-rise" style={{ ["--i" as string]: 0 }}>
        <GradientRing value={todays.length ? doneCount / todays.length : 0} size={84} stroke={8} grad={RING_GREEN}>
          <span className="ts-num ts-hring">{doneCount}/{todays.length}</span>
        </GradientRing>
        <div className="ts-hhead-text">
          <h1 className="ts-hhead-title">{tr("عادت‌های امروز", "Today's habits")}</h1>
          <div className="ts-hint">{todays.length === 0 ? tr("هنوز عادتی نداری. اولین رو بساز!", "No habits yet. Create your first!") : doneCount === todays.length ? tr("امروز همه رو انجام دادی!", "All done today!") : tr(`${todays.length - doneCount} تا مونده`, `${todays.length - doneCount} left`)}</div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setSheet({ habit: null })}><Plus size={16} />{tr("عادت جدید", "New habit")}</button>
      </section>
      {err && <div className="ts-card ts-error" role="alert">{err}</div>}

      <div className="ts-hgrid">
        {habits.map((h, i) => {
          const s = st(h.id);
          const Icon = habitIcon(h.icon);
          const sched = isScheduled(h.days, today);
          const done = doneToday(h.id);
          const set = new Set(s.doneDays);
          return (
            <article key={h.id} className={`ts-card ts-hcard ts-rise${done ? " is-done" : ""}`} style={{ ["--i" as string]: Math.min(i + 1, 8), ["--c" as string]: tsColorVar(h.color) }}>
              <div className="ts-hcard-top">
                <button type="button" className="ts-hcard-id" onClick={() => setDetail(h.id)}>
                  <span className="ts-hicon"><Icon size={20} /></span>
                  <span className="ts-hcard-name"><b>{h.name}</b>{h.goal && <small>{h.goal}</small>}</span>
                </button>
                <span className="ts-hstreak ts-num" title={tr("روز پشت هم", "Day streak")}><Flame size={15} />{s.streak}</span>
              </div>
              <div className="ts-hcard-mid">
                <div className={`ts-hbigtick${done ? " is-on" : ""}`}>
                  <TickButton checked={done} onToggle={() => toggle(h, today, !done)} size={46} disabled={!sched} label={tr("انجام شد", "Done")} />
                </div>
                <div className="ts-hcard-nums">
                  <div className="ts-weekdots" aria-label={tr("این هفته", "This week")}>
                    {weekDays(today).map((d) => <i key={d} className={`${set.has(d) ? "is-on" : ""}${!isScheduled(h.days, d) ? " is-off" : ""}${d === today ? " is-today" : ""}`} />)}
                  </div>
                  <div className="ts-hint ts-num">{tr("این هفته", "This week")} {s.weekDone}/{h.targetPerWeek} · {s.successRate30}%</div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {habits.length === 0 && <div className="ts-card ts-empty">{tr("عادت‌های کوچیک، زندگی بزرگ می‌سازن. اولین عادتت رو اضافه کن.", "Small habits build a big life. Add your first one.")}</div>}

      {sheet && <TsHabitSheet open onClose={() => setSheet(null)} habit={sheet.habit} categories={cats} onSaved={() => void load()} />}
      {detailHabit && (
        <HabitDetail habit={detailHabit} today={today} onClose={() => setDetail(null)} onEdit={() => { setDetail(null); setSheet({ habit: detailHabit }); }}
          onArchived={() => { setDetail(null); void load(); }} onChanged={() => void load()} />
      )}
    </>
  );
}

function HabitDetail({ habit, today, onClose, onEdit, onArchived, onChanged }: { habit: TsHabit; today: string; onClose: () => void; onEdit: () => void; onArchived: () => void; onChanged: () => void }) {
  const [data, setData] = useState<{ stats: TsHabitStats; logs: { day: string; done: boolean }[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const en = isEn();
  useEffect(() => { tsApi.habitHistory(habit.id).then((r) => setData({ stats: r.stats, logs: r.logs })).catch((e) => setErr((e as Error).message)); }, [habit.id]);
  const done = useMemo(() => new Set((data?.logs ?? []).filter((l) => l.done).map((l) => l.day)), [data]);
  const total = done.size;
  const toggle = async (day: string, v: boolean) => {
    setData((cur) => cur && { ...cur, logs: v ? [...cur.logs.filter((l) => l.day !== day), { day, done: true }] : cur.logs.filter((l) => l.day !== day) });
    try { const r = await tsApi.logHabit(habit.id, day, v); setData((cur) => cur && { ...cur, stats: { ...cur.stats, ...r.stats } }); onChanged(); } catch (e) { setErr((e as Error).message); }
  };
  const archive = async () => { setBusy(true); try { await tsApi.deleteHabit(habit.id); onArchived(); } catch (e) { setErr((e as Error).message); setBusy(false); } };
  const Icon = habitIcon(habit.icon);
  return (
    <TsSheet open onClose={onClose} wide title={<span className="ts-hdetail-title" style={{ ["--c" as string]: tsColorVar(habit.color) }}><span className="ts-hicon"><Icon size={18} /></span>{habit.name}</span>}
      footer={confirm ? (
        <><span className="ts-hint">{tr("عادت بایگانی بشه؟ سابقه‌اش می‌مونه.", "Archive this habit? History is kept.")}</span><span className="ts-spacer" /><button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm(false)}>{tr("انصراف", "Cancel")}</button><button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={archive}>{tr("بایگانی", "Archive")}</button></>
      ) : (
        <><button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm(true)}><Archive size={15} />{tr("بایگانی", "Archive")}</button><span className="ts-spacer" /><button type="button" className="btn btn-primary btn-sm" onClick={onEdit}><Pencil size={15} />{tr("ویرایش", "Edit")}</button></>
      )}>
      {!data && !err && <div className="ts-empty"><Spinner size={20} /></div>}
      {err && <div className="ts-error" role="alert">{err}</div>}
      {data && (
        <>
          <div className="ts-hstats" style={{ ["--c" as string]: tsColorVar(habit.color) }}>
            <div><b className="ts-num">{data.stats.streak}</b><span>{tr("روز پشت هم", "Streak")}</span></div>
            <div><b className="ts-num">{data.stats.best}</b><span>{tr("بهترین زنجیره", "Best streak")}</span></div>
            <div><b className="ts-num">{data.stats.successRate30}%</b><span>{tr("موفقیت 30 روز", "30-day success")}</span></div>
            <div><b className="ts-num">{total}</b><span>{tr("کل انجام‌ها", "Total done")}</span></div>
          </div>
          <div style={{ ["--c" as string]: tsColorVar(habit.color) }}>
            <TsHabitCalendar doneDays={done} today={today} schedule={habit.days} onToggle={toggle} />
          </div>
          <div className="ts-hint">{tr("روی هر روز بزن تا انجام‌شدنش عوض بشه.", "Tap a day to toggle it.")}{en ? "" : ""}</div>
        </>
      )}
    </TsSheet>
  );
}
