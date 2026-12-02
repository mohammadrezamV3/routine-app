"use client";

import { useState } from "react";
import { FolderKanban } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { TsSheet } from "@/components/TsSheet";
import { ColorSwatches, errMsg } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { TS_COLORS, TS_NAME_MAX, type TsColor, type TsProject } from "@/lib/timesheet/types";

/**
 * ساخت یا ویرایش پروژه. با groups (گروه‌هایی که کاربر مدیرشونه) و بدون project،
 * بالای فرم بین «شخصی» و «گروهی» انتخاب می‌شه؛ بدون groups فقط groupId داده‌شده (یا شخصی).
 */
export function TsProjectSheet({ groupId = null, groups, project, onClose, onSaved }: { groupId?: string | null; groups?: { id: string; name: string }[]; project?: TsProject | null; onClose: () => void; onSaved: (p: TsProject) => void }) {
  const pickable = !project && !!groups && groups.length > 0;
  const [mode, setMode] = useState<"me" | "group">(groupId ? "group" : "me");
  const [gid, setGid] = useState<string>(groupId ?? groups?.[0]?.id ?? "");
  const [name, setName] = useState(project?.name ?? "");
  const [color, setColor] = useState<TsColor>(project?.color ?? "blue");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!name.trim()) { setErr(tr("اسم پروژه رو بنویس", "Enter a project name")); return; }
    setBusy(true); setErr(null);
    try {
      const r = project ? await tsApi.updateProject(project.id, { name: name.trim(), color }) : await tsApi.createProject({ name: name.trim(), color, groupId: pickable ? (mode === "group" ? gid : null) : groupId });
      onSaved(r.project);
    } catch (e) { setErr(errMsg(e)); setBusy(false); }
  }

  return (
    <TsSheet
      onClose={onClose}
      title={project ? tr("ویرایش پروژه", "Edit project") : tr("پروژه‌ی جدید", "New project")}
      icon={<FolderKanban size={16} />}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
          <span className="ts-spacer" />
          <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy} onClick={save}>
            {busy ? <Spinner size={16} label={null} /> : null}{tr("ذخیره", "Save")}
          </button>
        </>
      }
    >
      {pickable && (
        <>
          <SegmentedTabs<"me" | "group">
            ariaLabel={tr("نوع پروژه", "Project type")}
            active={mode}
            onChange={setMode}
            options={[{ value: "me", label: tr("شخصی", "Personal") }, { value: "group", label: tr("گروهی", "Group") }]}
          />
          {mode === "group" && (
            <div className="ts-field">
              <label htmlFor="tsp-group">{tr("گروه", "Group")}</label>
              <select id="tsp-group" className="wsearch-newform-name" value={gid} onChange={(e) => setGid(e.target.value)}>
                {groups!.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
          )}
        </>
      )}
      <div className="ts-field">
        <label htmlFor="tsp-name">{tr("اسم پروژه", "Project name")}</label>
        <input id="tsp-name" className="wsearch-newform-name" value={name} maxLength={TS_NAME_MAX} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} autoFocus />
      </div>
      <div className="ts-field">
        <span className="ts-label">{tr("رنگ", "Color")}</span>
        <ColorSwatches value={color} onChange={setColor} colors={TS_COLORS} />
      </div>
      {err && <p className="ts-error" role="alert">{err}</p>}
    </TsSheet>
  );
}
