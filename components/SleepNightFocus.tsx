"use client";

import "./sleep-focus.css";
import { Minimize2, Sun } from "lucide-react";
import { FocusStage } from "@/components/FocusStage";
import { clockOf } from "@/lib/sleep";
import { moonLitPath, moonPhase } from "@/lib/moonPhase";
import { tr } from "@/lib/i18n";
import { useTickDate } from "@/lib/useTick";
import type { SleepTracking } from "@/lib/sleepTracker";

export type SleepNightFocusProps = {
  open: boolean;
  /** آخرین ردیابی (تا پایان جمع‌شدن همون نمایش داده می‌شه) */
  tracking: SleepTracking | null;
  target: { wake: string; sleep: string };
  getSource: () => Element | null | undefined;
  /** ماه کوچیک سرتیتر کارت ساعت؛ ماه بزرگ از اون می‌پره */
  getMoonSource: () => Element | null | undefined;
  onClose: () => void;
  onClosed: () => void;
  onWakeUp: () => void;
  onCancel: () => void;
};

function hms(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
}

// فقط همین جزء هر ثانیه رندر می‌شه
function Elapsed({ startedAt }: { startedAt: string }) {
  const now = useTickDate(1000);
  return <span className="sf-clock mono" dir="ltr">{now ? hms((now.getTime() - new Date(startedAt).getTime()) / 1000) : "00:00:00"}</span>;
}

// نمای شب: وقتی «دارم می‌خوابم» زده می‌شه، کارت ساعت به یک صفحه‌ی آروم شب باز می‌شه (ماه، ساعت خواب زنده، بیدار شدم).
// پوسته‌ی بصری رصدخانه‌ی خواب؛ فقط نما، ذخیره‌ی شب همون جریان قبلی (SleepLogSheet) ـه
export function SleepNightFocus({ open, tracking, target, getSource, getMoonSource, onClose, onClosed, onWakeUp, onCancel }: SleepNightFocusProps) {
  if (!tracking) return null;
  const mp = moonPhase(new Date());
  return (
    <FocusStage open={open} label={tr("نمای شب", "Night view")} getSource={getSource} onClose={onClose} onClosed={onClosed} flies={{ moon: getMoonSource }} className="sf-stage sleep-scope">
      <div className="sf-col">
        <div className="sf-bar" data-fx>
          <span className="sf-tag"><i aria-hidden />{tr("شب بخیر", "Good night")}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <Minimize2 size={15} aria-hidden />{tr("کوچیک کن", "Minimize")}
          </button>
        </div>

        <div className="sf-moonwrap" data-fly="moon">
          <svg className="sf-moon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" className="sf-moon-dark" />
            <path d={moonLitPath(mp, 12, 12, 9)} className="sf-moon-lit" />
          </svg>
        </div>

        <div className="sf-time" data-fx>
          <Elapsed startedAt={tracking.startedAt} />
          <span className="sf-since">{tr(`از ${clockOf(tracking.startedAt)}`, `Since ${clockOf(tracking.startedAt)}`)}</span>
        </div>

        <p className="sf-goal" data-fx>{tr(`هدف تو ${target.sleep} تا ${target.wake}`, `Your goal is ${target.sleep} to ${target.wake}`)}</p>

        <div className="sf-act" data-fx>
          <button type="button" className="btn btn-primary btn-lg" onClick={onWakeUp}><Sun size={18} aria-hidden />{tr("بیدار شدم", "I'm awake")}</button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>{tr("لغو", "Cancel")}</button>
        </div>
      </div>
    </FocusStage>
  );
}
