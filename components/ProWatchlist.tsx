"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, MoreHorizontal, Plus, Trash2 } from "lucide-react";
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

/** سلول قیمت با چشمک سبز/قرمز هنگام تغییر (مثل تریدینگ‌ویو، حدود 600ms) */
function FlashPrice({ value, text }: { value: number | null; text: string }) {
  const prev = useRef<number | null>(null);
  const [fl, setFl] = useState<{ d: "up" | "down"; n: number } | null>(null);
  useEffect(() => {
    if (value != null && prev.current != null && value !== prev.current) setFl((o) => ({ d: value > prev.current! ? "up" : "down", n: (o?.n ?? 0) + 1 }));
    prev.current = value;
  }, [value]);
  return <span key={fl ? fl.n : 0} className={`pc-watch-price${fl ? ` pc-flash-${fl.d}` : ""}`} dir="ltr">{text}</span>;
}

/** واچ‌لیست با قیمت زنده (هر 3 ثانیه از کش مشترک 2 ثانیه‌ای سرور، با مکث وقتی تب مخفیه، پس‌رفت روی 429/503) */
export function ProWatchlist({
  symbols, active, onSelect, onAdd, onRemove, onReset, onClear, detail,
}: {
  symbols: string[];
  active: string;
  onSelect: (code: string) => void;
  onAdd: () => void;
  onRemove: (code: string) => void;
  onReset?: () => void;
  onClear?: () => void;
  detail?: WatchDetail;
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
  const keyRef = useRef(key);
  keyRef.current = key;

  // قیمت‌ها از حلقه‌ی زنده‌ی مشترک چارت (یک درخواست /api/market/live برای چارت + واچ‌لیست)
  useEffect(() => {
    if (!key) return;
    return subscribeLive({
      wants: () => ({ quotes: keyRef.current ? keyRef.current.split(",") : [] }),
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
        <button type="button" className="pc-iconbtn" aria-label="Add symbol" title="Add symbol" onClick={onAdd}><Plus size={18} strokeWidth={1.6} /></button>
        <div className="pc-wl-menuwrap">
          <button type="button" className="pc-iconbtn" aria-haspopup="menu" aria-expanded={menu === "more"} aria-label="More" title="More" onClick={() => setMenu(menu === "more" ? null : "more")}><MoreHorizontal size={18} strokeWidth={1.6} /></button>
          {menu === "more" && (
            <div className="pc-wl-menu is-end" role="menu">
              <button type="button" role="menuitem" className="pc-pop-item" onClick={() => { onReset?.(); setMenu(null); }}>Reset to default list</button>
              <button type="button" role="menuitem" className="pc-pop-item" disabled={!symbols.length} onClick={() => { onClear?.(); setMenu(null); }}>Clear list</button>
            </div>
          )}
        </div>
      </div>
      <div className="pc-watch-cols" aria-hidden><span>Symbol</span><span>Last</span><span>Chg</span><span>Chg%</span></div>
      <ul className="pc-watch-list">
        {symbols.map((code) => {
          const info = findSymbol(code);
          const q = quotes[code];
          const up = q ? q.change >= 0 : true;
          const dg = info?.digits ?? 4;
          return (
            <li key={code} className={`pc-watch-row${code === active ? " is-active" : ""}`}>
              <button type="button" className="pc-watch-main" onClick={() => onSelect(code)}
                onKeyDown={(e) => { if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onRemove(code); } }}>
                <span className="pc-watch-sym"><ProSymIcon code={code} size={18} /><span className="pc-watch-code" dir="ltr">{code}</span></span>
                <FlashPrice value={q ? q.price : null} text={q ? fmtPrice(q.price, dg) : "—"} />
                <span className={`pc-watch-chg ${q ? (up ? "is-up" : "is-down") : ""}`} dir="ltr">{q ? fmtSigned(q.change, dg).replace(/^\+/, "") : ""}</span>
                <span className={`pc-watch-pct ${q ? (up ? "is-up" : "is-down") : ""}`} dir="ltr">{q ? fmtPct(q.changePct).replace(/^\+/, "") : ""}</span>
              </button>
              <button type="button" className="pc-watch-x" aria-label={`Remove ${code} from watchlist`} title="Remove" onClick={() => onRemove(code)}><Trash2 size={14} /></button>
            </li>
          );
        })}
        {!symbols.length && <li className="pc-empty">This list is empty</li>}
      </ul>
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
