"use client";

import "./ts-habits.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Archive, Flame, Pencil, Plus } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { TsHabitCalendar } from "@/components/TsHabitCalendar";
import { TsSheet } from "@/components/TsSheet";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { habitIcon } from "@/lib/timesheet/habitIcons";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsCategory, TsHabit, TsHabitStats } from "@/lib/timesheet/types";

const TsHabitSheet = dynamic(() => import("@/components/TsHabitSheet").then((m) => m.TsHabitSheet), { ssr: false });

type View = { t: "list" } | { t: "detail"; id: string } | { t: "edit"; habit: TsHabit | null };

// مدیریت عادت‌ها (بدون صفحه‌ی جدا): فهرست، ساخت، ویرایش، بایگانی و تقویم هر عادت
export function TsHabitManage({ today, onClose, onChanged }: { today: string; onClose: () => void; onChanged: () => void }) {
  const [habits, setHabits] = useState<TsHabit[] | null>(null);
  const [stats, setStats] = useState<Record<string, TsHabitStats>>({});
  const [cats, setCats] = useState<TsCategory[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<View>({ t: "list" });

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
  const back = () => { setView({ t: "list" }); void load(); onChanged(); };

  if (view.t === "edit") return <TsHabitSheet open onClose={back} habit={view.habit} categories={cats} onSaved={() => { setView({ t: "list" }); void load(); onChanged(); }} />;
  const detail = view.t === "detail" ? habits?.find((h) => h.id === view.id) ?? null : null;
  if (detail) return <HabitDetail habit={detail} today={today} onClose={back} onEdit={() => setView({ t: "edit", habit: detail })} onChanged={onChanged} />;

  return (
    <TsSheet open onClose={onClose} title={tr("عادت‌ها", "Habits")}
      footer={<><span className="ts-spacer" /><button type="button" className="btn btn-primary" onClick={() => setView({ t: "edit", habit: null })}><Plus size={16} />{tr("عادت جدید", "New habit")}</button></>}>
      {!habits && !err && <div className="ts-empty"><Spinner size={20} /></div>}
      {err && <div className="ts-error" role="alert">{err}</div>}
      {habits && habits.length === 0 && <div className="ts-empty">{tr("عادت‌های کوچیک، زندگی بزرگ می‌سازن. اولین عادتت رو اضافه کن.", "Small habits build a big life. Add your first one.")}</div>}
      {habits && habits.length > 0 && (
        <ul className="ts-hlist">
          {habits.map((h) => {
            const Icon = habitIcon(h.icon);
            const s = stats[h.id];
            return (
              <li key={h.id}>
                <button type="button" className="ts-hitem" style={{ ["--c" as string]: tsColorVar(h.color) }} onClick={() => setView({ t: "detail", id: h.id })}>
                  <span className="ts-hicon"><Icon size={18} /></span>
                  <span className="ts-hitem-name"><b>{h.name}</b>{h.goal && <small>{h.goal}</small>}</span>
                  <span className="ts-hstreak ts-num"><Flame size={14} />{s?.streak ?? 0}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </TsSheet>
  );
}

function HabitDetail({ habit, today, onClose, onEdit, onChanged }: { habit: TsHabit; today: string; onClose: () => void; onEdit: () => void; onChanged: () => void }) {
  const [data, setData] = useState<{ stats: TsHabitStats; logs: { day: string; done: boolean }[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { tsApi.habitHistory(habit.id).then((r) => setData({ stats: r.stats, logs: r.logs })).catch((e) => setErr((e as Error).message)); }, [habit.id]);
  const done = useMemo(() => new Set((data?.logs ?? []).filter((l) => l.done).map((l) => l.day)), [data]);
  const toggle = async (day: string, v: boolean) => {
    setData((cur) => cur && { ...cur, logs: v ? [...cur.logs.filter((l) => l.day !== day), { day, done: true }] : cur.logs.filter((l) => l.day !== day) });
    try { const r = await tsApi.logHabit(habit.id, day, v); setData((cur) => cur && { ...cur, stats: { ...cur.stats, ...r.stats } }); onChanged(); } catch (e) { setErr((e as Error).message); }
  };
  const archive = async () => { setBusy(true); try { await tsApi.deleteHabit(habit.id); onClose(); } catch (e) { setErr((e as Error).message); setBusy(false); } };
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
            <div><b className="ts-num">{done.size}</b><span>{tr("کل انجام‌ها", "Total done")}</span></div>
          </div>
          <div style={{ ["--c" as string]: tsColorVar(habit.color) }}>
            <TsHabitCalendar doneDays={done} today={today} schedule={habit.days} onToggle={toggle} />
          </div>
          <div className="ts-hint">{tr("روی هر روز بزن تا انجام‌شدنش عوض بشه.", "Tap a day to toggle it.")}</div>
        </>
      )}
    </TsSheet>
  );
}
