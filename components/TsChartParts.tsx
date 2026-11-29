"use client";

// نمودارهای دست‌ساز SVG گزارش تایم‌شیت — بدون کتابخونه. هندسه‌ی خالص در lib/timesheet/chartGeom.ts.
// ورود: فقط با CSS (stroke-dashoffset / transform) در components/ts-reports.css؛ با حرکت‌کاهی خاموش.
import { useId, useState, type ReactNode } from "react";
import { isEn, tr } from "@/lib/i18n";
import { fmtDur } from "@/lib/timesheet/format";
import type { TsColor, TsReport } from "@/lib/timesheet/types";
import {
  areaPath, bandLayout, dayTickLabel, weekdayShort, donutSlices, hourBars, linearScale, niceMax, polar, ringSlicePath, smoothPath, ticks, hhmm,
} from "@/lib/timesheet/chartGeom";

const col = (c: TsColor | string) => `var(--ts-c-${c}, var(--accent))`;
export const dur = (min: number) => fmtDur(min);

/** برچسب محور روز: در بازه‌ی هفته نام کوتاه روز + تاریخ ریز زیرش؛ در ماه فقط شماره */
function DayTick({ x, y, day, week }: { x: number; y: number; day: string; week: boolean }) {
  if (!week) return <text x={x} y={y - 5} textAnchor="middle" className="tsr-t">{dayTickLabel(day)}</text>;
  return (
    <text x={x} textAnchor="middle" className="tsr-t">
      <tspan x={x} y={y - 18} className="tsr-t-wd">{weekdayShort(day)}</tspan>
      <tspan x={x} y={y - 6} className="tsr-t-date">{dayTickLabel(day)}</tspan>
    </text>
  );
}

// ── قاب مشترک کارت نمودار: عنوان، تاگل جدول داده، خلاصه‌ی دسترس‌پذیر ──────────
export type ChartTable = { head: string[]; rows: (string | number)[][] };
export function ChartCard({ title, icon, summary, table, empty, children, className = "" }: {
  title: string; icon?: ReactNode; summary: string; table?: ChartTable; empty?: boolean; children: ReactNode; className?: string;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`tsr-card ${className}`} aria-label={title}>
      <header className="tsr-card-head">
        {icon && <span className="tsr-card-ico" aria-hidden>{icon}</span>}
        <h3>{title}</h3>
        {table && !empty && (
          <button type="button" className="btn btn-ghost btn-sm tsr-tbl-btn" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
            {asTable ? tr("نمودار", "Chart") : tr("جدول", "Table")}
          </button>
        )}
      </header>
      {empty ? (
        <p className="tsr-empty">{tr("برای این بازه هنوز داده‌ای نیست.", "No data for this period yet.")}</p>
      ) : asTable && table ? (
        <div className="tsr-table-wrap">
          <table className="tsr-table">
            <thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div role="img" aria-label={summary} className="tsr-chart-body">{children}</div>
      )}
    </section>
  );
}

// ── ستونی انباشته: برنامه‌ریزی‌شده در برابر انجام‌شده هر روز ───────────────────
export function TaskBars({ days }: { days: { day: string; planned: number; done: number }[] }) {
  const rtl = !isEn();
  const W = 320, H = 150, L = 22, T = 8;
  const B = days.length <= 7 ? 34 : 20;
  const max = niceMax(Math.max(1, ...days.map((d) => Math.max(d.planned, d.done))));
  const y = linearScale(0, max, H - B, T);
  const band = bandLayout(days.length, W - L - 4, days.length > 14 ? 0.25 : 0.4);
  const every = days.length > 20 ? 4 : days.length > 10 ? 2 : 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tsr-svg" aria-hidden>
      {ticks(max, 4).map((t, i) => (
        <g key={i}>
          <line x1={L} x2={W - 4} y1={y(t)} y2={y(t)} className="tsr-grid" />
          <text x={L - 4} y={y(t) + 3} textAnchor="end" className="tsr-t">{Math.round(t)}</text>
        </g>
      ))}
      {days.map((d, k) => {
        const i = rtl ? days.length - 1 - k : k;
        const x = L + band.x(i);
        return (
          <g key={d.day}>
            <rect x={x} y={y(d.planned)} width={band.w} height={Math.max(0, H - B - y(d.planned))} rx={Math.min(4, band.w / 2)} className="tsr-bar-ghost tsr-grow" style={{ ["--i" as string]: i }} />
            <rect x={x + band.w * 0.18} y={y(d.done)} width={band.w * 0.64} height={Math.max(0, H - B - y(d.done))} rx={Math.min(3, band.w / 3)} className="tsr-bar-main tsr-grow" style={{ ["--i" as string]: i + 2 }} />
            {k % every === 0 && <DayTick x={x + band.w / 2} y={H} day={d.day} week={days.length <= 7} />}
          </g>
        );
      })}
    </svg>
  );
}

// ── دونات: زمان به تفکیک دسته ─────────────────────────────────────────────────
export function CategoryDonut({ items, total }: { items: TsReport["time"]["byCategory"]; total: number }) {
  const slices = donutSlices(items, 2.5);
  const S = 168, c = S / 2;
  return (
    <div className="tsr-donut">
      <svg viewBox={`0 0 ${S} ${S}`} className="tsr-svg tsr-donut-svg" aria-hidden>
        {slices.map((s, i) => (
          <path key={`${s.id}-${i}`} d={ringSlicePath(c, c, 52, 78, s.a0, s.a1)} fill={col(s.color)} className="tsr-pop" style={{ ["--i" as string]: i, transformOrigin: `${c}px ${c}px` }}>
            <title>{`${s.name} - ${dur(s.min)}`}</title>
          </path>
        ))}
        <text x={c} y={c - 2} textAnchor="middle" className="tsr-t tsr-t-big">{dur(total)}</text>
        <text x={c} y={c + 14} textAnchor="middle" className="tsr-t">{tr("جمع", "total")}</text>
      </svg>
      <ul className="tsr-legend">
        {items.filter((i) => i.min > 0).slice(0, 7).map((i, k) => (
          <li key={`${i.id}-${k}`}>
            <span className="tsr-dot" style={{ background: col(i.color) }} aria-hidden />
            <span className="tsr-legend-name">{i.name}</span>
            <b className="tsr-num">{dur(i.min)}</b>
            <span className="tsr-pct tsr-num">{total > 0 ? Math.round((i.min / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── فهرست میله‌ای افقی ساده (زمان‌خور) ───────────────────────────────────────
export function BarList({ rows, color = "violet" }: { rows: { label: string; min: number }[]; color?: TsColor }) {
  const max = Math.max(1, ...rows.map((r) => r.min));
  return (
    <ol className="tsr-barlist">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`}>
          <span className="tsr-bl-rank tsr-num">{i + 1}</span>
          <span className="tsr-bl-main">
            <span className="tsr-bl-top"><span className="tsr-bl-label">{r.label}</span><b className="tsr-num">{dur(r.min)}</b></span>
            <span className="tsr-bl-track"><span className="tsr-bl-fill tsr-sweep" style={{ width: `${(r.min / max) * 100}%`, background: col(color), ["--i" as string]: i }} /></span>
          </span>
        </li>
      ))}
    </ol>
  );
}

// ── عادت‌ها: نرخ هر عادت + زنجیره ───────────────────────────────────────────
export function HabitRows({ habits }: { habits: TsReport["habits"] }) {
  return (
    <ul className="tsr-habits">
      {habits.map((h, i) => (
        <li key={h.habitId}>
          <span className="tsr-hb-name">{h.name}</span>
          <span className="tsr-hb-track"><span className="tsr-hb-fill tsr-sweep" style={{ width: `${Math.max(2, h.rate)}%`, background: col(h.color), ["--i" as string]: i }} /></span>
          <b className="tsr-num tsr-hb-rate">{Math.round(h.rate)}%</b>
          <span className="tsr-hb-streak" title={tr(`زنجیره ${h.streak} روز`, `${h.streak}-day streak`)}>
            {Array.from({ length: 7 }, (_, k) => <i key={k} className={k < Math.min(7, h.streak) ? "is-on" : ""} style={k < Math.min(7, h.streak) ? { background: col(h.color) } : undefined} />)}
            <em className="tsr-num">{h.streak}</em>
          </span>
        </li>
      ))}
    </ul>
  );
}

// ── دامبل: تخمین در برابر واقعی ──────────────────────────────────────────────
export function EstimateDumbbell({ rows }: { rows: TsReport["estimateVsActual"] }) {
  const items = rows.slice(0, 7);
  const W = 320, rowH = 36, L = 8, R = 8;
  const max = niceMax(Math.max(1, ...items.flatMap((r) => [r.estimateMin, r.actualMin])));
  const rtl = !isEn();
  const sx = rtl ? linearScale(0, max, W - R, L) : linearScale(0, max, L, W - R);
  const H = items.length * rowH + 36;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tsr-svg" aria-hidden>
      {items.map((r, i) => {
        const y = i * rowH + 44;
        const over = r.actualMin > r.estimateMin * 1.2;
        const under = r.actualMin < r.estimateMin * 0.8;
        const tone = over ? "var(--ts-c-rose, #f43f5e)" : under ? "var(--ts-c-cyan, #22d3ee)" : "var(--ts-c-green, #22c55e)";
        const title = r.title.length > 30 ? `${r.title.slice(0, 29)}…` : r.title;
        return (
          <g key={r.taskId} className="tsr-fade" style={{ ["--i" as string]: i }}>
            <text x={rtl ? W - L : L} y={y - 10} textAnchor={rtl ? "end" : "start"} className="tsr-t tsr-t-lbl">{title}</text>
            <line x1={L} x2={W - R} y1={y} y2={y} className="tsr-grid" />
            <line x1={sx(r.estimateMin)} x2={sx(r.actualMin)} y1={y} y2={y} stroke={tone} strokeWidth={4} strokeLinecap="round" className="tsr-draw" pathLength={1} style={{ ["--i" as string]: i }} />
            <circle cx={sx(r.estimateMin)} cy={y} r={5.5} className="tsr-dot-est" />
            <circle cx={sx(r.actualMin)} cy={y} r={5.5} fill={tone} />
            <title>{`${r.title}: ${tr("تخمین", "estimate")} ${dur(r.estimateMin)} / ${tr("واقعی", "actual")} ${dur(r.actualMin)}`}</title>
          </g>
        );
      })}
      <g className="tsr-t">
        <circle cx={rtl ? W - 100 : 8} cy={9} r={4} className="tsr-dot-est" />
        <text x={rtl ? W - 108 : 18} y={12} textAnchor={rtl ? "end" : "start"} className="tsr-t">{tr("تخمین", "Estimate")}</text>
        <circle cx={rtl ? W - 30 : 78} cy={9} r={4} fill="var(--accent)" />
        <text x={rtl ? W - 38 : 88} y={12} textAnchor={rtl ? "end" : "start"} className="tsr-t">{tr("واقعی", "Actual")}</text>
      </g>
    </svg>
  );
}

// ── ساعت تمرکز: 24 میله‌ی شعاعی ──────────────────────────────────────────────
export function FocusClock({ byHour, peakHours }: { byHour: number[]; peakHours: number[] }) {
  const bars = hourBars(byHour);
  const S = 232, c = S / 2, rIn = 44, rMax = 100;
  const peakText = peakHours.length ? peakHours.slice(0, 3).map((h) => hhmm(h * 60)).join(" , ") : "-";
  return (
    <div className="tsr-clock">
      <svg viewBox={`0 0 ${S} ${S}`} className="tsr-svg" aria-hidden>
        <circle cx={c} cy={c} r={rIn - 4} className="tsr-clock-core" />
        {[0, 6, 12, 18].map((h) => {
          const p = polar(c, c, rMax + 11, h * 15);
          return <text key={h} x={p.x} y={p.y + 3} textAnchor="middle" className="tsr-t tsr-num">{h}</text>;
        })}
        {bars.map((b) => {
          const a0 = b.hour * 15 + 1.2, a1 = b.hour * 15 + 13.8;
          const r1 = rIn + 3 + b.rel * (rMax - rIn - 3);
          return (
            <path key={b.hour} d={ringSlicePath(c, c, rIn, r1, a0, a1)} className={`tsr-hour${b.peak ? " is-peak" : ""}${b.min === 0 ? " is-zero" : ""} tsr-pop`} style={{ ["--i" as string]: b.hour, transformOrigin: `${c}px ${c}px` }}>
              <title>{`${hhmm(b.hour * 60)} - ${dur(b.min)}`}</title>
            </path>
          );
        })}
        <text x={c} y={c - 2} textAnchor="middle" className="tsr-t tsr-t-lbl">{tr("اوج", "Peak")}</text>
        <text x={c} y={c + 13} textAnchor="middle" className="tsr-t tsr-num">{peakHours.length ? hhmm(peakHours[0] * 60) : "-"}</text>
      </svg>
      <p className="tsr-clock-note">{tr("ساعت‌های اوج", "Peak hours")}: <b className="tsr-num">{peakText}</b></p>
    </div>
  );
}

// ── ساعت کار: برنامه در برابر واقعی (اضافه‌کاری رنگ دیگه) ─────────────────────
export function WorkBars({ days, planned }: { days: { day: string; netMin: number }[]; planned: number[] }) {
  const rtl = !isEn();
  const W = 320, H = 150, L = 26, T = 8;
  const B = days.length <= 7 ? 34 : 20;
  const max = niceMax(Math.max(60, ...days.map((d) => d.netMin), ...planned));
  const y = linearScale(0, max, H - B, T);
  const band = bandLayout(days.length, W - L - 4, days.length > 14 ? 0.25 : 0.4);
  const every = days.length > 20 ? 4 : days.length > 10 ? 2 : 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tsr-svg" aria-hidden>
      {ticks(max, 4).map((t, i) => (
        <g key={i}>
          <line x1={L} x2={W - 4} y1={y(t)} y2={y(t)} className="tsr-grid" />
          <text x={L - 4} y={y(t) + 3} textAnchor="end" className="tsr-t tsr-num">{Math.round(t / 60)}</text>
        </g>
      ))}
      {days.map((d, k) => {
        const i = rtl ? days.length - 1 - k : k;
        const x = L + band.x(i);
        const p = planned[k] ?? 0;
        const base = Math.min(d.netMin, p > 0 ? p : d.netMin);
        return (
          <g key={d.day}>
            {p > 0 && <rect x={x} y={y(p)} width={band.w} height={Math.max(0, H - B - y(p))} rx={Math.min(4, band.w / 2)} className="tsr-bar-ghost tsr-grow" style={{ ["--i" as string]: i }} />}
            {d.netMin > 0 && <rect x={x + band.w * 0.15} y={y(base)} width={band.w * 0.7} height={Math.max(0, H - B - y(base))} rx={Math.min(3, band.w / 3)} className="tsr-bar-main tsr-grow" style={{ ["--i" as string]: i + 2 }} />}
            {p > 0 && d.netMin > p && <rect x={x + band.w * 0.15} y={y(d.netMin)} width={band.w * 0.7} height={Math.max(0, y(p) - y(d.netMin))} rx={Math.min(3, band.w / 3)} className="tsr-bar-over tsr-grow" style={{ ["--i" as string]: i + 3 }} />}
            {k % every === 0 && <DayTick x={x + band.w / 2} y={H} day={d.day} week={days.length <= 7} />}
          </g>
        );
      })}
    </svg>
  );
}

// ── روند بهره‌وری: خط + ناحیه‌ی گرادیانی ──────────────────────────────────────
export function TrendLine({ points }: { points: { day: string; score: number }[] }) {
  const uid = useId().replace(/:/g, "");
  const rtl = !isEn();
  const W = 320, H = 150, L = 22, T = 10;
  const B = points.length <= 7 ? 34 : 20;
  const y = linearScale(0, 100, H - B, T);
  const n = points.length;
  const xs = (k: number) => {
    const i = rtl ? n - 1 - k : k;
    return L + (n === 1 ? (W - L - 8) / 2 : (i * (W - L - 8)) / (n - 1));
  };
  const pts = points.map((p, k) => ({ x: xs(k), y: y(p.score) })).sort((a, b) => a.x - b.x);
  const avg = points.length ? points.reduce((s, p) => s + p.score, 0) / points.length : 0;
  const best = points.reduce((b, p) => (p.score > b.score ? p : b), points[0] ?? { day: "", score: 0 });
  const bi = points.indexOf(best);
  const every = n > 20 ? 4 : n > 10 ? 2 : 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tsr-svg" aria-hidden>
      <defs>
        <linearGradient id={`tl${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.38" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 50, 100].map((t) => (
        <g key={t}>
          <line x1={L} x2={W - 4} y1={y(t)} y2={y(t)} className="tsr-grid" />
          <text x={L - 4} y={y(t) + 3} textAnchor="end" className="tsr-t tsr-num">{t}</text>
        </g>
      ))}
      <line x1={L} x2={W - 4} y1={y(avg)} y2={y(avg)} className="tsr-avg" />
      {n > 1 && <path d={areaPath(pts, H - B)} fill={`url(#tl${uid})`} className="tsr-fade" />}
      <path d={smoothPath(pts)} className="tsr-line tsr-draw" pathLength={1} fill="none" />
      {points.map((p, k) => (
        <circle key={p.day} cx={xs(k)} cy={y(p.score)} r={k === bi ? 4.5 : n > 20 ? 0 : 2.6} className={k === bi ? "tsr-pt is-best" : "tsr-pt"}>
          <title>{`${p.day}: ${Math.round(p.score)}`}</title>
        </circle>
      ))}
      {points.map((p, k) => (k % every === 0 ? <DayTick key={`l${p.day}`} x={xs(k)} y={H} day={p.day} week={n <= 7} /> : null))}
    </svg>
  );
}

// ── چند نمودار کوچک حال/انرژی/تمرکز ──────────────────────────────────────────
type MoodKey = "mood" | "energy" | "focus";
export function MoodMultiples({ rows }: { rows: TsReport["mood"] }) {
  const defs: { key: MoodKey; label: string; color: TsColor }[] = [
    { key: "mood", label: tr("حال", "Mood"), color: "pink" },
    { key: "energy", label: tr("انرژی", "Energy"), color: "amber" },
    { key: "focus", label: tr("تمرکز", "Focus"), color: "violet" },
  ];
  const rtl = !isEn();
  const W = 120, H = 56, P = 6;
  const n = rows.length;
  return (
    <div className="tsr-multiples">
      {defs.map((d) => {
        const vals = rows.map((r) => r[d.key]);
        const have = vals.filter((v): v is number => v !== null);
        const avg = have.length ? have.reduce((a, b) => a + b, 0) / have.length : null;
        const y = linearScale(1, 5, H - P, P);
        const xs = (k: number) => {
          const i = rtl ? n - 1 - k : k;
          return P + (n === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (n - 1));
        };
        // پاره‌خط‌های پیوسته بین روزهای دارای مقدار
        const segs: { x: number; y: number }[][] = [];
        let cur: { x: number; y: number }[] = [];
        vals.forEach((v, k) => {
          if (v === null) { if (cur.length) segs.push(cur); cur = []; } else cur.push({ x: xs(k), y: y(v) });
        });
        if (cur.length) segs.push(cur);
        return (
          <figure key={d.key} className="tsr-mini">
            <figcaption><span>{d.label}</span><b className="tsr-num">{avg === null ? "-" : avg.toFixed(1)}</b></figcaption>
            <svg viewBox={`0 0 ${W} ${H}`} className="tsr-svg" aria-hidden>
              {[1, 3, 5].map((t) => <line key={t} x1={P} x2={W - P} y1={y(t)} y2={y(t)} className="tsr-grid" />)}
              {segs.map((s, i) => (s.length > 1
                ? <path key={i} d={smoothPath(s.slice().sort((a, b) => a.x - b.x))} fill="none" stroke={col(d.color)} strokeWidth={2.2} strokeLinecap="round" className="tsr-draw" pathLength={1} />
                : null))}
              {segs.flat().map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={segs.flat().length > 20 ? 1.6 : 2.6} fill={col(d.color)} />)}
            </svg>
          </figure>
        );
      })}
    </div>
  );
}
