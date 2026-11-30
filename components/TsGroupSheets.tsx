"use client";

import { useState } from "react";
import { KeyRound, Users } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { TsSheet } from "@/components/TsSheet";
import { ColorSwatches, errMsg } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { TS_COLORS, TS_NAME_MAX, type TsColor } from "@/lib/timesheet/types";

export function TsGroupCreateSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<TsColor>("green");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save() {
    if (!name.trim()) { setErr(tr("اسم گروه رو بنویس", "Enter a group name")); return; }
    setBusy(true); setErr(null);
    try { const r = await tsApi.createGroup({ name: name.trim(), color }); onCreated(r.group.id); } catch (e) { setErr(errMsg(e)); setBusy(false); }
  }
  return (
    <TsSheet
      onClose={onClose}
      title={tr("ساخت گروه", "Create group")}
      icon={<Users size={16} />}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
          <span className="ts-spacer" />
          <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy} onClick={save}>
            {busy ? <Spinner size={16} label={null} /> : null}{tr("ساخت گروه", "Create group")}
          </button>
        </>
      }
    >
      <div className="ts-field">
        <label htmlFor="tsg-name">{tr("اسم گروه", "Group name")}</label>
        <input id="tsg-name" className="wsearch-newform-name" value={name} maxLength={TS_NAME_MAX} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} autoFocus />
      </div>
      <div className="ts-field">
        <span className="ts-label">{tr("رنگ", "Color")}</span>
        <ColorSwatches value={color} onChange={setColor} colors={TS_COLORS} />
      </div>
      {err && <p className="ts-error" role="alert">{err}</p>}
    </TsSheet>
  );
}

export function TsGroupJoinSheet({ onClose, onJoined }: { onClose: () => void; onJoined: (id: string) => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function join() {
    const c = code.trim();
    if (!c) { setErr(tr("کد دعوت رو بنویس", "Enter the invite code")); return; }
    setBusy(true); setErr(null);
    try { const r = await tsApi.joinGroup(c); onJoined(r.group.id); } catch (e) { setErr(errMsg(e)); setBusy(false); }
  }
  return (
    <TsSheet
      onClose={onClose}
      title={tr("پیوستن با کد", "Join with code")}
      icon={<KeyRound size={16} />}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
          <span className="ts-spacer" />
          <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy} onClick={join}>
            {busy ? <Spinner size={16} label={null} /> : null}{tr("پیوستن", "Join")}
          </button>
        </>
      }
    >
      <div className="ts-field">
        <label htmlFor="tsg-code">{tr("کد دعوت", "Invite code")}</label>
        <input id="tsg-code" className="wsearch-newform-name ts-codefield" dir="ltr" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter") join(); }} autoFocus />
      </div>
      {err && <p className="ts-error" role="alert">{err}</p>}
    </TsSheet>
  );
}
