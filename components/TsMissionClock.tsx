"use client";

import { ChevronLeft, ChevronRight, Keyboard, Moon, Plus } from "lucide-react";
import { GradientArc, RING_BLUE } from "@/components/GradientRing";
import { isEn, tr } from "@/lib/i18n";
import { weekdayName } from "@/lib/jalali";
import { dayProgress, jalaliLabel, pad2, parseDay } from "@/lib/timesheet/planUtil";

// هدر «مرکز فرمان»: ساعت زنده با ثانیه، تاریخ جلالی، قوس پیشرفت روز و جابه‌جایی روز
export function TsMissionClock({ day, today, now, dayStartMin, dayEndMin, done, total, onShift, onToday, onPlanTomorrow, onAdd, onHelp }: {
  day: string; today: string; now: number; dayStartMin: number; dayEndMin: number; done: number; total: number;
  onShift: (n: number) => void; onToday: () => void; onPlanTomorrow: () => void; onAdd: () => void; onHelp: () => void;
}) {
  const en = isEn();
  const d = new Date(now);
  const isToday = day === today;
  const nowMin = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  const prog = isToday ? dayProgress(nowMin, dayStartMin, dayEndMin) : day < today ? 1 : 0;
  const wd = weekdayName(parseDay(day).getDay());
  const size = 148, stroke = 7;
  const rel = day === today ? tr("امروز", "Today") : day === addRel(today, 1) ? tr("فردا", "Tomorrow") : day === addRel(today, -1) ? tr("دیروز", "Yesterday") : "";
  return (
    <header className="ts-card ts-clock ts-rise" style={{ ["--i" as string]: 0 }}>
      <div className="ts-clock-arc" aria-hidden="true">
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
          <GradientArc c={size / 2} r={(size - stroke) / 2} stroke={stroke} value={prog} from={RING_BLUE[0]} to={RING_BLUE[1]} />
        </svg>
        <span className="ts-clock-pct ts-num">{Math.round(prog * 100)}%</span>
      </div>
      <div className="ts-clock-main">
        <div className="ts-clock-rel">{rel || wd}</div>
        {isToday ? (
          <div className="ts-clock-time ts-num" dir="ltr" aria-label={tr("ساعت", "Clock")}>
            {pad2(d.getHours())}:{pad2(d.getMinutes())}<span className="ts-clock-sec">:{pad2(d.getSeconds())}</span>
          </div>
        ) : (
          <div className="ts-clock-time ts-clock-date">{wd}</div>
        )}
        <div className="ts-clock-sub">
          <span className="ts-num">{jalaliLabel(day, en)}</span>
          {total > 0 && <span className="ts-chip is-plain ts-num">{done}/{total}</span>}
        </div>
      </div>
      <div className="ts-clock-actions">
        <div className="ts-daynav" role="group" aria-label={tr("جابه‌جایی روز", "Change day")}>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => onShift(-1)} aria-label={tr("روز قبل", "Previous day")} title={tr("روز قبل", "Previous day")}>
            {en ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>
          <button type="button" className="btn btn-tonal btn-sm" onClick={onToday} disabled={isToday}>{tr("امروز", "Today")}</button>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => onShift(1)} aria-label={tr("روز بعد", "Next day")} title={tr("روز بعد", "Next day")}>
            {en ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>
        <div className="ts-clock-btns">
          <button type="button" className="btn btn-outline btn-sm" onClick={onPlanTomorrow}><Moon size={15} />{tr("برنامه‌ی فردا", "Plan tomorrow")}</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}><Plus size={16} />{tr("کار جدید", "New task")}</button>
          <button type="button" className="btn btn-ghost btn-icon btn-sm ts-hide-sm" onClick={onHelp} aria-label={tr("میانبرها", "Shortcuts")}><Keyboard size={17} /></button>
        </div>
      </div>
    </header>
  );
}

function addRel(day: string, n: number): string {
  const [y, m, dd] = day.split("-").map(Number);
  const dt = new Date(y, m - 1, dd + n, 12);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}
