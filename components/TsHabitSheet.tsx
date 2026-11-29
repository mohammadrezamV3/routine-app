"use client";

import { useEffect, useState } from "react";
import { NumberInput } from "@/components/NumberInput";
import { Spinner } from "@/components/Spinner";
import { TsSheet } from "@/components/TsSheet";
import { isEn, tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { habitIcon, HABIT_ICON_KEYS } from "@/lib/timesheet/habitIcons";
import { tsColorVar } from "@/lib/timesheet/ui";
import { TS_COLORS, type TsCategory, type TsColor, type TsHabit } from "@/lib/timesheet/types";

const WD_FA = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const WD_EN = ["Sa", "Su", "Mo", "Tu", "We", "Th", "Fr"];

// ساخت و ویرایش عادت
export function TsHabitSheet({ open, onClose, habit, categories, onSaved }: { open: boolean; onClose: () => void; habit: TsHabit | null; categories: TsCategory[]; onSaved: (h: TsHabit) => void }) {
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [icon, setIcon] = useState("flame");
  const [color, setColor] = useState<TsColor>("green");
  const [days, setDays] = useState<number[]>([]);
  const [target, setTarget] = useState("7");
  const [targetTouched, setTargetTouched] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const en = isEn();

  useEffect(() => {
    if (!open) return;
    setName(habit?.name ?? ""); setGoal(habit?.goal ?? ""); setIcon(habit?.icon ?? "flame"); setColor(habit?.color ?? "green");
    setDays(habit?.days ?? []); setTarget(String(habit?.targetPerWeek ?? 7)); setTargetTouched(!!habit); setCategoryId(habit?.categoryId ?? "");
    setErr(null); setBusy(false);
  }, [open, habit]);

  const toggleDay = (i: number) => {
    setDays((a) => {
      const n = a.includes(i) ? a.filter((x) => x !== i) : [...a, i].sort();
      if (!targetTouched) setTarget(String(n.length || 7));
      return n;
    });
  };

  const save = async () => {
    const n = name.trim();
    if (!n) { setErr(tr("اسم عادت رو بنویس", "Write the habit name")); return; }
    setBusy(true); setErr(null);
    const body = { name: n, goal: goal.trim() || null, icon, color, days, targetPerWeek: Math.max(1, Math.min(7, Number(target) || 7)), categoryId: categoryId || null };
    try {
      const h = habit ? await tsApi.updateHabit(habit.id, body) : await tsApi.createHabit(body);
      onSaved(h); onClose();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  return (
    <TsSheet open={open} onClose={onClose} title={habit ? tr("ویرایش عادت", "Edit habit") : tr("عادت جدید", "New habit")}
      footer={<><span className="ts-spacer" /><button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button><button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy} onClick={save}>{busy && <Spinner size={16} />}{habit ? tr("ذخیره", "Save") : tr("افزودن عادت", "Add habit")}</button></>}>
      <div className="ts-field">
        <label htmlFor="tsh-name">{tr("اسم عادت", "Habit name")}</label>
        <input id="tsh-name" className="wsearch-newform-name" value={name} maxLength={60} autoFocus={!habit} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }} placeholder={tr("مثلا: مطالعه", "e.g. Reading")} />
      </div>
      <div className="ts-field">
        <label htmlFor="tsh-goal">{tr("هدف", "Goal")}</label>
        <input id="tsh-goal" className="wsearch-newform-name" value={goal} maxLength={120} onChange={(e) => setGoal(e.target.value)} placeholder={tr("مثلا: 20 صفحه", "e.g. 20 pages")} />
      </div>
      <div className="ts-field">
        <label>{tr("آیکون", "Icon")}</label>
        <div className="ts-icons" role="group" aria-label={tr("آیکون", "Icon")}>
          {HABIT_ICON_KEYS.map((k) => { const I = habitIcon(k); return <button key={k} type="button" className={icon === k ? "is-on" : ""} onClick={() => setIcon(k)} aria-label={k} aria-pressed={icon === k} style={{ ["--c" as string]: tsColorVar(color) }}><I size={18} /></button>; })}
        </div>
      </div>
      <div className="ts-field">
        <label>{tr("رنگ", "Color")}</label>
        <div className="ts-colorsw" role="group" aria-label={tr("رنگ", "Color")}>
          {TS_COLORS.map((k) => <button key={k} type="button" className={color === k ? "is-on" : ""} style={{ ["--c" as string]: tsColorVar(k) }} onClick={() => setColor(k)} aria-label={k} aria-pressed={color === k} />)}
        </div>
      </div>
      <div className="ts-field">
        <label>{tr("روزهای هفته (هیچ‌کدوم = هر روز)", "Weekdays (none = every day)")}</label>
        <div className="ts-daychips" role="group" aria-label={tr("روزهای هفته", "Weekdays")}>
          {(en ? WD_EN : WD_FA).map((w, i) => <button key={i} type="button" className={`ts-daychip${days.includes(i) ? " is-on" : ""}`} aria-pressed={days.includes(i)} onClick={() => toggleDay(i)}>{w}</button>)}
        </div>
      </div>
      <div className="ts-field-row">
        <div className="ts-field"><label>{tr("هدف در هفته (بار)", "Target per week")}</label><NumberInput className="wsearch-newform-name" value={target} onChange={(v) => { setTarget(v); setTargetTouched(true); }} min={1} max={7} /></div>
        <div className="ts-field">
          <label htmlFor="tsh-cat">{tr("دسته", "Category")}</label>
          <select id="tsh-cat" className="wsearch-newform-name" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{tr("بدون دسته", "No category")}</option>
            {categories.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>
      {err && <div className="ts-error" role="alert">{err}</div>}
    </TsSheet>
  );
}
