"use client";

import "./ts-sheet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, CornerDownLeft, Flag, Hash, Timer, Zap } from "lucide-react";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { isEn, tr } from "@/lib/i18n";
import { fmtClock, fmtClockEnd, jalaliLabel } from "@/lib/timesheet/planUtil";
import { parseQuick } from "@/lib/timesheet/quickParse";
import type { TsTaskInput } from "@/lib/timesheet/client";
import type { TsCategory } from "@/lib/timesheet/types";
import { tsColorVar } from "@/lib/timesheet/ui";
import { fmtDur } from "@/lib/timesheet/format";

// نوار فرمان افزودن سریع (Ctrl/Cmd K): جمله‌ی طبیعی را تحلیل می‌کند و پیش‌نمایش زنده می‌دهد
export function TsQuickAdd({ open, onClose, day, today, categories, onCreate, onMore }: {
  open: boolean; onClose: () => void; day: string; today: string; categories: TsCategory[];
  onCreate: (input: TsTaskInput) => Promise<void>; onMore: (preset: TsTaskInput) => void;
}) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<Bar onClose={onClose} day={day} today={today} categories={categories} onCreate={onCreate} onMore={onMore} />, document.body);
}

function Bar({ onClose, day, today, categories, onCreate, onMore }: Omit<Parameters<typeof TsQuickAdd>[0], "open">) {
  useLockBodyScroll();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const en = isEn();
  useEffect(() => { ref.current?.focus(); }, []);
  const parsed = useMemo(() => parseQuick(text, { today: day, categories: categories.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name })) }), [text, day, categories]);
  const cat = categories.find((c) => c.id === parsed.categoryId);
  const toInput = (): TsTaskInput => ({
    title: parsed.title, day: parsed.day ?? day, startMin: parsed.startMin, endMin: parsed.startMin != null ? (parsed.endMin ?? parsed.startMin + (parsed.estimateMin || 30)) : null,
    categoryId: parsed.categoryId, priority: parsed.priority ?? 1, estimateMin: parsed.estimateMin,
  });
  const submit = async (more: boolean) => {
    if (!parsed.title) return;
    if (more) { onClose(); onMore(toInput()); return; }
    setBusy(true); setErr(null);
    try { await onCreate(toInput()); onClose(); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const prio = parsed.priority;
  return (
    <>
      <div className="modal-overlay open ts-ov" onClick={onClose} />
      <div className="ts-qa" role="dialog" aria-modal="true" aria-label={tr("افزودن سریع", "Quick add")} dir={en ? "ltr" : "rtl"}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
        <div className="ts-qa-row">
          <Zap size={18} className="ts-qa-ico" />
          <input ref={ref} className="ts-qa-input" value={text} maxLength={200} disabled={busy}
            placeholder={tr("مثلا: جلسه با تیم فردا 10 تا 11:30 #کار !زیاد ~45", "e.g. team sync tomorrow 10-11:30 #work !high ~45")}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(e.altKey || e.shiftKey); } }} />
          <button type="button" className="btn btn-primary btn-icon" disabled={busy || !parsed.title} onClick={() => submit(false)} aria-label={tr("افزودن", "Add")}><CornerDownLeft size={18} /></button>
        </div>
        <div className="ts-qa-prev" aria-live="polite">
          {parsed.title ? <span className="ts-chip is-plain">{parsed.title}</span> : <span className="ts-hint">{tr("عنوان، روز، ساعت، #دسته، !اولویت و ~دقیقه رو بنویس", "Type a title, day, time, #category, !priority and ~minutes")}</span>}
          {(parsed.day || text) && parsed.title && <span className="ts-chip is-plain ts-num"><CalendarClock />{jalaliLabel(parsed.day ?? day, en)}{(parsed.day ?? day) === today ? ` · ${tr("امروز", "Today")}` : ""}</span>}
          {parsed.startMin != null && <span className="ts-chip is-plain ts-num"><CalendarClock />{fmtClock(parsed.startMin)}-{fmtClockEnd(parsed.endMin ?? parsed.startMin + (parsed.estimateMin || 30))}</span>}
          {cat && <span className="ts-chip" style={{ ["--c" as string]: tsColorVar(cat.color) }}><Hash />{cat.name}</span>}
          {prio != null && <span className={`ts-chip ${prio === 2 ? "is-bad" : "is-plain"}`}><Flag />{prio === 2 ? tr("زیاد", "High") : prio === 1 ? tr("متوسط", "Medium") : tr("کم", "Low")}</span>}
          {parsed.estimateMin != null && <span className="ts-chip is-plain ts-num"><Timer />{fmtDur(parsed.estimateMin)}</span>}
        </div>
        <div className="ts-qa-foot"><span className="ts-hint">Enter {tr("افزودن", "add")} · Alt+Enter {tr("گزینه‌های بیشتر", "more options")} · Esc {tr("بستن", "close")}</span></div>
        {err && <div className="ts-error" role="alert">{err}</div>}
      </div>
    </>
  );
}
