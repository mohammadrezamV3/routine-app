"use client";

import { useRef, useState } from "react";
import { WEEK_ORDER, sameWeekIso } from "@/lib/schedule";
import { normalizeTimeToFa } from "@/lib/timeUtils";
import { timeStartMinutes } from "@/lib/schedule";
import { findScheduleConflict, rangesOverlap } from "@/lib/conflict";
import { rowTimeErrors } from "@/lib/programForm";
import { TimeInput } from "./TimeInput";
import { CustomOccurrence, Importance, IMPORTANCE_LABELS, setCustomOccurrences, setRemovedOccurrences } from "@/lib/storage";
import { isoLocal, weekdayShort } from "@/lib/jalali";
import { tr, iso } from "@/lib/i18n";
import { SegmentedTabs } from "./SegmentedTabs";
import { focusNextOnEnter } from "@/lib/formNav";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { TickOption } from "./TickOption";
import { RoutineChecklistEditor } from "./RoutineChecklistEditor";
import { RoutineTagField } from "./RoutineTagField";
import { checklistOf, type ChecklistItem } from "@/lib/routineChecklist";
import { Spinner } from "./Spinner";
import { useExpandFrom } from "@/lib/useExpandFrom";

const IMPORTANCE_EN: Record<Importance, string> = { low: "Low", medium: "Medium", high: "High", veryHigh: "Very high" };

type Occ = { dayName: string; jsDay: number; time: string; id: string; custom?: boolean; importance?: Importance; tag?: string };
type ScheduleOpts = { removedOccurrences: Set<string>; customOccurrences: CustomOccurrence[] };
// دقیقا همون ساختار ردیف‌های AddProgramForm — هر ردیف می‌تونه چند روز
// هم‌زمان داشته باشه (فیکس باگ «توی ویرایش نمی‌شه چند روز انتخاب کرد»).
type EditRow = { jsDays: number[]; start: string; end: string };

const now = new Date();

// این فرم دقیقا همون دیزاین AddProgramForm رو داره (همون کلاس‌های
// liquid-glass-form / add-program-glass، همون بلاب‌های ثابت، همون منطق
// چندردیفی/چندروزه) — چون خود محصول باید حس یکسان بده، فقط برای
// ویرایش یک برنامه‌ی موجود به‌جای افزودن یک برنامه‌ی تازه.
export function EditOccurrenceForm({
  name,
  occ,
  scheduleOpts,
  onClose,
  onChanged,
}: {
  name: string;
  occ: Occ;
  scheduleOpts: ScheduleOpts;
  onClose: () => void;
  onChanged: () => void;
}) {
  useLockBodyScroll();
  const { panelRef, backdropRef, close } = useExpandFrom({ onClose, mode: "fit", escape: true });
  const parts = String(occ.time).split(/[–—-]/);
  const [rows, setRows] = useState<EditRow[]>([
    { jsDays: [occ.jsDay], start: (parts[0] || "").trim(), end: (parts[1] || "").trim() },
  ]);
  const [noTime, setNoTime] = useState(!String(occ.time ?? "").trim());
  const [importance, setImportance] = useState<Importance>(occ.importance ?? "low");
  const [tag, setTag] = useState(occ.tag ?? "");
  // آیتم‌های برنامه‌ی لیستی — از خود occurrence  ذخیره‌شده (ویرایش نباید پاکشون کنه)
  const origItems = checklistOf(scheduleOpts.customOccurrences.find((c) => c.id === occ.id));
  const [isList, setIsList] = useState(origItems.length > 0);
  const [items, setItems] = useState<ChecklistItem[]>(origItems);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  // پیام خطا داخل همین فرم، نه بنر بالای صفحه (درخواست صریح کاربر).
  const [formError, setFormError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, { start?: boolean; end?: boolean; days?: boolean; order?: boolean }>>({});
  const formRef = useRef<HTMLDivElement>(null);

  function addRow() {
    setRows((r) => [...r, { jsDays: [], start: "", end: "" }]);
  }
  function removeRow(i: number) {
    setRows((r) => r.filter((_, idx) => idx !== i));
  }
  function updateRow(i: number, patch: Partial<EditRow>) {
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  }
  function toggleRowDay(i: number, jsDay: number) {
    setRows((r) =>
      r.map((row, idx) => {
        if (idx !== i) return row;
        const has = row.jsDays.includes(jsDay);
        const next = has ? row.jsDays.filter((d) => d !== jsDay) : [...row.jsDays, jsDay];
        return { ...row, jsDays: next };
      })
    );
  }

  // هشدار زنده‌ی تداخل (غیرمسدودکننده)
  const conflictWarning = (() => {
    if (noTime) return null;
    const seen: { jsDay: number; startMin: number; endMin: number | null }[] = [];
    for (const r of rows) {
      const startMin = timeStartMinutes(normalizeTimeToFa(r.start));
      const endMin = timeStartMinutes(normalizeTimeToFa(r.end));
      if (startMin === null || (endMin !== null && endMin <= startMin)) continue;
      for (const jsDay of r.jsDays) {
        const c = findScheduleConflict(jsDay, startMin, endMin, now, scheduleOpts, occ.id);
        if (c) return c.name;
        if (seen.some((o) => o.jsDay === jsDay && rangesOverlap(startMin, endMin, o.startMin, o.endMin))) return name;
        seen.push({ jsDay, startMin, endMin });
      }
    }
    return null;
  })();

  async function submit() {
    if (status !== "idle") return;
    let hasError = false;
    const rErrs: typeof rowErrors = {};
    rows.forEach((r, i) => {
      const e: { start?: boolean; end?: boolean; days?: boolean; order?: boolean } = {};
      if (!r.jsDays.length) { e.days = true; hasError = true; }
      // «بدون ساعت» یعنی time خالی؛ وگرنه شروع و پایان لازمه و پایان بعد از شروع
      const te = rowTimeErrors(r, noTime);
      if (te.start) e.start = true;
      if (te.end) e.end = true;
      if (te.order) e.order = true;
      if (te.start || te.end || te.order) hasError = true;
      if (e.start || e.end || e.days || e.order) rErrs[i] = e;
    });
    setRowErrors(rErrs);
    if (hasError) {
      setFormError(Object.values(rErrs).some((e) => e.order) ? tr("ساعت پایان باید بعد از ساعت شروع باشه", "End time must be after start time") : null);
      return;
    }

    const normalizedRows: { jsDay: number; start: string; end: string }[] = [];
    for (const r of rows) {
      const startFa = noTime ? "" : normalizeTimeToFa(r.start);
      const endFa = noTime ? "" : normalizeTimeToFa(r.end);
      for (const jsDay of r.jsDays) {
        // تداخل زمانی فقط هشدار زنده‌ست (conflictWarning) و جلوی ذخیره رو نمی‌گیره
        normalizedRows.push({ jsDay, start: startFa, end: endFa });
      }
    }

    setFormError(null);
    setStatus("loading");

    // بدون لودینگ مصنوعی — همین که واقعا ذخیره شد باید همه‌جای اپ دیده بشه.
    let nextRemoved = scheduleOpts.removedOccurrences;
    let nextCustom = scheduleOpts.customOccurrences;
    if (occ.custom) {
      nextCustom = scheduleOpts.customOccurrences.filter((c) => c.id !== occ.id);
    } else {
      nextRemoved = new Set(scheduleOpts.removedOccurrences);
      nextRemoved.add(occ.id + "|" + occ.jsDay);
    }

    const trimmedTag = tag.trim();
    // دوره/تک‌روزه بودن برنامه با ویرایش از دست نمی‌رود: قبلا ویرایش
    // همیشه startDate=امروز و بدون endDate می‌ساخت، یعنی یک برنامه‌ی «فقط
    // همین پنجشنبه» بعد از ویرایش هر هفته تکرار می‌شد.
    const orig = scheduleOpts.customOccurrences.find((c) => c.id === occ.id);
    const today = isoLocal(now);
    const isOneOff = !!orig?.startDate && orig.startDate === orig.endDate;
    const datesFor = (jsDay: number): Pick<CustomOccurrence, "startDate" | "endDate"> => {
      if (isOneOff) {
        const iso = sameWeekIso(orig!.startDate!, jsDay);
        return { startDate: iso, endDate: iso };
      }
      if (orig?.endDate && orig.endDate < today) return { startDate: orig.startDate, endDate: orig.endDate };
      return {
        startDate: orig?.startDate && orig.startDate > today ? orig.startDate : today,
        ...(orig?.endDate ? { endDate: orig.endDate } : {}),
      };
    };
    const cleanItems = isList ? items.map((i) => ({ id: i.id, name: i.name.trim() })).filter((i) => i.name) : [];
    const additions: CustomOccurrence[] = normalizedRows.map((r) => ({
      id: "custom-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name,
      jsDay: r.jsDay,
      time: r.end ? `${r.start} – ${r.end}` : r.start, // بدون ساعت = رشته‌ی خالی
      ...datesFor(r.jsDay),
      importance,
      ...(trimmedTag ? { tag: trimmedTag } : {}),
      ...(cleanItems.length ? { items: cleanItems } : {}),
      // آینه‌ی برنامه‌ی منتور باید بعد از ویرایش هم آینه بمونه — وگرنه به «برنامه‌ی
      // خود شاگرد» تبدیل می‌شه و ممکنه برای منتور دیگه‌ای قابل‌اشتراک بشه
      ...(orig?.mentorProgramId ? { mentorProgramId: orig.mentorProgramId } : {}),
      ...(orig?.mentorProgramId && orig.mentorItemId ? { mentorItemId: orig.mentorItemId } : {}),
    }));
    nextCustom = [...nextCustom, ...additions];

    await setCustomOccurrences(nextCustom);
    await setRemovedOccurrences(Array.from(nextRemoved));
    if (navigator.vibrate) navigator.vibrate(15);
    setStatus("success");
    onChanged();
    setTimeout(() => close(), 480);
  }

  return (
    <>
      <div ref={backdropRef} className="wsearch-newform-overlay occ-edit-overlay strong-blur open" onClick={() => close()} />
      <div ref={panelRef} className="wsearch-newform occ-edit-form dash-scope open">
        <div className="relative z-[1] add-program-glass" ref={formRef} onKeyDown={(e) => focusNextOnEnter(e, formRef)}>
          <div className="wsearch-newform-head">
            <div className="wsearch-newform-title accent">{tr(`ویرایش «${name}»`, `Edit "${iso(name)}"`)}</div>
            <button className="nav-close" onClick={() => close()} aria-label={tr("بستن", "Close")}>×</button>
          </div>

          <TickOption checked={isList} onChange={setIsList} className="mb-2">
            {tr("این برنامه یک لیسته (چند آیتم که تک‌تک تیک می‌خورن)", "This plan is a list (several items checked off one by one)")}
          </TickOption>
          {isList && <div style={{ marginBottom: 14 }}><RoutineChecklistEditor items={items} onChange={setItems} /></div>}

          <label htmlFor="editOccTag">{tr("تگ (اختیاری)", "Tag (optional)")}</label>
          <RoutineTagField id="editOccTag" value={tag} onChange={setTag} occurrences={scheduleOpts.customOccurrences} />

          <label>{tr("میزان اهمیت", "Importance")}</label>
          <SegmentedTabs
            active={importance}
            onChange={setImportance}
            options={(Object.keys(IMPORTANCE_LABELS) as Importance[]).map((k) => ({ value: k, label: tr(IMPORTANCE_LABELS[k], IMPORTANCE_EN[k]) }))}
          />

          <TickOption checked={noTime} onChange={setNoTime} className="mb-2">
            {tr("بدون ساعت", "No set time")}
          </TickOption>

          {rows.map((r, ri) => (
            <div key={ri} className="wsearch-newrow">
              <div className="wsearch-newrow-daywrap">
                <div className={`day-picker${rowErrors[ri]?.days ? " field-error" : ""}`}>
                  {WEEK_ORDER.map((o) => (
                    <span
                      key={o.jsDay}
                      className={`day-pill${r.jsDays.includes(o.jsDay) ? " on" : ""}`}
                      onClick={() => toggleRowDay(ri, o.jsDay)}
                    >
                      {tr(o.short, weekdayShort(o.jsDay))}
                    </span>
                  ))}
                </div>
              </div>
              {!noTime && (<>
              <div className={`time-field${rowErrors[ri]?.start || rowErrors[ri]?.order ? " field-error" : ""}`}>
                <span className="time-field-label">{tr("ساعت شروع", "Start time")}</span>
                <div className="field-error-wrap">
                  <TimeInput value={r.start} onChange={(v) => updateRow(ri, { start: v })} />
                </div>
              </div>
              <div className={`time-field${rowErrors[ri]?.end || rowErrors[ri]?.order ? " field-error" : ""}`}>
                <span className="time-field-label">{tr("ساعت پایان", "End time")}</span>
                <div className="field-error-wrap">
                  <TimeInput value={r.end} onChange={(v) => updateRow(ri, { end: v })} />
                </div>
              </div>
              </>)}
              {rows.length > 1 && (
                <button type="button" className="wsearch-newrow-remove-text" onClick={() => removeRow(ri)}>
                  {tr("حذف این روز", "Remove this day")}
                </button>
              )}
            </div>
          ))}

          {conflictWarning && (
            <div className="form-inline-error" role="status">{tr("با «" + conflictWarning + "» هم‌زمانه", "Overlaps with \"" + iso(conflictWarning) + "\"")}</div>
          )}
          {formError && <div className="form-inline-error">{formError}</div>}

          <div className="wsearch-newform-addrow">
            <button type="button" className="wsearch-add-btn" onClick={addRow}>
              {tr("افزودن روز دیگر", "Add another day")}
              <span className="wsearch-add-btn-icon">+</span>
            </button>
            <button
              type="button"
              className={`wsearch-submit-btn wsearch-submit-btn-inline${status !== "idle" ? " " + status : ""}`}
              onClick={submit}
              disabled={status !== "idle"}
            >
              {status === "loading" ? (
                <Spinner size={15} />
              ) : status === "success" ? tr("ذخیره شد", "Saved") : status === "error" ? tr("ذخیره نشد", "Not saved") : tr("ذخیره", "Save")}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
