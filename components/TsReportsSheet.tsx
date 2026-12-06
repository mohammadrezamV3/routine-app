"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { BarChart3, CalendarCheck, ChevronLeft, ChevronRight, Clock, Download, Flame, ListChecks, PieChart, Trophy, Users } from "lucide-react";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Spinner } from "@/components/Spinner";
import { TsEmpty } from "@/components/TsBox";
import { TsRing } from "@/components/TsRings";
import { TsSheet } from "@/components/TsSheet";
import { TsMemberAvatar } from "@/components/TsMemberAvatar";
import { clockHM, colorVar, errMsg, useMq } from "@/components/tsShared";
import { faNum, isoLocal, jMonthName, jalaliToIso, weekdayShort } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { addDays, daysBetween, isValidDay, jalaliOfDay, monthRange, shiftRange, weekRange } from "@/lib/timesheet/days";
import { fmtHM } from "@/lib/timesheet/format";
import { bestDay, bestStreak, sharePct } from "@/lib/timesheet/reportStats";
import { TS_COLORS, TS_REPORT_MAX_DAYS, type TsColor, type TsEntry, type TsGroupDetail, type TsGroupSummary, type TsRangeKind, type TsReport } from "@/lib/timesheet/types";

import "@/components/ts-reports.css";

const TsEntrySheet = dynamic(() => import("@/components/TsEntrySheet").then((m) => m.TsEntrySheet), { ssr: false });
const TsExportSheet = dynamic(() => import("@/components/TsExportSheet").then((m) => m.TsExportSheet), { ssr: false });

const CYCLE: TsColor[] = TS_COLORS.filter((c) => c !== "gray");
const cycleColor = (i: number) => CYCLE[i % CYCLE.length];
const ME = "__me";

function rangeLabel(from: string, to: string): string {
  const a = jalaliOfDay(from);
  const b = jalaliOfDay(to);
  const left = a[1] === b[1] ? faNum(a[2]) : `${faNum(a[2])} ${jMonthName(a[1] - 1)}`;
  return `${left} ${tr("تا", "to")} ${faNum(b[2])} ${jMonthName(b[1] - 1)}`;
}

function HM({ min }: { min: number }) {
  const t = Math.max(0, Math.round(min || 0));
  const h = Math.floor(t / 60);
  const m = t % 60;
  return <span className="ts-hm">{h > 0 && <><span>{h}</span><u>h</u></>}<span>{m}</span><u>m</u></span>;
}

export function TsReportsSheet({ onClose, initialGroupId, exportError }: { onClose: () => void; initialGroupId?: string | null; exportError?: boolean }) {
  const todayIso = useMemo(() => isoLocal(new Date()), []);
  const base = useMemo(() => weekRange(todayIso), [todayIso]);
  const [kind, setKind] = useState<TsRangeKind>("week");
  const [from, setFrom] = useState(base.from);
  const [to, setTo] = useState(base.to);
  const [groupId, setGroupId] = useState<string | null>(initialGroupId ?? null);
  const scope = groupId ? "group" : "me";

  const [report, setReport] = useState<TsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState<TsGroupSummary[]>([]);
  const [detail, setDetail] = useState<TsGroupDetail | null>(null);
  const [rev, setRev] = useState(0);
  const [editing, setEditing] = useState<TsEntry | null>(null);
  const [picker, setPicker] = useState<"from" | "to" | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => { tsApi.groups().then((r) => setGroups(r.groups)).catch(() => {}); }, []);
  useEffect(() => {
    let off = false;
    if (rev === 0) setReport(null);
    setError(null);
    tsApi.report({ scope, groupId, from, to }).then((r) => { if (!off) setReport(r); }).catch((e) => { if (!off) setError(errMsg(e)); });
    return () => { off = true; };
  }, [scope, groupId, from, to, rev]);
  useEffect(() => {
    setDetail(null);
    if (!groupId) return;
    let off = false;
    tsApi.group(groupId).then((r) => { if (!off) setDetail(r.group); }).catch(() => {});
    return () => { off = true; };
  }, [groupId]);

  const changeKind = (k: TsRangeKind) => {
    setKind(k);
    if (k === "week") { const r = weekRange(from); setFrom(r.from); setTo(r.to); }
    else if (k === "month") { const r = monthRange(from); setFrom(r.from); setTo(r.to); }
  };
  const shift = (dir: -1 | 1) => { const r = shiftRange(kind, from, to, dir); setFrom(r.from); setTo(r.to); };
  const tooLong = daysBetween(from, to, TS_REPORT_MAX_DAYS + 5).length > TS_REPORT_MAX_DAYS;
  const jf = jalaliOfDay(from);
  const jt = jalaliOfDay(to);
  const onEdit = useCallback((e: TsEntry) => setEditing(e), []);
  const q = { scope: scope as "me" | "group", groupId, from, to };

  const scopeOpts = [{ value: ME, label: tr("فقط من", "Only me") }, ...groups.map((g) => ({ value: g.id, label: <span className="trs-sc-name">{g.name}</span> }))];

  const footer = (
    <>
      <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("بستن", "Close")}</button>
      <span className="ts-spacer" />
      <button type="button" className="btn btn-primary" disabled={!report || tooLong} onClick={() => setExporting(true)}>
        <Download size={16} aria-hidden />{tr("خروجی", "Export")}
      </button>
    </>
  );

  return (
    <>
      <TsSheet wide onClose={onClose} title={tr("گزارش زمان", "Time report")} icon={<BarChart3 size={16} />} footer={footer}>
        <div className="trs">
          <div className="trs-ctl">
            {groups.length > 0 && (
              <div className="trs-scopewrap">
                <SegmentedTabs<string>
                  className="ts-seg-sm trs-scope"
                  ariaLabel={tr("گزارش برای", "Report for")}
                  active={groupId ?? ME}
                  onChange={(v) => setGroupId(v === ME ? null : v)}
                  options={scopeOpts}
                />
              </div>
            )}
            <SegmentedTabs<TsRangeKind>
              className="ts-seg-sm trs-kind"
              ariaLabel={tr("بازه", "Range")}
              active={kind}
              onChange={changeKind}
              options={[{ value: "week", label: tr("هفته", "Week") }, { value: "month", label: tr("ماه", "Month") }, { value: "custom", label: tr("بازه", "Custom") }]}
            />
          </div>

          {kind === "custom" ? (
            <div className="trs-dates">
              <div className="ts-field"><label>{tr("از", "From")}</label><button type="button" className="jdate-btn" onClick={() => setPicker("from")}>{faNum(`${jf[0]}/${jf[1]}/${jf[2]}`)}</button></div>
              <div className="ts-field"><label>{tr("تا", "To")}</label><button type="button" className="jdate-btn" onClick={() => setPicker("to")}>{faNum(`${jt[0]}/${jt[1]}/${jt[2]}`)}</button></div>
            </div>
          ) : (
            <div className="trs-nav">
              <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={kind === "week" ? tr("هفته‌ی قبل", "Previous week") : tr("ماه قبل", "Previous month")} onClick={() => shift(-1)}><ChevronRight size={18} className="dir-flip" aria-hidden /></button>
              <b>{rangeLabel(from, to)}</b>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={kind === "week" ? tr("هفته‌ی بعد", "Next week") : tr("ماه بعد", "Next month")} onClick={() => shift(1)}><ChevronLeft size={18} className="dir-flip" aria-hidden /></button>
            </div>
          )}

          {exportError && <p className="ts-error" role="alert">{tr("خروجی گوگل ساخته نشد، دوباره امتحان کن.", "Google export failed. Try again.")}</p>}
          {tooLong && <p className="ts-error" role="alert">{tr("بازه نمی‌تونه بیشتر از 366 روز باشه", "The range can't be longer than 366 days")}</p>}
          {error && <p className="ts-error" role="alert">{error}</p>}
          {!report && !error && <div className="trs-loading"><Spinner size={22} label={null} /></div>}
          {report && <Content r={report} todayIso={todayIso} groupColor={groups.find((g) => g.id === groupId)?.color ?? "blue"} meId={detail?.members.find((m) => m.isMe)?.userId ?? null} onEdit={onEdit} />}
        </div>
      </TsSheet>

      {exporting && <TsExportSheet q={q} googleExport={report ? report.googleExport : true} onClose={() => setExporting(false)} />}
      {editing && (
        <TsEntrySheet
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setRev((v) => v + 1); }}
          onDeleted={() => { setEditing(null); setRev((v) => v + 1); }}
        />
      )}
      {picker && (
        <JalaliDatePicker
          title={picker === "from" ? tr("از تاریخ", "From date") : tr("تا تاریخ", "To date")}
          initial={picker === "from" ? jf : jt}
          onClose={() => setPicker(null)}
          onPick={(d) => {
            const iso = jalaliToIso(d[0], d[1], d[2]);
            setPicker(null);
            if (!iso || !isValidDay(iso)) return;
            if (picker === "from") { setFrom(iso); if (iso > to) setTo(iso); }
            else { setTo(iso); if (iso < from) setFrom(iso); }
          }}
        />
      )}
    </>
  );
}

function Content({ r, todayIso, groupColor, meId, onEdit }: { r: TsReport; todayIso: string; groupColor: TsColor; meId: string | null; onEdit: (e: TsEntry) => void }) {
  const [splitKey, setSplitKey] = useState("project");
  const [showAll, setShowAll] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const phone = useMq("(max-width:639px)");

  const goal = r.scope === "me" ? r.goalMinutes : null;
  const max = Math.max(1, goal ?? 0, ...r.days.map((d) => d.minutes));
  const elapsed = Math.max(1, r.days.filter((d) => d.day <= todayIso).length);
  const best = bestDay(r.days);
  const activeDays = r.days.filter((d) => d.minutes > 0).length;
  const streak = bestStreak(r.days);
  const long = r.days.length > 14;
  const empty = r.totalMinutes <= 0;
  const change = r.changePct;
  const up = change !== null && change >= 0;
  const shown = r.days.find((d) => d.day === sel) ?? best;

  const dims = [
    { k: "project", label: tr("پروژه", "Projects"), list: r.byProject },
    { k: "group", label: tr("گروه", "Groups"), list: r.byGroup.map((b) => (b.key === "personal" ? { ...b, name: tr("شخصی", "Personal") } : b)) },
    { k: "routine", label: tr("روتین", "Routine"), list: r.byRoutine },
  ].filter((d) => d.list.length > 0);
  const dim = dims.find((d) => d.k === splitKey) ?? dims[0];
  const dimTotal = (dim?.list ?? []).reduce((s, x) => s + x.minutes, 0);
  const rows = (dim?.list ?? []).slice().sort((a, b) => b.minutes - a.minutes).slice(0, 8).map((x, i) => ({ key: x.key, name: x.name, min: x.minutes, pct: sharePct(x.minutes, dimTotal), c: colorVar(x.color ?? cycleColor(i)) }));
  const members = [...r.byMember].sort((a, b) => b.minutes - a.minutes);
  const memMax = Math.max(1, ...members.map((m) => m.minutes));
  const cols = [...r.byProject].sort((a, b) => b.minutes - a.minutes).slice(0, 4);

  const ringTarget = goal ? goal * elapsed : 0;
  const ringPct = ringTarget ? Math.round((r.totalMinutes / ringTarget) * 100) : 0;

  if (empty) return <TsEmpty icon={<BarChart3 />} text={tr("این بازه چیزی ثبت نشده.", "Nothing tracked in this range.")} />;

  const shownDate = shown ? (() => { const [, jm, jd] = jalaliOfDay(shown.day); return `${faNum(jd)} ${jMonthName(jm - 1)}`; })() : "";

  return (
    <div className="trs-body">
      <section className="trs-hero">
        {r.scope === "group" && (
          <div className="trs-gtag"><span className="trs-av is-lg" style={{ ["--c" as string]: colorVar(groupColor) }} aria-hidden><Users size={20} /></span><b>{r.groupName}</b></div>
        )}
        <div className="trs-hero-main">
          <div className="trs-total">
            <small>{tr("جمع این بازه", "Total this range")}</small>
            <div className="trs-big ts-num"><HM min={r.totalMinutes} /></div>
            {change !== null && <span className={`trs-pill ts-num ${up ? "is-up" : "is-down"}`}>{up ? "▲" : "▼"} {Math.abs(Math.round(change))}%<em>{tr("نسبت به قبل", "vs previous")}</em></span>}
          </div>
          {r.scope === "me" && ringTarget > 0 && (
            <TsRing
              value={r.totalMinutes / ringTarget}
              size={phone ? 104 : 132}
              center={<span className="tsr-pct">{Math.min(999, ringPct)}%</span>}
              caption={<><bdi>{fmtHM(r.totalMinutes)}</bdi> <u>{tr("از", "of")}</u> <bdi>{fmtHM(ringTarget)}</bdi></>}
              ariaLabel={tr("حلقه‌ی هدف این بازه", "Range goal ring")}
            />
          )}
        </div>
      </section>

      <section className="trs-kpis">
        <div className="trs-kpi"><i aria-hidden><Clock size={15} /></i><b className="ts-num">{fmtHM(r.avgPerDayMinutes)}</b><span>{tr("میانگین روزانه", "Daily average")}</span></div>
        <div className="trs-kpi"><i aria-hidden><Trophy size={15} /></i><b className="ts-num">{best ? fmtHM(best.minutes) : "0m"}</b><span>{best ? `${tr("بهترین روز", "Best day")} · ${(() => { const [, jm, jd] = jalaliOfDay(best.day); return `${faNum(jd)} ${jMonthName(jm - 1)}`; })()}` : tr("بهترین روز", "Best day")}</span></div>
        <div className="trs-kpi"><i aria-hidden><CalendarCheck size={15} /></i><b className="ts-num">{faNum(activeDays)}<small>/{faNum(r.days.length)}</small></b><span>{tr("روز فعال", "Active days")}</span></div>
        <div className="trs-kpi"><i aria-hidden><Flame size={15} /></i><b className="ts-num">{faNum(streak)}</b><span>{tr("روز پشت هم", "Day streak")}</span></div>
        <div className="trs-kpi"><i aria-hidden><ListChecks size={15} /></i><b className="ts-num">{faNum(r.entryCount)}</b><span>{tr("ثبت", "Entries")}</span></div>
      </section>

      <section className="trs-card is-wide">
        <header className="trs-chead">
          <h3><BarChart3 size={15} aria-hidden />{tr("هر روز چقدر", "Time per day")}</h3>
          {shown && <span className="trs-read"><em>{shownDate}</em> <b className="ts-num">{fmtHM(shown.minutes)}</b></span>}
        </header>
        <div className="trs-chart" data-long={long || undefined} role="img" aria-label={tr("نمودار زمان هر روز", "Time per day chart")}>
          <div className="trs-plot">
            {goal ? <div className="trs-goal" style={{ insetBlockEnd: `${Math.min(100, (goal / max) * 100)}%` }} aria-hidden><span className="ts-num">{fmtHM(goal)}</span></div> : null}
            {r.days.map((d, di) => {
              const [, , jd] = jalaliOfDay(d.day);
              const h = d.minutes ? Math.max(4, Math.round((d.minutes / max) * 100)) : 0;
              const cls = ["trs-col", d.day === todayIso ? "is-today" : "", d.day === shown?.day ? "is-sel" : "", goal && d.minutes >= goal ? "is-met" : "", d.minutes === 0 ? "is-zero" : ""].filter(Boolean).join(" ");
              return (
                <div key={d.day} className={cls} onPointerEnter={(e) => { if (e.pointerType === "mouse") setSel(d.day); }} onClick={() => setSel(d.day)} aria-label={`${faNum(jd)}: ${fmtHM(d.minutes)}`}>
                  <div className="trs-track"><i className="m-grow" style={{ blockSize: `${h}%`, ["--i" as string]: di }} /></div>
                  <span>{long ? (di % 5 === 0 || jd === 1 ? faNum(jd) : "") : weekdayShort(new Date(`${d.day}T00:00:00Z`).getUTCDay())}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {rows.length > 0 && r.scope === "me" && (
        <section className="trs-card is-wide">
          <header className="trs-chead">
            <h3><PieChart size={15} aria-hidden />{tr("زمانت کجا رفت", "Where your time went")}</h3>
          </header>
          {dims.length > 1 && <SegmentedTabs<string> className="ts-seg-sm trs-dims" ariaLabel={tr("دسته‌بندی", "Group by")} active={dim?.k ?? "project"} onChange={setSplitKey} options={dims.map((d) => ({ value: d.k, label: d.label }))} />}
          <ul className="trs-hbars">
            {rows.map((x, i) => (
              <li key={x.key} style={{ ["--c" as string]: x.c }}>
                <div className="trs-hrow"><i aria-hidden /><span className="trs-hname">{x.name}</span><b className="ts-num">{fmtHM(x.min)}</b><em className="ts-num">{faNum(x.pct)}%</em></div>
                <div className="trs-htrack" aria-hidden><i className="m-bar" style={{ inlineSize: `${Math.max(2, x.pct)}%`, ["--i" as string]: i }} /></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.scope === "group" && (
        <>
          {rows.length > 0 && (
            <section className="trs-card">
              <header className="trs-chead"><h3><PieChart size={15} aria-hidden />{tr("پروژه‌ها", "Projects")}</h3></header>
              <ul className="trs-hbars">
                {rows.map((x, i) => (
                  <li key={x.key} style={{ ["--c" as string]: x.c }}>
                    <div className="trs-hrow"><i aria-hidden /><span className="trs-hname">{x.name}</span><b className="ts-num">{fmtHM(x.min)}</b><em className="ts-num">{faNum(x.pct)}%</em></div>
                    <div className="trs-htrack" aria-hidden><i className="m-bar" style={{ inlineSize: `${Math.max(2, x.pct)}%`, ["--i" as string]: i }} /></div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="trs-card">
            <header className="trs-chead"><h3><Users size={15} aria-hidden />{tr("اعضا", "Members")}</h3><span className="trs-read ts-num">{faNum(members.length)}</span></header>
            {members.length === 0 ? <TsEmpty icon={<Users />} text={tr("این بازه کسی زمان ثبت نکرده.", "Nobody tracked time in this range.")} /> : (
              <ul className="trs-mem">
                {members.map((m, mi) => (
                  <li key={m.userId}>
                    <TsMemberAvatar className="trs-av" avatar={m.avatar} color={cycleColor(mi)} size={16} />
                    <span className="trs-hname">{m.name}</span>
                    <b className="ts-num">{fmtHM(m.minutes)}</b>
                    <div className="trs-mbar" aria-hidden style={{ inlineSize: `${Math.max(4, (m.minutes / memMax) * 100)}%` }}>
                      {cols.map((c, i) => (m.byProject[c.key] ?? 0) > 0 ? <i key={c.key} style={{ flex: m.byProject[c.key], ["--c" as string]: colorVar(c.color ?? cycleColor(i)) }} /> : null)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {r.entries.length > 0 && (
        <section className="trs-card is-wide">
          <header className="trs-chead"><h3><ListChecks size={15} aria-hidden />{tr("ثبت‌ها", "Entries")}</h3><span className="trs-read ts-num">{faNum(r.entryCount)}</span></header>
          <ul className="ts-entries">
            {(showAll ? r.entries : r.entries.slice(0, 6)).map((e) => {
              const mine = r.scope === "me" || (!!meId && e.userId === meId);
              const [, jm, jd] = jalaliOfDay(e.day);
              const where = [e.projectName, r.scope === "group" ? e.userName : e.groupName].filter(Boolean).join(" · ");
              const body = (
                <>
                  <span className="ts-bar-accent" style={{ background: colorVar(e.projectColor) }} aria-hidden />
                  <span className="ts-grow">
                    <span className="ts-row-title">{e.title}</span>
                    <span className="ts-row-sub">{faNum(jd)} {jMonthName(jm - 1)} · <bdi className="ts-num">{clockHM(e.startedAt)}{e.endedAt ? `–${clockHM(e.endedAt)}` : ""}</bdi>{where ? ` · ${where}` : ""}</span>
                  </span>
                  <span className="ts-num ts-row-dur">{fmtHM(e.minutes)}</span>
                </>
              );
              return (
                <li key={e.id}>
                  {mine && e.endedAt ? (
                    <button type="button" className="ts-entry trs-entry" aria-label={`${tr("ویرایش", "Edit")}: ${e.title}`} onClick={() => onEdit(e)}>{body}</button>
                  ) : (
                    <div className="ts-entry trs-entry is-static">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {r.entries.length > 6 && (
            <button type="button" className="btn btn-ghost trs-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? tr("کمتر", "Show less") : tr(`${faNum(r.entries.length - 6)} تای دیگه`, `${r.entries.length - 6} more`)}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
