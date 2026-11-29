"use client";

// «تاریخچه»: فید یکپارچه‌ی فعالیت بازه. درخواست‌ها کراندار: روز = یک day؛ هفته = 7 day؛ ماه = entries + work + جست‌وجوی تسک‌های انجام‌شده.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Clock, Flame, Briefcase, Repeat2 } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { TsNum } from "@/components/TsNum";
import { jMonthName, toJalali } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import type { TsCategory, TsReport, TsTask, TsTimeEntry, TsWorkDay } from "@/lib/timesheet/types";
import { buildFeed, countByKind, FEED_KINDS, filterFeed, groupByDay, type FeedItem, type FeedKind, type HabitTick } from "@/lib/timesheet/historyFeed";
import { dur } from "@/components/TsChartParts";
import { hhmm } from "@/lib/timesheet/chartGeom";

const PAGE = 40;
const KIND_META: Record<FeedKind, { icon: typeof Clock; label: () => string }> = {
  task: { icon: CheckCircle2, label: () => tr("کارها", "Tasks") },
  time: { icon: Clock, label: () => tr("زمان", "Time") },
  focus: { icon: Flame, label: () => tr("تمرکز", "Focus") },
  work: { icon: Briefcase, label: () => tr("ساعت کار", "Work") },
  habit: { icon: Repeat2, label: () => tr("عادت‌ها", "Habits") },
};

const dayName = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); const j = toJalali(y, m, d); return `${j[2]} ${jMonthName(j[1] - 1)}`; };
const timeOf = (at: string) => { const d = new Date(at); return Number.isNaN(d.getTime()) || at.length <= 10 ? "" : hhmm(d.getHours() * 60 + d.getMinutes()); };

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

export default function TsReportHistory({ report }: { report: TsReport }) {
  const [feed, setFeed] = useState<FeedItem[] | null>(null);
  const [error, setError] = useState(false);
  const [active, setActive] = useState<Set<FeedKind>>(new Set());
  const [shown, setShown] = useState(PAGE);
  const seq = useRef(0);
  const { from, to, range } = report;

  useEffect(() => {
    const id = ++seq.current;
    const ac = new AbortController();
    setFeed(null); setError(false); setShown(PAGE);
    (async () => {
      try {
        const cats: TsCategory[] = await tsApi.categories().catch(() => []);
        let tasks: TsTask[] = [], entries: TsTimeEntry[] = [], workDays: TsWorkDay[] = [];
        const ticks: HabitTick[] = [];
        if (range === "day" || range === "week") {
          const days = report.days.slice(0, 7);
          const payloads = await pool(days, 4, (d) => tsApi.day(d, ac.signal));
          for (const p of payloads) {
            tasks.push(...p.tasks.filter((t) => t.status === "DONE" && t.day === p.day));
            entries.push(...p.entries);
            if (p.workDay) workDays.push(p.workDay);
            for (const hid of p.habitDone) {
              const h = p.habits.find((x) => x.id === hid);
              if (h) ticks.push({ day: p.day, habitId: h.id, name: h.name, color: h.color });
            }
          }
        } else {
          const [e, w] = await Promise.all([tsApi.entries(from, to), tsApi.work(from, to)]);
          entries = e; workDays = w;
          let cursor: string | undefined;
          for (let page = 0; page < 3; page++) {
            const r = await tsApi.searchTasks({ status: "DONE", from, to, cursor }, ac.signal);
            tasks.push(...r.items);
            if (!r.next) break;
            cursor = r.next;
          }
        }
        if (id !== seq.current) return;
        const items = buildFeed({ tasks, entries, workDays, habitTicks: ticks, categories: cats });
        // ماه: عادت‌ها فقط به‌صورت یک ردیف خلاصه‌ی هر عادت (از گزارش)
        if (range === "month") {
          for (const h of report.habits) items.push({ id: `hs:${h.habitId}`, kind: "habit", day: to, at: `${to}T00:00:00`, title: h.name, color: h.color, extra: "summary", count: Math.round(h.rate) });
        }
        setFeed(items);
      } catch (e) {
        if ((e as Error)?.name === "AbortError" || id !== seq.current) return;
        setError(true);
      }
    })();
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, range]);

  const counts = useMemo(() => (feed ? countByKind(feed) : null), [feed]);
  const filtered = useMemo(() => (feed ? filterFeed(feed, active) : []), [feed, active]);
  const groups = useMemo(() => groupByDay(filtered.slice(0, shown)), [filtered, shown]);

  const toggle = (k: FeedKind) => setActive((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const label = (i: FeedItem) => {
    switch (i.kind) {
      case "work": return tr("ساعت کار", "Work day");
      case "habit": return i.title;
      case "time": case "focus": return i.title || (i.kind === "focus" ? tr("جلسه‌ی تمرکز", "Focus session") : tr("ثبت زمان", "Time entry"));
      default: return i.title;
    }
  };
  const meta = (i: FeedItem) => {
    const bits: ReactNode[] = [];
    if (i.extra === "summary") bits.push(tr(`${i.count}% این بازه`, `${i.count}% this period`));
    if (i.extra === "running") bits.push(tr("در حال اجرا", "running"));
    if (i.minutes) bits.push(<TsNum key="d">{dur(i.minutes)}</TsNum>);
    if (i.extra === "overtime") bits.push(tr("اضافه‌کاری", "overtime"));
    if (i.extra === "carried") bits.push(tr("منتقل‌شده", "carried over"));
    return bits.flatMap((b, k) => (k ? [" · ", b] : [b]));
  };

  return (
    <section className="tsr-card tsr-history" aria-label={tr("تاریخچه", "History")}>
      <header className="tsr-card-head"><h3>{tr("تاریخچه", "History")}</h3></header>
      <div className="tsr-chips" role="group" aria-label={tr("فیلتر دسته", "Filter by type")}>
        {FEED_KINDS.map((k) => {
          const M = KIND_META[k];
          const on = active.has(k);
          return (
            <button key={k} type="button" className={`tsr-chip${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => toggle(k)}>
              <M.icon aria-hidden width={14} height={14} />
              <span>{M.label()}</span>
              {counts && <b className="tsr-num">{counts[k]}</b>}
            </button>
          );
        })}
      </div>
      {error ? (
        <p className="tsr-empty">{tr("تاریخچه بارگذاری نشد.", "Could not load history.")}</p>
      ) : !feed ? (
        <div className="tsr-feed-loading"><Spinner label={tr("در حال بارگذاری", "Loading")} /></div>
      ) : filtered.length === 0 ? (
        <p className="tsr-empty">{tr("چیزی در این بازه ثبت نشده.", "Nothing recorded in this period.")}</p>
      ) : (
        <>
          <div className="tsr-feed-grid">
          {groups.map((g) => (
            <div key={g.day} className="tsr-feed-day">
              <h4>{dayName(g.day)} <span className="tsr-num">{g.items.length}</span></h4>
              <ul>
                {g.items.map((i) => {
                  const M = KIND_META[i.kind];
                  const t = i.kind === "habit" ? "" : timeOf(i.at);
                  return (
                    <li key={i.id} className="tsr-feed-row">
                      <span className="tsr-feed-ico" style={{ color: i.color ? `var(--ts-c-${i.color}, var(--accent))` : undefined }}><M.icon aria-hidden width={16} height={16} /></span>
                      <span className="tsr-feed-main">
                        <b>{label(i)}</b>
                        {i.minutes || i.extra ? <small>{meta(i)}</small> : null}
                      </span>
                      {t && <span className="tsr-feed-time tsr-num" dir="ltr">{t}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          </div>
          {filtered.length > shown && (
            <button type="button" className="btn btn-tonal btn-sm tsr-more" onClick={() => setShown((n) => n + PAGE)}>{tr("نمایش بیشتر", "Show more")}</button>
          )}
        </>
      )}
    </section>
  );
}
