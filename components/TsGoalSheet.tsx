"use client";

import { useState } from "react";
import { Target } from "lucide-react";
import { NumberInput } from "@/components/NumberInput";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { TsSheet } from "@/components/TsSheet";
import { errMsg } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { checkNumber } from "@/lib/numberLimits";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_GOAL_PRESETS } from "@/lib/timesheet/types";

// تعیین یا حذف هدف روزانه‌ی تایم‌شیت
export function TsGoalSheet({ current, onClose, onSaved }: { current: number | null; onClose: () => void; onSaved: (minutes: number | null) => void }) {
  const [minutes, setMinutes] = useState(current ? String(current) : "");
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const parsed = minutes.trim() === "" ? null : Number(minutes);
  const preset = parsed !== null && (TS_GOAL_PRESETS as readonly number[]).includes(parsed) ? String(parsed) : null;
  const check = parsed === null ? null : checkNumber(parsed, "tsDailyGoalMin");
  const changed = parsed !== current;

  async function run(kind: "save" | "remove") {
    let value: number | null = null;
    if (kind === "save") {
      if (!check) { setErr(tr("یه مقدار برای هدف بنویس", "Enter a goal")); return; }
      if (!check.ok) { setErr(check.error); return; }
      value = check.value;
    }
    setBusy(kind); setErr(null);
    try {
      const r = await tsApi.setGoal(value);
      onSaved(r.goalMinutes);
    } catch (e) { setErr(errMsg(e)); setBusy(null); }
  }

  return (
    <TsSheet
      onClose={onClose}
      title={tr("هدف روزانه", "Daily goal")}
      icon={<Target size={16} />}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
          {current !== null && (
            <button type="button" className={`btn btn-danger ts-goal-remove${busy === "remove" ? " is-loading" : ""}`} disabled={busy !== null} onClick={() => run("remove")}>
              {busy === "remove" ? <Spinner size={16} label={null} /> : null}{tr("حذف هدف", "Remove goal")}
            </button>
          )}
          <span className="ts-spacer" />
          <button type="button" className={`btn btn-primary${busy === "save" ? " is-loading" : ""}`} disabled={busy !== null || !changed || !check} onClick={() => run("save")}>
            {busy === "save" ? <Spinner size={16} label={null} /> : null}{tr("ذخیره", "Save")}
          </button>
        </>
      }
    >
      <div className="ts-field">
        <span className="ts-label">{tr("هر روز چقدر تمرکز کنم؟", "How much focus time each day?")}</span>
        <SegmentedTabs<string>
          className="ts-seg-sm ts-goal-presets"
          ariaLabel={tr("هدف سریع", "Quick goal")}
          active={preset}
          onChange={(v) => { setMinutes(v); setErr(null); }}
          options={TS_GOAL_PRESETS.map((m) => ({ value: String(m), label: fmtHM(m) }))}
        />
      </div>
      <div className="ts-field">
        <label htmlFor="tsg-min">{tr("یا دقیقه‌ی دلخواه", "Or custom minutes")}</label>
        <div className="ts-goal-custom">
          <NumberInput id="tsg-min" className="wsearch-newform-name" limit="tsDailyGoalMin" value={minutes} onChange={(v) => { setMinutes(v); setErr(null); }} placeholder="90" />
          <span className="ts-goal-preview ts-num" aria-live="polite">{check?.ok ? fmtHM(check.value) : ""}</span>
        </div>
      </div>
      {err && <p className="ts-error" role="alert">{err}</p>}
    </TsSheet>
  );
}
