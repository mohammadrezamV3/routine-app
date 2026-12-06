"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { findSymbol } from "@/lib/marketData/catalog";
import type { MarketQuote, QuotesResponse } from "@/lib/marketData/types";
import { tr } from "@/lib/i18n";

const POLL_MS = 10_000;

function fmtPrice(p: number, digits: number): string {
  return p.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** واچ‌لیست با قیمت زنده (هر 10 ثانیه، با مکث وقتی تب مخفیه) */
export function ProWatchlist({
  symbols, active, onSelect, onAdd, onRemove,
}: {
  symbols: string[];
  active: string;
  onSelect: (code: string) => void;
  onAdd: () => void;
  onRemove: (code: string) => void;
}) {
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const [failed, setFailed] = useState(false);
  const key = symbols.join(",");
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    if (!key) return;
    let stopped = false;
    let ac: AbortController | null = null;
    const run = async () => {
      if (document.hidden) return;
      ac?.abort();
      ac = new AbortController();
      try {
        const r = await fetch(`/api/market/quotes?symbols=${encodeURIComponent(key)}`, { signal: ac.signal });
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as QuotesResponse;
        if (stopped || keyRef.current !== key) return;
        setQuotes((prev) => {
          const next = { ...prev };
          for (const q of d.quotes || []) next[q.code] = q;
          return next;
        });
        setFailed(false);
      } catch (e) {
        if ((e as Error).name !== "AbortError" && !stopped) setFailed(true);
      }
    };
    run();
    const t = setInterval(run, POLL_MS);
    const vis = () => { if (!document.hidden) run(); };
    document.addEventListener("visibilitychange", vis);
    return () => { stopped = true; ac?.abort(); clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [key]);

  return (
    <aside className="pc-watch" aria-label={tr("واچ‌لیست", "Watchlist")}>
      <div className="pc-watch-head">
        <b>{tr("واچ‌لیست", "Watchlist")}</b>
        <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("افزودن نماد", "Add symbol")} onClick={onAdd}><Plus size={16} /></button>
      </div>
      <ul className="pc-watch-list">
        {symbols.map((code) => {
          const info = findSymbol(code);
          const q = quotes[code];
          const up = q ? q.changePct >= 0 : true;
          return (
            <li key={code} className={`pc-watch-row${code === active ? " is-active" : ""}`}>
              <button type="button" className="pc-watch-main" onClick={() => onSelect(code)}>
                <span className="pc-watch-code" dir="ltr">{code}</span>
                <span className="pc-watch-price" dir="ltr">{q ? fmtPrice(q.price, info?.digits ?? 4) : "—"}</span>
                <span className={`pc-watch-chg ${q ? (up ? "is-up" : "is-down") : ""}`} dir="ltr">
                  {q ? `${up ? "+" : ""}${q.changePct.toFixed(2)}%` : ""}
                </span>
              </button>
              <button type="button" className="pc-watch-x" aria-label={tr("حذف از واچ‌لیست", "Remove from watchlist")} onClick={() => onRemove(code)}><X size={12} /></button>
            </li>
          );
        })}
        {!symbols.length && <li className="pc-empty">{tr("واچ‌لیست خالیه", "Watchlist is empty")}</li>}
      </ul>
      {failed && <p className="pc-watch-note">{tr("قیمت‌ها در دسترس نیست", "Quotes unavailable")}</p>}
    </aside>
  );
}
