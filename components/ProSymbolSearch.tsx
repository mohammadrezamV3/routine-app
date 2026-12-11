"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
import { MARKET_SYMBOLS, searchSymbols } from "@/lib/marketData/catalog";
import type { MarketCategory, MarketSymbol } from "@/lib/marketData/types";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useDialogDismiss } from "@/lib/proChart/useDialogDismiss";
import { SegmentedTabs } from "./SegmentedTabs";
import { ProSymIcon } from "./ProSymIcon";
import { symbolKind, symbolName } from "@/lib/proChart/symbolMeta";
import { closeWithExit } from "@/lib/proChart/motion";

type Cat = "all" | MarketCategory;

function catLabel(c: Cat): string {
  switch (c) {
    case "all": return "All";
    case "forex": return "Forex";
    case "metals": return "Metals";
    case "crypto": return "Crypto";
    case "indices": return "Indices";
    case "energy": return "Energy";
    case "commodities": return "Commodities";
    case "stocks": return "Stocks";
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
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);
  const close = useCallback(() => closeWithExit(onClose), [onClose]);
  useDialogDismiss(close);

  const cats = useMemo(() => {
    const present = new Set(MARKET_SYMBOLS.map((s) => s.category));
    return (["all", "forex", "metals", "crypto", "indices", "energy", "commodities", "stocks"] as Cat[]).filter((c) => c === "all" || present.has(c));
  }, []);

  const list: MarketSymbol[] = useMemo(() => {
    const base = q.trim() ? searchSymbols(q, 200) : MARKET_SYMBOLS.slice();
    return cat === "all" ? base : base.filter((s) => s.category === cat);
  }, [q, cat]);

  // keyboard highlight like TradingView: typing highlights the first result, arrows move it (and keep it in view), Enter picks it
  useEffect(() => { setActive(q.trim() ? 0 : -1); listRef.current?.scrollTo({ top: 0 }); }, [q, cat]);
  useEffect(() => {
    if (active < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const onKey = (e: React.KeyboardEvent) => {
    if (!list.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(list.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter" && active >= 0 && list[active]) { e.preventDefault(); onPick(list[active].code); close(); }
  };

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={close} />
      <div className="modal-panel liquid-glass-panel open pc-dialog" role="dialog" aria-label={title ?? "Symbol Search"} onKeyDown={onKey}>
        <div className="pc-dialog-head">
          <h3>{title ?? "Symbol Search"}</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Close" onClick={close}><X size={16} /></button>
        </div>
        <div className="pc-search-field">
          <Search size={15} aria-hidden />
          <input
            ref={inputRef}
            className="wsearch-newform-name pc-search-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            aria-label="Symbol Search"
            autoComplete="off"
          />
        </div>
        <div className="pc-scroll-x">
          <SegmentedTabs<Cat> options={cats.map((c) => ({ value: c, label: catLabel(c) }))} active={cat} onChange={setCat} ariaLabel="Category" />
        </div>
        <ul className="pc-sym-list" ref={listRef}>
          {list.map((s, i) => (
            <li key={s.code}>
              <button type="button" data-i={i} className={`pc-sym-row${s.code === current ? " is-current" : ""}${i === active ? " is-kb" : ""}`} onMouseMove={() => { if (active !== i) setActive(-1); }} onClick={() => { onPick(s.code); close(); }}>
                <ProSymIcon code={s.code} size={22} />
                <b dir="ltr">{s.code}</b>
                <span>{symbolName(s.code)}</span>
                <em>{symbolKind(s.category).toLowerCase()}</em>
              </button>
            </li>
          ))}
          {!list.length && <li className="pc-empty">No symbols found</li>}
        </ul>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
