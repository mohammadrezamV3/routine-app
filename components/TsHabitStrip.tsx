"use client";

import { Plus } from "lucide-react";
import { TickButton } from "@/components/TickButton";
import { tr } from "@/lib/i18n";
import { habitsOfDay } from "@/lib/timesheet/todayList";
import type { TsHabit, TsHabitStats } from "@/lib/timesheet/types";

// ردیف افقی چیپ‌های عادت امروز: تیک + نام + روز پشت هم. «مدیریت» پنجره‌ی مدیریت عادت‌ها رو باز می‌کنه.
export function TsHabitStrip({ day, habits, done, stats, onToggle, onManage }: {
  day: string; habits: TsHabit[]; done: string[]; stats: TsHabitStats[]; onToggle: (h: TsHabit, v: boolean) => void; onManage: () => void;
}) {
  const list = habitsOfDay(habits, day);
  return (
    <section className="ts-habits" aria-label={tr("عادت‌ها", "Habits")}>
      <div className="ts-sec-head">
        <h2>{tr("عادت‌ها", "Habits")}</h2>
        <button type="button" className="ts-link" onClick={onManage}>{tr("مدیریت", "Manage")}</button>
      </div>
      {list.length === 0 ? (
        <button type="button" className="ts-hchip is-add" onClick={onManage}><Plus size={16} />{tr("اولین عادتت رو بساز", "Create your first habit")}</button>
      ) : (
        <div className="ts-hrow">
          {list.map((h) => {
            const on = done.includes(h.id);
            const s = stats.find((x) => x.habitId === h.id);
            return (
              <button key={h.id} type="button" className={`ts-hchip${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => onToggle(h, !on)}>
                <TickButton as="span" checked={on} size={22} label={h.name} />
                <span className="ts-hchip-name">{h.name}</span>
                {s && s.streak > 0 && <span className="ts-hchip-streak ts-num">{s.streak}</span>}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
