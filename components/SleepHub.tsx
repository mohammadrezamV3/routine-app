"use client";

import "./sleep.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ICONS } from "./NavIcons";
import { RoutineTrialBanner } from "./RoutineTrialBanner";
import { PanelSkeleton } from "./PanelSkeleton";
import { SleepDial } from "./SleepDial";
import { SleepWeek } from "./SleepWeek";
import { SleepLogSheet, type SleepLogSheetProps } from "./SleepLogSheet";
import type { PlanTab } from "./SleepPlanSheet";
import { getSleepRange, saveSleep, SleepSaveError } from "@/lib/storage";
import { DEFAULT_SLEEP, DEFAULT_WAKE } from "@/lib/wakeSleep";
import { getSleepGoal } from "@/lib/sleepGoal";
import { getSleepLatency, setSleepLatency } from "@/lib/sleepLatency";
import { DEFAULT_LATENCY } from "@/lib/sleepCycles";
import { useLiveRefresh } from "@/lib/liveSync";
import { useFeature } from "@/lib/useFeatures";
import { isoLocal } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { addDaysIso, buildSleepTimes, isFutureWake, sleepInsights, sleepMinutes, type SleepRecord } from "@/lib/sleep";
import { getTracking, stopTracking, draftFromTracking, TRACKER_EVENT, type SleepTracking } from "@/lib/sleepTracker";

// بخش خواب (/sleep) — صفحه و سیستم جدای خودش، نه داخل صفحه‌ی روتین. دو کارت
// اصلی: صفحه‌ی ساعت 24 ساعته (SleepDial: هدف، دیشب، الان، دکمه‌ی اصلی؛ زدن
// باکس هدف خواب = SleepGoalSheet، باکس چرخه‌ها = SleepCycleSheet؛ لینک «آمار خواب» در سرتیتر همین کارته) و هفت شب اخیر (SleepWeek).
// روی دسکتاپ دو ستونه‌ست (ستون شروع = ساعت، ستون پایان = هفت شب + ابزارها)؛ زیر هفت شب چهار
// کاشی ابزار (SleepToolsPanels: صداها، تنفس، چرت، آمار) میاد و انتخاب یک شب
// در آمار همون شب رو برای ویرایش باز می‌کنه. لینک «آمار خواب» به آنالیز هفتگی
// هم می‌مونه. محاسبه‌ها خالص در lib/sleep.ts؛ persistence از lib/storage.ts.

/** چند شب به عقب خونده می‌شه (تحلیل‌ها و تقویم ماهانه) */
export const SLEEP_LOAD_DAYS = 120;

// پنجره‌ی برنامه خواب (چرخه‌ها + هدف) فقط بعد از hover/لمس/زدن یکی از دو باکس روی صفحه‌ی ساعت لود می‌شه
const loadPlanSheet = () => import("./SleepPlanSheet");
const SleepPlanSheet = dynamic(loadPlanSheet, { ssr: false });
// ردیف ابزارها (صدا، تنفس، چرت، آمار) جدا از اولین رندر لود می‌شه؛ تایمر چرت اونجا mount می‌مونه
const SleepToolsPanels = dynamic(() => import("./SleepToolsPanels").then((m) => m.SleepToolsPanels), {
  ssr: false,
  loading: () => <PanelSkeleton rows={1} />,
});

// نمای شب (تمام‌صفحه) فقط بعد از «دارم می‌خوابم»؛ چانکش کنار صفحه گرم نمی‌شه تا /sleep سبک بمونه
const loadNightFocus = () => import("./SleepNightFocus").then((m) => m.SleepNightFocus);
const SleepNightFocus = dynamic(loadNightFocus, { ssr: false });

type SheetState = { initial: SleepLogSheetProps["initial"]; existing: boolean; fromTracker?: boolean } | null;

export function SleepHub() {
  const [todayIso, setTodayIso] = useState("");
  const [entries, setEntries] = useState<SleepRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [target, setTarget] = useState({ wake: DEFAULT_WAKE, sleep: DEFAULT_SLEEP });
  const [tracking, setTracking] = useState<SleepTracking | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [planTab, setPlanTab] = useState<PlanTab | null>(null);
  const [latency, setLatency] = useState<number>(DEFAULT_LATENCY);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [nightMounted, setNightMounted] = useState(false);
  const [nightOpen, setNightOpen] = useState(false);
  const lastTracking = useRef<SleepTracking | null>(null);
  if (tracking) lastTracking.current = tracking;

  // امروز با گذشتن نیمه‌شب (صفحه‌ی باز) عوض می‌شه
  useEffect(() => {
    setTodayIso(isoLocal(new Date()));
    const t = setInterval(() => setTodayIso((p) => { const n = isoLocal(new Date()); return n === p ? p : n; }), 30_000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    const today = isoLocal(new Date());
    const [list, g, lat] = await Promise.all([
      getSleepRange(addDaysIso(today, -(SLEEP_LOAD_DAYS - 1)), today).catch(() => [] as SleepRecord[]),
      getSleepGoal(),
      getSleepLatency(),
    ]);
    setLatency(lat);
    setEntries(list.filter((e) => sleepMinutes(e) > 0).sort((a, b) => a.date.localeCompare(b.date)));
    setTarget(g.goal);
    setLoaded(true);
  }, []);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(["sleep", "sleepGoal", "sleepLatency", "wakeSleepTimes"], () => { load(); });

  useEffect(() => {
    const sync = () => setTracking(getTracking());
    sync();
    window.addEventListener(TRACKER_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(TRACKER_EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);

  const changeLatency = useCallback((min: number) => {
    setLatency(min);
    setSleepLatency(min).catch(() => {});
  }, []);
  const openCycles = useCallback(() => setPlanTab("now"), []);
  const closePlan = useCallback(() => setPlanTab(null), []);
  const openNight = useCallback(() => { setNightMounted(true); setNightOpen(true); }, []);
  // ردیابی تموم شد (بیدار شدم، لغو یا تب دیگه): نمای شب جمع می‌شه
  useEffect(() => { if (!tracking && nightOpen) setNightOpen(false); }, [tracking, nightOpen]);
  // چانک نمای شب در زمان بیکاری گرم می‌شه تا اولین «دارم می‌خوابم» بدون تاخیر باز بشه
  useEffect(() => {
    if (!loaded) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const run = () => { void loadNightFocus(); };
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(run, { timeout: 4000 }); return () => w.cancelIdleCallback?.(id); }
    const t = window.setTimeout(run, 2500);
    return () => window.clearTimeout(t);
  }, [loaded]);
  const preloadCycles = useCallback(() => { loadPlanSheet(); }, []);

  const insights = useMemo(() => sleepInsights(entries, target, todayIso || isoLocal(new Date())), [entries, target, todayIso]);
  const byDate = useMemo(() => new Map(entries.map((e) => [e.date, e])), [entries]);

  const openDate = useCallback((dateIso: string) => {
    const rec = byDate.get(dateIso);
    setSheet(rec ? { initial: rec, existing: true } : { initial: { date: dateIso }, existing: false });
  }, [byDate]);

  // «بیدار شدم»: پیش‌نویس از ردیاب؛ ردیابی فقط بعد از ذخیره‌ی موفق پاک می‌شه
  const wakeUp = useCallback(() => {
    if (!tracking) return;
    const draft = draftFromTracking(tracking);
    if (!draft) { stopTracking(); return; }
    const existing = byDate.get(draft.date);
    setSheet({ initial: { ...(existing ?? {}), ...draft }, existing: !!existing, fromTracker: true });
  }, [tracking, byDate]);

  // ثبت یک‌ضربه‌ی دیشب با ساعت‌های هدف (کاربر بعدا از ویرایش می‌تونه دقیق‌ترش کنه)
  const quickLog = useCallback(async () => {
    if (quickBusy || !todayIso) return;
    const range = buildSleepTimes(todayIso, target.sleep, target.wake);
    if (!range || isFutureWake(range.wokeAt)) return;
    setQuickBusy(true); setQuickError(null);
    try {
      await saveSleep({
        date: todayIso, sleptAt: range.sleptAt.toISOString(), wokeAt: range.wokeAt.toISOString(),
        quality: null, note: null,
      });
      await load();
    } catch (e) {
      setQuickError(e instanceof SleepSaveError && e.status === 403
        ? tr("دوره‌ی آزمایشی «روتین من» تموم شده؛ برای ثبت خواب پلن رو تهیه کن.", "Your My Routine trial has ended; get the plan to log sleep.")
        : e instanceof Error ? e.message : tr("ذخیره نشد", "Couldn't save"));
    } finally {
      setQuickBusy(false);
    }
  }, [quickBusy, todayIso, target, load]);

  // لینک از آنالیز هفتگی (/sleep?date=YYYY-MM-DD) همون شب رو برای ویرایش باز می‌کنه
  useEffect(() => {
    if (!loaded) return;
    const d = new URLSearchParams(window.location.search).get("date");
    if (!todayIso || !d || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d > todayIso) return;
    openDate(d);
    const url = new URL(window.location.href);
    url.searchParams.delete("date");
    window.history.replaceState(window.history.state, "", url.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, !!todayIso]);

  const statsOn = useFeature("weeklyAnalysis") === true;
  const lastNight = byDate.get(todayIso) ?? null;
  const lastScore = lastNight ? insights.scores.find((s) => s.date === lastNight.date)?.score ?? null : null;

  return (
    <section className="sleep-scope slp-page">
      <div className="trade-head-row" style={{ justifyContent: "flex-start" }}>
        <span className="page-title-icon">{ICONS.sleep}</span>
        <h1>{tr("خواب", "Sleep")}</h1>
      </div>
      <RoutineTrialBanner />

      <div className="slp-hub">
        <SleepDial
          loaded={loaded}
          target={target}
          lastNight={lastNight}
          lastScore={lastScore}
          tracking={tracking}
          onLog={() => openDate(todayIso || isoLocal(new Date()))}
          onWakeUp={wakeUp}
          onEditGoal={() => setPlanTab("goal")}
          onTrackStart={openNight}
          onOpenFocus={openNight}
          latency={latency}
          onOpenCycles={openCycles}
          onPreloadCycles={preloadCycles}
          onQuickLog={quickLog}
          quickBusy={quickBusy}
          quickError={quickError}
          goalStreak={insights.goalStreak}
          debt7Min={insights.debt7Min}
          showStats={statsOn}
        />
        <div className="slp-side">
          {todayIso && <SleepWeek entries={entries} insights={insights} todayIso={todayIso} target={target} onPick={openDate} />}
          {todayIso && loaded && (
            <SleepToolsPanels entries={entries} insights={insights} target={target} todayIso={todayIso} latency={latency} onPick={openDate} />
          )}
        </div>
      </div>

      {nightMounted && (
        <SleepNightFocus
          open={nightOpen} tracking={lastTracking.current} target={target}
          getSource={() => document.querySelector(".slp-page .sld-dial")} getMoonSource={() => document.querySelector(".slp-page .sld-moon")}
          onClose={() => setNightOpen(false)} onClosed={() => { setNightMounted(false); setNightOpen(false); }}
          onWakeUp={() => { setNightOpen(false); wakeUp(); }} onCancel={() => stopTracking()}
        />
      )}

      {planTab && (
        <SleepPlanSheet
          open
          onClose={closePlan}
          initialTab={planTab}
          target={target}
          goalMin={insights.goalMin}
          latency={latency}
          onLatencyChange={changeLatency}
          lastNight={lastNight}
          onGoalSaved={load}
        />
      )}

      <SleepLogSheet
        open={!!sheet}
        initial={sheet?.initial ?? null}
        existing={!!sheet?.existing}
        target={target}
        onClose={() => setSheet(null)}
        onChanged={() => {
          // شبی که از ردیاب ساخته شده بود ذخیره شد → ردیابی تمومه
          if (sheet?.fromTracker) stopTracking();
          setSheet(null);
          load();
        }}
      />
    </section>
  );
}
