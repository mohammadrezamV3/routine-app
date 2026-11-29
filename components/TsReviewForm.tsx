"use client";

import "./ts-review.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ArrowLeftToLine } from "lucide-react";
import { TsScale } from "./TsScale";
import { JalaliDatePicker } from "./JalaliDatePicker";
import { GradientRing, RING_GREEN } from "./GradientRing";
import { Spinner } from "./Spinner";
import { dayLabel } from "./TsActivityTab";
import { Check } from "lucide-react";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { errMsg, notifyTimerChanged } from "@/lib/timesheet/timerStore";
import { addDays, dayAdherence, dayFromJalali, entryMin, fmtHM, habitsScheduled, jalaliOf, todayIso } from "@/lib/timesheet/timeUtil";
import type { TsDayPayload, TsTask } from "@/lib/timesheet/types";

interface Form { mood: number | null; energy: number | null; focus: number | null; rating: number | null; positives: string; negatives: string; note: string; reasons: Record<string, string> }

const fromPayload = (p: TsDayPayload): Form => ({
  mood: p.review?.mood ?? null, energy: p.review?.energy ?? null, focus: p.review?.focus ?? null, rating: p.review?.rating ?? null,
  positives: p.review?.positives ?? "", negatives: p.review?.negatives ?? "", note: p.review?.note ?? "",
  reasons: Object.fromEntries(p.tasks.filter((t) => !t.isTemplate && t.status !== "DONE").map((t) => [t.id, t.missedReason ?? ""])),
});
const same = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);

export function TsReviewForm() {
  const [day, setDay] = useState("");
  useEffect(() => { setDay(todayIso()); }, []);
  const [data, setData] = useState<TsDayPayload | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [orig, setOrig] = useState<Form | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const [carrying, setCarrying] = useState<string | null>(null);
  const formRef = useRef<Form | null>(null);
  formRef.current = form;

  const load = useCallback((d: string, keepForm = false) => {
    const ac = new AbortController();
    setLoadErr(null);
    tsApi.day(d, ac.signal).then((p) => {
      setData(p);
      const f = fromPayload(p);
      setOrig(f);
      setForm((cur) => (keepForm && cur ? { ...cur, reasons: Object.fromEntries(Object.keys(f.reasons).map((k) => [k, cur.reasons[k] ?? f.reasons[k]])) } : f));
    }).catch((e) => { if ((e as Error).name !== "AbortError") setLoadErr(errMsg(e, tr("خوندن انجام نشد", "Could not load"))); });
    return () => ac.abort();
  }, []);
  useEffect(() => { if (!day) return; setData(null); setForm(null); setSaved(false); setErr(null); return load(day); }, [day, load]);

  const dirty = !!form && !!orig && !same(form, orig);
  // هشدار خروج با تغییر ذخیره‌نشده
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const unfinished = useMemo(() => (data?.tasks ?? []).filter((t) => !t.isTemplate && t.status !== "DONE"), [data]);
  const adh = useMemo(() => dayAdherence(data?.tasks ?? []), [data]);
  const focusMin = useMemo(() => (data?.entries ?? []).filter((e) => e.kind === "FOCUS").reduce((s, e) => s + entryMin(e), 0), [data]);
  const habitsSched = useMemo(() => habitsScheduled(data?.habits ?? [], day), [data, day]);
  const habitsDone = habitsSched.filter((h) => data?.habitDone.includes(h.id)).length;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setSaved(false); setForm((f) => (f ? { ...f, [k]: v } : f)); };
  const tryDay = (d: string) => {
    if (dirty && !window.confirm(tr("تغییرات ذخیره نشده از بین می‌ره. ادامه می‌دی؟", "Unsaved changes will be lost. Continue?"))) return;
    setDay(d);
  };

  const save = async () => {
    if (!form || !orig || !data) return;
    setSaving(true); setErr(null);
    try {
      await tsApi.saveReview(day, { mood: form.mood, energy: form.energy, focus: form.focus, rating: form.rating, positives: form.positives.trim() || null, negatives: form.negatives.trim() || null, note: form.note.trim() || null });
      const changed = unfinished.filter((t: TsTask) => (form.reasons[t.id] ?? "").trim() !== (orig.reasons[t.id] ?? "").trim() && (form.reasons[t.id] ?? "").trim());
      for (const t of changed) await tsApi.updateTask(t.id, { missedReason: form.reasons[t.id].trim(), status: "MISSED" });
      setSaved(true);
      load(day);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (e) { setErr(errMsg(e, tr("ذخیره نشد", "Could not save"))); }
    setSaving(false);
  };
  const carry = async (ids: string[], key: string) => {
    if (!ids.length) return;
    setCarrying(key); setErr(null);
    try { await tsApi.carryTasks(ids, addDays(day, 1)); notifyTimerChanged(); load(day, true); } catch (e) { setErr(errMsg(e, tr("انتقال انجام نشد", "Could not move"))); }
    setCarrying(null);
  };
  const cancel = () => { if (orig) setForm(orig); setErr(null); };

  return (
    <div className="tsr-root">
      <div className="tsr-bar">
        <button type="button" className="btn btn-ghost btn-icon" aria-label={tr("روز قبل", "Previous day")} onClick={() => tryDay(addDays(day, -1))}><ChevronRight size={18} className="dir-flip" /></button>
        <button type="button" className="jdate-btn tst-datebtn" onClick={() => setPick(true)}>{day ? dayLabel(day) : "..."}</button>
        <button type="button" className="btn btn-ghost btn-icon" aria-label={tr("روز بعد", "Next day")} disabled={!day || day >= todayIso()} onClick={() => tryDay(addDays(day, 1))}><ChevronLeft size={18} className="dir-flip" /></button>
        {day !== todayIso() && <button type="button" className="btn btn-tonal btn-sm" onClick={() => tryDay(todayIso())}>{tr("امروز", "Today")}</button>}
      </div>
      {loadErr && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{loadErr}</div>}
      {!form || !data ? (!loadErr && <div className="tst-loading"><Spinner size={22} /></div>) : (
        <div className="tsr-grid">
          <section className="tsr-card tsr-summary" aria-label={tr("خلاصه‌ی روز", "Day summary")}>
            <GradientRing value={(adh.pct ?? 0) / 100} size={120} stroke={9} grad={RING_GREEN}>
              <span className="tsr-ring-c"><b dir="ltr">{adh.pct == null ? "-" : `${adh.pct}%`}</b><span>{tr("پایبندی", "Adherence")}</span></span>
            </GradientRing>
            <div className="tsr-kpis">
              <div><b dir="ltr">{adh.done}/{adh.total}</b><span>{tr("کار انجام‌شده", "Tasks done")}</span></div>
              <div><b dir="ltr">{fmtHM(focusMin)}</b><span>{tr("تمرکز", "Focus")}</span></div>
              <div><b dir="ltr">{fmtHM(data.workDay?.netMin ?? 0)}</b><span>{tr("کار خالص", "Net work")}</span></div>
              <div><b dir="ltr">{habitsDone}/{habitsSched.length}</b><span>{tr("عادت‌ها", "Habits")}</span></div>
            </div>
          </section>

          <section className="tsr-card tsr-feel">
            <TsScale kind="mood" label={tr("حال و هوا", "Mood")} value={form.mood} onChange={(v) => set("mood", v)} />
            <TsScale kind="energy" label={tr("انرژی", "Energy")} value={form.energy} onChange={(v) => set("energy", v)} />
            <TsScale kind="focus" label={tr("تمرکز", "Focus")} value={form.focus} onChange={(v) => set("focus", v)} />
            <TsScale kind="rating" label={tr("امتیاز روز", "Day rating")} value={form.rating} onChange={(v) => set("rating", v)} />
          </section>

          <section className="tsr-card tsr-missed">
            <div className="tsr-sec-head">
              <h3>{tr("کارهای انجام‌نشده", "Unfinished tasks")}</h3>
              {unfinished.length > 0 && (
                <button type="button" className={`btn btn-outline btn-sm${carrying === "all" ? " is-loading" : ""}`} disabled={!!carrying} onClick={() => carry(unfinished.map((t) => t.id), "all")}>
                  {carrying === "all" ? <Spinner size={14} /> : <ArrowLeftToLine size={14} className="dir-flip" />}{tr("انتقال همه به فردا", "Move all to tomorrow")}
                </button>
              )}
            </div>
            {unfinished.length === 0 ? <div className="tsr-empty">{tr("همه‌ی کارهای این روز انجام شده", "Everything planned for this day is done")}</div> : (
              <ul className="tsr-tasks">
                {unfinished.map((t) => (
                  <li key={t.id}>
                    <div className="tsr-task-top"><b>{t.title}</b>
                      <button type="button" className={`btn btn-tonal btn-sm${carrying === t.id ? " is-loading" : ""}`} disabled={!!carrying} onClick={() => carry([t.id], t.id)}>{carrying === t.id && <Spinner size={14} />}{tr("انتقال به فردا", "Move to tomorrow")}</button>
                    </div>
                    <input className="wsearch-newform-name" maxLength={200} value={form.reasons[t.id] ?? ""} placeholder={tr("چرا انجام نشد؟", "Why was it missed?")} aria-label={tr("دلیل انجام‌نشدن", "Reason")}
                      onChange={(e) => { setSaved(false); setForm({ ...form, reasons: { ...form.reasons, [t.id]: e.target.value } }); }} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="tsr-card tsr-text">
            <label className="tsr-field"><span>{tr("نکته‌های مثبت", "Positives")}</span>
              <textarea className="wsearch-newform-name" rows={3} maxLength={600} value={form.positives} onChange={(e) => set("positives", e.target.value)} placeholder={tr("چی خوب پیش رفت؟", "What went well?")} /></label>
            <label className="tsr-field"><span>{tr("نکته‌های منفی", "Negatives")}</span>
              <textarea className="wsearch-newform-name" rows={3} maxLength={600} value={form.negatives} onChange={(e) => set("negatives", e.target.value)} placeholder={tr("چی بهتر می‌شد؟", "What could be better?")} /></label>
            <label className="tsr-field"><span>{tr("یادداشت", "Note")}</span>
              <textarea className="wsearch-newform-name" rows={3} maxLength={1000} value={form.note} onChange={(e) => set("note", e.target.value)} /></label>
          </section>
        </div>
      )}

      {(dirty || saved) && (
        <div className="tsr-actionbar" role="region" aria-label={tr("تغییرات ذخیره نشده", "Unsaved changes")}>
          {err && <div className="field-error-msg" role="alert" style={{ display: "block", padding: "10px 22px 0" }}>{err}</div>}
          <div className="tsr-actionbar-row">
            <span className="tsr-actionbar-msg" role="status">{saved ? "" : tr("تغییرات ذخیره نشده داری", "You have unsaved changes")}</span>
            {!saved && <button type="button" className="btn btn-ghost" onClick={cancel} disabled={saving}>{tr("لغو", "Cancel")}</button>}
            <button type="button" className={`btn btn-primary${saving ? " is-loading" : ""}`} onClick={save} disabled={saving} aria-busy={saving || undefined}>
              {saving && <Spinner size={16} label={null} />}{saved ? <Check size={17} aria-hidden /> : tr("ذخیره مرور روز", "Save review")}
            </button>
          </div>
        </div>
      )}
      {!dirty && !saved && err && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{err}</div>}
      {pick && day && <JalaliDatePicker initial={jalaliOf(day)} disableFuture onClose={() => setPick(false)} onPick={(j) => { setPick(false); tryDay(dayFromJalali(j)); }} />}
    </div>
  );
}
