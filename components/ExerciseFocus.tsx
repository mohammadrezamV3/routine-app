"use client";

import "./exercise-focus.css";
import { Check, Minimize2, Play } from "lucide-react";
import { FocusStage } from "@/components/FocusStage";
import { Spinner } from "@/components/Spinner";
import { TickButton } from "@/components/TickButton";
import { exerciseDisplayName } from "@/lib/exerciseI18n";
import { parseExerciseItem } from "@/lib/exerciseSets";
import { tr } from "@/lib/i18n";

export type ExerciseFocusProps = {
  open: boolean;
  /** عنوان تمرین امروز (مثلا سینه و پشت بازو) */
  title: string;
  /** زمان سپری‌شده، مثل 12:05 */
  elapsedText: string;
  items: string[];
  checked: Set<string>;
  /** زدن «شروع» هر حرکت (ردیاب ست) فقط وقتی جلسه فعاله */
  canStart: boolean;
  ending: boolean;
  onStartItem: (item: string) => void;
  onFinish: () => void;
  /** درخواست کوچیک‌کردن: والد open رو false می‌کنه */
  onClose: () => void;
  /** جمع‌شدن تموم شد */
  onClosed: () => void;
  getSource: () => Element | null | undefined;
  getClockSource: () => Element | null | undefined;
};

function specText(item: string): string {
  const s = parseExerciseItem(item);
  if (s.isTimed) return s.seconds ? (s.seconds % 60 === 0 ? tr(`${s.seconds / 60} دقیقه`, `${s.seconds / 60} min`) : tr(`${s.seconds} ثانیه`, `${s.seconds} sec`)) : "";
  const reps = s.reps ?? "";
  return s.sets > 1 && reps ? `${s.sets} × ${reps}` : String(reps || "");
}

// نمای تمرکز جلسه‌ی تمرین: ساعت درشت، حرکت بعدی و پیشرفت. فقط نما؛ منطق جلسه (ثبت، پایان، صف آفلاین) همون ExerciseTaskList ـه
export function ExerciseFocus({ open, title, elapsedText, items, checked, canStart, ending, onStartItem, onFinish, onClose, onClosed, getSource, getClockSource }: ExerciseFocusProps) {
  const total = items.length;
  const done = items.filter((i) => checked.has(i)).length;
  const next = items.find((i) => !checked.has(i)) ?? null;
  const nextSpec = next ? parseExerciseItem(next) : null;
  return (
    <FocusStage open={open} label={tr("تمرکز تمرین", "Workout focus")} getSource={getSource} onClose={onClose} onClosed={onClosed} flies={{ clock: getClockSource }} className="wf-stage">
      <div className="wf-col">
        <div className="wf-bar" data-fx>
          <span className="wf-tag"><i aria-hidden />{tr("تمرین در جریانه", "Workout in progress")}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <Minimize2 size={15} aria-hidden />{tr("کوچیک کن", "Minimize")}
          </button>
        </div>

        <h2 className="wf-title" data-fx>{title}</h2>

        <div className="wf-clockwrap" data-fly="clock" dir="ltr"><span className="wf-clock mono">{elapsedText}</span></div>

        <div className="wf-progress" data-fx>
          <div className="wf-meter" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <i style={{ transform: `scaleX(${total ? done / total : 0})` }} />
          </div>
          <span className="wf-count mono" dir="ltr">{done} / {total}</span>
        </div>

        {nextSpec && next ? (
          <div className="wf-next" data-fx>
            <span className="wf-next-k">{tr("حرکت بعدی", "Up next")}</span>
            <strong className="wf-next-name">{exerciseDisplayName(nextSpec.baseName)}</strong>
            {specText(next) && <span className="wf-next-spec mono">{specText(next)}</span>}
            {canStart && (
              <button type="button" className="btn btn-primary btn-lg wf-next-go" onClick={() => onStartItem(next)}>
                <Play size={16} fill="currentColor" aria-hidden />{tr("شروع حرکت", "Start exercise")}
              </button>
            )}
          </div>
        ) : (
          <div className="wf-next is-all" data-fx>
            <Check size={22} strokeWidth={3} aria-hidden />
            <strong className="wf-next-name">{tr("همه‌ی حرکت‌ها انجام شد", "All exercises done")}</strong>
          </div>
        )}

        <ul className="wf-list" data-fx aria-label={tr("حرکت‌های امروز", "Today's exercises")}>
          {items.map((it) => (
            <li key={it} className={checked.has(it) ? "is-done" : it === next ? "is-next" : ""}>
              <TickButton as="span" tone="exercise" size={20} checked={checked.has(it)} />
              <span className="wf-li-name">{exerciseDisplayName(parseExerciseItem(it).baseName)}</span>
              <span className="wf-li-spec mono">{specText(it)}</span>
            </li>
          ))}
        </ul>

        <div className="wf-act" data-fx>
          <button type="button" className={`btn btn-danger btn-lg${ending ? " is-loading" : ""}`} disabled={ending} onClick={onFinish}>
            {ending ? <Spinner size={18} label={null} /> : null}{tr("پایان تمرین", "Finish workout")}
          </button>
        </div>
      </div>
    </FocusStage>
  );
}
