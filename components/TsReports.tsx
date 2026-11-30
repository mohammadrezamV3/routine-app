"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Activity, BarChart3, ChevronLeft, ChevronRight, Coffee, Download, FileText, PieChart, Sheet, Table2, Users } from "lucide-react";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { TsHead } from "@/components/TsHead";
import { SOFT_WEEK_MIN } from "@/components/TsLive";
import { TsRings, type TsRingSpec } from "@/components/TsRings";
import { TsGuestPrompt, colorVar, errMsg, initialOf, useTsAuth } from "@/components/tsShared";
import { faNum, isoLocal, jMonthName, jalaliToIso, weekdayShort } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { addDays, daysBetween, isValidDay, jalaliOfDay, monthRange, shiftRange, weekRange } from "@/lib/timesheet/days";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_COLORS, TS_REPORT_MAX_DAYS, type TsBucket, type TsColor, type TsGroupDetail, type TsGroupSummary, type TsRangeKind, type TsReport } from "@/lib/timesheet/types";

import "@/components/ts-reports.css";

const KINDS: TsRangeKind[] = ["week", "month", "custom"];
const CYCLE: TsColor[] = TS_COLORS.filter((c) => c !== "gray");
const cycleColor = (i: number) => CYCLE[i % CYCLE.length];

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

  const nav = kind === "custom" ? (
    <div className="ts-field-row">
      <div className="ts-field"><label>{tr("از", "From")}</label><button type="button" className="jdate-btn" onClick={() => setPicker("from")}>{faNum(`${jf[0]}/${jf[1]}/${jf[2]}`)}</button></div>
      <div className="ts-field"><label>{tr("تا", "To")}</label><button type="button" className="jdate-btn" onClick={() => setPicker("to")}>{faNum(`${jt[0]}/${jt[1]}/${jt[2]}`)}</button></div>
    </div>
  ) : (
    <div className="ts-range">
      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={kind === "week" ? tr("هفته‌ی قبل", "Previous week") : tr("ماه قبل", "Previous month")} onClick={() => shift(-1)}><ChevronRight size={18} className="dir-flip" aria-hidden /></button>
      <span>{rangeLabel(from, to)}</span>
      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={kind === "week" ? tr("هفته‌ی بعد", "Next week") : tr("ماه بعد", "Next month")} onClick={() => shift(1)}><ChevronLeft size={18} className="dir-flip" aria-hidden /></button>
    </div>
  );

  const main = (
    <div className="ts-col m-stagger">
      <div className="ts-card ts-rctl">
        <SegmentedTabs<TsRangeKind>
          className="ts-seg-sm ts-rtabs"
          ariaLabel={tr("بازه", "Range")}
          active={kind}
          onChange={setKind}
          options={[{ value: "week", label: tr("هفته", "Week") }, { value: "month", label: tr("ماه", "Month") }, { value: "custom", label: tr("بازه", "Custom") }]}
        />
        <select aria-label={tr("گزارش برای", "Report for")} className="wsearch-newform-name ts-scope ts-rscope" value={groupId ?? ""} onChange={(e) => push({ group: e.target.value || null })}>
          <option value="">{tr("فقط من", "Only me")}</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </div>

      {tooLong && <p className="ts-error" role="alert">{tr("بازه نمی‌تونه بیشتر از 366 روز باشه", "The range can't be longer than 366 days")}</p>}
      {error && <p className="ts-error" role="alert">{error}</p>}
      {!report && !error && <div className="ts-skel" />}
      {report && <Body r={report} groupColor={groups.find((g) => g.id === groupId)?.color ?? "blue"} nav={nav} members={detail ? { total: detail.members.length, live: detail.members.filter((m) => m.running).length } : groupId ? { total: groups.find((g) => g.id === groupId)?.memberCount ?? 0, live: groups.find((g) => g.id === groupId)?.liveCount ?? 0 } : null} />}
    </div>
  );

  const aside = (
    <aside className="ts-col ts-aside m-stagger">
      <TsBox icon={<Download />} title={tr("خروجی همین گزارش", "Export this report")} className="ts-rep-export">
        {exportErr && <p className="ts-error" role="alert">{tr("خروجی گوگل ساخته نشد، دوباره امتحان کن.", "Google export failed. Try again.")}</p>}
        <div className="ts-export-btns m-stagger">
          <a className="ts-xtile is-main" href={tsApi.exportUrl({ ...q, format: "xlsx" })}><i aria-hidden><Sheet size={16} /></i>{tr("اکسل", "Excel")}</a>
          <a className="ts-xtile is-docs" href={tsApi.googleUrl({ ...q, target: "doc" })}><i aria-hidden><FileText size={16} /></i>{tr("گوگل داکس", "Google Docs")}</a>
          <a className="ts-xtile is-sheets" href={tsApi.googleUrl({ ...q, target: "sheet" })}><i aria-hidden><Table2 size={16} /></i>{tr("گوگل شیت", "Google Sheets")}</a>
        </div>
        <p className="ts-hint">{report && !report.googleExport ? tr("فایلش دانلود می‌شه، بازش کن توی گوگل.", "It downloads as a file. Open it in Google.") : tr("ثبت‌ها، جمع روزها و پروژه‌ها.", "Entries, daily totals and projects.")}</p>
      </TsBox>
      {scope === "group" && (
        <TsBox icon={<Activity />} title={tr("الان مشغول", "Active now")} className="ts-rep-live" action={detail ? <span className="ts-rep-count ts-num">{faNum(detail.members.filter((m) => m.running).length)}</span> : undefined}>
          {!detail ? <div className="ts-rep-skel" /> : detail.members.some((m) => m.running) ? (
            <ul className="ts-plist m-stagger">
              {detail.members.filter((m) => m.running).map((m, i) => <li key={m.userId} className="ts-memcell"><span className="ts-memav" style={{ ["--c" as string]: colorVar(cycleColor(i)) }} aria-hidden>{initialOf(m.name)}</span><span className="ts-grow">{m.name} · {m.running?.title}</span></li>)}
            </ul>
          ) : <TsEmpty icon={<Coffee />} text={tr("الان کسی مشغول نیست", "Nobody is working right now")} />}
        </TsBox>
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

function HM({ min }: { min: number }) {
  const t = Math.max(0, Math.round(min || 0));
  const h = Math.floor(t / 60);
  const m = t % 60;
  return <span className="ts-hm">{h > 0 && <><span>{h}</span><u>h</u></>}<span>{m}</span><u>m</u></span>;
}

function Body({ r, groupColor, nav, members }: { r: TsReport; groupColor: TsColor; nav: React.ReactNode; members: { total: number; live: number } | null }) {
  const [splitKey, setSplitKey] = useState("project");
  const [ringSize, setRingSize] = useState(152);
  useEffect(() => {
    const mq = window.matchMedia("(min-width:1024px)");
    const apply = () => setRingSize(mq.matches ? 176 : 152);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  const goal = r.scope === "me" ? r.goalMinutes : null;
  const max = Math.max(1, goal ?? 0, ...r.days.map((d) => d.minutes));
  const elapsedDays = Math.max(1, r.days.filter((d) => d.day <= isoLocal(new Date())).length);
  const best = r.days.reduce((b, d) => (d.minutes > b.minutes ? d : b), { day: "", minutes: 0 }).day;
  const bestMin = Math.max(0, ...r.days.map((d) => d.minutes));
  const activeDays = r.days.filter((d) => d.minutes > 0).length;
  const long = r.days.length > 14;
  const change = r.changePct;
  const up = change !== null && change >= 0;
  const dims = [
    { k: "project", label: tr("پروژه", "Projects"), list: r.byProject },
    { k: "group", label: tr("گروه", "Groups"), list: r.byGroup.map((b) => (b.key === "personal" ? { ...b, name: tr("شخصی", "Personal") } : b)) },
    { k: "routine", label: tr("روتین", "Routine"), list: r.byRoutine },
  ].filter((d) => d.list.length > 0);
  const dim = dims.find((d) => d.k === splitKey) ?? dims[0];
  const rows = (dim?.list ?? []).slice().sort((a, b) => b.minutes - a.minutes).slice(0, 8).map((x, i) => ({ key: x.key, name: x.name, min: x.minutes, c: colorVar(x.color ?? cycleColor(i)) }));
  const cols = [...r.byProject].sort((a, b) => b.minutes - a.minutes).slice(0, 4);
  const empty = r.totalMinutes <= 0 && rows.length === 0;
  const pill = change === null ? null : <span className={`ts-pill ts-num ${up ? "is-up" : "is-down"}`}>{up ? "▲" : "▼"} {Math.abs(Math.round(change))}%</span>;

  const rings: TsRingSpec[] = [];
  if (r.scope === "me") {
    // این بازه: با هدف نسبت به هدف روزانه ضرب‌در روزهای گذشته؛ بدون هدف مقیاس نرم 40 ساعت در هفته
    const target = goal ? goal * elapsedDays : Math.round((SOFT_WEEK_MIN * elapsedDays) / 7);
    rings.push({
      key: "total", label: tr("این بازه", "This range"), value: r.totalMinutes / Math.max(1, target),
      display: <>{fmtHM(r.totalMinutes)} <u>/ {fmtHM(target)}</u></>,
      title: goal ? undefined : tr("بدون هدف، نسبت به 40 ساعت در هفته", "No goal, measured against 40 hours a week"),
    });
    if (goal) rings.push({ key: "days", label: tr("روزهای هدف", "Goal days"), value: r.goalDaysMet / elapsedDays, display: <>{r.goalDaysMet} <u>/ {elapsedDays}</u></> });
    if (r.prevTotalMinutes > 0) {
      const pct = Math.round(((r.totalMinutes - r.prevTotalMinutes) / r.prevTotalMinutes) * 100);
      rings.push({ key: "prev", label: tr("نسبت به قبل", "Vs previous"), value: r.totalMinutes / r.prevTotalMinutes, display: <>{pct >= 0 ? "+" : "-"}{Math.abs(pct)}%</>, title: `${fmtHM(r.totalMinutes)} / ${fmtHM(r.prevTotalMinutes)}` });
    }
  } else {
    rings.push({
      key: "total", label: tr("این بازه", "This range"), value: r.prevTotalMinutes > 0 ? r.totalMinutes / r.prevTotalMinutes : r.totalMinutes > 0 ? 1 : 0,
      display: fmtHM(r.totalMinutes), title: r.prevTotalMinutes > 0 ? `${tr("بازه‌ی قبل", "Previous")}: ${fmtHM(r.prevTotalMinutes)}` : undefined,
    });
    if (members && members.total > 0) {
      const act = r.byMember.filter((m) => m.minutes > 0).length;
      rings.push({ key: "active", label: tr("اعضای فعال", "Active members"), value: act / members.total, display: <>{act} <u>/ {members.total}</u></> });
      rings.push({ key: "live", label: tr("الان مشغول", "Working now"), value: members.live / members.total, display: <>{members.live} <u>/ {members.total}</u></> });
    }
  }
  // وسط: برای من درصد حلقه‌ی اول؛ برای گروه نسبت اعضای فعال
  const pctOuter = Math.round((rings[0]?.value ?? 0) * 100);
  const activeRing = rings.find((x) => x.key === "active");
  const center = r.scope === "group" ? (
    activeRing ? <><span className="tsr-pct">{activeRing.display}</span><span className="tsr-cap">{activeRing.label}</span></> : null
  ) : rings.length ? (
    <>
      <span className="tsr-pct">{Math.min(999, pctOuter)}%</span>
      <span className="tsr-cap">{rings[0].label}</span>
    </>
  ) : null;

  return (
    <>
      <section className={`ts-card ts-hero${empty ? " is-empty" : ""}`}>
        {r.scope === "group" && (
          <div className="ts-grouptile">
            <span className="ts-avatar is-tile" style={{ ["--c" as string]: colorVar(groupColor) }} aria-hidden>{initialOf(r.groupName || "?")}</span>
            <h2 className="ts-h2">{r.groupName}</h2>
          </div>
        )}
        {nav}
        {empty ? (
          <TsEmpty icon={<BarChart3 />} text={tr("این بازه چیزی ثبت نشده.", "Nothing tracked in this range.")} />
        ) : (
          <>
            <div className="ts-rhero m-rise-soft" style={{ ["--i" as string]: 2 }}>
              <div className="ts-hero-total">
                <small>{tr("جمع این بازه", "Total this range")}</small>
                <div className="ts-bigtotal ts-num"><HM min={r.totalMinutes} /></div>
                <div className="ts-hero-end">
                  {pill}
                  <span>{tr("میانگین", "avg")} <span className="ts-num">{fmtHM(r.avgPerDayMinutes)}</span></span>
                </div>
              </div>
              {rings.length > 0 && <TsRings rings={rings} size={ringSize} center={center} ariaLabel={tr("حلقه‌های این بازه", "Range rings")} />}
            </div>
            <div className="ts-chart" role="img" aria-label={tr("نمودار زمان هر روز", "Time per day chart")}>
              <div className="ts-bars" data-long={long || undefined} data-goal={goal ? "1" : undefined}>
                {goal ? (
                  <div className="ts-goalplane" aria-hidden>
                    <div className="ts-goalline" style={{ insetBlockEnd: `${Math.min(100, (goal / max) * 100)}%` }}><span className="ts-num">{fmtHM(goal)}</span></div>
                  </div>
                ) : null}
                {r.days.map((d, di) => {
                  const [, , jd] = jalaliOfDay(d.day);
                  const lbl = long ? faNum(jd) : weekdayShort(new Date(`${d.day}T00:00:00Z`).getUTCDay());
                  return (
                    <div key={d.day} className={`ts-barcol${d.day === best && d.minutes > 0 ? " is-best" : ""}${goal && d.minutes >= goal ? " is-met" : ""}`} title={`${faNum(jd)} · ${fmtHM(d.minutes)}`}>
                      {!long && <em className="ts-num">{d.minutes > 0 ? fmtHM(d.minutes) : ""}</em>}
                      <div className="ts-track">
                        <i className={`m-grow${d.minutes === 0 ? " is-empty" : ""}`} style={{ blockSize: `${Math.max(d.minutes ? 4 : 2, Math.round((d.minutes / max) * 100))}%`, ["--i" as string]: di }} aria-label={`${faNum(jd)}: ${fmtHM(d.minutes)}`} />
                      </div>
                      <span>{lbl}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      {!empty && (
        <section className="ts-kpis ts-rep-kpis m-stagger" data-goal={goal ? "1" : undefined}>
          <div className="ts-card ts-kpi"><b className="ts-num">{faNum(activeDays)}<small>/{faNum(r.days.length)}</small></b><span>{tr("روز فعال", "Active days")}</span></div>
          <div className="ts-card ts-kpi"><b className="ts-num"><HM min={bestMin} /></b><span>{tr("بهترین روز", "Best day")}</span></div>
          <div className="ts-card ts-kpi"><b className="ts-num">{faNum(r.byProject.length)}</b><span>{tr("پروژه‌ی فعال", "Active projects")}</span></div>
          {goal ? <div className="ts-card ts-kpi is-goal"><b className="ts-num">{faNum(r.goalDaysMet)}<small>/{faNum(elapsedDays)}</small></b><span>{tr("روزهای هدف", "Goal days")}</span></div> : null}
        </section>
      )}

      {r.scope === "group" ? (
        <TsBox icon={<Users />} title={tr("اعضا", "Members")} className="ts-rep-members" action={r.byMember.length ? <span className="ts-rep-count ts-num">{faNum(r.byMember.length)}</span> : undefined}>
          {r.byMember.length === 0 ? (
            <TsEmpty icon={<Users />} text={tr("این بازه کسی زمان ثبت نکرده.", "Nobody tracked time in this range.")} />
          ) : (
            <div className="ts-tablewrap m-rise-soft">
              <table className="ts-table">
                <thead>
                  <tr>
                    <th scope="col">{tr("عضو", "Member")}</th>
                    {cols.map((c, i) => <th key={c.key} scope="col"><i style={{ ["--c" as string]: colorVar(c.color ?? cycleColor(i)) }} aria-hidden />{c.name}</th>)}
                    <th scope="col">{tr("سهم", "Share")}</th>
                    <th scope="col" className="is-end">{tr("جمع", "Total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...r.byMember].sort((a, b) => b.minutes - a.minutes).map((m, mi) => (
                    <tr key={m.userId}>
                      <th scope="row"><span className="ts-memcell"><span className="ts-memav" style={{ ["--c" as string]: colorVar(cycleColor(mi)) }} aria-hidden>{initialOf(m.name)}</span>{m.name}</span></th>
                      {cols.map((c) => <td key={c.key} className="ts-num">{fmtHM(m.byProject[c.key] ?? 0)}</td>)}
                      <td>
                        <div className="ts-split" aria-hidden>
                          {cols.map((c, i) => (m.byProject[c.key] ?? 0) > 0 ? <i key={c.key} style={{ flex: m.byProject[c.key], ["--c" as string]: colorVar(c.color ?? cycleColor(i)) }} /> : null)}
                        </div>
                      </td>
                      <td className="ts-num is-end"><b>{fmtHM(m.minutes)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TsBox>
      ) : !empty ? (
        <TsBox icon={<PieChart />} title={tr("زمانت کجا رفت", "Where your time went")} className="ts-rep-split" action={rows.length ? <span className="ts-rep-count ts-num"><HM min={r.totalMinutes} /></span> : undefined}>
          {rows.length === 0 ? <TsEmpty icon={<PieChart />} text={tr("این بازه چیزی ثبت نشده.", "Nothing tracked in this range.")} /> : (
            <>
              {dims.length > 1 && (
                <SegmentedTabs<string> className="ts-seg-sm ts-splittabs" ariaLabel={tr("دسته‌بندی", "Group by")} active={dim?.k ?? "project"} onChange={setSplitKey} options={dims.map((d) => ({ value: d.k, label: d.label }))} />
              )}
              <div className="ts-split is-thick m-bar" aria-hidden>
                {rows.map((x) => <i key={x.key} style={{ flex: Math.max(1, x.min), ["--c" as string]: x.c }} />)}
              </div>
              <ul className="ts-legend m-stagger">
                {rows.map((x) => (
                  <li key={x.key} style={{ ["--c" as string]: x.c }}>
                    <i aria-hidden />
                    <span className="ts-grow">{x.name}</span>
                    <span className="ts-num ts-row-dur">{fmtHM(x.min)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </TsBox>
      ) : null}
    </>
  );
}
