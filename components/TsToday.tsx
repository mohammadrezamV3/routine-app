"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, Clock, History, ListChecks, Play, Plus, Square } from "lucide-react";
import "@/components/ts-today.css";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { Spinner } from "@/components/Spinner";
import { SmartLink } from "@/components/SmartLink";
import { TsHead } from "@/components/TsHead";
import { TsDayTape, type TapeProgram } from "@/components/TsDayTape";
import { LiveSpent, LiveTotal } from "@/components/TsLive";
import { TsTimeline } from "@/components/TsTimeline";
import { TsTimerCard } from "@/components/TsTimerCard";
import { TsGuestPrompt, colorVar, errMsg, useTsAuth } from "@/components/tsShared";
import { faNum, jMonthName, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { ROUTINE_PLAN_KEY } from "@/lib/trial";
import { entryOffer } from "@/lib/planPricing";
import { usePlanPricing } from "@/lib/usePlanPricing";
import { useDashboardRoutine } from "@/lib/useDashboardRoutine";
import { tsApi } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { slotMinutes } from "@/lib/timesheet/dayTape";
import { TS_COLORS, type TsColor, type TsEntry, type TsProject, type TsToday as TodayData } from "@/lib/timesheet/types";

const TsEntrySheet = dynamic(() => import("@/components/TsEntrySheet").then((m) => m.TsEntrySheet), { ssr: false });

const LEAVE_MS = 260;
const PALETTE: TsColor[] = TS_COLORS.filter((c) => c !== "gray" && c !== "red");

const hm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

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
      <p>{tr("ثبت زمان با پلن «روتین من» فعال می‌شه.", "Time tracking needs the My Routine plan.")}</p>
      <SmartLink href={`/subscription/checkout?plan=${ROUTINE_PLAN_KEY}&duration=${offer.duration}`} prefetch={false} className="btn btn-primary">
        {ready ? tr(`خرید «روتین من» (${offer.label})`, `Get My Routine (${offer.label})`) : tr("خرید «روتین من»", "Get My Routine")}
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
  const prowsRef = useRef<HTMLDivElement>(null);
  const runKey = data?.running?.routineKey ?? null;
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    const box = prowsRef.current;
    if (!box || !runKey || scrolledFor.current === runKey) return;
    const row = box.querySelector<HTMLElement>("[data-run]");
    if (!row) return;
    scrolledFor.current = runKey;
    box.scrollTop = Math.max(0, row.offsetTop - box.offsetTop - 8);
  }, [runKey, data]);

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
  const listed: { e: TsEntry; out: boolean }[] = [...done].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).map((e) => ({ e, out: false }));
  for (const g of [...leaving].sort((a, b) => a.at - b.at)) listed.splice(Math.min(g.at, listed.length), 0, { e: g.e, out: true });
  const entryColor = (e: TsEntry) => (e.projectColor ? colorVar(e.projectColor) : e.groupId ? colorVar(data.groups.find((g) => g.id === e.groupId)?.color) : "var(--accent)");
  const tasks = routine.tasks;
  const programs: TapeProgram[] = routine.ready
    ? tasks.map((t, i) => { const s = slotMinutes(t.time); return { id: t.id, name: t.name, startMin: s.start, endMin: s.end, color: colorVar(PALETTE[i % PALETTE.length]) }; })
    : [];

  const tape = routine.ready ? (
    <TsDayTape
      day={data.day} done={done} running={data.running} programs={programs} colorOf={entryColor}
      canWrite={data.canWrite} busy={rBusy !== null} onOpenEntry={(e) => setSheet({ entry: e })} onStartProgram={startRoutine}
    />
  ) : <div className="ts-skel th-tape-skel" aria-hidden />;

  return (
    <>
      <TsHead sub={dayTitle(data.day)} />
      {!data.canWrite && <Lock />}
      <TsTimerCard today={data} onChanged={load} onProjectAdded={addProject} tape={tape} />
      <div className="th-boxes">
        <TsBox
          className="th-box"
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
            <div className={`th-prows${tasks.length > 5 ? " is-more" : ""}`} ref={prowsRef}>
              {tasks.map((t, i) => {
                const isRun = data.running?.routineKey === t.id;
                const slot = slotMinutes(t.time);
                const planned = slot.start != null && slot.end != null ? (slot.end > slot.start ? slot.end - slot.start : slot.end + 1440 - slot.start) : null;
                const window = slot.start == null ? "" : slot.end == null ? hm(slot.start) : `${hm(slot.start)} - ${hm(slot.end)}`;
                return (
                  <div key={t.id} className="th-prow" data-run={isRun || undefined} data-done={t.done || undefined} style={{ ["--c" as string]: colorVar(PALETTE[i % PALETTE.length]) }}>
                    <i className="th-pcolor" aria-hidden />
                    <div className="th-pmain">
                      <div className="th-ptop">
                        <span className="th-ptitle">{t.name}</span>
                        {isRun && <i className="th-livedot" aria-hidden />}
                      </div>
                      <div className="th-pmeta">
                        <span className="th-pwin ts-num">{window}</span>
                        <LiveSpent spent={data.byRoutine[t.id] ?? 0} planned={planned} run={isRun ? data.running : null} />
                      </div>
                    </div>
                    {isRun ? (
                      <button type="button" className="btn btn-danger btn-icon th-round" aria-label={tr("توقف تایمر", "Stop timer")} disabled={rBusy !== null || !data.canWrite} onClick={stopRun}>
                        {rBusy === "stop" ? <Spinner size={16} label={null} /> : <Square size={14} fill="currentColor" aria-hidden />}
                      </button>
                    ) : (
                      <button type="button" className="btn btn-outline btn-icon th-round th-play" aria-label={tr(`شروع تایمر برای ${t.name}`, `Start timer for ${t.name}`)} disabled={rBusy !== null || !data.canWrite} onClick={() => startRoutine(t.id, t.name)}>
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
          className="th-box"
          icon={<History />}
          title={tr("ثبت‌های امروز", "Today's entries")}
          action={
            <>
              <LiveTotal today={data} />
              {data.canWrite && (
                <button type="button" className="btn btn-tonal btn-sm ts-add-desk" onClick={() => setSheet({ entry: null })}>
                  <Plus size={14} aria-hidden />{tr("ثبت دستی", "Add manually")}
                </button>
              )}
            </>
          }
        >
          {listed.length === 0 && !data.running ? (
            <TsEmpty
              icon={<Clock />}
              text={tr("امروز هنوز چیزی ثبت نشده.", "Nothing tracked today.")}
              action={data.canWrite ? (
                <button type="button" className="btn btn-tonal btn-sm" onClick={() => setSheet({ entry: null })}>
                  <Plus size={14} aria-hidden />{tr("ثبت دستی", "Add manually")}
                </button>
              ) : undefined}
            />
          ) : (
            <TsTimeline listed={listed} running={data.running} colorOf={entryColor} onOpen={(e) => setSheet({ entry: e })} />
          )}
        </TsBox>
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
