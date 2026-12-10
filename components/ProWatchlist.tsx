"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Maximize2, Minimize2, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { findSymbol } from "@/lib/marketData/catalog";
import type { MarketQuote } from "@/lib/marketData/types";
import { subscribeLive } from "@/lib/marketData/liveClient";
import { tr } from "@/lib/proChart/en";
import { fmtPct, fmtPriceTv, fmtSigned, fmtVolShort } from "@/lib/proChart/tvFormat";
import { ProSymIcon } from "./ProSymIcon";

export type WatchDetail = {
  code: string;
  name: string;
  venue: string;
  kind: string;
  currency: string;
  open: boolean | null;
  digits: number;
  price: number | null;
  change: number | null;
  changePct: number | null;
  volume: number | null;
  note?: string;
};

const fmtPrice = fmtPriceTv;
const SPLIT_KEY = "arion:proWatchSplit";

type SortKey = "sym" | "last" | "chg" | "pct";
type Sort = { key: SortKey; dir: 1 | -1 } | null;

/** price with the last digit small and raised (TradingView watchlist style) */
function PriceText({ text }: { text: string }) {
  if (text.length < 3 || !/\d$/.test(text)) return <>{text}</>;
  return <>{text.slice(0, -1)}<sup className="pc-watch-lastdigit">{text.slice(-1)}</sup></>;
}

/** سلول قیمت با چشمک سبز/قرمز هنگام تغییر (مثل تریدینگ‌ویو، حدود 600ms) */
function FlashPrice({ value, text }: { value: number | null; text: string }) {
  const prev = useRef<number | null>(null);
  const [fl, setFl] = useState<{ d: "up" | "down"; n: number } | null>(null);
  useEffect(() => {
    if (value != null && prev.current != null && value !== prev.current) setFl((o) => ({ d: value > prev.current! ? "up" : "down", n: (o?.n ?? 0) + 1 }));
    prev.current = value;
  }, [value]);
  return <span key={fl ? fl.n : 0} className={`pc-watch-price${fl ? ` pc-flash-${fl.d}` : ""}`} dir="ltr"><PriceText text={text} /></span>;
}

/** واچ‌لیست با قیمت زنده (هر 3 ثانیه از کش مشترک 2 ثانیه‌ای سرور، با مکث وقتی تب مخفیه، پس‌رفت روی 429/503) */
export function ProWatchlist({
  symbols, active, onSelect, onAdd, onRemove, onReset, onClear, detail, expanded, onExpand,
}: {
  symbols: string[];
  active: string;
  onSelect: (code: string) => void;
  onAdd: () => void;
  onRemove: (code: string) => void;
  onReset?: () => void;
  onClear?: () => void;
  detail?: WatchDetail;
  /** the side panel is widened to its maximum */
  expanded?: boolean;
  onExpand?: () => void;
}) {
  const [menu, setMenu] = useState<null | "list" | "more">(null);
  const [detailH, setDetailH] = useState(214);
  useEffect(() => { try { const v = Number(localStorage.getItem(SPLIT_KEY)); if (v >= 120 && v <= 520) setDetailH(v); } catch { /* */ } }, []);
  useEffect(() => {
    if (!menu) return;
    const f = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.(".pc-wl-menuwrap")) setMenu(null); };
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, [menu]);
  const dragSplit = (e: React.PointerEvent) => {
    e.preventDefault();
    const y0 = e.clientY, h0 = detailH;
    let last = h0;
    const mv = (ev: PointerEvent) => { last = Math.max(120, Math.min(520, h0 - (ev.clientY - y0))); setDetailH(last); };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); try { localStorage.setItem(SPLIT_KEY, String(Math.round(last))); } catch { /* */ } };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const [failed, setFailed] = useState(false);
  const key = symbols.join(",");
  const [sort, setSort] = useState<Sort>(null);
  const [rowMenu, setRowMenu] = useState<null | { code: string; x: number; y: number }>(null);
  // live prices only for rows that are on screen (IntersectionObserver); until the observer reports, the first rows are used
  const visibleRef = useRef<Set<string> | null>(null);
  const keyRef = useRef(key);
  keyRef.current = key;
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const root = listRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const seen = new Set<string>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const c = (e.target as HTMLElement).dataset.code;
        if (!c) continue;
        if (e.isIntersecting) seen.add(c); else seen.delete(c);
      }
      visibleRef.current = new Set(seen);
    }, { root, rootMargin: "40px 0px" });
    root.querySelectorAll<HTMLElement>("[data-code]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [key, sort]);
  useEffect(() => {
    if (!rowMenu) return;
    const close = () => setRowMenu(null);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    window.addEventListener("blur", close);
    return () => { window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", esc); window.removeEventListener("blur", close); };
  }, [rowMenu]);

  // قیمت‌ها از حلقه‌ی زنده‌ی مشترک چارت (یک درخواست /api/market/live برای چارت + واچ‌لیست)
  useEffect(() => {
    if (!key) return;
    return subscribeLive({
      wants: () => {
        const all = keyRef.current ? keyRef.current.split(",") : [];
        const vis = visibleRef.current;
        return { quotes: vis && vis.size ? all.filter((c) => vis.has(c)) : all.slice(0, 24) };
      },
      onData: (d) => {
        const list = d.quotes;
        if (!list?.length) return;
        setQuotes((prev) => {
          let next: Record<string, MarketQuote> | null = null;
          for (const q of list) {
            const o = prev[q.code];
            if (o && o.price === q.price && o.change === q.change && o.changePct === q.changePct) continue;
            next ??= { ...prev };
            next[q.code] = q;
          }
          return next ?? prev;
        });
      },
      onStatus: (ok) => setFailed(!ok),
    });
  }, [key]);

  const rows = useMemo(() => {
    if (!sort) return symbols;
    const val = (c: string): number | string | null => {
      const q = quotes[c];
      return sort.key === "sym" ? c : !q ? null : sort.key === "last" ? q.price : sort.key === "chg" ? q.change : q.changePct;
    };
    return symbols.slice().sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === null && y === null) return 0;
      if (x === null) return 1; // no data sinks to the bottom either way
      if (y === null) return -1;
      const r = typeof x === "string" ? x.localeCompare(y as string) : (x as number) - (y as number);
      return r * sort.dir;
    });
  }, [symbols, sort, quotes]);
  const cycleSort = (k: SortKey) => setSort((o) => (!o || o.key !== k ? { key: k, dir: 1 } : o.dir === 1 ? { key: k, dir: -1 } : null));
  const q0 = quotes[active];
  const dPrice = detail?.price ?? q0?.price ?? null;
  const dChg = q0 ? q0.change : detail?.change ?? null;
  const dPct = q0 ? q0.changePct : detail?.changePct ?? null;
  const dUp = (dChg ?? 0) >= 0;

  return (
    <aside className="pc-watch" aria-label="Watchlist">
      <div className="pc-watch-head">
        <div className="pc-wl-menuwrap">
          <button type="button" className="pc-wl-name" aria-haspopup="menu" aria-expanded={menu === "list"} onClick={() => setMenu(menu === "list" ? null : "list")}>
            <b>Watchlist</b><ChevronDown size={14} />
          </button>
          {menu === "list" && (
            <div className="pc-wl-menu" role="menu">
              <button type="button" role="menuitemradio" aria-checked className="pc-pop-item is-on" onClick={() => setMenu(null)}>Watchlist</button>
            </div>
          )}
        </div>
        <span className="pc-grow" />
        <button type="button" className="pc-iconbtn" aria-label="Add symbol" title="Add symbol" onClick={onAdd}><Plus size={20} strokeWidth={1.4} /></button>
        {onExpand && <button type="button" className="pc-iconbtn" aria-label={expanded ? "Collapse panel" : "Expand panel"} title={expanded ? "Collapse panel" : "Expand panel"} aria-pressed={!!expanded} onClick={onExpand}>{expanded ? <Minimize2 size={18} strokeWidth={1.4} /> : <Maximize2 size={18} strokeWidth={1.4} />}</button>}
        <div className="pc-wl-menuwrap">
          <button type="button" className="pc-iconbtn" aria-haspopup="menu" aria-expanded={menu === "more"} aria-label="More" title="More" onClick={() => setMenu(menu === "more" ? null : "more")}><MoreHorizontal size={20} strokeWidth={1.4} /></button>
          {menu === "more" && (
            <div className="pc-wl-menu is-end" role="menu">
              <button type="button" role="menuitem" className="pc-pop-item" onClick={() => { onReset?.(); setMenu(null); }}>Reset to default list</button>
              <button type="button" role="menuitem" className="pc-pop-item" disabled={!symbols.length} onClick={() => { onClear?.(); setMenu(null); }}>Clear list</button>
            </div>
          )}
        </div>
      </div>
      <div className="pc-watch-cols" role="row">
        {([["sym", "Symbol"], ["last", "Last"], ["chg", "Chg"], ["pct", "Chg%"]] as const).map(([k, label]) => (
          <button key={k} type="button" role="columnheader" className={`pc-watch-th${sort?.key === k ? " is-sorted" : ""}`} aria-sort={sort?.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"} title={`Sort by ${label}`} onClick={() => cycleSort(k)}>
            <span>{label}</span>{sort?.key === k && (sort.dir === 1 ? <ChevronUp size={12} strokeWidth={1.6} /> : <ChevronDown size={12} strokeWidth={1.6} />)}
          </button>
        ))}
      </div>
      <ul className="pc-watch-list" ref={listRef}>
        {rows.map((code) => {
          const info = findSymbol(code);
          const q = quotes[code];
          const up = q ? q.change >= 0 : true;
          const dg = info?.digits ?? 4;
          return (
            <li key={code} data-code={code} className={`pc-watch-row${code === active ? " is-active" : ""}`} onContextMenu={(e) => { e.preventDefault(); setRowMenu({ code, x: Math.min(e.clientX, window.innerWidth - 190), y: Math.min(e.clientY, window.innerHeight - 50) }); }}>
              <button type="button" className="pc-watch-main" onClick={() => onSelect(code)}
                onKeyDown={(e) => { if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onRemove(code); } }}>
                <span className="pc-watch-sym"><ProSymIcon code={code} size={18} /><span className="pc-watch-code" dir="ltr">{code}</span></span>
                <FlashPrice value={q ? q.price : null} text={q ? fmtPrice(q.price, dg) : "—"} />
                <span className={`pc-watch-chg ${q ? (up ? "is-up" : "is-down") : ""}`} dir="ltr">{q ? fmtSigned(q.change, dg).replace(/^\+/, "") : ""}</span>
                <span className={`pc-watch-pct ${q ? (up ? "is-up" : "is-down") : ""}`} dir="ltr">{q ? fmtPct(q.changePct).replace(/^\+/, "") : ""}</span>
              </button>
            </li>
          );
        })}
        {!symbols.length && <li className="pc-empty">This list is empty</li>}
      </ul>
      {rowMenu && (
        <div className="pcm pc-wl-ctx" style={{ left: rowMenu.x, top: rowMenu.y }} role="menu" dir="ltr" onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
          <button type="button" role="menuitem" className="pcm-item" onClick={() => { onRemove(rowMenu.code); setRowMenu(null); }}>
            <span className="pcm-ico"><Trash2 size={18} strokeWidth={1.2} /></span><span className="pcm-lbl">Remove {rowMenu.code}</span><span className="pcm-key">Del</span>
          </button>
        </div>
      )}
      {failed && <p className="pc-watch-note">Quotes unavailable</p>}
      {detail && (
        <>
          <div className="pc-wl-split" role="separator" aria-orientation="horizontal" tabIndex={0} aria-label="Resize list and details" onPointerDown={dragSplit}
            onKeyDown={(e) => { const d = e.key === "ArrowUp" ? 20 : e.key === "ArrowDown" ? -20 : 0; if (d) { e.preventDefault(); setDetailH((h) => { const n = Math.max(120, Math.min(520, h + d)); try { localStorage.setItem(SPLIT_KEY, String(n)); } catch { /* */ } return n; }); } }} />
          <section className="pc-detail" style={{ height: detailH }} aria-label={`${detail.code} details`}>
            <div className="pc-detail-head">
              <ProSymIcon code={detail.code} size={22} /><b dir="ltr">{detail.code}</b>
            </div>
            <div className="pc-detail-sub">{detail.name}{detail.venue ? ` \u00B7 ${detail.venue}` : ""}</div>
            {detail.kind && <div className="pc-detail-kind">{detail.kind}</div>}
            <div className="pc-detail-px" dir="ltr">
              <span className="pc-detail-last">{fmtPrice(dPrice, detail.digits)}</span>
              {detail.currency && <sup>{detail.currency}</sup>}
            </div>
            {dChg != null && dPct != null && (
              <div className={`pc-detail-chg ${dUp ? "is-up" : "is-down"}`} dir="ltr">{fmtSigned(dChg, detail.digits)} {fmtPct(dPct)}</div>
            )}
            {detail.open != null && (
              <div className={`pc-detail-status ${detail.open ? "is-open" : "is-closed"}`}><i aria-hidden />{detail.open ? "Market open" : "Market closed"}</div>
            )}
            {detail.note && <div className="pc-detail-note">{detail.note}</div>}
            {detail.volume != null && detail.volume > 0 && (
              <div className="pc-detail-rows"><div><span>Volume</span><b dir="ltr">{fmtVolShort(detail.volume)}</b></div></div>
            )}
          </section>
        </>
      )}
    </aside>
  );
}
