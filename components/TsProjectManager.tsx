"use client";

import { useEffect, useState } from "react";
import { Archive, Plus } from "lucide-react";
import { TsSheet } from "./TsSheet";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { errMsg, refreshTsBase } from "@/lib/timesheet/timerStore";
import { colorVar } from "@/lib/timesheet/timeUtil";
import { TS_COLORS, type TsColor, type TsProject } from "@/lib/timesheet/types";

function Swatches({ value, onChange }: { value: TsColor; onChange: (c: TsColor) => void }) {
  return (
    <div className="tst-swatches" role="radiogroup" aria-label={tr("رنگ", "Color")}>
      {TS_COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} className={`tst-swatch${value === c ? " is-on" : ""}`} style={{ "--c": colorVar(c) } as React.CSSProperties} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}

// ساخت، تغییر نام، رنگ و بایگانی پروژه‌ها
export function TsProjectManager({ onClose, onChanged }: { onClose: () => void; onChanged?: () => void }) {
  const [list, setList] = useState<TsProject[] | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<TsColor>("blue");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = () => tsApi.projects().then((r) => setList(r.filter((p) => !p.archived))).catch((e) => { setErr(errMsg(e, tr("خوندن انجام نشد", "Could not load"))); setList([]); });
  useEffect(() => { void load(); }, []);
  const changed = () => { void refreshTsBase(); onChanged?.(); };
  const wrap = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await fn(); await load(); changed(); } catch (e) { setErr(errMsg(e, tr("انجام نشد", "Failed"))); }
    setBusy(false);
  };
  const add = () => { const n = name.trim(); if (!n) return; void wrap(async () => { await tsApi.createProject({ name: n, color }); setName(""); }); };

  return (
    <TsSheet open onClose={onClose} title={tr("پروژه‌ها", "Projects")} footer={<button type="button" className="btn btn-primary" onClick={onClose}>{tr("بستن", "Done")}</button>}>
      <div className="tst-field">
        <span>{tr("پروژه‌ی تازه", "New project")}</span>
        <div className="tst-brkrow">
          <input className="wsearch-newform-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} placeholder={tr("نام پروژه", "Project name")} />
          <button type="button" className={`btn btn-primary btn-icon${busy ? " is-loading" : ""}`} onClick={add} disabled={busy || !name.trim()} aria-label={tr("افزودن", "Add")}><Plus size={16} /></button>
        </div>
        <Swatches value={color} onChange={setColor} />
      </div>
      {list == null ? <div className="tst-loading"><Spinner size={20} /></div> : list.length === 0 ? <div className="tst-empty">{tr("هنوز پروژه‌ای نداری", "No projects yet")}</div> : (
        <ul className="tst-projlist">
          {list.map((p) => (
            <li key={p.id}>
              <div className="tst-brkrow">
                <button type="button" className="tst-dotbtn" style={{ "--c": colorVar(p.color) } as React.CSSProperties} aria-label={tr("تغییر رنگ", "Change color")} aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)} />
                <input className="wsearch-newform-name" defaultValue={p.name} maxLength={60} aria-label={tr("نام پروژه", "Project name")}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.name) void wrap(() => tsApi.updateProject(p.id, { name: v })); else e.target.value = p.name; }} />
                <button type="button" className="btn btn-ghost btn-icon" disabled={busy} aria-label={tr("بایگانی", "Archive")} title={tr("بایگانی", "Archive")} onClick={() => void wrap(() => tsApi.deleteProject(p.id))}><Archive size={16} /></button>
              </div>
              {open === p.id && <Swatches value={p.color} onChange={(c) => void wrap(() => tsApi.updateProject(p.id, { color: c }))} />}
            </li>
          ))}
        </ul>
      )}
      {err && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{err}</div>}
    </TsSheet>
  );
}
