"use client";

// انتخاب هفته: کارت هفته با توضیح کوتاه (این هفته / هفته‌ی پیش / N هفته پیش)، بازه‌ی کامل جلالی با سال،
// نوار هفت‌روزه‌ی شنبه تا جمعه و قبلی/بعدی؛ زدن کارت فهرست 52 هفته‌ی اخیر رو به تفکیک ماه باز می‌کنه.
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { tr } from "@/lib/i18n";
import { jMonthName, toJalali, weekdayName, weekdayShort } from "@/lib/jalali";
import type { LetterCtx } from "./WeeklyLetterCtx";
import "./weekly-letter.css";
import "./weekly-letter-live.css";

const MAX_BACK = 52; // سقف API

function shiftWeek(iso: string, weeks: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + weeks * 7));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

function addDays(iso: string, n: number): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n));
}

function jOf(dt: Date) {
  return toJalali(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** برچسب کوتاه بازه‌ی هفته (شنبه تا جمعه) به تاریخ جلالی با رقم انگلیسی */
function rangeLabel(startIso: string): string {
  const a = jOf(addDays(startIso, 0));
  const b = jOf(addDays(startIso, 6));
  const from = a[1] === b[1] ? `${a[2]}` : `${a[2]} ${jMonthName(a[1] - 1)}`;
  return `${from} - ${b[2]} ${jMonthName(b[1] - 1)}`;
}

/** بازه‌ی کامل: «شنبه 12 تا جمعه 18 آذر 1405» (سال هر دو سر فقط وقتی فرق دارن) */
function fullRange(startIso: string): string {
  const a = jOf(addDays(startIso, 0));
  const b = jOf(addDays(startIso, 6));
  const sat = weekdayName(6);
  const fri = weekdayName(5);
  const to = tr("تا", "to");
  const sameMonth = a[0] === b[0] && a[1] === b[1];
  const left = sameMonth ? `${sat} ${a[2]}` : `${sat} ${a[2]} ${jMonthName(a[1] - 1)}${a[0] !== b[0] ? ` ${a[0]}` : ""}`;
  return `${left} ${to} ${fri} ${b[2]} ${jMonthName(b[1] - 1)} ${b[0]}`;
}

function caption(offset: number): string {
  const n = -offset;
  if (n <= 0) return tr("این هفته", "This week");
  if (n === 1) return tr("هفته‌ی پیش", "Last week");
  return tr(`${n} هفته پیش`, `${n} weeks ago`);
}

const STRIP_DAYS = [6, 0, 1, 2, 3, 4, 5]; // شنبه تا جمعه (getDay)

export function WeeklyLetterWeekPicker({ ctx, onPick }: { ctx: LetterCtx; onPick: (weekStart: string) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  // شنبه‌ی هفته‌ی جاری از روی افست (همون منطق زمانی سرور)
  const currentStart = shiftWeek(ctx.weekStart, -ctx.offset);
  const canPrev = ctx.offset > -MAX_BACK;
  const canNext = ctx.offset < 0;

  const weeks = useMemo(
    () => Array.from({ length: MAX_BACK + 1 }, (_, i) => {
      const start = shiftWeek(currentStart, -i);
      const j = jOf(addDays(start, 0));
      return { start, label: rangeLabel(start), i, group: `${j[0]}-${j[1]}`, groupLabel: `${jMonthName(j[1] - 1)} ${j[0]}` };
    }),
    [currentStart],
  );

  const strip = useMemo(
    () => STRIP_DAYS.map((wd, k) => ({ wd, day: jOf(addDays(ctx.weekStart, k))[2] })),
    [ctx.weekStart],
  );

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    wrap.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (s: string) => { setOpen(false); if (s !== ctx.weekStart) onPick(s); };

  return (
    <div className="wl-wk" ref={wrap} role="group" aria-label={tr("انتخاب هفته", "Choose week")}>
      <div className="wl-wk-card">
        <button type="button" className="btn btn-ghost btn-icon wl-wk-arrow" onClick={() => canPrev && pick(shiftWeek(ctx.weekStart, -1))} disabled={!canPrev} aria-label={tr("هفته‌ی قبل", "Previous week")}>
          <ChevronRight size={18} className="dir-flip" />
        </button>
        <button type="button" className="wl-wk-main" onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open} aria-live="polite">
          <span className="wl-wk-cap">
            <span className={ctx.isCurrent ? "wl-wk-badge is-now" : "wl-wk-badge"}>{caption(ctx.offset)}</span>
            <ChevronDown size={14} className="wl-wk-caret" />
          </span>
          <span className="wl-wk-range">{fullRange(ctx.weekStart)}</span>
          <span className="wl-wk-strip" key={ctx.weekStart} aria-hidden="true">
            {strip.map((d) => (
              <span key={d.wd} className={d.wd === 5 ? "wl-wk-day is-fri" : "wl-wk-day"}>
                <small>{weekdayShort(d.wd)}</small>
                <b>{d.day}</b>
              </span>
            ))}
          </span>
        </button>
        <button type="button" className="btn btn-ghost btn-icon wl-wk-arrow" onClick={() => canNext && pick(shiftWeek(ctx.weekStart, 1))} disabled={!canNext} aria-label={tr("هفته‌ی بعد", "Next week")}>
          <ChevronLeft size={18} className="dir-flip" />
        </button>
      </div>
      {!ctx.isCurrent && (
        <button type="button" className="btn btn-tonal btn-sm wl-wk-now" onClick={() => pick(currentStart)}>
          <RotateCcw size={14} className="dir-flip" />
          {tr("برگشت به این هفته", "Back to this week")}
        </button>
      )}
      {open && (
        <ul className="wl-wk-list" role="listbox" aria-label={tr("فهرست هفته‌ها", "Weeks")}>
          {weeks.map((w, k) => (
            <li key={w.start} role="presentation">
              {(k === 0 || weeks[k - 1].group !== w.group) && <div className="wl-wk-mh" aria-hidden="true">{w.groupLabel}</div>}
              <button type="button" role="option" aria-selected={w.start === ctx.weekStart} className="wl-wk-opt" onClick={() => pick(w.start)}>
                <span>{w.label}</span>
                {w.i === 0 && <em>{tr("این هفته", "This week")}</em>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
