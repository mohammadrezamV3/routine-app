"use client";

import { useState } from "react";
import { FolderKanban } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { TsSheet } from "@/components/TsSheet";
import { ColorSwatches, errMsg } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { TS_COLORS, TS_NAME_MAX, type TsColor, type TsProject } from "@/lib/timesheet/types";

// ساخت یا ویرایش پروژه (شخصی یا برای یک گروه)
export function TsProjectSheet({ groupId, project, onClose, onSaved }: { groupId: string | null; project?: TsProject | null; onClose: () => void; onSaved: (p: TsProject) => void }) {
  const [name, setName] = useState(project?.name ?? "");
  const [color, setColor] = useState<TsColor>(project?.color ?? "blue");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!name.trim()) { setErr(tr("اسم پروژه رو بنویس", "Enter a project name")); return; }
    setBusy(true); setErr(null);
    try {
      const r = project ? await tsApi.updateProject(project.id, { name: name.trim(), color }) : await tsApi.createProject({ name: name.trim(), color, groupId });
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
