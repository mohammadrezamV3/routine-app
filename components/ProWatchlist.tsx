"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { findSymbol } from "@/lib/marketData/catalog";
import type { MarketQuote } from "@/lib/marketData/types";
import { subscribeLive } from "@/lib/marketData/liveClient";
import { tr } from "@/lib/i18n";

function fmtPrice(p: number, digits: number): string {
  return p.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** واچ‌لیست با قیمت زنده (هر 3 ثانیه از کش مشترک 2 ثانیه‌ای سرور، با مکث وقتی تب مخفیه، پس‌رفت روی 429/503) */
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
