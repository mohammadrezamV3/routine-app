"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
import { MARKET_SYMBOLS, searchSymbols } from "@/lib/marketData/catalog";
import type { MarketCategory, MarketSymbol } from "@/lib/marketData/types";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { SegmentedTabs } from "./SegmentedTabs";
import { tr } from "@/lib/i18n";

type Cat = "all" | MarketCategory;

function catLabel(c: Cat): string {
  switch (c) {
    case "all": return tr("همه", "All");
    case "forex": return tr("فارکس", "Forex");
    case "metals": return tr("فلزات", "Metals");
    case "crypto": return tr("کریپتو", "Crypto");
    case "indices": return tr("شاخص‌ها", "Indices");
    case "energy": return tr("انرژی", "Energy");
    case "commodities": return tr("کالاها", "Commodities");
    case "stocks": return tr("سهام", "Stocks");
  }
}

/** پنجره‌ی جست‌وجوی نماد با تب دسته‌ها؛ انتخاب = onPick(code) و بسته شدن. */
export function ProSymbolSearch({
  host, current, title, initialQuery, onPick, onClose,
}: {
  host: HTMLElement | null;
  current?: string;
  title?: string;
  initialQuery?: string;
  onPick: (code: string) => void;
  onClose: () => void;
}) {
  useLockBodyScroll(true);
  const [q, setQ] = useState(initialQuery ?? "");
  const [cat, setCat] = useState<Cat>("all");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { const el = inputRef.current; if (!el) return; el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch { /* */ } }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const cats = useMemo(() => {
    const present = new Set(MARKET_SYMBOLS.map((s) => s.category));
    return (["all", "forex", "metals", "crypto", "indices", "energy", "commodities", "stocks"] as Cat[]).filter((c) => c === "all" || present.has(c));
  }, []);

  const list: MarketSymbol[] = useMemo(() => {
    const base = q.trim() ? searchSymbols(q, 200) : MARKET_SYMBOLS.slice();
    return cat === "all" ? base : base.filter((s) => s.category === cat);
  }, [q, cat]);

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog" role="dialog" aria-label={title ?? tr("جست‌وجوی نماد", "Symbol search")}>
        <div className="pc-dialog-head">
          <h3>{title ?? tr("جست‌وجوی نماد", "Symbol search")}</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button>
        </div>
        <div className="pc-search-field">
          <Search size={15} aria-hidden />
          <input
            ref={inputRef}
            className="wsearch-newform-name pc-search-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr("نام یا کد نماد، مثل EURUSD", "Name or code, e.g. EURUSD")}
            aria-label={tr("جست‌وجوی نماد", "Symbol search")}
            autoComplete="off"
          />
        </div>
        <div className="pc-scroll-x">
          <SegmentedTabs<Cat> options={cats.map((c) => ({ value: c, label: catLabel(c) }))} active={cat} onChange={setCat} ariaLabel={tr("دسته", "Category")} />
        </div>
        <ul className="pc-sym-list">
          {list.map((s) => (
            <li key={s.code}>
              <button type="button" className={`pc-sym-row${s.code === current ? " is-current" : ""}`} onClick={() => { onPick(s.code); onClose(); }}>
                <b dir="ltr">{s.code}</b>
                <span>{s.label}</span>
                <em>{catLabel(s.category)}</em>
              </button>
            </li>
          ))}
          {!list.length && <li className="pc-empty">{tr("نمادی پیدا نشد", "No symbols found")}</li>}
        </ul>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
