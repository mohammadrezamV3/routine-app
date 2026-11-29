"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { TsSheet } from "./TsSheet";
import { TimeInput } from "./TimeInput";
import { Spinner } from "./Spinner";
import { dayLabel } from "@/lib/timesheet/timeUi";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { errMsg } from "@/lib/timesheet/timerStore";
import { clockOf, sequenceIso } from "@/lib/timesheet/timeUtil";
import type { TsWorkDay } from "@/lib/timesheet/types";

// ویرایش دستی یک روز کاری: ورود، خروج، استراحت‌ها و یادداشت
export function TsWorkSheet({ day, work, onClose, onSaved }: { day: string; work: TsWorkDay | null; onClose: () => void; onSaved: (w: TsWorkDay | null) => void }) {
  const [cin, setCin] = useState(work?.clockIn ? clockOf(work.clockIn) : "");
  const [cout, setCout] = useState(work?.clockOut ? clockOf(work.clockOut) : "");
  const [brks, setBrks] = useState<{ a: string; b: string }[]>((work?.breaks ?? []).map((b) => ({ a: clockOf(b.startedAt), b: b.endedAt ? clockOf(b.endedAt) : "" })));
  const [note, setNote] = useState(work?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setErr(null);
    if (!cin) return setErr(tr("ساعت ورود رو بنویس", "Enter the clock-in time"));
    const clocks = [cin, ...brks.flatMap((b) => [b.a, b.b || ""]), cout];
    if ([cin, ...brks.map((b) => b.a)].some((c) => !/^\d{1,2}:\d{2}$/.test(c))) return setErr(tr("ساعت‌ها درست نیستن", "Some times are invalid"));
    const iso = sequenceIso(day, clocks);
    if (!iso[0]) return setErr(tr("ساعت ورود درست نیست", "Clock-in is invalid"));
    const breaks = brks.map((_, i) => ({ startedAt: iso[1 + i * 2]!, endedAt: brks[i].b ? iso[2 + i * 2] : null }));
    if (breaks.some((b) => !b.startedAt)) return setErr(tr("ساعت استراحت درست نیست", "A break time is invalid"));
    setBusy(true);
    try {
      const w = await tsApi.saveWorkDay(day, { clockIn: iso[0], clockOut: cout ? iso[iso.length - 1] : null, note: note.trim() || null, breaks });
      onSaved(w);
    } catch (e) { setErr(errMsg(e, tr("ذخیره نشد", "Could not save"))); }
    setBusy(false);
  };
  const del = async () => {
    if (!confirmDel) { setConfirmDel(true); return; }
    setBusy(true);
    try { await tsApi.deleteWorkDay(day); onSaved(null); } catch (e) { setErr(errMsg(e, tr("حذف نشد", "Could not delete"))); }
    setBusy(false);
  };

  return (
    <TsSheet open onClose={onClose} title={dayLabel(day)}
      footer={<>
        {work && <button type="button" className="btn btn-danger tst-foot-start" onClick={del} disabled={busy}>{confirmDel ? tr("مطمئنی؟ حذف", "Sure? Delete") : tr("حذف روز", "Delete day")}</button>}
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
        <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} onClick={save} disabled={busy}>{busy && <Spinner size={14} />}{tr("ذخیره", "Save")}</button>
      </>}>
      <div className="tst-row2">
        <label className="tst-field"><span>{tr("ورود", "Clock in")}</span><TimeInput value={cin} onChange={setCin} /></label>
        <label className="tst-field"><span>{tr("خروج", "Clock out")}</span><TimeInput value={cout} onChange={setCout} /></label>
      </div>
      <div className="tst-field">
        <span>{tr("استراحت‌ها", "Breaks")}</span>
        {brks.map((b, i) => (
          <div key={i} className="tst-brkrow">
            <TimeInput value={b.a} onChange={(v) => setBrks(brks.map((x, j) => (j === i ? { ...x, a: v } : x)))} />
            <TimeInput value={b.b} onChange={(v) => setBrks(brks.map((x, j) => (j === i ? { ...x, b: v } : x)))} />
            <button type="button" className="btn btn-ghost btn-icon" aria-label={tr("حذف استراحت", "Remove break")} onClick={() => setBrks(brks.filter((_, j) => j !== i))}><X size={16} /></button>
          </div>
        ))}
        <button type="button" className="btn btn-outline btn-sm tst-addbrk" onClick={() => setBrks([...brks, { a: "", b: "" }])}><Plus size={14} />{tr("استراحت", "Break")}</button>
      </div>
      <label className="tst-field"><span>{tr("یادداشت", "Note")}</span>
        <textarea className="wsearch-newform-name" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {err && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{err}</div>}
    </TsSheet>
  );
}
