"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, ChevronLeft, Plus, Coffee } from "lucide-react";
import dynamic from "next/dynamic";
import { SegmentedTabs } from "./SegmentedTabs";
import { JalaliDatePicker } from "./JalaliDatePicker";
import { Spinner } from "./Spinner";
import { TsDonut } from "./TsDonut";
import { TsEntryList, TsStrip } from "./TsEntryList";
import { formatJalali, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { useNow, useTsBase } from "@/lib/timesheet/timerStore";
import { addDays, colorVar, dayFromJalali, dayToDate, fmtHM, jalaliOf, todayIso, totalsOf, weekDays, weekStart } from "@/lib/timesheet/timeUtil";
import type { TsEntryKind, TsTimeEntry } from "@/lib/timesheet/types";

const TsEntrySheet = dynamic(() => import("./TsEntrySheet").then((m) => m.TsEntrySheet), { ssr: false });

export function dayLabel(day: string) {
  return `${weekdayName(dayToDate(day).getDay())} ${formatJalali(jalaliOf(day))}`;
}

export function TsActivityTab() {
  const base = useTsBase();
  const [mode, setMode] = useState<"day" | "week">("day");
  const [anchor, setAnchor] = useState(""); // بعد از mount (تاریخ سرور و کلاینت ممکنه فرق کنه)
  useEffect(() => { setAnchor(todayIso()); }, []);
  const [entries, setEntries] = useState<TsTimeEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [pick, setPick] = useState(false);
  const [sheet, setSheet] = useState<{ entry: TsTimeEntry | null; kind?: TsEntryKind } | null>(null);
  const [rev, setRev] = useState(0);

  const range = useMemo(() => (!anchor ? { from: "", to: "" } : mode === "day" ? { from: anchor, to: anchor } : { from: weekStart(anchor), to: addDays(weekStart(anchor), 6) }), [mode, anchor]);
  const runId = base.running?.id ?? "";

  useEffect(() => {
    if (!range.from) return;
    const ac = new AbortController();
    setError(false);
    tsApi.entries(range.from, range.to)
      .then((r) => { if (!ac.signal.aborted) setEntries(r.slice().sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))); })
      .catch(() => { if (!ac.signal.aborted) { setError(true); setEntries((v) => v ?? []); } });
    return () => ac.abort();
  }, [range.from, range.to, rev, runId]);

  const hasRunning = !!entries?.some((e) => !e.endedAt);
  const now = useNow(hasRunning);
  const list = entries ?? [];
  const totals = useMemo(() => totalsOf(list, now), [list, now]);
  const meta = { categories: base.categories, tasks: base.tasks };
  const step = mode === "day" ? 1 : 7;
  const isToday = mode === "day" ? anchor === todayIso() : range.from <= todayIso() && todayIso() <= range.to;

  const parts = totals.cats.map((c) => {
    const cat = base.categories.find((x) => x.id === c.id);
    return { key: c.id ?? "none", label: cat?.name ?? tr("بدون دسته", "No category"), min: c.min, color: cat?.color ?? null };
  });
  const byDay = useCallback((d: string) => list.filter((e) => e.day === d), [list]);

  return (
    <div className="tst-tab">
      <div className="tst-bar">
        <SegmentedTabs ariaLabel={tr("بازه", "Range")} active={mode} onChange={setMode} options={[{ value: "day", label: tr("روز", "Day") }, { value: "week", label: tr("هفته", "Week") }]} />
        <div className="tst-nav">
          <button type="button" className="btn btn-ghost btn-icon" aria-label={tr("قبلی", "Previous")} onClick={() => setAnchor(addDays(anchor, -step))}><ChevronRight size={18} className="dir-flip" /></button>
          <button type="button" className="jdate-btn tst-datebtn" onClick={() => setPick(true)}>
            {!anchor ? "..." : mode === "day" ? dayLabel(anchor) : `${formatJalali(jalaliOf(range.from))} - ${formatJalali(jalaliOf(range.to))}`}
          </button>
          <button type="button" className="btn btn-ghost btn-icon" aria-label={tr("بعدی", "Next")} onClick={() => setAnchor(addDays(anchor, step))}><ChevronLeft size={18} className="dir-flip" /></button>
          {!isToday && <button type="button" className="btn btn-tonal btn-sm" onClick={() => setAnchor(todayIso())}>{tr("امروز", "Today")}</button>}
        </div>
      </div>

      {entries == null || !anchor ? <div className="tst-loading"><Spinner size={22} /></div> : (
        <>
          {error && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{tr("خوندن سوابق انجام نشد", "Could not load entries")}</div>}
          <div className="tst-grid">
            <section className="tst-card tst-sum" aria-label={tr("جمع زمان", "Totals")}>
              <TsDonut parts={parts} centerTop={fmtHM(totals.work)} centerBottom={tr("ساعت", "hours")} />
              <ul className="tst-legend">
                {parts.length === 0 && <li className="tst-muted">{tr("بدون داده", "No data")}</li>}
                {parts.map((p) => <li key={p.key}><i style={{ background: colorVar(p.color) }} /><span>{p.label}</span><b dir="ltr">{fmtHM(p.min)}</b></li>)}
              </ul>
              <div className="tst-kpis">
                <div><b dir="ltr">{fmtHM(totals.productive)}</b><span>{tr("مفید", "Productive")}</span></div>
                <div><b dir="ltr">{fmtHM(totals.brk)}</b><span>{tr("استراحت", "Breaks")}</span></div>
              </div>
            </section>

            <section className="tst-card tst-main">
              {mode === "day" ? (
                <TsStrip entries={list} day={anchor} categories={base.categories} now={now} />
              ) : (
                <div className="tst-weekbars">
                  {weekDays(anchor).map((d) => {
                    const es = byDay(d);
                    const t = totalsOf(es, now);
                    const max = Math.max(60, ...weekDays(anchor).map((x) => totalsOf(byDay(x), now).work));
                    return (
                      <button type="button" key={d} className={`tst-weekrow${d === todayIso() ? " is-today" : ""}`} onClick={() => { setAnchor(d); setMode("day"); }}>
                        <span className="tst-weekrow-d">{weekdayName(dayToDate(d).getDay())}</span>
                        <span className="tst-weekrow-bar">
                          {t.cats.map((c) => <i key={c.id ?? "n"} style={{ inlineSize: `${(c.min / max) * 100}%`, background: colorVar(base.categories.find((x) => x.id === c.id)?.color) }} />)}
                        </span>
                        <b dir="ltr">{fmtHM(t.work)}</b>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="tst-actions">
                <button type="button" className="btn btn-primary" onClick={() => setSheet({ entry: null })}><Plus size={16} />{tr("ثبت دستی", "Add manually")}</button>
                <button type="button" className="btn btn-outline" onClick={() => setSheet({ entry: null, kind: "BREAK" })}><Coffee size={16} />{tr("ثبت استراحت", "Add break")}</button>
              </div>
              {mode === "day" ? (
                <TsEntryList entries={list} meta={meta} now={now} onOpen={(e) => setSheet({ entry: e })} />
              ) : (
                weekDays(anchor).slice().reverse().map((d) => {
                  const es = byDay(d);
                  if (!es.length) return null;
                  return (
                    <div key={d} className="tst-daygroup">
                      <h3>{dayLabel(d)}</h3>
                      <TsEntryList entries={es} meta={meta} now={now} onOpen={(e) => setSheet({ entry: e })} />
                    </div>
                  );
                })
              )}
              {mode === "week" && list.length === 0 && <div className="tst-empty">{tr("این هفته زمانی ثبت نشده", "No time logged this week")}</div>}
            </section>
          </div>
        </>
      )}

      {pick && <JalaliDatePicker initial={jalaliOf(anchor)} onClose={() => setPick(false)} onPick={(j) => { setAnchor(dayFromJalali(j)); setPick(false); }} />}
      {sheet && <TsEntrySheet entry={sheet.entry} initialKind={sheet.kind} day={mode === "day" ? anchor : (isToday ? todayIso() : range.from)} categories={base.categories} projects={base.projects} tasks={base.tasks}
        onClose={() => setSheet(null)} onSaved={() => { setSheet(null); setRev((v) => v + 1); }} />}
    </div>
  );
}
