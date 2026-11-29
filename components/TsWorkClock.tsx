"use client";

import { useState } from "react";
import { LogIn, LogOut, Coffee, Play } from "lucide-react";
import { GradientRing, RING_AMBER, RING_GREEN } from "./GradientRing";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { errMsg, useNow } from "@/lib/timesheet/timerStore";
import { clockOf, colorVar, fmtHM, fmtHMS, liveWork } from "@/lib/timesheet/timeUtil";
import type { TsProject, TsWorkDay } from "@/lib/timesheet/types";

type Action = "in" | "out" | "break_start" | "break_end";

// کنترل بزرگ ورود/خروج: یک دکمه‌ی اصلی که با وضعیت عوض می‌شه (ورود، شروع استراحت، پایان استراحت) و خروج جدا
export function TsWorkClock({ work, standardDayMin, projects, onChange }: { work: TsWorkDay | null; standardDayMin: number; projects: TsProject[]; onChange: (w: TsWorkDay) => void }) {
  const state = liveWork(work, standardDayMin).state;
  const now = useNow(state === "working" || state === "break");
  const lv = liveWork(work, standardDayMin, now);
  const [busy, setBusy] = useState<Action | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const act = async (a: Action) => {
    setBusy(a); setErr(null);
    try { onChange(await tsApi.clock(a)); } catch (e) { setErr(errMsg(e, tr("انجام نشد", "Failed"))); }
    setBusy(null);
  };
  const main: { a: Action; label: string; icon: React.ReactNode } =
    lv.state === "working" ? { a: "break_start", label: tr("شروع استراحت", "Start break"), icon: <Coffee size={18} /> }
      : lv.state === "break" ? { a: "break_end", label: tr("پایان استراحت", "End break"), icon: <Play size={18} /> }
        : lv.state === "done" ? { a: "in", label: tr("ورود دوباره", "Clock in again"), icon: <LogIn size={18} /> }
          : { a: "in", label: tr("ثبت ورود", "Clock in"), icon: <LogIn size={18} /> };
  const pct = standardDayMin > 0 ? lv.net / standardDayMin : 0;
  const projTotals = Object.entries(work?.projectMin ?? {}).filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]);
  const maxProj = Math.max(1, ...projTotals.map(([, m]) => m));
  const status = lv.state === "working" ? tr("سر کاری", "Working") : lv.state === "break" ? tr("در استراحت", "On break") : lv.state === "done" ? tr("امروز تموم شد", "Day finished") : tr("هنوز وارد نشدی", "Not clocked in");

  return (
    <section className="tst-card tst-clock" data-state={lv.state}>
      <GradientRing value={Math.min(1, pct)} size={196} stroke={10} grad={lv.overtime > 0 ? RING_AMBER : RING_GREEN} className="tst-clock-ring">
        <span className="tst-clock-center">
          <b dir="ltr" className="tst-clock-net">{fmtHMS(lv.net * 60)}</b>
          <span>{status}</span>
        </span>
      </GradientRing>
      <div className="tst-clock-side">
        <div className="tst-kpis">
          <div><b dir="ltr">{work?.clockIn ? clockOf(work.clockIn) : "--:--"}</b><span>{tr("ورود", "In")}</span></div>
          <div><b dir="ltr">{work?.clockOut ? clockOf(work.clockOut) : "--:--"}</b><span>{tr("خروج", "Out")}</span></div>
          <div><b dir="ltr">{fmtHM(lv.brk)}</b><span>{tr("استراحت", "Breaks")}</span></div>
        </div>
        {lv.overtime > 0
          ? <div className="tst-ot is-on" role="status">{tr("اضافه‌کار", "Overtime")} <b dir="ltr">+{fmtHM(lv.overtime)}</b></div>
          : <div className="tst-ot" role="status">{tr("تا پایان ساعت کاری", "Until standard day")} <b dir="ltr">{fmtHM(Math.max(0, standardDayMin - lv.net))}</b></div>}
        <div className="tst-clock-btns">
          <button type="button" className={`btn btn-primary btn-lg tst-clock-main${busy === main.a ? " is-loading" : ""}`} onClick={() => act(main.a)} disabled={!!busy}>
            {busy === main.a ? <Spinner size={18} /> : main.icon}{main.label}
          </button>
          {(lv.state === "working" || lv.state === "break") && (
            <button type="button" className={`btn btn-outline btn-lg${busy === "out" ? " is-loading" : ""}`} onClick={() => act("out")} disabled={!!busy}>
              {busy === "out" ? <Spinner size={18} /> : <LogOut size={18} />}{tr("خروج", "Clock out")}
            </button>
          )}
        </div>
        {err && <div className="field-error-msg" role="alert" style={{ display: "block" }}>{err}</div>}
      </div>
      {projTotals.length > 0 && (
        <div className="tst-projhours">
          <h3>{tr("ساعت پروژه‌ها امروز", "Project hours today")}</h3>
          {projTotals.map(([id, m]) => {
            const p = projects.find((x) => x.id === id);
            return (
              <div key={id} className="tst-projrow">
                <span>{p?.name ?? tr("پروژه", "Project")}</span>
                <span className="tst-projbar"><i style={{ inlineSize: `${(m / maxProj) * 100}%`, background: colorVar(p?.color) }} /></span>
                <b dir="ltr">{fmtHM(m)}</b>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
