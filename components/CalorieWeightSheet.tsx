"use client";

import { useState } from "react";
import { saveBodyMetrics } from "@/lib/bodyMetrics";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { readTyped } from "@/lib/numberLimits";
import { NumberInput } from "./NumberInput";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";
import type { Target } from "./CaloriePanel";

// پنجره‌ی کوچیک «به‌روزرسانی وزن» (یادآوری دو هفته‌ای): فقط وزن. قد، سن، جنسیت،
// هدف و تعداد وعده همون قبلی می‌مونن و هدف کالری با همون محاسبه‌ی فرم هدف
// دوباره ساخته می‌شه. هدف دستی (بدون هدف هوشمند) دست نمی‌خوره، فقط وزن ذخیره می‌شه.
export function CalorieWeightSheet({
  target, needsAge, initialWeight, heightCm, ageYears, onClose, onSaved,
}: {
  target: Target;
  needsAge: boolean;
  initialWeight: string;
  heightCm: string;
  ageYears: string;
  onClose: () => void;
  onSaved: (target: Target | null) => void;
}) {
  useLockBodyScroll();
  const [weight, setWeight] = useState(initialWeight || (target.weightKg ? String(target.weightKg) : ""));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const r = readTyped(weight, "weightKg");
    if (!r.ok) { setError(r.error); return; }
    setError(null);
    setSaving(true);
    const height = heightCm || (target.heightCm ? String(target.heightCm) : "");
    const smart = !!(target.goal && target.sex && target.mealsPerDay && height && (!needsAge || ageYears));
    let next: Target | null = null;
    if (smart) {
      const res = await fetch("/api/calorie/target", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: target.goal, mealsPerDay: target.mealsPerDay, sex: target.sex,
          ageYears: ageYears ? +ageYears : undefined,
          heightCm: +height, weightKg: +weight,
        }),
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (!res || !res.ok) {
        setSaving(false);
        setError(data?.error || tr("خطایی پیش آمد", "Something went wrong"));
        return;
      }
      next = data.target;
    }
    await saveBodyMetrics({ weightKg: +weight });
    setSaving(false);
    onSaved(next);
    onClose();
  }

  return (
    <>
      <div className="modal-overlay open" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel dash-scope open" role="dialog" aria-label={tr("به‌روزرسانی وزن", "Update weight")}>
        <div className="modal-head">
          <div className="modal-title" style={{ flex: 1 }}>{tr("به‌روزرسانی وزن", "Update weight")}</div>
          <button className="nav-close" onClick={onClose} aria-label={tr("بستن", "Close")}>×</button>
        </div>
        <div className="modal-body">
          <label className="block text-[10.5px] font-semibold text-dash-muted sm:text-[11.5px]">{tr("وزن (کیلوگرم)", "Weight (kg)")}</label>
          <NumberInput className="wsearch-newform-name calorie-glass-field mt-1.5 w-full" limit="weightKg" value={weight} onChange={setWeight} />
          {error && <div className="field-error-msg" style={{ display: "block", marginTop: 10 }}>{error}</div>}
          <button type="button" className={`btn btn-primary mt-4 w-full${saving ? " is-loading" : ""}`} onClick={save} disabled={saving} style={{ background: "var(--accent)", borderColor: "var(--accent)", color: "var(--sec-on-accent, var(--bg))" }}>
            {saving ? <Spinner /> : tr("ذخیره", "Save")}
          </button>
        </div>
      </div>
    </>
  );
}
