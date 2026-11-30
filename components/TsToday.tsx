"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, Clock, History, ListChecks, Play, Plus, Square } from "lucide-react";
import "@/components/ts-today.css";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { Spinner } from "@/components/Spinner";
import { SmartLink } from "@/components/SmartLink";
import { TsHead } from "@/components/TsHead";
import { TsTimerCard } from "@/components/TsTimerCard";
import { TsGuestPrompt, clockHM, colorVar, errMsg, useTsAuth } from "@/components/tsShared";
import { faNum, jMonthName, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { ROUTINE_PLAN_KEY } from "@/lib/trial";
import { entryOffer } from "@/lib/planPricing";
import { usePlanPricing } from "@/lib/usePlanPricing";
import { useDashboardRoutine } from "@/lib/useDashboardRoutine";
import { tsApi } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_COLORS, type TsColor, type TsEntry, type TsProject, type TsToday as TodayData } from "@/lib/timesheet/types";

const TsEntrySheet = dynamic(() => import("@/components/TsEntrySheet").then((m) => m.TsEntrySheet), { ssr: false });

const LEAVE_MS = 260;
const PALETTE: TsColor[] = TS_COLORS.filter((c) => c !== "gray" && c !== "red");

/** "08:00 - 09:30" → { start: "08:00", planned: 90 } */
function parseSlot(time: string): { start: string | null; planned: number | null } {
  const m = /(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/.exec(time || "");
  if (m) {
    const a = Number(m[1]) * 60 + Number(m[2]);
    let b = Number(m[3]) * 60 + Number(m[4]);
    if (b <= a) b += 24 * 60;
    return { start: `${m[1].padStart(2, "0")}:${m[2]}`, planned: b - a };
  }
  const one = /(\d{1,2}):(\d{2})/.exec(time || "");
  return { start: one ? `${one[1].padStart(2, "0")}:${one[2]}` : null, planned: null };
}

export function dayTitle(day: string): string {
  const [, jm, jd] = jalaliOfDay(day);
  const js = new Date(`${day}T00:00:00Z`).getUTCDay();
  return `${weekdayName(js)} ${faNum(jd)} ${jMonthName(jm - 1)}`;
}

export function TsToday() {
  const auth = useTsAuth();
  if (auth === "loading") return <><TsHead /><div className="ts-skel ts-skel-hero" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back="/timesheet" /></>;
  return <Today />;
}

function Lock() {
  const { pricing, ready } = usePlanPricing();
  const offer = entryOffer(pricing, ROUTINE_PLAN_KEY);
  return (
    <section className="ts-card ts-lock m-rise">
      <p>{tr("ثبت زمان با پلن «روتین من» فعال می‌شه. گزارش‌های قبلیت سر جاشونه.", "Time tracking comes with the My Routine plan. Your past reports are still here.")}</p>
      <SmartLink href={`/subscription/checkout?plan=${ROUTINE_PLAN_KEY}&duration=${offer.duration}`} prefetch={false} className="btn btn-primary">
        {ready ? tr(`خرید «روتین من» — ${offer.label}`, `Get My Routine — ${offer.label}`) : tr("خرید «روتین من»", "Get My Routine")}
      </SmartLink>
    </section>
  );
}

// نمایش دکمه‌ی شناور: پایین‌کشیدن مخفی، بالاکشیدن (حدود 8px) یا بالای صفحه نمایش می‌ده
function useFabVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    let last = window.scrollY, tick = false, vis = true;
    const set = (v: boolean) => { if (v !== vis) { vis = v; setVisible(v); } };
    const run = () => {
      tick = false;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (y < 24 || max <= 8) set(true);
      else if (y - last > 8) set(false);
      else if (last - y > 8) set(true);
      if (Math.abs(y - last) > 8) last = y;
    };
    const on = () => { if (!tick) { tick = true; requestAnimationFrame(run); } };
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, []);
  return visible;
}

function Today() {
  const fabVisible = useFabVisible();
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ entry: TsEntry | null } | null>(null);
  const routine = useDashboardRoutine("full");
  const [rBusy, setRBusy] = useState<string | null>(null);
  const [rErr, setRErr] = useState<string | null>(null);
  // ثبت‌هایی که از فهرست رفتن: چند لحظه با انیمیشن جمع‌شدن نگه داشته می‌شن و بعد برداشته می‌شن
  const [leaving, setLeaving] = useState<{ e: TsEntry; at: number }[]>([]);
  const prevRef = useRef<TodayData | null>(null);

  const load = useCallback(() => {
    tsApi.today().then((d) => {
      const prev = prevRef.current;
      if (prev && prev.day === d.day) {
        const ids = new Set(d.entries.map((x) => x.id));
        const gone = prev.entries.filter((x) => x.endedAt).map((e, at) => ({ e, at })).filter((g) => !ids.has(g.e.id));
        if (gone.length && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          setLeaving((l) => [...l, ...gone]);
          window.setTimeout(() => setLeaving((l) => l.filter((x) => !gone.includes(x))), LEAVE_MS);
        }
      }
      prevRef.current = d;
      setData(d);
      setError(null);
    }).catch((e) => setError(errMsg(e)));
  }, []);
  useEffect(() => {
    load();
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [load]);

  async function startRoutine(id: string, name: string) {
    setRBusy(id); setRErr(null);
    try { await tsApi.start({ title: name, routineKey: id, routineTitle: name }); load(); } catch (e) { setRErr(errMsg(e)); }
    setRBusy(null);
  }
  async function stopRun() {
    setRBusy("stop"); setRErr(null);
    try { await tsApi.stop(); load(); } catch (e) { setRErr(errMsg(e)); }
    setRBusy(null);
  }
  const addProject = (p: TsProject) => setData((d) => (d ? { ...d, projects: [...d.projects, p] } : d));

  if (!data) {
    return (
      <>
        <TsHead />
        {error ? <p className="ts-error" role="alert">{error}</p> : <div className="ts-skel ts-skel-hero" />}
      </>
    );
  }

  const done = data.entries.filter((e) => e.endedAt);
  const listed: { e: TsEntry; out: boolean }[] = done.map((e) => ({ e, out: false }));
  for (const g of [...leaving].sort((a, b) => a.at - b.at)) listed.splice(Math.min(g.at, listed.length), 0, { e: g.e, out: true });
  const runTask = data.running?.routineKey ? routine.tasks.find((t) => t.id === data.running?.routineKey) : null;
  const plannedMin = runTask ? parseSlot(runTask.time).planned : null;
  const entryColor = (e: TsEntry) => (e.projectColor ? colorVar(e.projectColor) : e.groupId ? colorVar(data.groups.find((g) => g.id === e.groupId)?.color) : "var(--accent)");
  const DAY_MIN = 480;
  const rest = Math.max(0, DAY_MIN - data.totalMinutes);
  const tasks = routine.tasks;
  const meta = (e: TsEntry) => {
    const parts = [e.routineTitle ? tr("از روتین", "Routine") : e.groupName ?? tr("شخصی", "Personal")];
    if (e.projectName) parts.push(e.projectName);
    return `${parts.join(" · ")} · ${clockHM(e.startedAt)} ${tr("تا", "to")} ${e.endedAt ? clockHM(e.endedAt) : ""}`;
  };

  return (
    <>
      <TsHead sub={dayTitle(data.day)} />
      {!data.canWrite && <Lock />}
      <div className="ts-today-grid">
        <div className="ts-col m-stagger">
          <TsTimerCard today={data} plannedMin={plannedMin} onChanged={load} onProjectAdded={addProject} />
        </div>
        <div className="ts-col m-stagger">
          <TsBox
            className="ts-tbox"
            icon={<ListChecks />}
            title={tr("از روتین امروز", "From today's routine")}
            action={<SmartLink href="/weekly" className="btn btn-ghost btn-sm">{tr("برنامه روزانه", "Daily plan")}</SmartLink>}
          >
            {!routine.ready ? (
              <div className="ts-skel ts-skel-rows" aria-hidden />
            ) : tasks.length === 0 ? (
              <TsEmpty
                icon={<CalendarPlus />}
                text={tr("برنامه‌ای برای امروز نداری.", "No programs for today.")}
                action={<SmartLink href="/weekly" className="btn btn-tonal btn-sm">{tr("ساخت برنامه", "Add a program")}</SmartLink>}
              />
            ) : (
              <div className="ts-rows m-stagger">
                {tasks.map((t, i) => {
                  const isRun = data.running?.routineKey === t.id;
                  const spent = data.byRoutine[t.id] ?? 0;
                  const slot = parseSlot(t.time);
                  const pct = slot.planned ? Math.min(100, Math.round((spent / slot.planned) * 100)) : spent > 0 ? 100 : 0;
                  return (
                    <div key={t.id} className="ts-rrow" data-done={t.done || undefined} style={{ ["--c" as string]: colorVar(PALETTE[i % PALETTE.length]) }}>
                      {slot.start && <span className="ts-timebadge ts-num">{slot.start}</span>}
                      <div className="ts-rmain">
                        <div className="ts-rmain-top">
                          <span className="ts-row-title">{t.name}</span>
                          <span className="ts-num">{slot.planned ? `${fmtHM(spent)} / ${fmtHM(slot.planned)}` : fmtHM(spent)}</span>
                        </div>
                        <div className="ts-rbarline"><i style={{ ["--p" as string]: pct / 100 }} /></div>
                      </div>
                      {isRun ? (
                        <button type="button" className="btn btn-danger btn-icon" aria-label={tr("توقف تایمر", "Stop timer")} disabled={rBusy !== null || !data.canWrite} onClick={stopRun}>
                          {rBusy === "stop" ? <Spinner size={16} label={null} /> : <Square size={14} fill="currentColor" aria-hidden />}
                        </button>
                      ) : (
                        <button type="button" className="btn btn-outline btn-icon ts-play" aria-label={tr(`شروع تایمر برای ${t.name}`, `Start timer for ${t.name}`)} disabled={rBusy !== null || !data.canWrite} onClick={() => startRoutine(t.id, t.name)}>
                          {rBusy === t.id ? <Spinner size={16} label={null} /> : <Play size={14} fill="currentColor" aria-hidden />}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {rErr && <p className="ts-error" role="alert">{rErr}</p>}
          </TsBox>

          <TsBox
            className="ts-tbox"
            icon={<History />}
            title={tr("ثبت‌های امروز", "Today's entries")}
            action={
              <>
                <b className="ts-num ts-gradtext ts-box-total">{fmtHM(data.totalMinutes)}</b>
                {data.canWrite && (
                  <button type="button" className="btn btn-tonal btn-sm ts-add-desk" onClick={() => setSheet({ entry: null })}>
                    <Plus size={14} aria-hidden />{tr("ثبت دستی", "Add manually")}
                  </button>
                )}
              </>
            }
          >
            {done.length > 0 && (
              <div className="ts-split m-bar" aria-hidden>
                {done.map((e) => <i key={e.id} style={{ flex: Math.max(1, e.minutes), ["--c" as string]: entryColor(e) }} />)}
                {rest > 0 && <i className="is-rest" style={{ flex: rest }} />}
              </div>
            )}
            {listed.length === 0 ? (
              <TsEmpty
                icon={<Clock />}
                text={tr("هنوز زمانی ثبت نکردی؛ تایمر رو روشن کن یا دستی ثبت کن.", "Nothing tracked yet. Start the timer or add time manually.")}
                action={data.canWrite ? (
                  <button type="button" className="btn btn-tonal btn-sm" onClick={() => setSheet({ entry: null })}>
                    <Plus size={14} aria-hidden />{tr("ثبت دستی", "Add manually")}
                  </button>
                ) : undefined}
              />
            ) : (
              <ul className="ts-entries m-stagger">
                {listed.map(({ e, out }) => (
                  <li key={e.id} className={out ? "ts-leaving" : undefined} aria-hidden={out || undefined}>
                    <div className="ts-entry-clip">
                      <button type="button" className="ts-entry" tabIndex={out ? -1 : undefined} onClick={() => setSheet({ entry: e })}>
                        <i className="ts-glow" style={{ ["--c" as string]: entryColor(e) }} aria-hidden />
                        <span className="ts-grow">
                          <span className="ts-row-title">{e.title}</span>
                          <span className="ts-row-sub">{meta(e)}</span>
                        </span>
                        <span className="ts-num ts-row-dur">{fmtHM(e.minutes)}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </TsBox>
        </div>
      </div>
      {data.canWrite && (
        <button type="button" className="btn btn-icon ts-fab" data-hidden={!fabVisible || undefined} tabIndex={fabVisible ? undefined : -1} aria-label={tr("ثبت دستی زمان", "Add time manually")} onClick={() => setSheet({ entry: null })}>
          <Plus size={22} aria-hidden />
        </button>
      )}
      {sheet && <TsEntrySheet today={data} entry={sheet.entry} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />}
    </>
  );
}
