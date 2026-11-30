"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { TsHead } from "@/components/TsHead";
import { TsGuestPrompt, colorVar, errMsg, useTsAuth } from "@/components/tsShared";
import { faNum, isoLocal, jMonthName, jalaliToIso, weekdayShort } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { addDays, daysBetween, isValidDay, jalaliOfDay, monthRange, shiftRange, weekRange } from "@/lib/timesheet/days";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_REPORT_MAX_DAYS, type TsBucket, type TsGroupDetail, type TsGroupSummary, type TsRangeKind, type TsReport } from "@/lib/timesheet/types";

const KINDS: TsRangeKind[] = ["week", "month", "custom"];

export function TsReports() {
  const auth = useTsAuth();
  if (auth === "loading") return <><TsHead /><div className="ts-skel" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back="/timesheet/reports" /></>;
  return <Reports />;
}

function rangeLabel(from: string, to: string): string {
  const a = jalaliOfDay(from);
  const b = jalaliOfDay(to);
  const left = a[1] === b[1] ? faNum(a[2]) : `${faNum(a[2])} ${jMonthName(a[1] - 1)}`;
  return `${left} ${tr("تا", "to")} ${faNum(b[2])} ${jMonthName(b[1] - 1)}`;
}

function Reports() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const todayIso = useMemo(() => isoLocal(new Date()), []);

  const kindQ = sp.get("kind") as TsRangeKind | null;
  const kind: TsRangeKind = kindQ && KINDS.includes(kindQ) ? kindQ : sp.get("from") ? "custom" : "week";
  const fromQ = sp.get("from");
  const toQ = sp.get("to");
  const base = weekRange(todayIso);
  const from = isValidDay(fromQ) ? fromQ : base.from;
  const to = isValidDay(toQ) && toQ >= from ? toQ : isValidDay(fromQ) ? addDays(from, 6) : base.to;
  const groupId = sp.get("scope") === "group" ? sp.get("group") : null;
  const scope = groupId ? "group" : "me";

  const [report, setReport] = useState<TsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState<TsGroupSummary[]>([]);
  const [detail, setDetail] = useState<TsGroupDetail | null>(null);
  const [exportErr, setExportErr] = useState(sp.get("export_error") === "1");
  const [picker, setPicker] = useState<"from" | "to" | null>(null);

  const push = useCallback((next: { kind?: TsRangeKind; from?: string; to?: string; group?: string | null }) => {
    const q = new URLSearchParams();
    const k = next.kind ?? kind;
    const g = next.group === undefined ? groupId : next.group;
    if (g) { q.set("scope", "group"); q.set("group", g); }
    q.set("kind", k);
    q.set("from", next.from ?? from);
    q.set("to", next.to ?? to);
    router.replace(`${path}?${q.toString()}`, { scroll: false });
  }, [kind, from, to, groupId, router, path]);

  useEffect(() => { tsApi.groups().then((r) => setGroups(r.groups)).catch(() => {}); }, []);
  useEffect(() => { if (exportErr) router.replace(path, { scroll: false }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    let off = false;
    setReport(null); setError(null);
    tsApi.report({ scope, groupId, from, to }).then((r) => { if (!off) setReport(r); }).catch((e) => { if (!off) setError(errMsg(e)); });
    return () => { off = true; };
  }, [scope, groupId, from, to]);
  useEffect(() => {
    setDetail(null);
    if (!groupId) return;
    let off = false;
    tsApi.group(groupId).then((r) => { if (!off) setDetail(r.group); }).catch(() => {});
    return () => { off = true; };
  }, [groupId]);

  const q = { scope: scope as "me" | "group", groupId, from, to };
  const setKind = (k: TsRangeKind) => {
    if (k === "week") { const r = weekRange(from); push({ kind: k, ...r }); }
    else if (k === "month") { const r = monthRange(from); push({ kind: k, ...r }); }
    else push({ kind: k });
  };
  const shift = (dir: -1 | 1) => { const r = shiftRange(kind, from, to, dir); push(r); };
  const tooLong = daysBetween(from, to, TS_REPORT_MAX_DAYS + 5).length > TS_REPORT_MAX_DAYS;

  const jf = jalaliOfDay(from);
  const jt = jalaliOfDay(to);

  const main = (
    <div className="ts-col">
      <div className="ts-rbar">
        <SegmentedTabs<TsRangeKind>
          ariaLabel={tr("بازه", "Range")}
          active={kind}
          onChange={setKind}
          options={[{ value: "week", label: tr("هفته", "Week") }, { value: "month", label: tr("ماه", "Month") }, { value: "custom", label: tr("بازه", "Custom") }]}
        />
        <select aria-label={tr("گزارش برای", "Report for")} className="wsearch-newform-name ts-scope" value={groupId ?? ""} onChange={(e) => push({ group: e.target.value || null })}>
          <option value="">{tr("فقط من", "Only me")}</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </div>

      {kind === "custom" ? (
        <div className="ts-field-row">
          <div className="ts-field"><label>{tr("از", "From")}</label><button type="button" className="jdate-btn" onClick={() => setPicker("from")}>{faNum(`${jf[0]}/${jf[1]}/${jf[2]}`)}</button></div>
          <div className="ts-field"><label>{tr("تا", "To")}</label><button type="button" className="jdate-btn" onClick={() => setPicker("to")}>{faNum(`${jt[0]}/${jt[1]}/${jt[2]}`)}</button></div>
        </div>
      ) : (
        <div className="ts-range">
          <button type="button" className="btn btn-ghost btn-icon" aria-label={kind === "week" ? tr("هفته‌ی قبل", "Previous week") : tr("ماه قبل", "Previous month")} onClick={() => shift(-1)}><ChevronRight size={18} className="dir-flip" aria-hidden /></button>
          <span>{rangeLabel(from, to)}</span>
          <button type="button" className="btn btn-ghost btn-icon" aria-label={kind === "week" ? tr("هفته‌ی بعد", "Next week") : tr("ماه بعد", "Next month")} onClick={() => shift(1)}><ChevronLeft size={18} className="dir-flip" aria-hidden /></button>
        </div>
      )}
      {tooLong && <p className="ts-error" role="alert">{tr("بازه حداکثر 366 روز می‌تونه باشه", "The range can be at most 366 days")}</p>}
      {error && <p className="ts-error" role="alert">{error}</p>}
      {!report && !error && <div className="ts-skel" />}
      {report && <Body r={report} />}
    </div>
  );

  const aside = (
    <aside className="ts-col ts-aside">
      <section className="ts-card ts-export">
        <h2 className="ts-h2">{tr("خروجی گرفتن", "Export")}</h2>
        {exportErr && <p className="ts-error" role="alert">{tr("ساخت خروجی گوگل نشد. دوباره امتحان کن.", "Google export failed. Try again.")}</p>}
        <div className="ts-export-btns">
          <a className="btn btn-primary" href={tsApi.exportUrl({ ...q, format: "xlsx" })}>{tr("اکسل", "Excel")}</a>
          <a className="btn btn-outline" href={tsApi.googleUrl({ ...q, target: "doc" })}>{tr("گوگل داکس", "Google Docs")}</a>
          <a className="btn btn-outline" href={tsApi.googleUrl({ ...q, target: "sheet" })}>{tr("گوگل شیت", "Google Sheets")}</a>
        </div>
        {report && !report.googleExport && <p className="ts-hint">{tr("فایل دانلود می‌شه؛ اون رو توی گوگل داکس/شیت باز کن.", "A file downloads; open it in Google Docs/Sheets.")}</p>}
        <p className="ts-hint">{tr("همین بازه و همین گزارش خروجی می‌گیره: ثبت‌ها، جمع هر روز، هر پروژه و هر عضو.", "Exports this range: entries, daily totals, projects and members.")}</p>
      </section>
      {detail && detail.members.some((m) => m.running) && (
        <section className="ts-card">
          <h2 className="ts-h2">{tr("الان مشغول", "Active now")}</h2>
          <ul className="ts-plist">
            {detail.members.filter((m) => m.running).map((m) => <li key={m.userId}><span className="ts-grow">{m.name} · {m.running?.title}</span></li>)}
          </ul>
        </section>
      )}
    </aside>
  );

  return (
    <>
      <TsHead sub={rangeLabel(from, to)} />
      <div className="ts-rgrid">{main}{aside}</div>
      {picker && (
        <JalaliDatePicker
          title={picker === "from" ? tr("از تاریخ", "From date") : tr("تا تاریخ", "To date")}
          initial={picker === "from" ? jf : jt}
          onClose={() => setPicker(null)}
          onPick={(d) => {
            const iso = jalaliToIso(d[0], d[1], d[2]);
            setPicker(null);
            if (!iso) return;
            if (picker === "from") push({ kind: "custom", from: iso, to: iso > to ? iso : to });
            else push({ kind: "custom", from: iso < from ? iso : from, to: iso });
          }}
        />
      )}
    </>
  );
}

function Body({ r }: { r: TsReport }) {
  const max = Math.max(1, ...r.days.map((d) => d.minutes));
  const long = r.days.length > 14;
  const change = r.changePct;
  const rows: { key: string; name: string; kind: string; min: number; color: TsBucket["color"] }[] = [
    ...r.byProject.map((b) => ({ key: `p${b.key}`, name: b.name, kind: tr("پروژه", "Project"), min: b.minutes, color: b.color })),
    ...r.byRoutine.map((b) => ({ key: `r${b.key}`, name: b.name, kind: tr("روتین", "Routine"), min: b.minutes, color: b.color })),
    ...r.byGroup.map((b) => ({ key: `g${b.key}`, name: b.name, kind: b.key === "personal" ? tr("شخصی", "Personal") : tr("گروه", "Group"), min: b.minutes, color: b.color })),
  ].sort((a, b) => b.min - a.min).slice(0, 8);
  const cols = [...r.byProject].sort((a, b) => b.minutes - a.minutes).slice(0, 4);

  return (
    <>
      <section className="ts-kpis">
        <div className="ts-card ts-kpi"><b className="ts-num">{fmtHM(r.totalMinutes)}</b><span>{tr("جمع زمان", "Total")}</span></div>
        <div className="ts-card ts-kpi"><b className="ts-num">{fmtHM(r.avgPerDayMinutes)}</b><span>{tr("میانگین روز", "Daily avg")}</span></div>
        <div className="ts-card ts-kpi">
          <b className="ts-num" style={change === null ? undefined : { color: change >= 0 ? "var(--pnl-win)" : "var(--pnl-loss)" }}>
            {change === null ? "—" : `${change >= 0 ? "+" : ""}${Math.round(change)}%`}
          </b>
          <span>{tr("نسبت به قبل", "vs previous")}</span>
        </div>
      </section>

      <section className="ts-card ts-chart" aria-label={tr("زمان هر روز", "Time per day")}>
        <div className="ts-bars" data-long={long || undefined}>
          {r.days.map((d) => {
            const [, , jd] = jalaliOfDay(d.day);
            const lbl = long ? faNum(jd) : weekdayShort(new Date(`${d.day}T00:00:00Z`).getUTCDay());
            return (
              <div key={d.day} className="ts-barcol" title={`${faNum(jd)} · ${fmtHM(d.minutes)}`}>
                <i className={d.minutes === 0 ? "is-empty" : ""} style={{ blockSize: `${Math.max(d.minutes ? 4 : 2, Math.round((d.minutes / max) * 100))}%` }} aria-label={`${faNum(jd)}: ${fmtHM(d.minutes)}`} />
                <span>{lbl}</span>
              </div>
            );
          })}
        </div>
      </section>

      {r.scope === "group" ? (
        <section className="ts-sec">
          <div className="ts-sec-head"><h2>{tr("اعضا", "Members")}</h2></div>
          <div className="ts-tablewrap">
            <table className="ts-table">
              <thead>
                <tr>
                  <th scope="col">{tr("عضو", "Member")}</th>
                  {cols.map((c) => <th key={c.key} scope="col">{c.name}</th>)}
                  <th scope="col" className="is-end">{tr("جمع", "Total")}</th>
                </tr>
              </thead>
              <tbody>
                {[...r.byMember].sort((a, b) => b.minutes - a.minutes).map((m) => (
                  <tr key={m.userId}>
                    <th scope="row">{m.name}</th>
                    {cols.map((c) => <td key={c.key} className="ts-num">{fmtHM(m.byProject[c.key] ?? 0)}</td>)}
                    <td className="ts-num is-end"><b>{fmtHM(m.minutes)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="ts-sec">
          <div className="ts-sec-head"><h2>{tr("بیشترین زمان", "Most time")}</h2></div>
          {rows.length === 0 ? <p className="ts-empty">{tr("توی این بازه ثبتی نیست.", "No entries in this range.")}</p> : (
            <ul className="ts-plist">
              {rows.map((x) => (
                <li key={x.key}>
                  <i className="ts-dot" style={{ ["--c" as string]: colorVar(x.color) }} aria-hidden />
                  <span className="ts-grow">{x.name}</span>
                  <span className="ts-row-sub">{x.kind}</span>
                  <span className="ts-num ts-row-dur">{fmtHM(x.min)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
