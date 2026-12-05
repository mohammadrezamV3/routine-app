"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, Clock, History, ListChecks, Play, Plus, Square } from "lucide-react";
import "@/components/ts-today.css";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { Spinner } from "@/components/Spinner";
import { SmartLink } from "@/components/SmartLink";
import { TsHead } from "@/components/TsHead";
import { LiveSpent, LiveTotal } from "@/components/TsLive";
import { TsTimeline } from "@/components/TsTimeline";
import { TsTimerCard } from "@/components/TsTimerCard";
import { TsGuestPrompt, colorVar, errMsg, useTsAuth } from "@/components/tsShared";
import { faNum, isoLocal, jMonthName, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { TsDateBar } from "@/components/TsDateBar";
import { TS_FILTER_ALL, TS_FILTER_PERSONAL, TsFilterSheet, emptyTsFilter, tsFilterActive, type TsFilter } from "@/components/TsFilterSheet";
import { ROUTINE_PLAN_KEY } from "@/lib/trial";
import { entryOffer } from "@/lib/planPricing";
import { usePlanPricing } from "@/lib/usePlanPricing";
import { useDashboardRoutine } from "@/lib/useDashboardRoutine";
import { tsApi } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { timeEndMinutes, timeStartMinutes } from "@/lib/schedule";
import { TS_COLORS, type TsColor, type TsEntry, type TsToday as TodayData } from "@/lib/timesheet/types";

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
  if (auth === "loading") return <><TsHead /><div className="ts-skel ts-skel-hero" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back="/timesheet" /></>;
  return <Today initialDay={initialDay} />;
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

const passes = (e: TsEntry, f: TsFilter) =>
  (f.group === TS_FILTER_ALL || (f.group === TS_FILTER_PERSONAL ? e.groupId === null : e.groupId === f.group)) && (f.project === TS_FILTER_ALL || e.projectId === f.project);

function Today({ initialDay }: { initialDay: string | null }) {
  // روز انتخاب‌شده: null = امروز (به وقت کاربر در سرور)
  const [selected, setSelected] = useState<string | null>(initialDay);
  const [serverToday, setServerToday] = useState<string | null>(null);
  const [filter, setFilter] = useState<TsFilter>(emptyTsFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ entry: TsEntry | null } | null>(null);
  const routine = useDashboardRoutine("full");
  const [rBusy, setRBusy] = useState<string | null>(null);
  const [rErr, setRErr] = useState<string | null>(null);
  const [focusReq, setFocusReq] = useState(0);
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
    const asked = selectedRef.current;
    tsApi.today(asked ?? undefined).then((d) => {
      if (selectedRef.current !== asked) return; // پاسخ روز قبلی
      if (!asked) setServerToday(d.day);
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
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    load();
    try {
      const u = new URL(window.location.href);
      if (selected) u.searchParams.set("day", selected); else u.searchParams.delete("day");
      window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
    } catch { /* بدون تاثیر روی عملکرد */ }
  }, [selected, load]);

  const localToday = serverToday ?? isoLocal(new Date());
  const isToday = selected === null || selected === localToday;
  const isFuture = !isToday && !!selected && selected > localToday;
  const stripIso = selected ?? localToday;
  const pickDay = (iso: string) => setSelected(iso === localToday ? null : iso);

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

  if (!data) {
    return (
      <>
        <TsHead />
        {error ? <p className="ts-error" role="alert">{error}</p> : <div className="ts-skel ts-skel-hero" />}
      </>
    );
  }

  const done = data.entries.filter((e) => e.endedAt && passes(e, filter));
  const listed: { e: TsEntry; out: boolean }[] = [...done].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).map((e) => ({ e, out: false }));
  for (const g of [...leaving].filter((x) => passes(x.e, filter)).sort((a, b) => a.at - b.at)) listed.splice(Math.min(g.at, listed.length), 0, { e: g.e, out: true });
  const entryColor = (e: TsEntry) => (e.projectColor ? colorVar(e.projectColor) : e.groupId ? colorVar(data.groups.find((g) => g.id === e.groupId)?.color) : "var(--accent)");
  const tasks = routine.tasks;
  const runShown = data.running && data.running.day === data.day && passes(data.running, filter) ? data.running : null;
  return (
    <>
      <TsHead sub={dayTitle(data.day)} />
      <TsDateBar activeIso={stripIso} isToday={isToday} filterActive={tsFilterActive(filter)} onSelect={pickDay} onToday={() => setSelected(null)} onFilter={() => setFilterOpen(true)} />
      {!data.canWrite && <Lock />}
      <TsTimerCard today={data} isToday={isToday} tasks={tasks} onChanged={load} focusRequest={focusReq} />
      <div className={`th-boxes${isToday ? "" : " is-single"}`}>
        {isToday && <TsBox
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
        </TsBox>}

        <TsBox
          className="th-box"
          icon={<History />}
          title={isToday ? tr("ثبت‌های امروز", "Today's entries") : dayTitle(data.day)}
          action={
            <>
              <LiveTotal today={data} />
              {data.canWrite && !isFuture && (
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
              text={tsFilterActive(filter) ? tr("با این فیلتر ثبتی نیست.", "No entries match this filter.") : isToday ? tr("امروز هنوز چیزی ثبت نشده.", "Nothing tracked today.") : tr("این روز ثبتی نداری.", "No entries on this day.")}
            />
          ) : (
            <TsTimeline listed={listed} running={runShown} colorOf={entryColor} onOpen={(e) => setSheet({ entry: e })} />
          )}
        </TsBox>
      </div>
      {filterOpen && <TsFilterSheet filter={filter} groups={data.groups} projects={data.projects} onChange={setFilter} onClose={() => setFilterOpen(false)} />}
      {sheet && <TsEntrySheet today={data} entry={sheet.entry} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} onDeleted={() => { setSheet(null); load(); }} />}
    </>
  );
}
