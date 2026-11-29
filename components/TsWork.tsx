"use client";

import "./ts-work.css";
import "./ts-time.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Plus } from "lucide-react";
import { GradientRing, RING_AMBER, RING_GREEN } from "@/components/GradientRing";
import { Spinner } from "@/components/Spinner";
import { TsEntryList } from "@/components/TsEntryList";
import { TsHead } from "@/components/TsHead";
import { jMonthName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { dayLabel } from "@/lib/timesheet/timeUi";
import { errMsg, useNow, useTsBase } from "@/lib/timesheet/timerStore";
import { addDays, clockOf, fmtHM, jalaliMonthRange, jalaliOf, liveWork, todayIso, weekStart } from "@/lib/timesheet/timeUtil";
import { weekdayShort } from "@/lib/timesheet/chartGeom";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsTimeEntry, TsWorkDay } from "@/lib/timesheet/types";

const TsWorkSheet = dynamic(() => import("@/components/TsWorkSheet").then((m) => m.TsWorkSheet), { ssr: false });
const TsProjectManager = dynamic(() => import("@/components/TsProjectManager").then((m) => m.TsProjectManager), { ssr: false });
const TsEntrySheet = dynamic(() => import("@/components/TsEntrySheet").then((m) => m.TsEntrySheet), { ssr: false });

type Action = "in" | "out" | "break_start" | "break_end";
const STANDARD = 480;

// تب «کار»: ورود و خروج با یک دکمه‌ی اصلی، هفته، پروژه‌های امروز و سوابق زمان (جمع‌شده)
export function TsWork() {
  const base = useTsBase();
  const [today, setToday] = useState("");
  useEffect(() => { setToday(todayIso()); }, []);
  const [work, setWork] = useState<TsWorkDay | null | undefined>(undefined);
  const [week, setWeek] = useState<TsWorkDay[]>([]);
  const [entries, setEntries] = useState<TsTimeEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [manual, setManual] = useState(false);
  const [projects, setProjects] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [entrySheet, setEntrySheet] = useState<{ entry: TsTimeEntry | null } | null>(null);
  const [rev, setRev] = useState(0);

  const std = base.settings?.standardDayMin ?? STANDARD;
  const runId = base.running?.id ?? "";

  const loadWork = useCallback(() => {
    if (!today) return;
    tsApi.work(today, today).then((r) => setWork(r[0] ?? null)).catch((e) => { setWork((w) => w ?? null); setErr(errMsg(e, tr("خوندن انجام نشد", "Could not load"))); });
    const ws = weekStart(today);
    tsApi.work(ws, addDays(ws, 6)).then(setWeek).catch(() => {});
  }, [today]);
  useEffect(() => { loadWork(); }, [loadWork]);
  useEffect(() => {
    if (!today) return;
    tsApi.entries(today, today).then((r) => setEntries(r.slice().sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)))).catch(() => setEntries((v) => v ?? []));
  }, [today, rev, runId]);

  const state = liveWork(work ?? null, std).state;
  const now = useNow(state === "working" || state === "break" || !!entries?.some((e) => !e.endedAt));
  const lv = liveWork(work ?? null, std, now);

  const act = async (a: Action) => {
    setBusy(a); setErr(null);
    try {
      const w = await tsApi.clock(a);
      setWork(w);
      const ws = weekStart(today);
      setWeek((cur) => [...cur.filter((x) => x.day !== w.day), w].filter((x) => x.day >= ws));
    } catch (e) { setErr(errMsg(e, tr("انجام نشد", "Failed"))); }
    setBusy(null);
  };

  const status = lv.state === "working" ? tr("در حال کار", "Working") : lv.state === "break" ? tr("در استراحت", "On break") : lv.state === "done" ? tr("امروز تموم شد", "Day finished") : tr("هنوز وارد نشدی", "Not clocked in");
  const pct = std > 0 ? lv.net / std : 0;

  const weekDays = useMemo(() => { const ws = today ? weekStart(today) : ""; return ws ? Array.from({ length: 7 }, (_, i) => addDays(ws, i)) : []; }, [today]);
  const netOf = (d: string) => (d === today && work ? lv.net : (week.find((w) => w.day === d)?.netMin ?? 0));
  const weekTotal = weekDays.reduce((s, d) => s + netOf(d), 0);
  const scaleMax = Math.max(std * 1.25, ...weekDays.map(netOf));

  const projTotals = Object.entries(work?.projectMin ?? {}).filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]);
  const maxProj = Math.max(1, ...projTotals.map(([, m]) => m));
  const month = today ? (() => { const j = jalaliOf(today); return { ...jalaliMonthRange(j[0], j[1]), label: `${jMonthName(j[1] - 1)} ${j[0]}` }; })() : null;
  const meta = { categories: base.categories, tasks: base.tasks };

  const mainBtn = (() => {
    if (lv.state === "working") return null;
    const a: Action = lv.state === "break" ? "break_end" : "in";
    const label = lv.state === "break" ? tr("برگشت به کار", "Back to work") : lv.state === "done" ? tr("ورود دوباره", "Clock in again") : tr("ورود", "Clock in");
    return { a, label };
  })();

  return (
    <div className="ts-work">
      <TsHead sub={today ? dayLabel(today) : ""} />
      {work === undefined ? <div className="ts-skel" style={{ height: 380 }} /> : (
        <div className="ts-work-grid">
          <section className="ts-card ts-clockcard" data-state={lv.state}>
            <GradientRing value={Math.min(1, pct)} size={210} stroke={14} grad={lv.overtime > 0 ? RING_AMBER : RING_GREEN} className="ts-clockring">
              <span className="ts-clockcenter">
                <span className="ts-clocklabel">{status}</span>
                <b className="ts-num ts-clocknet">{fmtHM(lv.net)}</b>
                <span className="ts-clocklabel ts-num">{tr(`از ${fmtHM(std)}`, `of ${fmtHM(std)}`)}</span>
              </span>
            </GradientRing>
            <div className="ts-clockbtns">
              {lv.state === "working" ? (
                <>
                  <button type="button" className={`btn btn-outline btn-lg ts-grow${busy === "break_start" ? " is-loading" : ""}`} disabled={!!busy} onClick={() => act("break_start")}>{busy === "break_start" && <Spinner size={16} />}{tr("استراحت", "Break")}</button>
                  <button type="button" className={`btn btn-primary btn-lg ts-grow${busy === "out" ? " is-loading" : ""}`} disabled={!!busy} onClick={() => act("out")}>{busy === "out" && <Spinner size={16} />}{tr("خروج", "Clock out")}</button>
                </>
              ) : mainBtn && (
                <>
                  <button type="button" className={`btn btn-primary btn-lg ts-grow${busy === mainBtn.a ? " is-loading" : ""}`} disabled={!!busy} onClick={() => act(mainBtn.a)}>{busy === mainBtn.a && <Spinner size={16} />}{mainBtn.label}</button>
                  {lv.state === "break" && <button type="button" className={`btn btn-outline btn-lg${busy === "out" ? " is-loading" : ""}`} disabled={!!busy} onClick={() => act("out")}>{tr("خروج", "Clock out")}</button>}
                </>
              )}
            </div>
            <div className="ts-clocknums">
              <div><b className="ts-num">{work?.clockIn ? clockOf(work.clockIn) : "--:--"}</b><span>{tr("ورود", "In")}</span></div>
              <div><b className="ts-num">{fmtHM(lv.brk)}</b><span>{tr("استراحت", "Break")}</span></div>
              <div><b className={`ts-num${lv.overtime > 0 ? " is-ot" : ""}`}>+{fmtHM(lv.overtime)}</b><span>{tr("اضافه‌کاری", "Overtime")}</span></div>
            </div>
            {err && <div className="ts-error" role="alert">{err}</div>}
          </section>

          <div className="ts-work-col">
            <section className="ts-card ts-weekcard">
              <div className="ts-sec-head"><h2>{tr("این هفته", "This week")}</h2><b className="ts-num">{fmtHM(weekTotal)}</b></div>
              <div className="ts-weekbars">
                {weekDays.map((d) => {
                  const m = netOf(d);
                  return (
                    <div key={d} className={`ts-wbar${d === today ? " is-today" : ""}`}>
                      <div className="ts-wbar-track"><i className={m > std ? "is-over" : ""} style={{ blockSize: m > 0 ? `${Math.max(6, (m / scaleMax) * 100)}%` : "0" }} /></div>
                      <span>{weekdayShort(d)}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="ts-card">
              <div className="ts-sec-head"><h2>{tr("پروژه‌های امروز", "Today's projects")}</h2><button type="button" className="ts-link" onClick={() => setProjects(true)}>{tr("+ پروژه", "+ Project")}</button></div>
              {projTotals.length === 0 ? <div className="ts-hint">{tr("هنوز زمان پروژه‌ای ثبت نشده.", "No project time yet.")}</div> : (
                <div className="ts-projs">
                  {projTotals.map(([id, m]) => {
                    const p = base.projects.find((x) => x.id === id);
                    return (
                      <div key={id} className="ts-proj">
                        <div><span><i className="ts-dot" style={{ ["--c" as string]: tsColorVar(p?.color) }} />{p?.name ?? tr("پروژه", "Project")}</span><b className="ts-num">{fmtHM(m)}</b></div>
                        <div className="ts-bar"><i style={{ inlineSize: `${(m / maxProj) * 100}%`, background: tsColorVar(p?.color) }} /></div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <div className="ts-work-actions">
              <button type="button" className="btn btn-outline ts-grow" onClick={() => setManual(true)}>{tr("ثبت دستی روز", "Log the day")}</button>
              {month && <a className="btn btn-outline ts-grow" href={tsApi.exportUrl("work", month.from, month.to)} download aria-label={tr(`خروجی ماه ${month.label}`, `Export ${month.label}`)}>{tr("خروجی ماه", "Export month")}</a>}
            </div>

            <section className="ts-card ts-log">
              <button type="button" className="ts-group-toggle" onClick={() => setLogOpen((v) => !v)} aria-expanded={logOpen}>
                <ChevronDown size={15} className={logOpen ? "is-open" : ""} />{tr("سوابق زمان", "Time log")}<span className="ts-num">{entries?.length ?? 0}</span>
              </button>
              {logOpen && (
                <div className="ts-log-body">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setEntrySheet({ entry: null })}><Plus size={14} />{tr("ثبت دستی زمان", "Add time manually")}</button>
                  {entries == null ? <div className="ts-empty"><Spinner size={18} /></div> : <TsEntryList entries={entries} meta={meta} now={now} onOpen={(e) => setEntrySheet({ entry: e })} />}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {manual && <TsWorkSheet key={today} day={today} work={work ?? null} onClose={() => setManual(false)} onSaved={(w) => { setWork(w); setManual(false); loadWork(); }} />}
      {projects && <TsProjectManager onClose={() => setProjects(false)} />}
      {entrySheet && <TsEntrySheet entry={entrySheet.entry} day={today} categories={base.categories} projects={base.projects} tasks={base.tasks} onClose={() => setEntrySheet(null)} onSaved={() => { setEntrySheet(null); setRev((v) => v + 1); }} />}
    </div>
  );
}

