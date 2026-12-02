"use client";

import "./ts-focus.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Minimize2, Square } from "lucide-react";
import { FocusStage } from "@/components/FocusStage";
import { Spinner } from "@/components/Spinner";
import { LiveClock, LiveRing } from "@/components/TsLive";
import { colorVar, errMsg, useMq } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { TS_NOTE_MAX, type TsEntry, type TsToday } from "@/lib/timesheet/types";

type NoteState = "idle" | "saving" | "saved" | "error";
const SAVE_DELAY = 800;

export type TsFocusProps = {
  open: boolean;
  today: TsToday;
  /** element the stage grows from / collapses into (the hero card) */
  getSource: () => Element | null | undefined;
  /** the hero clock element, the big clock flies from/to it */
  getClockSource: () => Element | null | undefined;
  /** user asked to leave (minimize or after stop): parent flips `open` */
  onClose: () => void;
  /** collapse finished */
  onClosed: () => void;
  /** remember the saved note so re-entering before the next reload shows it */
  onNoteSaved: (id: string, note: string) => void;
  initialNote: string | null;
};

// حالت تمرکز تایمر: ساعت درشت وسط صفحه + یادداشت همین جلسه (ذخیره‌ی خودکار) + توقف
export function TsFocus({ open, today, getSource, getClockSource, onClose, onClosed, onNoteSaved, initialNote }: TsFocusProps) {
  // آخرین ثبت در حال اجرا؛ بعد از توقف هم تا پایان جمع‌شدن همون نمایش داده می‌شه
  const snap = useRef<TsEntry | null>(today.running);
  if (today.running) snap.current = today.running;
  const run = snap.current;
  const runId = run?.id ?? "";

  const [note, setNote] = useState(initialNote ?? run?.note ?? "");
  const [status, setStatus] = useState<NoteState>("idle");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const latest = useRef(note);
  const saved = useRef((initialNote ?? run?.note ?? "").trim());
  const timer = useRef<number | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const hideTimer = useRef<number | undefined>(undefined);
  const stopping = useRef(false);
  const live = useRef({ onNoteSaved });
  live.current = { onNoteSaved };
  const desk = useMq("(min-width:1024px)");

  const flush = useCallback((): Promise<void> => {
    window.clearTimeout(timer.current);
    if (!runId) return chain.current;
    chain.current = chain.current.then(async () => {
      const t = latest.current.trim();
      if (t === saved.current) return;
      setStatus("saving");
      try {
        await tsApi.updateEntry(runId, { note: t || null });
        saved.current = t;
        live.current.onNoteSaved(runId, t);
        if (latest.current.trim() === t) {
          setStatus("saved");
          window.clearTimeout(hideTimer.current);
          hideTimer.current = window.setTimeout(() => setStatus((s) => (s === "saved" ? "idle" : s)), 2600);
        }
      } catch { setStatus("error"); }
    });
    return chain.current;
  }, [runId]);

  function onType(v: string) {
    setNote(v); latest.current = v;
    setStatus((s) => (s === "saving" ? s : "idle"));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void flush(); }, SAVE_DELAY);
  }

  // بستن تب/رفتن به پس‌زمینه: آخرین نوشته با keepalive بره
  useEffect(() => {
    const beacon = () => {
      const t = latest.current.trim();
      if (!runId || t === saved.current) return;
      saved.current = t;
      try {
        void fetch(`/api/timesheet/entries/${encodeURIComponent(runId)}`, {
          method: "PATCH", keepalive: true, headers: { "Content-Type": "application/json", "x-arion-request-id": `${Date.now()}-${Math.random().toString(36).slice(2)}` },
          body: JSON.stringify({ note: t || null }),
        });
      } catch { /* ignore */ }
    };
    const vis = () => { if (document.visibilityState === "hidden") beacon(); };
    window.addEventListener("pagehide", beacon);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("pagehide", beacon);
      document.removeEventListener("visibilitychange", vis);
      window.clearTimeout(hideTimer.current);
      void flush();
    };
  }, [runId, flush]);

  // تایمر جای دیگه بسته شد
  useEffect(() => { if (open && !today.running && !stopping.current) onClose(); }, [open, today.running, onClose]);

  // بستن فوری؛ ذخیره‌ی آخرین نوشته پشت صحنه می‌ره و ریلود والد منتظرش می‌مونه
  const minimize = useCallback(() => { void flush(); onClose(); }, [flush, onClose]);

  async function stop() {
    setBusy(true); setErr(null); stopping.current = true;
    try {
      await flush();
      await tsApi.stop();
      onClose();
    } catch (e) { stopping.current = false; setErr(errMsg(e)); setBusy(false); }
  }

  if (!run) return null;
  const groupColor = run.groupId ? today.groups.find((g) => g.id === run.groupId)?.color ?? null : null;
  const near = note.length >= Math.floor(TS_NOTE_MAX * 0.8);

  return (
    <FocusStage open={open} label={tr("حالت تمرکز", "Focus mode")} getSource={getSource} onClose={minimize} onClosed={() => { void chain.current.then(onClosed); }} flies={{ clock: getClockSource }} className="tf-stage">
      <div className="tf-col">
        <div className="tf-bar" data-fx>
          <span className="tf-tag"><i aria-hidden />{tr("حالت تمرکز", "Focus mode")}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={minimize} disabled={busy}>
            <Minimize2 size={15} aria-hidden />{tr("کوچیک کن", "Minimize")}
          </button>
        </div>

        <div className="tf-what" data-fx>
          <h2 className="tf-title">{run.title}</h2>
          <div className="tf-chips">
            {run.groupName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(groupColor) }}><i aria-hidden />{run.groupName}</span>}
            {run.projectName && <span className="ts-chip" style={{ ["--c" as string]: colorVar(run.projectColor) }}><i aria-hidden />{run.projectName}</span>}
            {run.routineTitle && <span className="ts-chip is-plain">{tr("از روتین", "Routine")}: {run.routineTitle}</span>}
          </div>
        </div>

        <div className="tf-clockwrap" data-fly="clock"><LiveClock run={today.running ?? run} /></div>

        <div className="tf-ring" data-fx><div className="tf-breath"><LiveRing today={today} size={desk ? 132 : 108} /></div></div>

        <div className="tf-note" data-fx>
          <label className="tf-notelabel" htmlFor="tf-note">{tr("یادداشت این جلسه", "Notes for this session")}</label>
          <textarea
            id="tf-note" className="wsearch-newform-name tf-textarea" rows={4} value={note} maxLength={TS_NOTE_MAX}
            placeholder={tr("هرچی به ذهنت میاد همین‌جا بنویس", "Jot down whatever comes to mind")}
            onChange={(e) => onType(e.target.value)} onBlur={() => { void flush(); }}
          />
          <div className="tf-notefoot" aria-live="polite">
            <span className={`tf-status is-${status}`}>
              {status === "saving" && <><Spinner size={12} label={null} />{tr("داره ذخیره می‌شه", "Saving")}</>}
              {status === "saved" && <><Check size={13} aria-hidden />{tr("ذخیره شد", "Saved")}</>}
              {status === "error" && <>{tr("ذخیره نشد، دوباره امتحان می‌کنم", "Could not save, will retry")}</>}
            </span>
            {near && <span className="tf-count ts-num">{note.length}/{TS_NOTE_MAX}</span>}
          </div>
        </div>

        {err && <p className="ts-error" role="alert">{err}</p>}
        <div className="tf-act" data-fx>
          <button type="button" className={`btn btn-danger btn-lg${busy ? " is-loading" : ""}`} disabled={busy} onClick={stop}>
            {busy ? <Spinner size={18} label={null} /> : <Square size={16} fill="currentColor" aria-hidden />}{tr("توقف و ذخیره", "Stop and save")}
          </button>
        </div>
      </div>
    </FocusStage>
  );
}
