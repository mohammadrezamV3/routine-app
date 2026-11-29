"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Download, FolderKanban } from "lucide-react";
import { TsWorkClock } from "./TsWorkClock";
import { TsWorkMonth } from "./TsWorkMonth";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { errMsg, useTsBase } from "@/lib/timesheet/timerStore";
import { addDays, jalaliMonthRange, jalaliOf, liveWork, shiftJalaliMonth, todayIso, weekStart, fmtHM } from "@/lib/timesheet/timeUtil";
import type { TsSettings, TsWorkDay } from "@/lib/timesheet/types";

const TsWorkSheet = dynamic(() => import("./TsWorkSheet").then((m) => m.TsWorkSheet), { ssr: false });
const TsProjectManager = dynamic(() => import("./TsProjectManager").then((m) => m.TsProjectManager), { ssr: false });

const DEFAULT_SETTINGS = { standardDayMin: 480, workDays: [0, 1, 2, 3, 4] } as Pick<TsSettings, "standardDayMin" | "workDays">;

export function TsWorkTab() {
  const base = useTsBase();
  const today = base.today || todayIso();
  const [ym, setYm] = useState(() => { const j = jalaliOf(todayIso()); return { jy: j[0], jm: j[1] }; });
  const [month, setMonth] = useState<TsWorkDay[] | null>(null);
  const [week, setWeek] = useState<TsWorkDay[]>([]);
  const [todayWork, setTodayWork] = useState<TsWorkDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [projects, setProjects] = useState(false);
  const noteTimer = useRef<number | null>(null);
  const [note, setNote] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);

  const range = jalaliMonthRange(ym.jy, ym.jm);
  const settings = { ...DEFAULT_SETTINGS, ...(base.settings ?? {}) } as TsSettings;

  const loadToday = useCallback(() => {
    const t = todayIso();
    tsApi.work(t, t).then((r) => { const w = r[0] ?? null; setTodayWork(w); setNote(w?.note ?? ""); }).catch((e) => setError(errMsg(e, tr("خوندن انجام نشد", "Could not load"))));
    const ws = weekStart(t);
    tsApi.work(ws, addDays(ws, 6)).then(setWeek).catch(() => {});
  }, []);
  const loadMonth = useCallback(() => {
    setMonth(null);
    tsApi.work(range.from, range.to).then(setMonth).catch((e) => { setError(errMsg(e, tr("خوندن انجام نشد", "Could not load"))); setMonth([]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to]);
  useEffect(() => { loadToday(); }, [loadToday]);
  useEffect(() => { loadMonth(); }, [loadMonth]);

  const replace = (list: TsWorkDay[] | null, w: TsWorkDay) => (list ? [...list.filter((x) => x.day !== w.day), w].sort((a, b) => a.day.localeCompare(b.day)) : list);
  const onClock = (w: TsWorkDay) => {
    setTodayWork(w); setNote(w.note ?? "");
    setMonth((m) => (w.day >= range.from && w.day <= range.to ? replace(m, w) : m));
    setWeek((m) => replace(m, w) ?? []);
  };
  const saveNote = (v: string) => {
    if (!todayWork?.clockIn) return;
    if (noteTimer.current) window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(async () => {
      try {
        const w = await tsApi.saveWorkDay(todayWork.day, { clockIn: todayWork.clockIn, clockOut: todayWork.clockOut, note: v.trim() || null, breaks: todayWork.breaks.map((b) => ({ startedAt: b.startedAt, endedAt: b.endedAt })) });
        onClock(w); setNoteSaved(true); window.setTimeout(() => setNoteSaved(false), 1500);
      } catch (e) { setError(errMsg(e, tr("ذخیره نشد", "Could not save"))); }
    }, 700);
  };
  const weekNet = week.reduce((s, w) => s + (w.day === todayWork?.day ? liveWork(todayWork, settings.standardDayMin).net : w.netMin), 0);
  const editing = edit ? (month?.find((w) => w.day === edit) ?? (edit === today ? todayWork : null)) ?? null : null;

  return (
    <div className="tst-tab">
      {error && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{error}</div>}
      <TsWorkClock work={todayWork} standardDayMin={settings.standardDayMin} projects={base.projects} onChange={onClock} />
      <div className="tst-card tst-note">
        <label className="tst-field"><span>{tr("یادداشت امروز", "Today's note")}{noteSaved && <em className="tst-saved"> {tr("ذخیره شد", "Saved")}</em>}</span>
          <textarea className="wsearch-newform-name" rows={2} maxLength={500} value={note} disabled={!todayWork?.clockIn}
            placeholder={todayWork?.clockIn ? tr("چی کار کردی؟", "What did you work on?") : tr("بعد از ثبت ورود می‌تونی بنویسی", "Available after clock in")}
            onChange={(e) => { setNote(e.target.value); saveNote(e.target.value); }} />
        </label>
        <div className="tst-kpis"><div><b dir="ltr">{fmtHM(weekNet)}</b><span>{tr("جمع این هفته", "This week")}</span></div></div>
      </div>
      <div className="tst-actions">
        <button type="button" className="btn btn-outline" onClick={() => setProjects(true)}><FolderKanban size={16} />{tr("پروژه‌ها", "Projects")}</button>
        <a className="btn btn-outline" href={tsApi.exportUrl("work", range.from, range.to)} download><Download size={16} />{tr("خروجی ساعت کاری", "Export timesheet")}</a>
        <a className="btn btn-outline" href={tsApi.exportUrl("time", range.from, range.to)} download><Download size={16} />{tr("خروجی زمان فعالیت‌ها", "Export time log")}</a>
      </div>
      {month == null ? <div className="tst-loading"><Spinner size={22} /></div> : (
        <TsWorkMonth jy={ym.jy} jm={ym.jm} onShift={(d) => setYm(shiftJalaliMonth(ym.jy, ym.jm, d))} days={month} settings={settings} onOpenDay={setEdit} />
      )}
      {edit && <TsWorkSheet key={edit} day={edit} work={editing} onClose={() => setEdit(null)} onSaved={(w) => {
        if (w) { setMonth((m) => replace(m, w)); if (w.day === today) { setTodayWork(w); setNote(w.note ?? ""); } }
        else { setMonth((m) => m?.filter((x) => x.day !== edit) ?? m); if (edit === today) setTodayWork(null); }
        setEdit(null); loadToday();
      }} />}
      {projects && <TsProjectManager onClose={() => setProjects(false)} />}
    </div>
  );
}
