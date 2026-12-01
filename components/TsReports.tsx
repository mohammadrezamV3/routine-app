"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BarChart3, ChevronLeft, ChevronRight, Download, FileText, ListChecks, PieChart, Sheet, Table2, Users } from "lucide-react";
import dynamic from "next/dynamic";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { TsHead } from "@/components/TsHead";
import { Spinner } from "@/components/Spinner";
import { TsRing } from "@/components/TsRings";
import { TsGuestPrompt, clockHM, colorVar, errMsg, initialOf, useTsAuth } from "@/components/tsShared";
import { faNum, isoLocal, jMonthName, jalaliToIso, weekdayShort } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { addDays, daysBetween, isValidDay, jalaliOfDay, monthRange, shiftRange, weekRange } from "@/lib/timesheet/days";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_COLORS, TS_REPORT_MAX_DAYS, type TsBucket, type TsColor, type TsEntry, type TsExportFormat, type TsGoogleTarget, type TsGroupDetail, type TsGroupSummary, type TsRangeKind, type TsReport, type TsToday } from "@/lib/timesheet/types";

import "@/components/ts-reports.css";

const TsEntrySheet = dynamic(() => import("@/components/TsEntrySheet").then((m) => m.TsEntrySheet), { ssr: false });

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
  const [exportErr] = useState<string | null>(sp.get("export_error") === "1" ? tr("خروجی گوگل ساخته نشد، دوباره امتحان کن.", "Google export failed. Try again.") : null);
  const [rev, setRev] = useState(0);
  const [editing, setEditing] = useState<{ entry: TsEntry; today: TsToday } | null>(null);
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
  useEffect(() => { if (sp.get("export_error") === "1") router.replace(path, { scroll: false }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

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

  const q = { scope: scope as "me" | "group", groupId, from, to };
  const openEdit = useCallback(async (entry: TsEntry) => {
    try { const today = await tsApi.today(); setEditing({ entry, today }); } catch (e) { setError(errMsg(e)); }
  }, []);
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
      {report && <Body r={report} groupColor={groups.find((g) => g.id === groupId)?.color ?? "blue"} nav={nav} meId={detail?.members.find((m) => m.isMe)?.userId ?? null} onEdit={openEdit} />}
    </div>
  );

  const aside = (
    <aside className="ts-col ts-aside m-stagger">
      <ExportBox q={q} googleExport={report ? report.googleExport : true} initialErr={exportErr} />
    </aside>
  );

  return (
    <>
      <TsHead sub={rangeLabel(from, to)} />
      <div className="ts-rgrid">{main}{aside}</div>
      {editing && (
        <TsEntrySheet
          today={editing.today}
          entry={editing.entry}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setRev((v) => v + 1); }}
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
            if (!iso) return;
            if (picker === "from") push({ kind: "custom", from: iso, to: iso > to ? iso : to });
            else push({ kind: "custom", from: iso < from ? iso : from, to: iso });
          }}
        />
      )}
    </>
  );
}

type RangeQ = { scope: "me" | "group"; groupId: string | null; from: string; to: string };

function fileNameOf(res: Response, fallback: string): string {
  const cd = res.headers.get("content-disposition") ?? "";
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (star) { try { return decodeURIComponent(star[1]); } catch { /* ادامه */ } }
  const plain = /filename="?([^";]+)"?/i.exec(cd);
  return plain ? plain[1] : fallback;
}

/** دانلود فایل بدون ترک صفحه: fetch ← blob ← لینک موقت */
async function downloadFile(url: string, fallbackName: string): Promise<void> {
  const res = await fetch(url, { credentials: "same-origin", headers: { Accept: "*/*" } });
  if (!res.ok) {
    let msg = "";
    try { const d = await res.json(); if (d && typeof d.error === "string") msg = d.error; } catch { /* بدنه‌ی غیر JSON */ }
    if (res.status === 401) throw new Error(tr("اول وارد حسابت شو.", "Sign in first."));
    if (res.status === 429 || res.status === 503) throw new Error(tr("یه کم صبر کن و دوباره امتحان کن.", "Wait a bit and try again."));
    throw new Error(msg && (/[^\x00-\x7F]/.test(msg) || msg.includes(" ")) ? msg : tr("خروجی ساخته نشد، دوباره امتحان کن.", "Export failed. Try again."));
  }
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileNameOf(res, fallbackName);
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

function ExportBox({ q, googleExport, initialErr }: { q: RangeQ; googleExport: boolean; initialErr: string | null }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(initialErr);

  async function file(key: string, format: TsExportFormat) {
    if (busy) return;
    setErr(null); setBusy(key);
    try { await downloadFile(tsApi.exportUrl({ ...q, format }), `timesheet.${format}`); }
    catch (e) { setErr(errMsg(e)); }
    finally { setBusy(null); }
  }
  function google(key: string, target: TsGoogleTarget) {
    if (!googleExport) { void file(key, target === "doc" ? "docx" : "xlsx"); return; }
    setErr(null);
    const w = window.open(tsApi.googleUrl({ ...q, target }), "_blank");
    if (w) { try { w.opener = null; } catch { /* بی‌خطر */ } } else window.location.assign(tsApi.googleUrl({ ...q, target }));
  }
  const tile = (key: string, cls: string, icon: React.ReactNode, label: string, onClick: () => void) => (
    <button type="button" className={`ts-xtile ${cls}${busy === key ? " is-loading" : ""}`} disabled={!!busy} onClick={onClick}>
      <i aria-hidden>{busy === key ? <Spinner size={16} label={null} /> : icon}</i>{label}
    </button>
  );
  return (
    <TsBox icon={<Download />} title={tr("خروجی همین گزارش", "Export this report")} className="ts-rep-export">
      {err && <p className="ts-error" role="alert">{err}</p>}
      <div className="ts-export-btns m-stagger">
        {tile("xlsx", "is-main", <Sheet size={16} />, tr("اکسل", "Excel"), () => file("xlsx", "xlsx"))}
        {tile("doc", "is-docs", <FileText size={16} />, tr("گوگل داکس", "Google Docs"), () => google("doc", "doc"))}
        {tile("sheet", "is-sheets", <Table2 size={16} />, tr("گوگل شیت", "Google Sheets"), () => google("sheet", "sheet"))}
      </div>
      <p className="ts-hint">{googleExport ? tr("گوگل توی یه تب جدا باز می‌شه.", "Google opens in a new tab.") : tr("فایلش دانلود می‌شه، بازش کن توی گوگل.", "It downloads as a file. Open it in Google.")}</p>
    </TsBox>
  );
}

function HM({ min }: { min: number }) {
  const t = Math.max(0, Math.round(min || 0));
  const h = Math.floor(t / 60);
  const m = t % 60;
  return <span className="ts-hm">{h > 0 && <><span>{h}</span><u>h</u></>}<span>{m}</span><u>m</u></span>;
}

function Body({ r, groupColor, nav, meId, onEdit }: { r: TsReport; groupColor: TsColor; nav: React.ReactNode; meId: string | null; onEdit: (e: TsEntry) => void }) {
  const [splitKey, setSplitKey] = useState("project");
  const [showAll, setShowAll] = useState(false);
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

  // حلقه فقط برای خودم و با هدف: جمع بازه نسبت به هدف روزانه ضرب‌در روزهای گذشته
  const ringTarget = goal ? goal * elapsedDays : 0;
  const ringPct = ringTarget ? Math.round((r.totalMinutes / ringTarget) * 100) : 0;
  const ring = r.scope === "me" && ringTarget > 0 ? (
    <TsRing
      value={r.totalMinutes / ringTarget}
      size={ringSize}
      center={<span className="tsr-pct">{Math.min(999, ringPct)}%</span>}
      caption={<><bdi>{fmtHM(r.totalMinutes)}</bdi> <u>{tr("از", "of")}</u> <bdi>{fmtHM(ringTarget)}</bdi></>}
      ariaLabel={tr("حلقه‌ی هدف این بازه", "Range goal ring")}
    />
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
              {ring}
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
            <>
            <ul className="ts-mlist m-stagger">
              {[...r.byMember].sort((a, b) => b.minutes - a.minutes).map((m, mi) => (
                <li key={m.userId}>
                  <span className="ts-memav" style={{ ["--c" as string]: colorVar(cycleColor(mi)) }} aria-hidden>{initialOf(m.name)}</span>
                  <span className="ts-mname">{m.name}</span>
                  <b className="ts-num">{fmtHM(m.minutes)}</b>
                  <div className="ts-split" aria-hidden>
                    {cols.map((c, i) => (m.byProject[c.key] ?? 0) > 0 ? <i key={c.key} style={{ flex: m.byProject[c.key], ["--c" as string]: colorVar(c.color ?? cycleColor(i)) }} /> : null)}
                  </div>
                </li>
              ))}
            </ul>
            <div className="ts-tablewrap ts-mtable m-rise-soft">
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
            </>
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

      {!empty && r.entries.length > 0 && (
        <TsBox icon={<ListChecks />} title={tr("ثبت‌ها", "Entries")} className="ts-rep-entries" action={<span className="ts-rep-count ts-num">{faNum(r.entryCount)}</span>}>
          <ul className="ts-entries">
            {(showAll ? r.entries : r.entries.slice(0, 8)).map((e) => {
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
                    <button type="button" className="ts-entry" aria-label={`${tr("ویرایش", "Edit")}: ${e.title}`} onClick={() => onEdit(e)}>{body}</button>
                  ) : (
                    <div className="ts-entry is-static">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {r.entries.length > 8 && (
            <button type="button" className="btn btn-ghost ts-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? tr("کمتر", "Show less") : tr(`${faNum(r.entries.length - 8)} تای دیگه`, `${r.entries.length - 8} more`)}
            </button>
          )}
        </TsBox>
      )}
    </>
  );
}
