"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { tsColorVar } from "@/lib/timesheet/ui";
import { TS_COLORS, type TsCategory, type TsColor } from "@/lib/timesheet/types";

// مدیریت دسته‌ها (درون پنجره‌ی کار): افزودن، تغییر نام و رنگ، حذف (بایگانی)
export function TsCategoryManager({ categories, onChange }: { categories: TsCategory[]; onChange: (list: TsCategory[]) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<TsColor>("violet");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const active = categories.filter((c) => !c.archived);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const add = () => {
    const n = name.trim();
    if (!n) return;
    void run(async () => { const c = await tsApi.createCategory({ name: n, color }); onChange([...categories, c]); setName(""); });
  };
  const rename = (c: TsCategory, v: string) => {
    const n = v.trim();
    if (!n || n === c.name) return;
    void run(async () => { const u = await tsApi.updateCategory(c.id, { name: n }); onChange(categories.map((x) => (x.id === c.id ? { ...x, ...u } : x))); });
  };
  const recolor = (c: TsCategory) => {
    const next = TS_COLORS[(TS_COLORS.indexOf(c.color) + 1) % TS_COLORS.length];
    void run(async () => { const u = await tsApi.updateCategory(c.id, { color: next }); onChange(categories.map((x) => (x.id === c.id ? { ...x, ...u } : x))); });
  };
  const remove = (c: TsCategory) => void run(async () => { await tsApi.deleteCategory(c.id); onChange(categories.filter((x) => x.id !== c.id)); });

  return (
    <div className="ts-catman">
      <ul className="ts-catman-list">
        {active.map((c) => (
          <li key={c.id}>
            <button type="button" className="ts-catman-sw" style={{ ["--c" as string]: tsColorVar(c.color) }} onClick={() => recolor(c)} aria-label={tr("تغییر رنگ", "Change color")} />
            <input className="wsearch-newform-name" defaultValue={c.name} maxLength={40} onBlur={(e) => rename(c, e.target.value)} aria-label={tr("نام دسته", "Category name")} />
            <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => remove(c)} aria-label={tr("حذف دسته", "Delete category")}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      <div className="ts-catman-new">
        <input className="wsearch-newform-name" value={name} maxLength={40} placeholder={tr("نام دسته‌ی تازه", "New category")} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <button type="button" className="btn btn-tonal btn-icon" onClick={add} disabled={busy || !name.trim()} aria-label={tr("افزودن دسته", "Add category")}>{busy ? <Spinner size={16} /> : <Plus size={18} />}</button>
      </div>
      <div className="ts-colorsw" role="group" aria-label={tr("رنگ", "Color")}>
        {TS_COLORS.map((k) => <button key={k} type="button" className={color === k ? "is-on" : ""} style={{ ["--c" as string]: tsColorVar(k) }} onClick={() => setColor(k)} aria-label={k} aria-pressed={color === k} />)}
      </div>
      {err && <div className="ts-error" role="alert">{err}</div>}
    </div>
  );
}
