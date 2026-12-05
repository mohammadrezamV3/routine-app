"use client";

import { useState } from "react";
import { NumberInput } from "@/components/NumberInput";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { CALORIE_GOAL_LABELS, type CalorieGoal, type Sex } from "@/lib/calorieCalc";
import { calcMacros, type MacroResult } from "@/lib/macroCalc";
import { fmtNum } from "@/lib/riskCalc";
import { numErr, toolNum } from "@/lib/toolInput";
import { tr } from "@/lib/i18n";

type ActivityKey = "0" | "2" | "4" | "6" | "7";
type Result = { sig: string; goal: CalorieGoal; weightKg: number; m: MacroResult };

export function ToolMacroCalc() {
  const [sex, setSex] = useState<Sex>("male");
  const [age, setAge] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [activity, setActivity] = useState<ActivityKey>("2");
  const [goal, setGoal] = useState<CalorieGoal>("maintain");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sig = [sex, age, height, weight, activity, goal].join("|");

  function calculate() {
    const err = numErr(age, "ageYears") || numErr(height, "heightCm") || numErr(weight, "weightKg");
    if (err) { setError(err); setRes(null); return; }
    setError(null);
    const w = toolNum(weight);
    const m = calcMacros({ sex, weightKg: w, heightCm: toolNum(height), age: toolNum(age), gymDaysPerWeek: Number(activity), goal });
    setRes({ sig, goal, weightKg: w, m });
  }

  const stale = !!res && res.sig !== sig;
  const goals: CalorieGoal[] = ["lose", "maintain", "gain"];

  return (
    <div>
      <div className="stl-form">
        <div className="stl-field">
          <span className="stl-label">{tr("جنسیت", "Sex")}</span>
          <SegmentedTabs<Sex>
            ariaLabel={tr("جنسیت", "Sex")}
            active={sex}
            onChange={setSex}
            options={[{ value: "male", label: tr("مرد", "Male") }, { value: "female", label: tr("زن", "Female") }]}
          />
        </div>
        <div className="stl-field">
          <label className="stl-label" htmlFor="mac-age">{tr("سن", "Age")}</label>
          <div className="stl-unit">
            <NumberInput id="mac-age" className="wsearch-newform-name" dir="ltr" limit="ageYears" value={age} onChange={setAge} placeholder="30" />
            <span>{tr("سال", "years")}</span>
          </div>
        </div>
        <div className="stl-field">
          <label className="stl-label" htmlFor="mac-height">{tr("قد", "Height")}</label>
          <div className="stl-unit">
            <NumberInput id="mac-height" className="wsearch-newform-name" dir="ltr" limit="heightCm" value={height} onChange={setHeight} placeholder="175" />
            <span>{tr("سانتی‌متر", "cm")}</span>
          </div>
        </div>
        <div className="stl-field">
          <label className="stl-label" htmlFor="mac-weight">{tr("وزن", "Weight")}</label>
          <div className="stl-unit">
            <NumberInput id="mac-weight" className="wsearch-newform-name" dir="ltr" limit="weightKg" value={weight} onChange={setWeight} placeholder="75" />
            <span>{tr("کیلوگرم", "kg")}</span>
          </div>
        </div>
        <div className="stl-field wide">
          <span className="stl-label">{tr("روز ورزش یا فعالیت سنگین در هفته", "Training or hard activity days per week")}</span>
          <SegmentedTabs<ActivityKey>
            ariaLabel={tr("سطح فعالیت", "Activity level")}
            active={activity}
            onChange={setActivity}
            options={[
              { value: "0", label: tr("بدون ورزش", "None") },
              { value: "2", label: "1-2" },
              { value: "4", label: "3-4" },
              { value: "6", label: "5-6" },
              { value: "7", label: tr("هر روز", "Daily") },
            ]}
          />
          <span className="stl-hint">
            {tr("اگر کارت پشت میز است «بدون ورزش» و اگر کار فیزیکی سنگین داری «هر روز» را انتخاب کن.", "Pick “None” for a desk job and “Daily” for heavy physical work or daily training.")}
          </span>
        </div>
        <div className="stl-field wide">
          <span className="stl-label">{tr("هدف", "Goal")}</span>
          <SegmentedTabs<CalorieGoal>
            ariaLabel={tr("هدف", "Goal")}
            active={goal}
            onChange={setGoal}
            options={goals.map((g) => ({ value: g, label: CALORIE_GOAL_LABELS[g] }))}
          />
        </div>
      </div>

      <div className="stl-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={calculate}>{tr("محاسبه ماکرو", "Calculate macros")}</button>
      </div>
      {error && <p className="stl-error" role="alert">{error}</p>}

      {res && (
        <div className={`stl-result${stale ? " stale" : ""}`} aria-live="polite">
          <div className="stl-tile strong">
            <div className="stl-tile-label">{tr("کالری روزانه برای هدف تو", "Daily calories for your goal")}</div>
            <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.m.kcal, 0)}</span> <small>{tr("کیلوکالری", "kcal")}</small></div>
            <div className="stl-tile-note">{CALORIE_GOAL_LABELS[res.goal]}</div>
          </div>
          <div className="stl-tiles three">
            <div className="stl-tile">
              <div className="stl-tile-label">{tr("پروتئین", "Protein")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.m.proteinG, 0)}</span> <small>{tr("گرم", "g")}</small></div>
              <div className="stl-tile-note">{tr(`حدود ${res.m.proteinPct} درصد کالری`, `About ${res.m.proteinPct}% of calories`)}</div>
            </div>
            <div className="stl-tile">
              <div className="stl-tile-label">{tr("کربوهیدرات", "Carbohydrate")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.m.carbG, 0)}</span> <small>{tr("گرم", "g")}</small></div>
              <div className="stl-tile-note">{tr(`حدود ${res.m.carbPct} درصد کالری`, `About ${res.m.carbPct}% of calories`)}</div>
            </div>
            <div className="stl-tile">
              <div className="stl-tile-label">{tr("چربی", "Fat")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.m.fatG, 0)}</span> <small>{tr("گرم", "g")}</small></div>
              <div className="stl-tile-note">{tr(`حدود ${res.m.fatPct} درصد کالری`, `About ${res.m.fatPct}% of calories`)}</div>
            </div>
          </div>
          <p className="stl-note">
            {tr(
              "هر گرم پروتئین و کربوهیدرات 4 و هر گرم چربی 9 کیلوکالری دارد. این اعداد تخمین‌اند؛ بعد از دو تا سه هفته روند وزنت را ببین و کربوهیدرات و چربی را کمی جابه‌جا کن. برای بیماری (مثل مشکل کلیه یا دیابت)، بارداری یا شیردهی حتما با پزشک یا متخصص تغذیه مشورت کن.",
              "Each gram of protein and carbohydrate has 4 kcal and each gram of fat has 9 kcal. These numbers are estimates; after two or three weeks check your weight trend and shift carbs and fat slightly. With a medical condition (such as kidney disease or diabetes), pregnancy or breastfeeding, talk to a doctor or dietitian first.",
            )}
          </p>
        </div>
      )}
    </div>
  );
}
