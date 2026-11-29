"use client";

import "./ts-report.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { TsHead } from "@/components/TsHead";
import { TsNomoCard } from "@/components/TsNomoCard";
import { jMonthName, isoLocal, toJalali } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { TsApiError, tsApi } from "@/lib/timesheet/client";
import { dayTickLabel, deltaOf, shiftAnchor, weekdayShort } from "@/lib/timesheet/chartGeom";
import { fmtDur, fmtHours } from "@/lib/timesheet/format";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsRange, TsReport } from "@/lib/timesheet/types";

type Rng = "week" | "month";

const jfmt = (iso: string, withYear = false) => {
  const [y, m, d] = iso.split("-").map(Number);
  const j = toJalali(y, m, d);
  return `${j[2]} ${jMonthName(j[1] - 1)}${withYear ? ` ${j[0]}` : ""}`;
};
function rangeLabel(r: { range: TsRange; from: string; to: string; days: string[] }) {
  if (r.range === "month") { const mid = r.days[Math.floor(r.days.length / 2)] ?? r.from; const [y, m, d] = mid.split("-").map(Number); const j = toJalali(y, m, d); return `${jMonthName(j[1] - 1)} ${j[0]}`; }
  return `${jfmt(r.from)} - ${jfmt(r.to, true)}`;
}

function Delta({ cur, prev, hours }: { cur: number; prev: number | null | undefined; hours?: boolean }) {
  const d = deltaOf(cur, prev);
  if (!d) return <span className="ts-delta is-none">-</span>;
  const diff = hours ? Math.round((d.diff / 60) * 10) / 10 : Math.round(d.diff);
  if (d.dir === "flat" || diff === 0) return <span className="ts-delta is-none">0</span>;
  return <span className={`ts-delta ts-num ${diff > 0 ? "is-up" : "is-down"}`}>{diff > 0 ? "+" : ""}{diff}{hours ? "" : "%"}</span>;
}

export function TsReports() {
  const [range, setRange] = useState<Rng>("week");
  const [anchor, setAnchor] = useState(() => isoLocal(new Date()));
  const [report, setReport] = useState<TsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(() => {
    const id = ++seq.current;
    const ac = new AbortController();
    setError(null);
    tsApi.report(range, anchor, ac.signal)
      .then((r) => { if (id === seq.current) setReport(r); })
      .catch((e) => {
        if ((e as Error)?.name === "AbortError" || id !== seq.current) return;
        setError(e instanceof TsApiError ? e.message : tr("خطایی پیش اومد", "Something went wrong"));
      });
    return () => ac.abort();
  }, [range, anchor]);
  useEffect(() => load(), [load]);

  const fresh = report && report.range === range;
  const sub = fresh ? rangeLabel(report) : "";
  const prevLabel = range === "week" ? tr("نسبت به هفته‌ی قبل", "vs last week") : tr("نسبت به ماه قبل", "vs last month");

  // نمودار کارهای انجام‌شده: هفته = هر روز یک میله، ماه = هر هفته یک میله
  const bars = useMemo(() => {
    if (!fresh) return [];
    const by = report.tasks.byDay;
    if (range === "week") return by.map((d) => ({ key: d.day, label: weekdayShort(d.day), v: d.done }));
    const out: { key: string; label: string; v: number }[] = [];
    for (let i = 0; i < by.length; i += 7) { const chunk = by.slice(i, i + 7); out.push({ key: chunk[0].day, label: dayTickLabel(chunk[0].day), v: chunk.reduce((s, x) => s + x.done, 0) }); }
    return out;
  }, [fresh, report, range]);
  const maxBar = Math.max(1, ...bars.map((b) => b.v));

  const cats = useMemo(() => {
    if (!fresh) return [] as { key: string; name: string; min: number; color: string }[];
    const list = report.time.byCategory.filter((c) => c.min > 0);
    const top = list.slice(0, 5).map((c) => ({ key: c.id ?? "none", name: c.name || tr("بدون دسته", "No category"), min: c.min, color: tsColorVar(c.color) }));
    const rest = list.slice(5).reduce((s, c) => s + c.min, 0);
    if (rest > 0) top.push({ key: "rest", name: tr("سایر", "Other"), min: rest, color: tsColorVar("slate") });
    return top;
  }, [fresh, report]);
  const catTotal = cats.reduce((s, c) => s + c.min, 0);

  return (
    <div className="ts-report">
      <TsHead sub={sub} />
      <div className="ts-rbar">
        <SegmentedTabs<Rng> ariaLabel={tr("بازه", "Range")} className="ts-rtabs" active={range} onChange={(r) => { setRange(r); setReport(null); }}
          options={[{ value: "week", label: tr("هفته", "Week") }, { value: "month", label: tr("ماه", "Month") }]} />
        <div className="ts-rnav">
          <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("قبلی", "Previous")} onClick={() => setAnchor(shiftAnchor(range, anchor, -1))}><ChevronRight size={18} className="dir-flip" /></button>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("بعدی", "Next")} onClick={() => setAnchor(shiftAnchor(range, anchor, 1))}><ChevronLeft size={18} className="dir-flip" /></button>
        </div>
        <span className="ts-hint ts-rcmp">{prevLabel}</span>
      </div>

      {error && <div className="ts-card"><div className="ts-error" role="alert">{error}</div><button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => load()}>{tr("تلاش دوباره", "Retry")}</button></div>}
      {!fresh && !error && <><div className="ts-skel" style={{ height: 96 }} /><div className="ts-skel" style={{ height: 200 }} /><div className="ts-skel" style={{ height: 200 }} /></>}

      {fresh && (
        <div className="ts-rgrid">
          <div className="ts-kpis">
            <div className="ts-kpi"><span>{tr("کار انجام شده", "Tasks done")}</span><b className="ts-num">{report.tasks.completionRate}%</b><Delta cur={report.tasks.completionRate} prev={report.previous?.completionRate} /></div>
            <div className="ts-kpi"><span>{tr("ساعت تمرکز", "Focus hours")}</span><b className="ts-num">{fmtHours(report.focus.totalMin)}</b><Delta cur={report.focus.totalMin} prev={report.previous?.focusMin} hours /></div>
            <div className="ts-kpi"><span>{tr("ساعت کار", "Work hours")}</span><b className="ts-num">{fmtHours(report.work.netMin)}</b><Delta cur={report.work.netMin} prev={report.previous?.netWorkMin} hours /></div>
          </div>

          <section className="ts-card">
            <h2 className="ts-h2">{tr("کارهای انجام‌شده", "Tasks completed")}</h2>
            <div className="ts-dbars" style={{ ["--n" as string]: bars.length }}>
              {bars.map((b) => (
                <div key={b.key} className="ts-dbar">
                  <span className="ts-num ts-dbar-v">{b.v}</span>
                  <div className="ts-dbar-track"><i style={{ blockSize: `${Math.max(b.v > 0 ? 6 : 3, (b.v / maxBar) * 100)}%` }} className={b.v === 0 ? "is-zero" : ""} /></div>
                  <span className="ts-num ts-dbar-l">{b.label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="ts-card">
            <h2 className="ts-h2">{tr("زمانت کجا رفت", "Where your time went")}</h2>
            {cats.length === 0 ? <div className="ts-hint">{tr("هنوز زمانی ثبت نشده.", "No time logged yet.")}</div> : (
              <>
                <div className="ts-stack" role="img" aria-label={tr("سهم هر دسته از زمان", "Share of time per category")}>
                  {cats.map((c) => <i key={c.key} style={{ flexGrow: c.min, background: c.color }} />)}
                </div>
                <ul className="ts-catlist">
                  {cats.map((c) => (
                    <li key={c.key}><span><i className="ts-dot" style={{ ["--c" as string]: c.color }} />{c.name}</span><span className="ts-catpct ts-num">{catTotal ? Math.round((c.min / catTotal) * 100) : 0}%</span><b className="ts-num">{fmtDur(c.min)}</b></li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <TsNomoCard range={range} anchor={anchor} />
        </div>
      )}
    </div>
  );
}
