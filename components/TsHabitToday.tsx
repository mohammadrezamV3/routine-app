"use client";

import "./ts-habits.css";
import { Flame } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { TickButton } from "@/components/TickButton";
import { tr } from "@/lib/i18n";
import { habitIcon } from "@/lib/timesheet/habitIcons";
import { isScheduled } from "@/lib/timesheet/habitCalc";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsHabit, TsHabitStats } from "@/lib/timesheet/types";

// عادت‌های روز در ستون کناری صفحه‌ی امروز: چیپ‌های درخشان با تیک
export function TsHabitToday({ day, habits, done, stats, onToggle }: { day: string; habits: TsHabit[]; done: string[]; stats: TsHabitStats[]; onToggle: (h: TsHabit, v: boolean) => void }) {
  const list = habits.filter((h) => !h.archived && isScheduled(h.days, day));
  return (
    <section className="ts-card ts-rise" style={{ ["--i" as string]: 4 }}>
      <h2 className="ts-section-title"><Flame />{tr("عادت‌های امروز", "Habits")}<span className="ts-count ts-num">{list.filter((h) => done.includes(h.id)).length}/{list.length}</span></h2>
      {list.length === 0 ? (
        <div className="ts-empty">{tr("برای این روز عادتی نیست.", "No habits for this day.")}</div>
      ) : (
        <div className="ts-hchips">
          {list.map((h) => {
            const on = done.includes(h.id);
            const Icon = habitIcon(h.icon);
            const s = stats.find((x) => x.habitId === h.id);
            return (
              <div key={h.id} className={`ts-hchip${on ? " is-on" : ""}`} style={{ ["--c" as string]: tsColorVar(h.color) }}>
                <TickButton checked={on} onToggle={() => onToggle(h, !on)} size={26} label={h.name} />
                <Icon size={15} />
                <span className="ts-hchip-name">{h.name}</span>
                {s && s.streak > 0 && <span className="ts-hstreak ts-num"><Flame size={12} />{s.streak}</span>}
              </div>
            );
          })}
        </div>
      )}
      <SmartLink href="/timesheet/habits" className="btn btn-ghost btn-sm" style={{ marginTop: 8 }}>{tr("همه‌ی عادت‌ها", "All habits")}</SmartLink>
    </section>
  );
}
