"use client";

// «برنامه‌های امروز» — خط زمانی زنده. هر برنامه یک گره روی ریل عمودیه
// (خود گره دکمه‌ی تیکه) و یک کارت بوردری کنارش، با وضعیت لحظه‌ای:
//   انجام‌شده · در جریان (با نوار گذشت زمان) · بعدی (با شمارش معکوس) ·
//   عقب‌افتاده · پیش‌رو · بدون ساعت.
// ریل تا «الان» رنگی پر می‌شه و نشانگر «الان» بین گذشته و آینده می‌شینه.
// تیک همون setDaily  lib/storage.ts ـه، پس همون لحظه در /weekly، هدر و استریک
// دیده می‌شه. فقط امروز قابل تیکه (هم‌قانون /weekly). بک‌گراند تازه‌ای اضافه
// نشده: کارت‌ها فقط بوردر دارن و تاکید «بعدی/در جریان» نور روی بوردره.

import { SmartLink as Link } from "@/components/SmartLink";
import { TickButton } from "./TickButton";
import { Fragment, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";
import { AnimatePresence, m as motion } from "framer-motion";
import { faNum, weekdayShort, CAL_WEEK_ORDER } from "@/lib/jalali";
import { timeEndMinutes, toEnDigits } from "@/lib/schedule";
import type { TodayTask } from "@/lib/useDashboardRoutine";
import type { HeatCell } from "@/lib/dashboardCompute";
import { BentoCard, CardHead, CountUp, D_EASE, EmptyState, Skel } from "./DashboardKit";
import { DashIcon } from "./DashboardIcons";
import { tr, isEn, dirSign } from "@/lib/i18n";
import { useTodayDoses } from "@/lib/useTodayDoses";
import { mergeTodayItems, doseState } from "@/lib/todayMerge";
import { MAX_MEDICATIONS } from "@/lib/medications";

const MedicationForm = dynamic(() => import("./MedicationForm").then((m) => m.MedicationForm), { ssr: false });

const MAX_ROWS = 7;
const WEEK_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
/** برنامه‌ی بدون ساعت پایان، تا این مدت بعد از شروع «در جریان» حساب می‌شه */
const DEFAULT_SPAN = 45;

type State = "done" | "active" | "next" | "missed" | "upcoming" | "untimed";
const DOSE_STATE: Record<string, State> = { done: "done", missed: "missed", upcoming: "upcoming" };

const stateLabel = (): Record<State, string> => ({
  done: tr("انجام شد", "Done"),
  active: tr("در جریان", "In progress"),
  next: tr("بعدی", "Next"),
  missed: tr("عقب افتاده", "Overdue"),
  upcoming: tr("پیش‌رو", "Upcoming"),
  untimed: tr("بدون ساعت", "No time"),
});

function fmtIn(min: number) {
  if (min < 1) return tr("همین الان", "Right now");
  if (min < 60) return tr(`${faNum(min)} دقیقه دیگه`, `in ${min} min`);
  const h = Math.floor(min / 60), m = min % 60;
  return m ? tr(`${faNum(h)} ساعت و ${faNum(m)} دقیقه دیگه`, `in ${h}h ${m}m`) : tr(`${faNum(h)} ساعت دیگه`, `in ${h}h`);
}
function hhmm(min: number) {
  const h = Math.floor(min / 60) % 24, m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function DashboardToday({ ready, tasks, stats, week, onToggle, showMeds = false }: { showMeds?: boolean; ready: boolean; tasks: TodayTask[]; stats: { completed: number; total: number; pct: number }; week: HeatCell[] | null; onToggle: (id: string, itemId?: string) => void }) {
  const [nowMin, setNowMin] = useState<number | null>(null);
  useEffect(() => {
    const f = () => { const d = new Date(); setNowMin(d.getHours() * 60 + d.getMinutes()); };
    f();
    const t = setInterval(f, 20_000);
    return () => clearInterval(t);
  }, []);
  // آخرین تیکی که «انجام» شد — برای انفجار ذرات روی همون گره
  const [burst, setBurst] = useState<{ id: string; k: number } | null>(null);
  // برنامه‌های لیستی بازشده (lib/routineChecklist.ts)
  const [open, setOpen] = useState<Set<string>>(new Set());
  const flip = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const meds = useTodayDoses(showMeds);
  const [formOpen, setFormOpen] = useState(false);

  const progRows = useMemo(() => {
    const nm = nowMin ?? -1;
    let nextAssigned = false;
    return tasks.map((t) => {
      const end = t.startMin === null ? null : (timeEndMinutes(t.time) ?? t.startMin + DEFAULT_SPAN);
      let state: State;
      if (t.done) state = "done";
      else if (t.startMin === null) state = "untimed";
      else if (nm >= t.startMin && end !== null && nm < end) state = "active";
      else if (nm >= t.startMin) state = "missed";
      else if (!nextAssigned) { state = "next"; nextAssigned = true; }
      else state = "upcoming";
      const progress = state === "active" && t.startMin !== null && end ? (nm - t.startMin) / Math.max(1, end - t.startMin) : 0;
      // ساعت‌ها با ارقام فارسی ذخیره شدن («۰۹:۳۰ – ۱۰:۳۰»)؛ برچسب از خود دقیقه‌ها ساخته می‌شه
      return { ...t, end, state, progress, startLabel: t.startMin !== null ? hhmm(t.startMin) : toEnDigits(t.time), endLabel: end !== null && timeEndMinutes(t.time) !== null ? hhmm(end) : null };
    });
  }, [tasks, nowMin]);

  // نوبت‌های دارو بین برنامه‌ها به ترتیب ساعت می‌شینن؛ تیک‌شون جدا از روتینه (medicationDoses)
  const rows = useMemo(() => mergeTodayItems(progRows, meds.slots).map((it) => {
    if (it.kind === "program") return { ...it.program, kind: "program" as const, dose: null };
    const d = it.dose;
    const done = meds.taken.includes(d.key);
    const state = DOSE_STATE[doseState(d.minutes, done, nowMin)];
    return {
      kind: "dose" as const, dose: d, id: `dose:${d.key}`, name: d.name, time: d.time, startMin: d.minutes, done, state, end: null, progress: 0,
      importance: undefined, tag: undefined, href: undefined, items: undefined, startLabel: d.time, endLabel: null,
    };
  }), [progRows, meds.slots, meds.taken, nowMin]);

  // پنجره‌ای حول «الان» وقتی برنامه‌ها زیادن (نه فقط صبح زود)
  const visible = useMemo(() => {
    if (rows.length <= MAX_ROWS) return rows;
    const focus = rows.findIndex((r) => r.state === "active" || r.state === "next");
    const anchor = focus === -1 ? rows.length - MAX_ROWS : Math.max(0, Math.min(focus - 2, rows.length - MAX_ROWS));
    return rows.slice(anchor, anchor + MAX_ROWS);
  }, [rows]);

  // «الان» قبل از اولین برنامه‌ای که شروعش نرسیده
  const nowIndex = nowMin === null ? -1 : visible.findIndex((r) => r.startMin !== null && r.startMin > nowMin);
  const next = progRows.find((r) => r.state === "next");
  const active = progRows.find((r) => r.state === "active");
  const missed = progRows.filter((r) => r.state === "missed").length;
  const allDone = stats.total > 0 && stats.completed === stats.total;

  function toggle(id: string, wasDone: boolean) {
    if (!wasDone) setBurst({ id, k: Date.now() });
    if (id.startsWith("dose:")) meds.toggle(id.slice(5));
    else onToggle(id);
  }

  return (
    <BentoCard area="today" className="db-today" label={tr("برنامه‌های امروز", "Today's programs")}>
      <CardHead icon="routine" title={tr("برنامه‌های امروز", "Today's programs")} href="/weekly" hrefLabel={tr("روتین", "Routine")} extra={showMeds && meds.ready && meds.count < MAX_MEDICATIONS ? (
        <button type="button" className="btn btn-ghost btn-icon btn-sm db-tl-add" onClick={() => setFormOpen(true)} aria-label={tr("افزودن دارو", "Add medication")} title={tr("افزودن دارو", "Add medication")}>
          <Plus aria-hidden width={16} height={16} />
        </button>
      ) : undefined} />

      {ready && stats.total > 0 && (
        <div className="db-tl-summary">
          <div className="db-tl-score">
            <b><CountUp value={stats.completed} duration={0.6} /></b>
            <span>{tr(`از ${faNum(stats.total)}`, `of ${stats.total}`)}</span>
          </div>
          <div className="db-tl-sum-main">
            <div className="db-tl-segs" style={{ ["--n" as any]: Math.min(stats.total, 12) }} aria-hidden="true">
              {stats.total <= 12 ? (
                Array.from({ length: stats.total }, (_, i) => (
                  <motion.i key={i} className={i < stats.completed ? "is-on" : ""} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.15 + i * 0.05, duration: 0.4, ease: D_EASE }} />
                ))
              ) : (
                <i className="is-track"><motion.b initial={{ scaleX: 0 }} animate={{ scaleX: stats.completed / stats.total }} transition={{ duration: 0.8, ease: D_EASE }} /></i>
              )}
            </div>
            <span className="db-tl-sum-text">
              {allDone ? tr("روز کامل! همه انجام شد", "Perfect day! Everything is done") : active ? <>{tr("الان:", "Now:")} <b>{active.name}</b></> : next && nowMin !== null && next.startMin !== null ? <>{tr("بعدی", "Next")} <b>{next.name}</b> · {fmtIn(next.startMin - nowMin)}</> : missed ? tr(`${faNum(missed)} برنامه عقب افتاده`, `${missed} ${missed === 1 ? "program" : "programs"} overdue`) : tr("برای امروز برنامه‌ی زمان‌داری نمونده", "No timed programs left for today")}
            </span>
          </div>
        </div>
      )}

      <AnimatePresence>
        {allDone && (
          <motion.div className="db-today-win" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: D_EASE }}>
            <span className="db-today-win-icon"><DashIcon name="trophy" className="dbi-live" /></span>
            <span>{tr("روز کامل! همه‌ی برنامه‌های امروز انجام شد.", "Perfect day! All of today's programs are done.")}</span>
            <span className="db-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ ["--i" as any]: i }} />)}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {!ready ? (
        <div className="db-tl">{Array.from({ length: 4 }, (_, i) => <div key={i} className="db-tl-skel"><Skel w={40} h={12} /><Skel w={26} h={26} r={20} /><Skel w="60%" h={40} r={14} /></div>)}</div>
      ) : rows.length === 0 ? (
        <EmptyState icon="routine" text={tr("امروز برنامه‌ای نداری. یه برنامه اضافه کن تا روزت شکل بگیره.", "You have no programs today. Add one to shape your day.")} href="/weekly?add=1" cta={tr("افزودن برنامه", "Add program")} action="program" />
      ) : (
        <ol className="db-tl">
          {visible.map((r, i) => {
            const passed = nowIndex === -1 ? true : i < nowIndex;
            return (
              <Fragment key={r.id}>
              {i === nowIndex && nowMin !== null && <li className="db-tl-item is-now"><NowMarker min={nowMin} /></li>}
              <motion.li
                className={`db-tl-item is-${r.state}${r.kind === "dose" ? " is-dose" : ""}${passed ? " is-passed" : ""}${i === visible.length - 1 ? " is-last" : ""}`}
                initial={{ opacity: 0, x: -dirSign() * 14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.12 + i * 0.05, duration: 0.45, ease: D_EASE }}
              >
                <div className="db-tl-row">
                  <div className="db-tl-time" dir="ltr">
                    <b>{r.startLabel}</b>
                    {r.endLabel && <span>{r.endLabel}</span>}
                  </div>

                  <div className="db-tl-rail">
                    <motion.button
                      type="button"
                      className="db-tl-node"
                      onClick={() => toggle(r.id, r.done)}
                      whileTap={{ scale: 0.8 }}
                      aria-pressed={r.done}
                      aria-label={`${r.done ? tr("برداشتن تیک", "Untick") : r.kind === "dose" ? tr("خوردم", "Mark taken") : tr("تیک‌زدن", "Tick")} ${r.name}`}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <motion.path d="m7 12.5 3.3 3.2L17 9" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ pathLength: r.done ? 1 : 0, opacity: r.done ? 1 : 0 }} transition={{ duration: 0.35, ease: D_EASE }} />
                      </svg>
                      <AnimatePresence>
                        {burst?.id === r.id && r.done && (
                          <motion.span key={burst.k} className="db-tl-ripple" initial={{ scale: 0.6, opacity: 0.7 }} animate={{ scale: 2.4, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: "easeOut" }} onAnimationComplete={() => setBurst(null)} />
                        )}
                      </AnimatePresence>
                      {burst?.id === r.id && r.done && (
                        <span className="db-tl-spark" aria-hidden="true">{Array.from({ length: 8 }, (_, k) => <i key={k} style={{ ["--i" as any]: k }} />)}</span>
                      )}
                    </motion.button>
                  </div>

                  <div className="db-tl-card">
                    {r.state === "active" && <span className="db-glow" aria-hidden="true"><i /></span>}
                    <div className="db-tl-card-top">
                      {r.kind === "dose" && <span className="db-tl-pill"><DashIcon name="pill" /></span>}
                      {r.href ? <Link href={r.href} prefetch className="db-tl-name">{r.name}</Link> : r.items?.length ? (
                        <button type="button" className="db-tl-name db-tl-name-btn" onClick={() => flip(r.id)} aria-expanded={open.has(r.id)}>{r.name}</button>
                      ) : <span className="db-tl-name">{r.name}</span>}
                      {!!r.items?.length && (
                        <button type="button" className="checklist-chip" onClick={() => flip(r.id)} aria-expanded={open.has(r.id)} aria-label={open.has(r.id) ? tr("بستن لیست", "Close list") : tr("بازکردن لیست", "Open list")}>
                          <span dir="ltr">{r.items.filter((i) => i.done).length}/{r.items.length}</span>
                          <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" style={{ transform: open.has(r.id) ? "rotate(180deg)" : undefined, transition: "transform .2s ease" }}><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        </button>
                      )}
                      {/* تگ برنامه جای پرچم اهمیت رو گرفته (اهمیت فقط برای یادآوری ذخیره می‌مونه) */}
                      {r.tag?.trim() && <span className="db-tag db-tl-tag" title={r.tag.trim()}>{r.tag.trim()}</span>}
                    </div>
                    <div className="db-tl-meta">
                      <span className="db-tl-state"><i />{stateLabel()[r.state]}</span>
                      {r.kind === "dose" && r.dose?.note ? <span className="db-tl-note">{r.dose.note}</span> : null}
                      {r.state === "next" && nowMin !== null && r.startMin !== null && <span className="db-tl-in">{fmtIn(r.startMin - nowMin)}</span>}
                    </div>
                    <AnimatePresence initial={false}>
                      {!!r.items?.length && open.has(r.id) && (
                        <motion.ul className="db-tl-items" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: D_EASE }}>
                          {r.items.map((it) => (
                            <li key={it.id} className={it.done ? "is-done" : ""}>
                              <TickButton checked={it.done} size={20} onToggle={() => onToggle(r.id, it.id)} label={`${it.done ? tr("برداشتن تیک", "Untick") : tr("تیک‌زدن", "Tick")} ${it.name}`} />
                              <span>{it.name}</span>
                            </li>
                          ))}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                    {r.state === "active" && (
                      <span className="db-tl-prog" aria-label={tr("زمان سپری‌شده", "Time elapsed")}>
                        <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, Math.max(0.03, r.progress)) }} transition={{ duration: 0.9, ease: D_EASE }} />
                      </span>
                    )}
                  </div>
                </div>
              </motion.li>
              </Fragment>
            );
          })}
          {nowIndex === -1 && nowMin !== null && visible.length > 0 && (
            <li className="db-tl-item is-tail"><NowMarker min={nowMin} /></li>
          )}
        </ol>
      )}
      {ready && rows.length > visible.length && (
        <Link href="/weekly" prefetch className="db-today-more">{tr(`+${faNum(rows.length - visible.length)} مورد دیگه`, `+${rows.length - visible.length} more`)}</Link>
      )}
      {formOpen && createPortal(
        <MedicationForm initial={null} onClose={() => setFormOpen(false)} onSave={meds.saveMedication} />,
        document.body,
      )}
      {ready && week && week.length === 7 && <WeekBars week={week} />}
    </BentoCard>
  );
}

function NowMarker({ min }: { min: number }) {
  return (
    <div className="db-tl-now" aria-label={tr(`الان ${hhmm(min)}`, `Now ${hhmm(min)}`)}>
      <span className="db-tl-now-time" dir="ltr">{hhmm(min)}</span>
      <span className="db-tl-now-dot" />
      <span className="db-tl-now-line" />
      <span className="db-tl-now-label">{tr("الان", "Now")}</span>
    </div>
  );
}

/** «این هفته» — درصد انجام هر روز هفته‌ی جاری (شنبه..جمعه)، پایین کارت */
function WeekBars({ week }: { week: HeatCell[] }) {
  const past = week.filter((c) => !c.future && c.pct !== null);
  const avg = past.length ? Math.round(past.reduce((a, c) => a + (c.pct ?? 0), 0) / past.length) : null;
  return (
    <div className="db-weekbars">
      <span className="db-sub-head">{tr("این هفته", "This week")}{avg !== null && <span className="db-pill">{tr(`میانگین ${faNum(avg)}%`, `Avg ${avg}%`)}</span>}</span>
      <div className="db-weekbars-row">
        {week.map((c, i) => (
          <span key={c.iso} className={`db-wbar${c.today ? " is-today" : ""}${c.future ? " is-future" : ""}`} title={c.pct === null ? tr("بدون برنامه", "No programs") : `${faNum(c.pct)}%`}>
            <span className="db-wbar-track">
              <motion.i
                className={c.pct === 100 ? "is-full" : ""}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: c.pct ? Math.max(0.04, c.pct / 100) : 0 }}
                transition={{ duration: 0.8, ease: D_EASE, delay: 0.3 + i * 0.05 }}
              />
            </span>
            <em>{isEn() ? weekdayShort(CAL_WEEK_ORDER[i]) : WEEK_SHORT[i]}</em>
          </span>
        ))}
      </div>
    </div>
  );
}
