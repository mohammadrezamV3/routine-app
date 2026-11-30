"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { Play, Plus, Square } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { SmartLink } from "@/components/SmartLink";
import { TsHead } from "@/components/TsHead";
import { TsTimerCard } from "@/components/TsTimerCard";
import { TsGuestPrompt, clockHM, errMsg, useTsAuth } from "@/components/tsShared";
import { faNum, jMonthName, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { ROUTINE_PLAN_KEY } from "@/lib/trial";
import { entryOffer } from "@/lib/planPricing";
import { usePlanPricing } from "@/lib/usePlanPricing";
import { useDashboardRoutine } from "@/lib/useDashboardRoutine";
import { tsApi } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsEntry, TsProject, TsToday as TodayData } from "@/lib/timesheet/types";

const TsEntrySheet = dynamic(() => import("@/components/TsEntrySheet").then((m) => m.TsEntrySheet), { ssr: false });

export function dayTitle(day: string): string {
  const [, jm, jd] = jalaliOfDay(day);
  const js = new Date(`${day}T00:00:00Z`).getUTCDay();
  return `${weekdayName(js)} ${faNum(jd)} ${jMonthName(jm - 1)}`;
}

export function TsToday() {
  const auth = useTsAuth();
  if (auth === "loading") return <><TsHead /><div className="ts-skel" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back="/timesheet" /></>;
  return <Today />;
}

function Lock() {
  const { pricing, ready } = usePlanPricing();
  const offer = entryOffer(pricing, ROUTINE_PLAN_KEY);
  return (
    <section className="ts-card ts-lock">
      <p>{tr("ثبت زمان با پلن «روتین من» فعال می‌شه. گزارش‌های قبلیت سر جاشونه.", "Time tracking comes with the My Routine plan. Your past reports are still here.")}</p>
      <SmartLink href={`/subscription/checkout?plan=${ROUTINE_PLAN_KEY}&duration=${offer.duration}`} prefetch={false} className="btn btn-primary">
        {ready ? tr(`خرید «روتین من» — ${offer.label}`, `Get My Routine — ${offer.label}`) : tr("خرید «روتین من»", "Get My Routine")}
      </SmartLink>
    </section>
  );
}

function Today() {
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ entry: TsEntry | null } | null>(null);
  const routine = useDashboardRoutine("full");
  const [rBusy, setRBusy] = useState<string | null>(null);
  const [rErr, setRErr] = useState<string | null>(null);

  const load = useCallback(() => {
    tsApi.today().then((d) => { setData(d); setError(null); }).catch((e) => setError(errMsg(e)));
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
        {error ? <p className="ts-error" role="alert">{error}</p> : <div className="ts-skel" />}
      </>
    );
  }

  const done = data.entries.filter((e) => e.endedAt);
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
        <div className="ts-col">
          <TsTimerCard today={data} onChanged={load} onProjectAdded={addProject} />
        </div>
        <div className="ts-col">
          <section className="ts-sec">
            <div className="ts-sec-head">
              <h2>{tr("از روتین امروز", "From today's routine")}</h2>
              <SmartLink href="/weekly" className="ts-link">{tr("برنامه روزانه", "Daily plan")}</SmartLink>
            </div>
            {!routine.ready ? (
              <div className="ts-skel" style={{ height: 64 }} />
            ) : tasks.length === 0 ? (
              <p className="ts-empty">
                {tr("برنامه‌ای برای امروز نداری. ", "No programs today. ")}
                <SmartLink href="/weekly" className="ts-link">{tr("ساخت برنامه", "Add a program")}</SmartLink>
              </p>
            ) : (
              <div className="ts-rows">
                {tasks.map((t) => {
                  const isRun = data.running?.routineKey === t.id;
                  const spent = data.byRoutine[t.id] ?? 0;
                  return (
                    <div key={t.id} className="ts-row ts-card" data-done={t.done || undefined}>
                      <i className="ts-bar-accent" aria-hidden />
                      <div className="ts-grow">
                        <div className="ts-row-title">{t.name}</div>
                        {t.time && <div className="ts-row-sub ts-num">{t.time}</div>}
                      </div>
                      <span className="ts-num ts-row-dur">{fmtHM(spent)}</span>
                      {isRun ? (
                        <button type="button" className="btn btn-danger btn-icon" aria-label={tr("توقف تایمر", "Stop timer")} disabled={rBusy !== null || !data.canWrite} onClick={stopRun}>
                          {rBusy === "stop" ? <Spinner size={16} label={null} /> : <Square size={14} fill="currentColor" aria-hidden />}
                        </button>
                      ) : (
                        <button type="button" className="btn btn-outline btn-icon" aria-label={tr(`شروع تایمر برای ${t.name}`, `Start timer for ${t.name}`)} disabled={rBusy !== null || !data.canWrite} onClick={() => startRoutine(t.id, t.name)}>
                          {rBusy === t.id ? <Spinner size={16} label={null} /> : <Play size={14} fill="currentColor" aria-hidden />}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {rErr && <p className="ts-error" role="alert">{rErr}</p>}
          </section>

          <section className="ts-sec">
            <div className="ts-sec-head">
              <h2>{tr("ثبت‌های امروز", "Today's entries")}</h2>
              <b className="ts-num">{fmtHM(data.totalMinutes)}</b>
            </div>
            {done.length === 0 ? (
              <p className="ts-empty">{tr("هنوز چیزی ثبت نشده.", "Nothing tracked yet.")}</p>
            ) : (
              <ul className="ts-entries">
                {done.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="ts-entry" onClick={() => setSheet({ entry: e })}>
                      <span className="ts-grow">
                        <span className="ts-row-title">{e.title}</span>
                        <span className="ts-row-sub">{meta(e)}</span>
                      </span>
                      <span className="ts-num ts-row-dur">{fmtHM(e.minutes)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {data.canWrite && (
              <button type="button" className="btn btn-outline ts-wide" onClick={() => setSheet({ entry: null })}>
                <Plus size={16} aria-hidden />{tr("ثبت دستی زمان", "Add time manually")}
              </button>
            )}
          </section>
        </div>
      </div>
      {sheet && <TsEntrySheet today={data} entry={sheet.entry} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />}
    </>
  );
}
