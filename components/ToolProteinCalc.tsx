"use client";

import { useState } from "react";
import { NumberInput } from "@/components/NumberInput";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { calcProtein, type ProteinGoal, type ProteinResult } from "@/lib/macroCalc";
import { fmtNum } from "@/lib/riskCalc";
import { numErr, toolNum } from "@/lib/toolInput";
import { tr } from "@/lib/i18n";

type Result = { sig: string; goal: ProteinGoal; p: ProteinResult };

function goalLabel(g: ProteinGoal): string {
  if (g === "health") return tr("سلامت (بدون ورزش منظم)", "General health (no regular training)");
  if (g === "maintain") return tr("حفظ وزن", "Maintain");
  if (g === "gain") return tr("عضله‌سازی", "Build muscle");
  return tr("کاهش وزن", "Lose fat");
}

export function ToolProteinCalc() {
  const [weight, setWeight] = useState("");
  const [goal, setGoal] = useState<ProteinGoal>("gain");
  const [meals, setMeals] = useState("4");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sig = [weight, goal, meals].join("|");

  function calculate() {
    const err = numErr(weight, "weightKg");
    if (err) { setError(err); setRes(null); return; }
    setError(null);
    setRes({ sig, goal, p: calcProtein(toolNum(weight), goal, Number(meals)) });
  }

  const stale = !!res && res.sig !== sig;
  const goals: ProteinGoal[] = ["health", "maintain", "gain", "lose"];

  return (
    <div>
      <div className="stl-form">
        <div className="stl-field">
          <label className="stl-label" htmlFor="pro-weight">{tr("وزن", "Weight")}</label>
          <div className="stl-unit">
            <NumberInput id="pro-weight" className="wsearch-newform-name" dir="ltr" limit="weightKg" value={weight} onChange={setWeight} placeholder="75" />
            <span>{tr("کیلوگرم", "kg")}</span>
          </div>
        </div>
        <div className="stl-field">
          <span className="stl-label">{tr("تعداد وعده در روز", "Meals per day")}</span>
          <SegmentedTabs<string>
            ariaLabel={tr("تعداد وعده در روز", "Meals per day")}
            active={meals}
            onChange={setMeals}
            options={["3", "4", "5", "6"].map((v) => ({ value: v, label: v }))}
          />
        </div>
        <div className="stl-field wide">
          <span className="stl-label">{tr("هدف", "Goal")}</span>
          <SegmentedTabs<ProteinGoal>
            ariaLabel={tr("هدف", "Goal")}
            active={goal}
            onChange={setGoal}
            options={goals.map((g) => ({ value: g, label: goalLabel(g) }))}
          />
        </div>
      </div>

      <div className="stl-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={calculate}>{tr("محاسبه پروتئین", "Calculate protein")}</button>
      </div>
      {error && <p className="stl-error" role="alert">{error}</p>}

      {res && (
        <div className={`stl-result${stale ? " stale" : ""}`} aria-live="polite">
          <div className="stl-tiles three">
            <div className="stl-tile">
              <div className="stl-tile-label">{tr("حداقل", "Lower end")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.p.minG, 0)}</span> <small>{tr("گرم", "g")}</small></div>
            </div>
            <div className="stl-tile strong">
              <div className="stl-tile-label">{tr("هدف پیشنهادی در روز", "Suggested daily target")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.p.targetG, 0)}</span> <small>{tr("گرم", "g")}</small></div>
              <div className="stl-tile-note">{goalLabel(res.goal)}</div>
            </div>
            <div className="stl-tile">
              <div className="stl-tile-label">{tr("حداکثر معقول", "Upper end")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.p.maxG, 0)}</span> <small>{tr("گرم", "g")}</small></div>
            </div>
          </div>
          <div className="stl-tile">
            <div className="stl-tile-label">{tr("پروتئین هر وعده", "Protein per meal")}</div>
            <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.p.perMealG, 0)}</span> <small>{tr("گرم", "g")}</small></div>
            <div className="stl-tile-note">
              {tr(
                `با ${res.p.meals} وعده در روز؛ بازه‌ی انتخاب‌شده ${fmtNum(res.p.perKg.minPerKg, 1)} تا ${fmtNum(res.p.perKg.maxPerKg, 1)} گرم به‌ازای هر کیلوگرم وزن`,
                `With ${res.p.meals} meals a day; the chosen range is ${fmtNum(res.p.perKg.minPerKg, 1)} to ${fmtNum(res.p.perKg.maxPerKg, 1)} g per kg of body weight`,
              )}
            </div>
          </div>
          <p className="stl-note">
            {tr(
              "این عددها تخمین‌اند، نه نسخه‌ی پزشکی. اگر مشکل کلیه یا کبد داری، باردار یا شیرده‌ای، یا بیماری خاصی داری، پیش از بالا بردن پروتئین با پزشک مشورت کن.",
              "These numbers are estimates, not medical advice. If you have kidney or liver problems, are pregnant or breastfeeding, or have another condition, talk to a doctor before raising your protein intake.",
            )}
          </p>
        </div>
      )}
    </div>
  );
}
