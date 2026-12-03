"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, m as motion } from "framer-motion";
import { Check, PartyPopper, Play, SkipForward } from "lucide-react";
import { parseExerciseItem } from "@/lib/exerciseSets";
import { fireTimerDone } from "@/lib/notifications";
import {
  clearExerciseTimer, loadExerciseTimer, saveExerciseTimer, PersistedExerciseTimer,
} from "@/lib/exerciseTimerStore";
import { ProgressRing } from "./ProgressRing";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { tr } from "@/lib/i18n";
import { exerciseDisplayName, useExerciseEn } from "@/lib/exerciseI18n";
import { useExpandFrom } from "@/lib/useExpandFrom";

const REST_SECONDS = 90;

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m > 0 && s > 0) return tr(`${m} دقیقه و ${s} ثانیه`, `${m} min ${s} sec`);
  if (m > 0) return tr(`${m} دقیقه`, `${m} min`);
  return tr(`${s} ثانیه`, `${s} sec`);
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function freshState(): PersistedExerciseTimer {
  return { completedSets: 0, phase: null, endAt: null, pausedRemainingMs: null, startedAt: Date.now() };
}

// «روش اول» — پاپ‌آپ ردیابی ست‌به‌ست یک حرکت. دو حالت داره: (۱) تکرارمحور
// (مثلا «۵×۵») → دایره‌ی چک‌باکس با تیک دستی، (۲) زمان‌محور (پلانک/کاردیو)
// → یک شمارش‌معکوس زنده با امکان ردکردن. وضعیت تایمر (فاز فعلی و ست
// فعلی) توی localStorage با یک epoch ذخیره می‌شه — نه رفرش صفحه نه
// بستن/بازکردن دوباره‌ی پاپ‌آپ پیشرفت رو از دست نمی‌ده.
export function ExerciseSetTrackerModal({
  planId,
  dateIso,
  item,
  onClose,
  onComplete,
}: {
  planId: string;
  dateIso: string;
  item: string;
  onClose: () => void;
  onComplete: () => void;
}) {
  useLockBodyScroll();
  const { panelRef, backdropRef, close } = useExpandFrom({ onClose, mode: "fit", escape: true });
  useExerciseEn();
  const spec = parseExerciseItem(item);
  const { baseName, sets: setCount, isTimed, seconds } = spec;
  const soloTimer = isTimed && setCount === 1 && seconds !== null;

  const [state, setState] = useState<PersistedExerciseTimer>(() => {
    const saved = loadExerciseTimer(planId, dateIso, item);
    if (saved && saved.completedSets < setCount) return saved;
    return freshState();
  });
  const [finishedTotalSec, setFinishedTotalSec] = useState<number | null>(null);
  const [, setTick] = useState(0);

  function persist(patch: Partial<PersistedExerciseTimer>) {
    setState((prev) => {
      const next = { ...prev, ...patch };
      saveExerciseTimer(planId, dateIso, item, next);
      return next;
    });
  }

  const paused = state.pausedRemainingMs !== null;
  const remainingMs = state.phase === null ? null : paused ? state.pausedRemainingMs : state.endAt !== null ? Math.max(0, state.endAt - Date.now()) : null;
  const remainingSec = remainingMs === null ? null : Math.ceil(remainingMs / 1000);

  useEffect(() => {
    if (state.phase === null || paused || state.endAt === null) return;
    const endAt = state.endAt;
    const id = setInterval(() => {
      if (endAt - Date.now() <= 0) {
        clearInterval(id);
        handlePhaseComplete();
      } else {
        setTick((t) => t + 1);
      }
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.endAt, paused]);

  function handlePhaseComplete() {
    if (state.phase === "resting") {
      persist({ phase: null, endAt: null, pausedRemainingMs: null });
      return;
    }
    const next = state.completedSets + 1;
    if (next >= setCount) {
      const total = Math.round((Date.now() - state.startedAt) / 1000);
      fireTimerDone(exerciseDisplayName(baseName), tr("حرکت تموم شد — عالی بود!", "Exercise done. Great job!"));
      clearExerciseTimer(planId, dateIso, item);
      onComplete();
      setFinishedTotalSec(total);
      persist({ completedSets: next, phase: null, endAt: null, pausedRemainingMs: null });
    } else {
      fireTimerDone(exerciseDisplayName(baseName), tr(`ست ${next} تموم شد — وقت استراحته`, `Set ${next} done. Time to rest`));
      persist({ completedSets: next, phase: "resting", endAt: Date.now() + REST_SECONDS * 1000, pausedRemainingMs: null });
    }
  }

  function tickSet(idx: number) {
    if (idx !== state.completedSets || state.phase !== null || finishedTotalSec !== null) return;
    const next = state.completedSets + 1;
    if (next >= setCount) {
      const total = Math.round((Date.now() - state.startedAt) / 1000);
      clearExerciseTimer(planId, dateIso, item);
      onComplete();
      setFinishedTotalSec(total);
      persist({ completedSets: next });
    } else {
      persist({ completedSets: next, phase: "resting", endAt: Date.now() + REST_SECONDS * 1000, pausedRemainingMs: null });
    }
  }

  function startTiming(idx: number) {
    if (idx !== state.completedSets || state.phase !== null || finishedTotalSec !== null) return;
    persist({ phase: "timing", endAt: Date.now() + (seconds ?? 0) * 1000, pausedRemainingMs: null });
  }

  // «رد کردن» — دکمه‌ی توقف موقت طبق درخواست صریح کاربر حذف شد (توی عمل
  // به‌درد نمی‌خورد) و جاش همین دکمه نشست: شمارش فعلی رو تموم‌شده حساب می‌کنه.
  // برای استراحت یعنی «آماده‌م، برو ست بعدی»، برای یک حرکت زمان‌محور یعنی
  // «همینجا تمومش کن».
  function skipPhase() {
    if (state.phase === null) return;
    handlePhaseComplete();
  }

  const restPct = state.phase === "resting" && remainingSec !== null ? Math.round(((REST_SECONDS - remainingSec) / REST_SECONDS) * 100) : 0;
  const timePct = state.phase === "timing" && seconds && remainingSec !== null ? Math.round(((seconds - remainingSec) / seconds) * 100) : 0;

  // دقیقا هم‌شکل دکمه‌ی توقف قبلی (همون کلاس exercise-pause-btn)
  const skipRestBtn = (
    <motion.button
      type="button"
      whileTap={{ scale: 0.88 }}
      onClick={skipPhase}
      aria-label={tr("رد کردن استراحت", "Skip rest")}
      className="exercise-pause-btn"
    >
      <SkipForward size={13} />
      {tr("رد کردن استراحت", "Skip rest")}
    </motion.button>
  );
  const skipTimingBtn = (
    <motion.button
      type="button"
      whileTap={{ scale: 0.88 }}
      onClick={skipPhase}
      aria-label={tr("رد کردن این شمارش", "Skip this countdown")}
      className="exercise-pause-btn"
    >
      <SkipForward size={13} />
      {tr("رد کردن", "Skip")}
    </motion.button>
  );

  return (
    <>
      <div ref={backdropRef} className="modal-overlay open" onClick={() => close()} />
      <div ref={panelRef} className="modal-panel liquid-glass-panel dash-scope open exercise-set-tracker-panel">
        <div className="modal-head">
          <div className="modal-title">{exerciseDisplayName(baseName)}</div>
          <button className="nav-close" onClick={() => close()} aria-label={tr("بستن", "Close")}>×</button>
        </div>

        <div className="modal-body">
          {!soloTimer && (
            <div className="flex flex-wrap items-center justify-center gap-3 py-2">
              {Array.from({ length: setCount }, (_, i) => {
                const done = i < state.completedSets;
                const isCurrent = i === state.completedSets && finishedTotalSec === null;
                const locked = !done && !isCurrent;
                const isTimingThis = isCurrent && state.phase === "timing";
                return (
                  <motion.button
                    key={i}
                    type="button"
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.05, type: "spring", stiffness: 400, damping: 24 }}
                    disabled={!isCurrent || state.phase !== null}
                    onClick={() => (isTimed ? startTiming(i) : tickSet(i))}
                    whileTap={isCurrent && state.phase === null ? { scale: 0.85 } : undefined}
                    aria-label={tr(`ست ${i + 1}`, `Set ${i + 1}`)}
                    // دایره‌ی ست فعلی (همونی که کاربر باید بزنه) یه موج
                    // پیوسته می‌ده تا معلوم باشه «الان نوبت اینه» — نه یه
                    // هاله‌ی ثابت بی‌حرکت. موج فقط وقتی واقعا منتظر تپ‌ـه
                    // (نه وسط استراحت/شمارش) اجرا می‌شه.
                    className={`exercise-set-circle${isCurrent && state.phase === null ? " exercise-set-circle-live" : ""}`}
                    style={{
                      background: done ? "var(--accent)" : "transparent",
                      borderColor: done ? "var(--accent)" : isCurrent ? "var(--accent)" : "var(--muted)",
                      opacity: locked ? 0.35 : 1,
                      boxShadow: done ? "0 0 12px rgba(var(--accent-rgb),.6)" : "none",
                    }}
                  >
                    <AnimatePresence mode="wait">
                      {done ? (
                        <motion.span
                          key="done"
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0, opacity: 0 }}
                          transition={{ type: "spring", stiffness: 500, damping: 22 }}
                          className="flex items-center justify-center text-white"
                        >
                          <Check size={18} strokeWidth={3} />
                        </motion.span>
                      ) : isTimingThis ? (
                        <motion.span
                          key="timing"
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0, opacity: 0 }}
                          className="mono"
                          style={{ color: "var(--accent)", fontSize: 13 }}
                        >
                          {remainingSec}
                        </motion.span>
                      ) : (
                        <span className="mono" style={{ color: isCurrent ? "var(--accent)" : "var(--muted)" }}>{i + 1}</span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })}
            </div>
          )}

          <div className="mt-4 text-center">
            <AnimatePresence mode="wait">
              {finishedTotalSec !== null ? (
                <motion.div
                  key="finished"
                  initial={{ opacity: 0, y: 10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                  className="flex flex-col items-center gap-3"
                >
                  <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 400, damping: 14, delay: 0.1 }}>
                    <PartyPopper className="text-dash-green" size={26} />
                  </motion.div>
                  <div className="text-[13px] font-semibold text-dash-text sm:text-[14px]">
                    {tr("این حرکت رو توی ", "You finished this exercise in ")}<span className="mono text-dash-green" dir="ltr">{formatDuration(finishedTotalSec)}</span>{tr(" تموم کردی!", "!")}
                  </div>
                  <button
                    type="button"
                    onClick={() => close()}
                    className="mt-1 rounded-2xl px-8 py-2.5 text-[13px] font-bold"
                    style={{ borderColor: "var(--accent)", color: "var(--accent)" }}
                  >
                    {tr("باشه", "OK")}
                  </button>
                </motion.div>
              ) : state.phase === "resting" ? (
                <motion.div key="resting" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-2.5">
                  <div className="text-[11.5px] text-dash-muted">{tr("استراحت تا ست بعدی", "Rest until the next set")}</div>
                  <ProgressRing pct={restPct / 100} size={92} strokeWidth={7} color="var(--accent)">
                    <span className="mono text-[24px] font-bold text-dash-green" dir="ltr">{remainingSec}</span>
                  </ProgressRing>
                  {skipRestBtn}
                </motion.div>
              ) : !soloTimer && state.phase === "timing" ? (
                <motion.div key="set-timing" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-2">
                  <div className="text-[11.5px] text-dash-muted">{tr("نگه دار تا شمارش‌معکوس تموم بشه", "Hold until the countdown ends")}</div>
                  <div className="mono text-[26px] font-bold text-dash-green" dir="ltr">{remainingSec}</div>
                  <div className="exercise-rest-bar">
                    <div className="exercise-rest-bar-fill" style={{ width: `${timePct}%` }} />
                  </div>
                  {skipTimingBtn}
                </motion.div>
              ) : soloTimer ? (
                state.phase === "timing" ? (
                  <motion.div key="solo-timing" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-2">
                    <div className="text-[11.5px] text-dash-muted">{tr("در حال اجرا — تا آخر ادامه بده", "In progress. Keep going to the end")}</div>
                    <div className="mono text-[34px] font-bold text-dash-green" dir="ltr">{remainingSec !== null ? formatClock(remainingSec) : ""}</div>
                    <div className="exercise-rest-bar" style={{ width: 220 }}>
                      <div className="exercise-rest-bar-fill" style={{ width: `${timePct}%` }} />
                    </div>
                    {skipTimingBtn}
                  </motion.div>
                ) : (
                  <motion.div key="solo-idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-3">
                    <div className="text-[11.5px] text-dash-muted">
                      {tr(`وقتی آماده بودی، تایمر رو بزن و تا آخر ${formatDuration(seconds || 0)} ادامه بده`, `When you are ready, start the timer and keep going for ${formatDuration(seconds || 0)}`)}
                    </div>
                    <motion.button
                      type="button"
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{
                        scale: 1, opacity: 1,
                        boxShadow: ["0 0 0 0 rgba(var(--accent-rgb),.35)", "0 0 0 8px rgba(var(--accent-rgb),0)"],
                      }}
                      transition={{ scale: { type: "spring", stiffness: 380, damping: 18 }, boxShadow: { duration: 2, repeat: Infinity, ease: "easeOut" } }}
                      whileHover={{ scale: 1.06 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => startTiming(0)}
                      className="exercise-solo-play"
                      aria-label={tr("شروع تایمر", "Start timer")}
                    >
                      <Play size={15} fill="currentColor" />
                    </motion.button>
                  </motion.div>
                )
              ) : (
                <motion.div key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[11.5px] text-dash-muted">
                  {isTimed
                    ? state.completedSets === 0
                      ? tr("برای شروع ست اول، دایره رو بزن تا شمارش‌معکوس شروع بشه", "Tap the circle to start the first set's countdown")
                      : tr("استراحت تموم شد — ست بعدی رو شروع کن، یا اگه لازم بود همین ست رو دوباره انجام بده", "Rest is over. Start the next set, or repeat this one if you need to")
                    : state.completedSets === 0
                    ? tr("وقتی این ست رو زدی، روی دایره‌ی اول بزن", "When you finish this set, tap the first circle")
                    : tr("استراحت تموم شد — ست بعدی رو شروع کن، یا اگه لازم بود همین ست رو دوباره انجام بده", "Rest is over. Start the next set, or repeat this one if you need to")}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </>
  );
}
