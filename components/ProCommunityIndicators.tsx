"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { Code2, Flag, Heart, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { INDICATOR_META, INDICATOR_ORDER, type IndicatorCategory } from "@/lib/indicators/meta";
import type { IndicatorKind } from "@/lib/marketData/types";
import type { CustomIndicatorDto } from "@/lib/marketData/indicatorDto";
import { IndApiError, indApi, type PublicPage } from "@/lib/proScript/client";
import { useSearchQuery } from "@/lib/useSearchQuery";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import type { CustomIndicatorsApi } from "./useCustomIndicators";
import { SegmentedTabs } from "./SegmentedTabs";
import { FriendAvatar } from "./FriendAvatar";
import { GoldenName } from "./GoldenName";
import { TickButton } from "./TickButton";
import { Spinner } from "./Spinner";
import { ProScriptCodeView } from "./ProScriptCode";
import { tr } from "@/lib/i18n";
import "./pro-script.css";

const ProScriptEditor = dynamic(() => import("./ProScriptEditor").then((m) => m.ProScriptEditor), { ssr: false });

type Tab = "builtin" | "community" | "mine";
type Cat = "all" | IndicatorCategory;
const CATS: Cat[] = ["all", "trend", "momentum", "volatility", "volume", "bands", "other"];
const catLabel = (c: Cat): string => {
  switch (c) {
    case "all": return tr("همه", "All");
    case "trend": return tr("روند", "Trend");
    case "momentum": return tr("مومنتوم", "Momentum");
    case "volatility": return tr("نوسان", "Volatility");
    case "volume": return tr("حجم", "Volume");
    case "bands": return tr("باندها", "Bands");
    default: return tr("سایر", "Other");
  }
};
const KINDS = INDICATOR_ORDER.filter((k) => k !== "volume" && INDICATOR_META[k]);

type Ctl = Pick<CustomIndicatorsApi, "preview" | "clearPreview" | "add" | "syncSaved" | "update" | "active" | "remove">;

/** پنل کتابخانه‌ی اندیکاتورها: سایت (همیشه اول)، جامعه، مال من. `only` فقط یکی از تب‌ها رو بدون نوار تب نشون می‌ده. */
export function ProCommunityIndicators({
  host, ctl, onAddBuiltin, only,
}: {
  host: HTMLElement | null;
  ctl: Ctl;
  onAddBuiltin: (kind: IndicatorKind) => void;
  only?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(only ?? "builtin");
  const [editing, setEditing] = useState<{ dto: CustomIndicatorDto | null } | null>(null);
  const [mineVer, setMineVer] = useState(0);
  const cur = only ?? tab;

  return (
    <div className="ps-lib">
      {!only && (
        <SegmentedTabs<Tab>
          options={[
            { value: "builtin", label: tr("اندیکاتورهای سایت", "Site indicators") },
            { value: "community", label: tr("جامعه", "Community") },
            { value: "mine", label: tr("مال من", "Mine") },
          ]}
          active={tab}
          onChange={setTab}
          ariaLabel={tr("منبع اندیکاتور", "Indicator source")}
        />
      )}
      {cur === "builtin" && <BuiltinList onAdd={onAddBuiltin} />}
      {cur === "community" && <CommunityList host={host} ctl={ctl} />}
      {cur === "mine" && <MineList ctl={ctl} version={mineVer} onEdit={(dto) => setEditing({ dto })} />}
      {editing && (
        <ProScriptEditor
          host={host}
          initial={editing.dto}
          ctl={ctl}
          onClose={() => setEditing(null)}
          onSaved={() => setMineVer((v) => v + 1)}
          onDeleted={(id) => { ctl.active.filter((a) => a.indId === id).forEach((a) => ctl.remove(a.id)); setMineVer((v) => v + 1); }}
        />
      )}
    </div>
  );
}

// ── اندیکاتورهای سایت ─────────────────────────────────
function BuiltinList({ onAdd }: { onAdd: (k: IndicatorKind) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Cat>("all");
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return KINDS.filter((k) => {
      const m = INDICATOR_META[k];
      if (cat !== "all" && m.category !== cat) return false;
      return !needle || `${m.label} ${m.author} ${m.description ?? ""} ${k}`.toLowerCase().includes(needle);
    });
  }, [q, cat]);
  return (
    <>
      <div className="pc-search-field">
        <Search size={15} aria-hidden />
        <input className="wsearch-newform-name pc-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("جست‌وجوی اندیکاتور یا سازنده", "Search indicator or author")} aria-label={tr("جست‌وجو", "Search")} autoComplete="off" />
      </div>
      <div className="pc-scroll-x">
        <SegmentedTabs<Cat> options={CATS.map((c) => ({ value: c, label: catLabel(c) }))} active={cat} onChange={setCat} ariaLabel={tr("دسته‌بندی", "Category")} />
      </div>
      <ul className="ps-list">
        {list.map((k) => {
          const m = INDICATOR_META[k];
          return (
            <li key={k} className="ps-row">
              <div className="ps-row-main">
                <b>{m.label}</b>
                <em>{tr("سازنده", "By")}: {m.author}</em>
                {m.description && <small>{m.description}</small>}
              </div>
              <span className="ps-badge">{m.overlay ? tr("روی قیمت", "Overlay") : tr("پنل جدا", "Pane")}</span>
              <button type="button" className="btn btn-icon btn-tonal btn-sm" aria-label={tr("افزودن به چارت", "Add to chart")} onClick={() => onAdd(k)}><Plus size={15} /></button>
            </li>
          );
        })}
        {list.length === 0 && <li className="pc-empty">{tr("اندیکاتوری پیدا نشد", "No indicators found")}</li>}
      </ul>
    </>
  );
}

// ── جامعه ─────────────────────────────────────────────
type Sort = "popular" | "new";

function CommunityList({ host, ctl }: { host: HTMLElement | null; ctl: Ctl }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("popular");
  // sort داخل کلید جست‌وجو می‌ره تا با عوض‌شدنش هم دوباره خونده بشه (useSearchQuery فقط به query نگاه می‌کنه)
  const first = useSearchQuery<PublicPage>({
    query: `${sort}:${q}`, minLength: 0,
    buildUrl: (s) => { const i = s.indexOf(":"); const t = s.slice(i + 1); return indApi.publicUrl(t.trim().length < 2 ? "" : t, s.slice(0, i) === "new" ? "new" : "popular"); },
    parse: (j) => ({ items: Array.isArray(j?.items) ? j.items : [], nextCursor: typeof j?.nextCursor === "string" ? j.nextCursor : null }),
  });
  const key = `${q.trim()}|${sort}`;
  const [pages, setPages] = useState<{ key: string; items: CustomIndicatorDto[]; cursor: string | null }>({ key: "", items: [], cursor: null });
  const [loadingMore, setLoadingMore] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, { liked: boolean; likesCount: number }>>({});
  const [report, setReport] = useState<CustomIndicatorDto | null>(null);
  const [code, setCode] = useState<{ dto: CustomIndicatorDto; source: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const sentinel = useRef<HTMLLIElement>(null);

  // صفحه‌ی اول که رسید لیست ریست می‌شه؛ صفحه‌های بعدی با cursor ادامه می‌دن
  useEffect(() => {
    if (first.data) setPages({ key, items: first.data.items, cursor: first.data.nextCursor });
  }, [first.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadMore = useCallback(async () => {
    if (!pages.cursor || loadingMore || pages.key !== key) return;
    setLoadingMore(true);
    try {
      const r = await indApi.publicPage(q, sort, pages.cursor);
      setPages((p) => (p.key === key ? { key, items: [...p.items, ...r.items.filter((x) => !p.items.some((y) => y.id === x.id))], cursor: r.nextCursor } : p));
    } catch { /* */ }
    finally { setLoadingMore(false); }
  }, [pages, loadingMore, key, q, sort]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !pages.cursor) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) void loadMore(); }, { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [pages.cursor, loadMore]);

  const like = async (d: CustomIndicatorDto) => {
    const prev = overrides[d.id] ?? { liked: !!d.liked, likesCount: d.likesCount };
    setOverrides((o) => ({ ...o, [d.id]: { liked: !prev.liked, likesCount: Math.max(0, prev.likesCount + (prev.liked ? -1 : 1)) } }));
    try { const r = await indApi.like(d.id); setOverrides((o) => ({ ...o, [d.id]: { liked: r.liked, likesCount: r.likesCount } })); }
    catch { setOverrides((o) => ({ ...o, [d.id]: prev })); }
  };

  const fetchSource = async (d: CustomIndicatorDto): Promise<string | null> => {
    if (d.source) return d.source;
    try { const r = await indApi.get(d.id); return r.indicator.source ?? null; }
    catch (e) { setMsg(e instanceof IndApiError ? e.message : tr("خطایی پیش اومد", "Something went wrong")); return null; }
  };
  const addToChart = async (d: CustomIndicatorDto) => {
    setBusyId(d.id); setMsg(null);
    try {
      const src = await fetchSource(d);
      if (!src) return;
      void indApi.use(d.id).catch(() => { /* */ });
      ctl.add({ indId: d.id, name: d.name, source: src, overlay: d.overlay, authorName: d.author.name });
      setMsg(tr("به چارت اضافه شد", "Added to the chart"));
    } finally { setBusyId(null); }
  };
  const viewCode = async (d: CustomIndicatorDto) => {
    setBusyId(d.id);
    try { const src = await fetchSource(d); if (src) setCode({ dto: d, source: src }); }
    finally { setBusyId(null); }
  };

  const loadedFirst = !first.loading && pages.key === key;

  return (
    <>
      <div className="pc-search-field">
        <Search size={15} aria-hidden />
        <input className="wsearch-newform-name pc-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("جست‌وجوی اندیکاتور جامعه", "Search community indicators")} aria-label={tr("جست‌وجو", "Search")} autoComplete="off" />
      </div>
      <SegmentedTabs<Sort> options={[{ value: "popular", label: tr("محبوب‌ترین", "Popular") }, { value: "new", label: tr("تازه‌ترین", "Newest") }]} active={sort} onChange={setSort} ariaLabel={tr("مرتب‌سازی", "Sort")} />
      {first.notice && <p className="search-notice">{first.notice}</p>}
      {msg && <p className="ps-msg" role="status">{msg}</p>}
      <ul className="ps-list">
        {pages.items.map((d) => {
          const ov = overrides[d.id];
          const liked = ov ? ov.liked : !!d.liked;
          const likes = ov ? ov.likesCount : d.likesCount;
          return (
            <li key={d.id} className="ps-row ps-row-col">
              <div className="ps-row-top">
                <div className="ps-row-main">
                  <b>{d.name}</b>
                  <span className="ps-author">
                    <FriendAvatar name={d.author.name} avatarUrl={d.author.avatar ?? null} size={18} />
                    <GoldenName golden={d.author.golden} staff={d.author.staff}>{d.author.name}</GoldenName>
                  </span>
                  {d.description && <small>{d.description}</small>}
                </div>
                <span className="ps-badge">{d.overlay ? tr("روی قیمت", "Overlay") : tr("پنل جدا", "Pane")}</span>
              </div>
              <div className="ps-row-actions">
                <span className="ps-stat" title={tr("استفاده", "Uses")}>{d.usesCount} {tr("استفاده", "uses")}</span>
                <span className="pc-grow" />
                <button type="button" className={`btn btn-sm btn-ghost ps-like${liked ? " is-on" : ""}`} aria-pressed={liked} aria-label={tr("پسندیدن", "Like")} onClick={() => void like(d)}><Heart size={14} fill={liked ? "currentColor" : "none"} />{likes}</button>
                <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("دیدن کد", "View code")} disabled={busyId === d.id} onClick={() => void viewCode(d)}><Code2 size={15} /></button>
                {!d.mine && <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("گزارش", "Report")} onClick={() => setReport(d)}><Flag size={14} /></button>}
                <button type="button" className={`btn btn-tonal btn-sm${busyId === d.id ? " is-loading" : ""}`} disabled={busyId === d.id} onClick={() => void addToChart(d)}>
                  {busyId === d.id ? <Spinner size={14} /> : <Plus size={14} />}{tr("افزودن", "Add")}
                </button>
              </div>
            </li>
          );
        })}
        {pages.items.length === 0 && loadedFirst && <li className="pc-empty">{tr("هنوز اندیکاتوری منتشر نشده", "Nothing published yet")}</li>}
        {pages.cursor && <li ref={sentinel} className="ps-more">{loadingMore && <Spinner size={16} />}</li>}
      </ul>
      {report && <ReportSheet host={host} dto={report} onClose={() => setReport(null)} onDone={() => setMsg(tr("گزارشت ثبت شد", "Report sent"))} />}
      {code && <CodeSheet host={host} dto={code.dto} source={code.source} onClose={() => setCode(null)} />}
    </>
  );
}

function ReportSheet({ host, dto, onClose, onDone }: { host: HTMLElement | null; dto: CustomIndicatorDto; onClose: () => void; onDone: () => void }) {
  useLockBodyScroll(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setBusy(true); setErr(null);
    try { await indApi.report(dto.id, reason); onDone(); onClose(); }
    catch (e) { setErr(e instanceof IndApiError ? e.message : tr("خطایی پیش اومد", "Something went wrong")); setBusy(false); }
  };
  return createPortal(
    <>
      <div className="modal-overlay open pc-ov ps-ov2" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog pc-sheet ps-small" role="dialog" aria-label={tr("گزارش اندیکاتور", "Report indicator")}>
        <div className="pc-dialog-head"><h3>{tr("گزارش", "Report")}: {dto.name}</h3><button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button></div>
        <textarea className="wsearch-newform-name trade-glass-field" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr("چه مشکلی داره؟ (حداقل 3 حرف)", "What's wrong? (3 characters min)")} />
        {err && <p className="ps-msg is-err">{err}</p>}
        <div className="ps-foot"><span className="pc-grow" /><button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
          <button type="button" className={`btn btn-primary btn-sm${busy ? " is-loading" : ""}`} disabled={busy || reason.trim().length < 3} onClick={() => void send()}>{busy && <Spinner size={14} />}{tr("ارسال گزارش", "Send report")}</button></div>
      </div>
    </>,
    host ?? document.body,
  );
}

function CodeSheet({ host, dto, source, onClose }: { host: HTMLElement | null; dto: CustomIndicatorDto; source: string; onClose: () => void }) {
  useLockBodyScroll(true);
  return createPortal(
    <>
      <div className="modal-overlay open pc-ov ps-ov2" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog ps-editor ps-small" role="dialog" aria-label={tr("کد اندیکاتور", "Indicator code")}>
        <div className="pc-dialog-head"><h3>{dto.name}</h3><button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button></div>
        <p className="ps-hint">{tr("سازنده", "By")}: <GoldenName golden={dto.author.golden} staff={dto.author.staff}>{dto.author.name}</GoldenName></p>
        <ProScriptCodeView source={source} />
      </div>
    </>,
    host ?? document.body,
  );
}

// ── مال من ───────────────────────────────────────────
function MineList({ ctl, version, onEdit }: { ctl: Ctl; version: number; onEdit: (d: CustomIndicatorDto | null) => void }) {
  const [list, setList] = useState<CustomIndicatorDto[] | null>(null);
  const [max, setMax] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => {
    let dead = false;
    indApi.mine().then((r) => { if (!dead) { setList(r.indicators); setMax(r.max); } }).catch((e) => { if (!dead) { setList([]); setErr(e instanceof IndApiError ? e.message : null); } });
    return () => { dead = true; };
  }, [version]);

  const togglePub = async (d: CustomIndicatorDto) => {
    setErr(null);
    try { const r = await indApi.publish(d.id, !d.isPublic); setList((l) => l && l.map((x) => (x.id === d.id ? { ...x, ...r.indicator, source: x.source } : x))); }
    catch (e) { setErr(e instanceof IndApiError ? e.message : tr("خطایی پیش اومد", "Something went wrong")); }
  };
  const del = async (d: CustomIndicatorDto) => {
    if (confirm !== d.id) { setConfirm(d.id); return; }
    try { await indApi.remove(d.id); ctl.active.filter((a) => a.indId === d.id).forEach((a) => ctl.remove(a.id)); setList((l) => l && l.filter((x) => x.id !== d.id)); setConfirm(null); }
    catch (e) { setErr(e instanceof IndApiError ? e.message : tr("خطایی پیش اومد", "Something went wrong")); }
  };
  const add = (d: CustomIndicatorDto) => { if (d.source) ctl.add({ indId: d.id, name: d.name, source: d.source, overlay: d.overlay, authorName: d.author.name }); };

  return (
    <>
      <div className="ps-mine-head">
        <span className="ps-hint" dir="ltr">{list ? `${list.length}${max ? ` / ${max}` : ""}` : ""}</span>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onEdit(null)}><Plus size={14} />{tr("اندیکاتور جدید", "New indicator")}</button>
      </div>
      {err && <p className="ps-msg is-err">{err}</p>}
      <ul className="ps-list">
        {list === null && <li className="ps-more"><Spinner size={16} /></li>}
        {list?.map((d) => (
          <li key={d.id} className="ps-row ps-row-col">
            <div className="ps-row-top">
              <div className="ps-row-main">
                <b>{d.name}</b>
                <span className="ps-author"><FriendAvatar name={d.author.name} avatarUrl={d.author.avatar ?? null} size={18} /><GoldenName golden={d.author.golden} staff={d.author.staff}>{d.author.name}</GoldenName></span>
                {d.hiddenByAdmin && <small className="ps-warn">{tr("توسط مدیریت از لیست عمومی برداشته شده", "Removed from the public list by moderators")}</small>}
              </div>
              <span className="ps-badge">{d.overlay ? tr("روی قیمت", "Overlay") : tr("پنل جدا", "Pane")}</span>
            </div>
            <div className="ps-row-actions">
              <button type="button" className="ps-pub-toggle" onClick={() => void togglePub(d)} aria-label={tr("عمومی", "Public")}>
                <TickButton as="span" checked={d.isPublic} size={20} /><span>{tr("عمومی", "Public")}</span>
              </button>
              <span className="pc-grow" />
              <button type="button" className={`btn btn-icon btn-sm ${confirm === d.id ? "btn-danger" : "btn-bare"}`} aria-label={confirm === d.id ? tr("تایید حذف", "Confirm delete") : tr("حذف", "Delete")} onClick={() => void del(d)}><Trash2 size={14} /></button>
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("ویرایش", "Edit")} onClick={() => onEdit(d)}><Pencil size={14} /></button>
              <button type="button" className="btn btn-tonal btn-sm" onClick={() => add(d)}><Plus size={14} />{tr("افزودن", "Add")}</button>
            </div>
          </li>
        ))}
        {list && list.length === 0 && <li className="pc-empty">{tr("هنوز اندیکاتوری نساختی", "You haven't made any indicators yet")}</li>}
      </ul>
    </>
  );
}
