"use client";

import { useRef, useState } from "react";
import { normalizeTimeToFa } from "@/lib/timeUtils";
import { timeStartMinutes, dayBeforeIso } from "@/lib/schedule";
import { findScheduleConflict } from "@/lib/conflict";
import { TimeInput } from "./TimeInput";
import { JalaliDatePicker } from "./JalaliDatePicker";
import { formatJalali, isoLocal, jalaliToGregorianApprox, toJalali, JalaliDate } from "@/lib/jalali";
import { CustomOccurrence, Importance, setCustomOccurrences, setRemovedOccurrences } from "@/lib/storage";
import { focusNextOnEnter } from "@/lib/formNav";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { Spinner } from "./Spinner";
import { tr, iso } from "@/lib/i18n";
import { useExpandFrom } from "@/lib/useExpandFrom";

type Occ = { dayName: string; jsDay: number; time: string; id: string; custom?: boolean; importance?: Importance; tag?: string };
type ScheduleOpts = { removedOccurrences: Set<string>; customOccurrences: CustomOccurrence[] };

const now = new Date();

// پاپ‌آپ «انتقال به یک روز دیگر» — از منوی سه‌نقطه‌ی یک برنامه باز می‌شه.
// دیزاینش دقیقا مثل افزودن/ویرایش برنامه‌ست. روز مقصد با یک تقویم واقعی
// انتخاب می‌شه؛ فقط روزهایی که واقعا از تقویم گذشتن غیرفعالن (نه کل یه
// روز هفته برای همیشه — چون برنامه‌ها تکرارشونده‌ان، هفته‌ی بعد هر روزی
// می‌تونه مقصد معتبر باشه). ساعت شروع/پایان همیشه توی پاپ‌آپن، پیش‌فرض
// همون ساعت فعلی برنامه، ولی کاربر می‌تونه آزادانه تغییرشون بده.
export function MoveOccurrenceModal({
  name,
  occ,
  scheduleOpts,
  sourceIso,
  onClose,
  onChanged,
}: {
  name: string;
  occ: Occ;
  scheduleOpts: ScheduleOpts;
  /** روزی که کاربر از رویش «انتقال» را زده — برای اینکه نسخه‌ی قبلی
   * فقط از همین روز به بعد ناپدید شود، نه این‌که گذشته‌اش هم پاک شود. */
  sourceIso: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  useLockBodyScroll();
  const { panelRef, backdropRef, close } = useExpandFrom({ onClose, mode: "fit", escape: true });
  const parts = String(occ.time).split(/[–—-]/);
  const [targetJalali, setTargetJalali] = useState<JalaliDate | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dayError, setDayError] = useState(false);
  const [start, setStart] = useState((parts[0] || "").trim());
  const [end, setEnd] = useState((parts[1] || "").trim());
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  // پیام خطا داخل همین پاپ‌آپ، نه بنر بالای صفحه (درخواست صریح کاربر).
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ start?: boolean; end?: boolean }>({});
  const formRef = useRef<HTMLDivElement>(null);

  // هشدار زنده‌ی تداخل (غیرمسدودکننده)
  const conflictWarning = (() => {
    if (!targetJalali || !start.trim() || !end.trim()) return null;
    const jsDay = jalaliToGregorianApprox(targetJalali[0], targetJalali[1], targetJalali[2]).getDay();
    const sMin = timeStartMinutes(normalizeTimeToFa(start));
    const eMin = timeStartMinutes(normalizeTimeToFa(end));
    return findScheduleConflict(jsDay, sMin, eMin, now, scheduleOpts, occ.id)?.name ?? null;
  })();

  async function submit() {
    if (status !== "idle") return;
    const dErr = !targetJalali;
    setDayError(dErr);
    const nextErrors: typeof errors = {};
    // هر دو خالی = بدون ساعت (مجازه)؛ فقط یکی خالی خطاست
    if (start.trim() || end.trim()) {
      if (!start.trim()) nextErrors.start = true;
      if (!end.trim()) nextErrors.end = true;
    }
    setErrors(nextErrors);
    if (dErr || nextErrors.start || nextErrors.end) return;

    const targetJsDay = jalaliToGregorianApprox(targetJalali![0], targetJalali![1], targetJalali![2]).getDay();
    const startFa = normalizeTimeToFa(start);
    const endFa = normalizeTimeToFa(end);

    // هیچ قفلی روی «این ساعت امروز گذشته» نیست — درخواست صریح کاربر.

    // تداخل زمانی فقط هشدار زنده‌ست و جلوی انتقال رو نمی‌گیره

    setFormError(null);
    setStatus("loading");

    // بدون لودینگ مصنوعی — همین که واقعا ذخیره شد باید همه‌جای اپ دیده بشه.
    let nextRemoved = scheduleOpts.removedOccurrences;
    let nextCustom = scheduleOpts.customOccurrences;
    if (occ.custom) {
      // پاک‌کردن کامل رکورد قبلی یعنی گذشته‌ی همان occurrence هم از
      // «برنامه هفتگی» ناپدید می‌شود (چون از روی همین آرایه محاسبه می‌شود،
      // نه یک اسنپ‌شات جدا) — به‌جایش endDate روی «یک روز قبل از روزی که
      // انتقال از رویش زده شده» ست می‌شود، دقیقا مثل حذف.
      const cutoff = dayBeforeIso(sourceIso);
      nextCustom = scheduleOpts.customOccurrences.flatMap((c) => {
        if (c.id !== occ.id) return [c];
        if (c.startDate && c.startDate > cutoff) return [];
        return [{ ...c, endDate: cutoff }];
      });
    } else {
      nextRemoved = new Set(scheduleOpts.removedOccurrences);
      nextRemoved.add(occ.id + "|" + occ.jsDay);
    }

    const mirrorOf = scheduleOpts.customOccurrences.find((c) => c.id === occ.id);
    const mentorProgramId = mirrorOf?.mentorProgramId;
    const mentorItemId = mirrorOf?.mentorItemId;
    const newOcc: CustomOccurrence = {
      id: "custom-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name,
      jsDay: targetJsDay,
      time: endFa ? `${startFa} – ${endFa}` : startFa,
      startDate: isoLocal(now),
      ...(occ.importance ? { importance: occ.importance } : {}),
      ...(occ.tag ? { tag: occ.tag } : {}),
      // جابه‌جایی نباید پیوند آینه با برنامه‌ی منتور رو قطع کنه (حریم خصوصی/حذف خودکار)
      ...(mentorProgramId ? { mentorProgramId } : {}),
      // و پیوند با آیتم همان برنامه — تیک روز جدید به پیشرفت خودکار همان آیتم می‌رسد
      ...(mentorProgramId && mentorItemId ? { mentorItemId } : {}),
      // برنامه‌ی لیستی با جابه‌جایی آیتم‌هاش رو از دست نمی‌ده
      ...(mirrorOf?.items?.length ? { items: mirrorOf.items } : {}),
    };
    nextCustom = [...nextCustom, newOcc];

    await setCustomOccurrences(nextCustom);
    await setRemovedOccurrences(Array.from(nextRemoved));
    if (navigator.vibrate) navigator.vibrate(15);
    setStatus("success");
    onChanged();
    setTimeout(() => close(), 480);
  }

  return (
    <>
      <div ref={backdropRef} className="wsearch-newform-overlay strong-blur open" onClick={() => close()} />
      <div ref={panelRef} className="wsearch-newform dash-scope open">
        <div className="relative z-[1] add-program-glass" ref={formRef} onKeyDown={(e) => focusNextOnEnter(e, formRef)}>
          <div className="wsearch-newform-head">
            <div className="wsearch-newform-title accent">{tr(`انتقال «${name}» به یک روز دیگر`, `Move "${iso(name)}" to another day`)}</div>
            <button className="nav-close" onClick={() => close()} aria-label={tr("بستن", "Close")}>×</button>
          </div>

          <label>{tr("انتقال به روز:", "Move to day:")}</label>
          <button
            type="button"
            className={`jdate-btn${targetJalali ? "" : " placeholder"}${dayError ? " field-error" : ""}`}
            onClick={() => setPickerOpen(true)}
          >
            {targetJalali ? formatJalali(targetJalali) : tr("روز / ماه / سال", "Day / month / year")}
          </button>

          <div className="wsearch-newrow">
            <div className={`time-field${errors.start ? " field-error" : ""}`}>
              <span className="time-field-label">{tr("ساعت شروع", "Start time")}</span>
              <div className="field-error-wrap">
                <TimeInput value={start} onChange={(v) => { setStart(v); if (v.trim()) setErrors((e) => ({ ...e, start: false })); }} />
              </div>
            </div>
            <div className={`time-field${errors.end ? " field-error" : ""}`}>
              <span className="time-field-label">{tr("ساعت پایان", "End time")}</span>
              <div className="field-error-wrap">
                <TimeInput value={end} onChange={(v) => { setEnd(v); if (v.trim()) setErrors((e) => ({ ...e, end: false })); }} />
              </div>
            </div>
          </div>

          {conflictWarning && (
            <div className="form-inline-error" role="status">{tr("با «" + conflictWarning + "» هم‌زمانه", "Overlaps with \"" + iso(conflictWarning) + "\"")}</div>
          )}
          {formError && <div className="form-inline-error">{formError}</div>}

          <div className="wsearch-newform-actions">
            <button
              type="button"
              className={`wsearch-newform-submit${status !== "idle" ? " " + status : ""}`}
              onClick={submit}
              aria-label={tr("انتقال", "Move")}
            >
              {status === "loading" && <span className="wns-spinner"><Spinner size={10} label={null} /></span>}
              <svg className="wns-check" viewBox="0 0 24 24" fill="none">
                <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <svg className="wns-x" viewBox="0 0 24 24" fill="none">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {pickerOpen && (
        <JalaliDatePicker
          initial={targetJalali}
          title={tr("انتقال به روز:", "Move to day:")}
          disablePast
          onClose={() => setPickerOpen(false)}
          onPick={(d) => { setTargetJalali(d); setDayError(false); setPickerOpen(false); }}
        />
      )}
    </>
  );
}
