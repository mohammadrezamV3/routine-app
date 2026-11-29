"use client";

// صفحه‌ی گزارش‌ها: بنتوی تحلیلی از نمودارهای SVG دست‌ساز. داده فقط از tsApi.report (قرارداد lib/timesheet/types.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { BarChart3, CheckCircle2, ChevronLeft, ChevronRight, Clock, Download, Flame, Info, AlertTriangle, ListChecks, Repeat2, Target, TrendingDown, TrendingUp, Timer, Briefcase, Hourglass, Sun, Smile, LineChart } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { GradientRing, RING_AMBER, RING_BLUE, RING_GREEN } from "@/components/GradientRing";
import { CountUp } from "@/components/DashboardKit";
import {
  BarList, CategoryDonut, ChartCard, EstimateDumbbell, FocusClock, HabitRows, MoodMultiples, TaskBars, TrendLine, WorkBars, dur,
} from "@/components/TsChartParts";
import { TsNomoCard } from "@/components/TsNomoCard";
import { TsNum } from "@/components/TsNum";
import { fmtHours } from "@/lib/timesheet/format";
import { jMonthName, isoLocal, toJalali } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { TsApiError, tsApi } from "@/lib/timesheet/client";
import { deltaOf, shiftAnchor } from "@/lib/timesheet/chartGeom";
import type { TsInsight, TsRange, TsReport, TsSettings } from "@/lib/timesheet/types";
import "@/components/ts-reports.css";

const TsReportHistory = dynamic(() => import("@/components/TsReportHistory"), { ssr: false });

const jfmt = (iso: string, withYear = false) => {
  const [y, m, d] = iso.split("-").map(Number);
  const j = toJalali(y, m, d);
  return `${j[2]} ${jMonthName(j[1] - 1)}${withYear ? ` ${j[0]}` : ""}`;
};
function rangeLabel(r: { range: TsRange; from: string; to: string; days: string[] }) {
  if (r.range === "day") return jfmt(r.from, true);
  if (r.range === "month") { const mid = r.days[Math.floor(r.days.length / 2)] ?? r.from; const [y, m, d] = mid.split("-").map(Number); const j = toJalali(y, m, d); return `${jMonthName(j[1] - 1)} ${j[0]}`; }
  return `${jfmt(r.from)} - ${jfmt(r.to, true)}`;
}
const jsDayIdx = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return (new Date(y, m - 1, d).getDay() + 1) % 7; };

function Delta({ cur, prev, unit }: { cur: number; prev: number | null | undefined; unit: "pct" | "pt" }) {
  const dl = deltaOf(cur, prev);
  if (!dl) return <span className="tsr-delta is-none">{tr("بدون مقایسه", "no baseline")}</span>;
  const value = unit === "pt" ? Math.round(dl.diff) : dl.pct;
  if (dl.dir === "flat" || value === 0) return <span className="tsr-delta is-flat">{tr("بدون تغییر", "no change")}</span>;
  const Up = dl.dir === "up";
  const text = value === null ? tr("جدید", "new") : `${Up ? "+" : ""}${value}${unit === "pt" ? "" : "%"}`;
  return (
    <span className={`tsr-delta ${Up ? "is-up" : "is-down"}`} title={tr("نسبت به دوره‌ی قبل", "vs previous period")}>
      {Up ? <TrendingUp aria-hidden width={13} height={13} /> : <TrendingDown aria-hidden width={13} height={13} />}
      <b className="tsr-num" dir="ltr">{text}</b>
    </span>
  );
}

function Kpi({ icon, label, children, ring, delta, delay }: { icon: React.ReactNode; label: string; children: React.ReactNode; ring?: React.ReactNode; delta: React.ReactNode; delay: number }) {
  return (
    <div className="tsr-kpi tsr-rise" style={{ ["--i" as string]: delay }}>
      <div className="tsr-kpi-top"><span className="tsr-kpi-ico" aria-hidden>{icon}</span><span className="tsr-kpi-label">{label}</span></div>
      <div className="tsr-kpi-body">
        <b className="tsr-kpi-val"><TsNum>{children}</TsNum></b>
        {ring}
      </div>
      {delta}
    </div>
  );
}

const TONE_ICON = { good: CheckCircle2, warn: AlertTriangle, info: Info } as const;
function Insights({ items }: { items: TsInsight[] }) {
  return (
    <ul className="tsr-insights">
      {items.map((it, i) => {
        const Ico = TONE_ICON[it.tone];
        return (
          <li key={`${it.kind}-${i}`} className={`tsr-insight is-${it.tone} tsr-rise`} style={{ ["--i" as string]: i }}>
            <span className="tsr-insight-ico" aria-hidden><Ico width={17} height={17} /></span>
            <span><b>{it.title}</b><small>{it.body}</small></span>
          </li>
        );
      })}
    </ul>
  );
}

function ExportMenu({ from, to }: { from: string; to: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const items: { kind: "tasks" | "time" | "work" | "habits"; label: string }[] = [
    { kind: "tasks", label: tr("کارها", "Tasks") },
    { kind: "time", label: tr("زمان", "Time") },
    { kind: "work", label: tr("ساعت کار", "Work hours") },
    { kind: "habits", label: tr("عادت‌ها", "Habits") },
  ];
  return (
    <div className="tsr-export" ref={ref}>
      <button type="button" className="btn btn-outline btn-sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Download aria-hidden width={15} height={15} /><span>{tr("خروجی CSV", "Export CSV")}</span>
      </button>
      {open && (
        <div className="tsr-menu" role="menu">
          {items.map((i) => (
            <a key={i.kind} role="menuitem" className="tsr-menu-item" href={tsApi.exportUrl(i.kind, from, to, "csv")} download onClick={() => setOpen(false)}>{i.label}</a>
          ))}
        </div>
      )}
    </div>
  );
}

export function TsReportsClient() {
  const [range, setRange] = useState<TsRange>("week");
  const [anchor, setAnchor] = useState(() => isoLocal(new Date()));
  const [report, setReport] = useState<TsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<TsSettings | null>(null);
  const today = useMemo(() => isoLocal(new Date()), []);
  const seq = useRef(0);

  const load = useCallback(() => {
    const id = ++seq.current;
    const ac = new AbortController();
    setLoading(true);
    setError(null);
    tsApi.report(range, anchor, ac.signal)
      .then((r) => { if (id === seq.current) setReport(r); })
      .catch((e) => {
        if ((e as Error)?.name === "AbortError" || id !== seq.current) return;
        setError(e instanceof TsApiError ? e.message : tr("خطایی پیش اومد", "Something went wrong"));
      })
      .finally(() => { if (id === seq.current) setLoading(false); });
    return () => ac.abort();
  }, [range, anchor]);

  useEffect(() => load(), [load]);
  useEffect(() => { tsApi.settings().then(setSettings).catch(() => {}); }, []);

  const stepBy = (dir: -1 | 1) => setAnchor((a) => shiftAnchor(range, a, dir));
  const isCurrent = report ? report.from <= today && today <= report.to : anchor === today;

  const planned = useMemo(() => {
    if (!report) return [];
    const std = settings?.standardDayMin ?? 480;
    const wd = settings?.workDays ?? [0, 1, 2, 3, 4];
    if (settings) return report.days.map((d) => (wd.includes(jsDayIdx(d)) ? std : 0));
    const per = report.work.plannedMin / Math.max(1, report.days.length);
    return report.days.map(() => per);
  }, [report, settings]);

  const r = report;
  const showSkeleton = !r && loading;
  const empty = !!r && r.tasks.planned === 0 && r.time.totalMin === 0 && r.work.netMin === 0 && r.focus.sessions === 0 && r.habits.length === 0;
  const prev = r?.previous ?? null;
  const rangeOptions = [
    { value: "day" as const, label: tr("روز", "Day") },
    { value: "week" as const, label: tr("هفته", "Week") },
    { value: "month" as const, label: tr("ماه", "Month") },
  ];

  return (
    <div className="tsr-page" aria-busy={loading}>
      <div className="tsr-bar">
        <SegmentedTabs options={rangeOptions} active={range} onChange={setRange} ariaLabel={tr("بازه‌ی گزارش", "Report range")} className="tsr-range" />
        <div className="tsr-nav">
          <button type="button" className="btn btn-icon btn-ghost" onClick={() => stepBy(-1)} aria-label={tr("بازه‌ی قبلی", "Previous period")}>
            <ChevronRight aria-hidden className="dir-flip" width={18} height={18} />
          </button>
          <button type="button" className="tsr-range-label" onClick={() => setAnchor(today)} disabled={isCurrent} title={tr("برگشت به امروز", "Back to today")}>
            <b className="tsr-num">{r ? rangeLabel(r) : "..."}</b>
            {loading && <Spinner size={13} label={null} />}
          </button>
          <button type="button" className="btn btn-icon btn-ghost" onClick={() => stepBy(1)} disabled={isCurrent || anchor >= today} aria-label={tr("بازه‌ی بعدی", "Next period")}>
            <ChevronLeft aria-hidden className="dir-flip" width={18} height={18} />
          </button>
        </div>
        {r && <ExportMenu from={r.from} to={r.to} />}
      </div>

      {error && !r && (
        <div className="tsr-card tsr-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={load}>{tr("تلاش دوباره", "Try again")}</button>
        </div>
      )}

      {showSkeleton && (
        <div className="tsr-skel-grid" aria-hidden>
          {Array.from({ length: 4 }, (_, i) => <span key={i} className="tsr-skel" style={{ height: 118 }} />)}
          <span className="tsr-skel tsr-skel-wide" style={{ height: 230 }} />
          <span className="tsr-skel" style={{ height: 230 }} />
        </div>
      )}

      {r && (
        <>
          {error && <p className="tsr-note is-error" role="alert"><span>{error}</span><button type="button" className="btn btn-ghost btn-sm" onClick={load}>{tr("تلاش دوباره", "Try again")}</button></p>}

          <div className="tsr-kpis">
            <Kpi icon={<Target width={16} height={16} />} label={tr("نرخ انجام کارها", "Completion rate")} delay={0} delta={<Delta cur={r.tasks.completionRate} prev={prev?.completionRate} unit="pt" />}
              ring={<GradientRing value={r.tasks.completionRate / 100} size={54} stroke={6} grad={RING_GREEN} />}>
              <CountUp value={r.tasks.completionRate} suffix="%" />
            </Kpi>
            <Kpi icon={<Flame width={16} height={16} />} label={tr("ساعت تمرکز", "Focus hours")} delay={1} delta={<Delta cur={r.focus.totalMin} prev={prev?.focusMin} unit="pct" />}
              ring={<GradientRing value={Math.min(1, r.focus.totalMin / Math.max(60, 120 * r.days.length))} size={54} stroke={6} grad={RING_BLUE} />}>
              <CountUp value={Number(fmtHours(r.focus.totalMin))} decimals={1} />
            </Kpi>
            <Kpi icon={<Briefcase width={16} height={16} />} label={tr("ساعت کار خالص", "Net work hours")} delay={2} delta={<Delta cur={r.work.netMin} prev={prev?.netWorkMin} unit="pct" />}
              ring={<GradientRing value={r.work.plannedMin > 0 ? Math.min(1, r.work.netMin / r.work.plannedMin) : 0} size={54} stroke={6} grad={RING_AMBER} />}>
              <CountUp value={Number(fmtHours(r.work.netMin))} decimals={1} />
            </Kpi>
            <Kpi icon={<ListChecks width={16} height={16} />} label={tr("پایبندی به برنامه", "Plan adherence")} delay={3} delta={<Delta cur={r.adherence} prev={prev?.adherence} unit="pt" />}
              ring={<GradientRing value={r.adherence / 100} size={54} stroke={6} grad={RING_GREEN} />}>
              <CountUp value={r.adherence} suffix="%" />
            </Kpi>
          </div>

          {empty ? (
            <div className="tsr-card tsr-welcome">
              <BarChart3 aria-hidden width={28} height={28} />
              <p>{tr("هنوز برای این بازه چیزی ثبت نشده. تسک بساز، تایمر بزن یا یک عادت تیک بزن تا گزارش جون بگیره.", "Nothing is recorded for this period yet. Add tasks, start a timer or tick a habit to bring the report to life.")}</p>
            </div>
          ) : null}

          <div className="tsr-bento">
            <ChartCard className="tsr-w2" title={tr("کارها در هر روز", "Tasks per day")} icon={<CheckCircle2 width={16} height={16} />}
              summary={tr(`از ${r.tasks.planned} کار برنامه‌ریزی‌شده ${r.tasks.done} تا انجام شد (${Math.round(r.tasks.completionRate)}%)`, `${r.tasks.done} of ${r.tasks.planned} planned tasks done (${Math.round(r.tasks.completionRate)}%)`)}
              empty={r.tasks.planned === 0}
              table={{ head: [tr("روز", "Day"), tr("برنامه", "Planned"), tr("انجام‌شده", "Done")], rows: r.tasks.byDay.map((d) => [d.day, d.planned, d.done]) }}>
              <TaskBars days={r.tasks.byDay} />
              <p className="tsr-key"><span><i className="k-ghost" />{tr("برنامه‌ریزی‌شده", "Planned")}</span><span><i className="k-main" />{tr("انجام‌شده", "Done")}</span></p>
            </ChartCard>

            <ChartCard title={tr("زمان به تفکیک دسته", "Time by category")} icon={<Clock width={16} height={16} />}
              summary={tr(`مجموع ${dur(r.time.totalMin)}؛ ${r.time.byCategory.slice(0, 3).map((c) => `${c.name} ${dur(c.min)}`).join("، ")}`, `Total ${dur(r.time.totalMin)}; ${r.time.byCategory.slice(0, 3).map((c) => `${c.name} ${dur(c.min)}`).join(", ")}`)}
              empty={r.time.totalMin === 0}
              table={{ head: [tr("دسته", "Category"), tr("دقیقه", "Minutes")], rows: r.time.byCategory.map((c) => [c.name, c.min]) }}>
              <CategoryDonut items={r.time.byCategory} total={r.time.totalMin} />
            </ChartCard>

            <ChartCard title={tr("روند بهره‌وری", "Productivity trend")} icon={<LineChart width={16} height={16} />} className="tsr-w2"
              summary={tr(`میانگین امتیاز بهره‌وری ${Math.round(r.productivityTrend.reduce((s, p) => s + p.score, 0) / Math.max(1, r.productivityTrend.length))} از 100`, `Average productivity score ${Math.round(r.productivityTrend.reduce((s, p) => s + p.score, 0) / Math.max(1, r.productivityTrend.length))} of 100`)}
              empty={r.productivityTrend.length === 0 || r.productivityTrend.every((p) => p.score === 0)}
              table={{ head: [tr("روز", "Day"), tr("امتیاز", "Score")], rows: r.productivityTrend.map((p) => [p.day, Math.round(p.score)]) }}>
              <TrendLine points={r.productivityTrend} />
            </ChartCard>

            <ChartCard title={tr("ساعت‌های تمرکز", "Focus by hour")} icon={<Flame width={16} height={16} />}
              summary={tr(`${r.focus.sessions} جلسه، ${dur(r.focus.totalMin)}؛ ساعت اوج ${r.focus.peakHours[0] ?? "-"}`, `${r.focus.sessions} sessions, ${dur(r.focus.totalMin)}; peak hour ${r.focus.peakHours[0] ?? "-"}`)}
              empty={r.focus.totalMin === 0}
              table={{ head: [tr("ساعت", "Hour"), tr("دقیقه", "Minutes")], rows: r.focus.byHour.map((m, h) => [h, Math.round(m)]).filter((x) => Number(x[1]) > 0) }}>
              <FocusClock byHour={r.focus.byHour} peakHours={r.focus.peakHours} />
            </ChartCard>

            <ChartCard title={tr("عادت‌ها", "Habits")} icon={<Repeat2 width={16} height={16} />}
              summary={tr(`${r.habits.length} عادت؛ میانگین ${Math.round(r.habits.reduce((s, h) => s + h.rate, 0) / Math.max(1, r.habits.length))}%`, `${r.habits.length} habits; average ${Math.round(r.habits.reduce((s, h) => s + h.rate, 0) / Math.max(1, r.habits.length))}%`)}
              empty={r.habits.length === 0}
              table={{ head: [tr("عادت", "Habit"), tr("نرخ", "Rate"), tr("زنجیره", "Streak")], rows: r.habits.map((h) => [h.name, `${Math.round(h.rate)}%`, h.streak]) }}>
              <HabitRows habits={r.habits} />
            </ChartCard>

            <ChartCard title={tr("برنامه در برابر کار واقعی", "Planned vs actual work")} icon={<Briefcase width={16} height={16} />} className="tsr-w2"
              summary={tr(`برنامه ${dur(r.work.plannedMin)}، واقعی ${dur(r.work.netMin)}، اضافه‌کاری ${dur(r.work.overtimeMin)}`, `Planned ${dur(r.work.plannedMin)}, actual ${dur(r.work.netMin)}, overtime ${dur(r.work.overtimeMin)}`)}
              empty={r.work.netMin === 0 && r.work.plannedMin === 0}
              table={{ head: [tr("روز", "Day"), tr("برنامه (دقیقه)", "Planned (min)"), tr("واقعی (دقیقه)", "Actual (min)")], rows: r.work.byDay.map((d, i) => [d.day, Math.round(planned[i] ?? 0), d.netMin]) }}>
              <WorkBars days={r.work.byDay} planned={planned} />
              <p className="tsr-key"><span><i className="k-ghost" />{tr("برنامه", "Planned")}</span><span><i className="k-main" />{tr("واقعی", "Actual")}</span><span><i className="k-over" />{tr("اضافه‌کاری", "Overtime")}</span></p>
            </ChartCard>

            <ChartCard title={tr("تخمین در برابر واقعیت", "Estimate vs actual")} icon={<Hourglass width={16} height={16} />}
              summary={tr(`${r.estimateVsActual.length} کار با تخمین زمان`, `${r.estimateVsActual.length} tasks with an estimate`)}
              empty={r.estimateVsActual.length === 0}
              table={{ head: [tr("کار", "Task"), tr("تخمین", "Estimate"), tr("واقعی", "Actual")], rows: r.estimateVsActual.map((e) => [e.title, e.estimateMin, e.actualMin]) }}>
              <EstimateDumbbell rows={r.estimateVsActual} />
            </ChartCard>

            <ChartCard title={tr("زمان‌خورترین‌ها", "Top time sinks")} icon={<Timer width={16} height={16} />}
              summary={tr(`بیشترین زمان: ${r.time.topActivities[0]?.label ?? "-"}`, `Top: ${r.time.topActivities[0]?.label ?? "-"}`)}
              empty={r.time.topActivities.length === 0}
              table={{ head: [tr("فعالیت", "Activity"), tr("دقیقه", "Minutes")], rows: r.time.topActivities.map((a) => [a.label, a.min]) }}>
              <BarList rows={r.time.topActivities.slice(0, 6)} color="orange" />
            </ChartCard>

            <ChartCard title={tr("حال، انرژی و تمرکز", "Mood, energy and focus")} icon={<Smile width={16} height={16} />}
              summary={tr("روند حال، انرژی و تمرکز از مرور روزانه", "Mood, energy and focus from daily reviews")}
              empty={r.mood.every((m) => m.mood === null && m.energy === null && m.focus === null)}
              table={{ head: [tr("روز", "Day"), tr("حال", "Mood"), tr("انرژی", "Energy"), tr("تمرکز", "Focus")], rows: r.mood.map((m) => [m.day, m.mood ?? "-", m.energy ?? "-", m.focus ?? "-"]) }}>
              <MoodMultiples rows={r.mood} />
            </ChartCard>
          </div>

          {r.insights.length > 0 && (
            <section className="tsr-card" aria-label={tr("بینش‌ها", "Insights")}>
              <header className="tsr-card-head"><span className="tsr-card-ico" aria-hidden><Sun width={16} height={16} /></span><h3>{tr("بینش‌ها", "Insights")}</h3></header>
              <Insights items={r.insights} />
            </section>
          )}

          <TsNomoCard range={r.range} anchor={anchor} />
          <TsReportHistory report={r} />
        </>
      )}
    </div>
  );
}
