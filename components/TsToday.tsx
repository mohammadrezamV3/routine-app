"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { BarChart3, CalendarPlus, Clock, History, ListChecks, Play, Plus, Square } from "lucide-react";
import "@/components/ts-today.css";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { Spinner } from "@/components/Spinner";
import { SmartLink } from "@/components/SmartLink";
import { TsDateBar } from "@/components/TsDateBar";
import { TS_FILTER_ALL, TS_FILTER_PERSONAL, TsFilterSheet, emptyTsFilter, tsFilterActive, type TsFilter } from "@/components/TsFilterSheet";
import { TsGroupsSection } from "@/components/TsGroups";
import { TsHead } from "@/components/TsHead";
import { TsStats } from "@/components/TsStats";
import { LiveSpent, LiveTotal } from "@/components/TsLive";
import { TsTimeline } from "@/components/TsTimeline";
import { TsTimerCard } from "@/components/TsTimerCard";
import { TsGuestPrompt, colorVar, errMsg, useTsAuth } from "@/components/tsShared";
import { faNum, isoLocal, jMonthName, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { ROUTINE_PLAN_KEY } from "@/lib/trial";
import { entryOffer } from "@/lib/planPricing";
import { usePlanPricing } from "@/lib/usePlanPricing";
import { useDashboardRoutine } from "@/lib/useDashboardRoutine";
import { tsApi } from "@/lib/timesheet/client";
import { TS_FUTURE_DAYS, addDays, jalaliOfDay } from "@/lib/timesheet/days";
import { tasksForDate, timeEndMinutes, timeStartMinutes } from "@/lib/schedule";
import type { StartRoutineTask } from "@/components/TsStartSheet";
import { TS_COLORS, type TsColor, type TsEntry, type TsToday as TodayData } from "@/lib/timesheet/types";

const TsReportsSheet = dynamic(() => import("@/components/TsReportsSheet").then((m) => m.TsReportsSheet), { ssr: false });
const TsEntrySheet = dynamic(() => import("@/components/TsEntrySheet").then((m) => m.TsEntrySheet), { ssr: false });

const LEAVE_MS = 260;
const PALETTE: TsColor[] = TS_COLORS.filter((c) => c !== "gray" && c !== "red");

const slotMinutes = (time: string) => ({ start: timeStartMinutes(time), end: timeEndMinutes(time) });
const hm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function dayTitle(day: string): string {
  const [, jm, jd] = jalaliOfDay(day);
  const js = new Date(`${day}T00:00:00Z`).getUTCDay();
  return `${weekdayName(js)} ${faNum(jd)} ${jMonthName(jm - 1)}`;
}

export function TsToday({ initialDay = null }: { initialDay?: string | null }) {
  const auth = useTsAuth();
  if (auth === "loading") return <><TsHead /><div className="ts-skel ts-skel-strip" /><div className="ts-skel ts-skel-hero" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back="/timesheet" /></>;
  return <Today initialDay={initialDay} />;
}

function Lock() {
  const { pricing, ready } = usePlanPricing();
  const offer = entryOffer(pricing, ROUTINE_PLAN_KEY);
  return (
    <section className="ts-card ts-lock m-rise">
      <p>{tr("ثبت زمان با «پلن روتین» فعال می‌شه.", "Time tracking needs the Routine plan.")}</p>
      <SmartLink href={`/subscription/checkout?plan=${ROUTINE_PLAN_KEY}&duration=${offer.duration}`} prefetch={false} className="btn btn-primary">
        {ready ? tr(`خرید «روتین من» (${offer.label})`, `Get My Routine (${offer.label})`) : tr("خرید «روتین من»", "Get My Routine")}
      </SmartLink>
    </section>
  );
}

const passes = (e: TsEntry, f: TsFilter) =>
  (f.group === TS_FILTER_ALL || (f.group === TS_FILTER_PERSONAL ? e.groupId === null : e.groupId === f.group)) && (f.project === TS_FILTER_ALL || e.projectId === f.project);

function Today({ initialDay }: { initialDay: string | null }) {
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ entry: TsEntry | null } | null>(null);
  const [report, setReport] = useState<{ group: string | null; exportError?: boolean } | null>(null);
  // روز انتخاب‌شده در نوار تاریخ: null = امروز
  const [selected, setSelected] = useState<string | null>(initialDay);
  const [filter, setFilter] = useState<TsFilter>(emptyTsFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const [focusReq, setFocusReq] = useState(0);
  // با ?day هنوز امروز سرور نیومده: تا اون موقع امروز مرورگر ملاکه تا روز گذشته درست «گذشته» نشون داده بشه
  const [todayIso, setTodayIso] = useState<string | null>(() => (initialDay ? isoLocal(new Date()) : null));
  const [switching, setSwitching] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const selRef = useRef<string | null>(initialDay);
  const reqRef = useRef(0);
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
    const id = ++reqRef.current;
    const day = selRef.current ?? undefined;
    tsApi.today(day).then((d) => {
      if (id !== reqRef.current) return;
      const prev = prevRef.current;
      if (prev && prev.day === d.day) {
        const ids = new Set(d.entries.map((x) => x.id));
        const gone = prev.entries.filter((x) => x.endedAt).map((e, at) => ({ e, at })).filter((g) => !ids.has(g.e.id));
        if (gone.length && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          setLeaving((l) => [...l, ...gone]);
          window.setTimeout(() => setLeaving((l) => l.filter((x) => !gone.includes(x))), LEAVE_MS);
        }
      }
      if (!day) setTodayIso(d.day);
      prevRef.current = d;
      setData(d);
      setError(null);
      setSwitching(false);
    }).catch((e) => { if (id === reqRef.current) { setError(errMsg(e)); setSwitching(false); } });
  }, []);
  useEffect(() => {
    load();
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [load]);

  // /timesheet?report=1&group=<id> پنجره‌ی گزارش رو باز می‌کنه
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("report") === "1") setReport({ group: p.get("group"), exportError: p.get("export_error") === "1" });
  }, []);
  function closeReport() {
    setReport(null);
    if (window.location.search) window.history.replaceState(null, "", "/timesheet" + window.location.hash);
  }

  // #groups: بعد از رسیدن داده، منتظر ظاهرشدن باکس گروه‌ها می‌مونیم و بهش می‌ریم
  const ready = !!data;
  useEffect(() => {
    if (!ready || window.location.hash !== "#groups") return;
    let n = 0;
    const t = window.setInterval(() => {
      const el = document.getElementById("groups");
      if (el || ++n > 15) { window.clearInterval(t); el?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    }, 200);
    return () => window.clearInterval(t);
  }, [ready]);

  const todayMax = todayIso ?? isoLocal(new Date());
  function pick(iso: string) {
    if (iso > addDays(todayMax, TS_FUTURE_DAYS)) return;
    const next = iso === todayMax ? null : iso;
    if (next === selRef.current) return;
    selRef.current = next;
    setSelected(next);
    setSwitching(true);
    load();
    try {
      const u = new URL(window.location.href);
      if (next) u.searchParams.set("day", next); else u.searchParams.delete("day");
      window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
    } catch { /* بدون تاثیر روی عملکرد */ }
  }
  function goToday() { setRecenter((k) => k + 1); pick(todayMax); }

  async function startRoutine(id: string, name: string) {
    setRBusy(id); setRErr(null);
    try { await tsApi.start({ title: name, routineKey: id, routineTitle: name }); load(); setFocusReq((n) => n + 1); } catch (e) { setRErr(errMsg(e)); }
    setRBusy(null);
  }
  async function stopRun() {
    setRBusy("stop"); setRErr(null);
    try { await tsApi.stop(); load(); } catch (e) { setRErr(errMsg(e)); }
    setRBusy(null);
  }

  const past = !!data && !!todayIso && data.day < todayIso;
  const future = !!data && !!todayIso && data.day > todayIso;
  const reportBtn = (
    <button type="button" className="btn btn-tonal th-report" onClick={() => setReport({ group: null })}>
      <BarChart3 size={17} aria-hidden />{tr("گزارش", "Report")}
    </button>
  );
  const strip = (
    <TsDateBar
      activeIso={selected ?? data?.day ?? todayMax}
      isToday={selected === null || selected === todayMax}
      filterActive={tsFilterActive(filter)}
      recenterKey={recenter}
      onSelect={pick}
      onToday={goToday}
      onFilter={() => setFilterOpen(true)}
    />
  );

  if (!data) {
    return (
      <>
        <TsHead end={reportBtn} />
        {strip}
        {error ? <p className="ts-error" role="alert">{error}</p> : <div className="ts-skel ts-skel-hero" />}
        {report && <TsReportsSheet initialGroupId={report.group} exportError={report.exportError} onClose={closeReport} />}
      </>
    );
  }

  const done = data.entries.filter((e) => e.endedAt && passes(e, filter));
  const listed: { e: TsEntry; out: boolean }[] = [...done].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).map((e) => ({ e, out: false }));
  for (const g of [...leaving].filter((x) => passes(x.e, filter)).sort((a, b) => a.at - b.at)) listed.splice(Math.min(g.at, listed.length), 0, { e: g.e, out: true });
  const entryColor = (e: TsEntry) => (e.projectColor ? colorVar(e.projectColor) : e.groupId ? colorVar(data.groups.find((g) => g.id === e.groupId)?.color) : "var(--accent)");
  // برنامه‌های روز انتخاب‌شده: امروز با وضعیت تیک روتین، روز آینده فقط از برنامه‌ی هفتگی
  const [fy, fm, fd] = data.day.split("-").map(Number);
  const tasks: (StartRoutineTask & { done?: boolean })[] = future ? tasksForDate(new Date(fy, fm - 1, fd), routine.opts).map((t) => ({ id: t.id, name: t.name, time: t.time })) : routine.tasks;
  const canAdd = data.canWrite && !(todayIso && data.day > todayIso);
  const runShown = !past && data.running && data.running.day === data.day && passes(data.running, filter) ? data.running : null;
  return (
    <>
      <TsHead sub={dayTitle(data.day)} end={reportBtn} />
      {strip}
      {!data.canWrite && <Lock />}
      <div className={`th-grid${switching ? " is-switching" : ""}`} aria-busy={switching || undefined}>
        <div className="th-col th-col-main">
          <TsTimerCard key={past ? "past" : future ? "future" : "now"} today={data} tasks={tasks} onChanged={load} past={past} future={future} onBackToToday={goToday} focusRequest={focusReq} />
          <TsStats today={data} past={past || future} />
          <TsBox
            className="th-box th-s-entries m-rise"
            icon={<History />}
            title={past || future ? tr("ثبت‌های این روز", "Entries of this day") : tr("ثبت‌های امروز", "Today's entries")}
            action={
              <>
                <LiveTotal today={data} />
                {canAdd && (
                  <button type="button" className="btn btn-tonal btn-sm btn-icon ts-add-desk" aria-label={tr("ثبت دستی", "Add manually")} title={tr("ثبت دستی", "Add manually")} onClick={() => setSheet({ entry: null })}>
                    <Plus size={16} aria-hidden />
                  </button>
                )}
              </>
            }
          >
            {listed.length === 0 && !runShown ? (
              <TsEmpty
                icon={<Clock />}
                text={tsFilterActive(filter) ? tr("با این فیلتر ثبتی نیست.", "No entries match this filter.") : future ? tr("این روز هنوز نرسیده.", "This day is not here yet.") : past ? tr("تو این روز چیزی ثبت نشده.", "Nothing tracked on this day.") : tr("امروز هنوز چیزی ثبت نشده.", "Nothing tracked today.")}
              />
            ) : (
              <TsTimeline listed={listed} running={runShown} colorOf={entryColor} onOpen={(e) => setSheet({ entry: e })} />
            )}
          </TsBox>
        </div>

        <div className="th-col th-col-side">
          {!past && (
            <TsBox
              className="th-box th-s-routine m-rise"
              icon={<ListChecks />}
              title={future ? tr("برنامه‌های این روز", "Programs of this day") : tr("از روتین امروز", "From today's routine")}
              action={<SmartLink href="/weekly" className="btn btn-ghost btn-sm">{tr("برنامه روزانه", "Daily plan")}</SmartLink>}
            >
              {!routine.ready ? (
                <div className="ts-skel ts-skel-rows" aria-hidden />
              ) : tasks.length === 0 ? (
                <TsEmpty
                  icon={<CalendarPlus />}
                  text={future ? tr("برای این روز برنامه‌ای نداری.", "No programs for this day.") : tr("برنامه‌ای برای امروز نداری.", "No programs for today.")}
                  action={<SmartLink href="/weekly" className="btn btn-tonal btn-sm">{tr("ساخت برنامه", "Add a program")}</SmartLink>}
                />
              ) : (
                <div className={`th-prows${tasks.length > 5 ? " is-more" : ""}`} ref={prowsRef}>
                  {tasks.map((t, i) => {
                    const isRun = !future && data.running?.routineKey === t.id;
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
                            {!future && <LiveSpent spent={data.byRoutine[t.id] ?? 0} planned={planned} run={isRun ? data.running : null} />}
                          </div>
                        </div>
                        {isRun ? (
                          <button type="button" className="btn btn-danger btn-icon th-round" aria-label={tr("توقف تایمر", "Stop timer")} disabled={rBusy !== null || !data.canWrite} onClick={stopRun}>
                            {rBusy === "stop" ? <Spinner size={16} label={null} /> : <Square size={14} fill="currentColor" aria-hidden />}
                          </button>
                        ) : (
                          <button type="button" className="btn btn-outline btn-icon th-round th-play" aria-label={tr(`شروع تایمر برای ${t.name}`, `Start timer for ${t.name}`)} disabled={rBusy !== null || !data.canWrite || future} hidden={future} onClick={() => startRoutine(t.id, t.name)}>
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
          )}
          <TsGroupsSection />
        </div>
      </div>
      {filterOpen && <TsFilterSheet filter={filter} groups={data.groups} projects={data.projects} onChange={setFilter} onClose={() => setFilterOpen(false)} />}
      {sheet && <TsEntrySheet today={data} entry={sheet.entry} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} onDeleted={() => { setSheet(null); load(); }} />}
      {report && <TsReportsSheet initialGroupId={report.group} exportError={report.exportError} onClose={closeReport} />}
    </>
  );
}
