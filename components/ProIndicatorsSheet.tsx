"use client";

import { useDialogDismiss } from "@/lib/proChart/useDialogDismiss";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Activity, Eye, EyeOff, Search, Star, Trash2, UserRound, Users, X, LineChart } from "lucide-react";
import { INDICATOR_META, INDICATOR_ORDER, type IndicatorCategory } from "@/lib/indicators/meta";
import type { IndicatorConfig, IndicatorKind } from "@/lib/marketData/types";
import { INDICATOR_COLORS, newIndicatorId } from "@/lib/proChart/state";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import type { CustomIndicatorsApi } from "./useCustomIndicators";
import { ProCommunityIndicators } from "./ProCommunityIndicators";
import { ProScriptActivePanel } from "./ProScriptActivePanel";
import "./pro-indicators.css";

type Source = "active" | "builtin" | "community" | "mine";
type Nav = Source | "fav";
const FAV_KEY = "arion:proFavInd";
const readFavs = (): IndicatorKind[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((k): k is IndicatorKind => typeof k === "string" && !!INDICATOR_META[k as IndicatorKind]) : [];
  } catch { return []; }
};
type CatFilter = "all" | IndicatorCategory;

// ترتیب فهرست = INDICATOR_ORDER (شاخص‌های داخلی سایت)، هر شاخص متا داشته باشه
const KINDS = INDICATOR_ORDER.filter((k) => k !== "volume" && INDICATOR_META[k]);

const catLabel = (c: CatFilter): string => {
  switch (c) {
    case "all": return "All";
    case "trend": return "Trend";
    case "momentum": return "Momentum";
    case "volatility": return "Volatility";
    case "volume": return "Volume";
    case "bands": return "Bands";
    default: return "Other";
  }
};
const CATS: CatFilter[] = ["all", "trend", "momentum", "volatility", "volume", "bands", "other"];

/** پنجره‌ی شاخص‌ها: افزودن، ویرایش پارامتر و رنگ، مخفی و حذف */
export function ProIndicatorsSheet({
  host, indicators, onChange, onClose, customInd, initialTab = "builtin",
}: {
  host: HTMLElement | null;
  indicators: IndicatorConfig[];
  onChange: (next: IndicatorConfig[]) => void;
  onClose: () => void;
  customInd?: CustomIndicatorsApi;
  initialTab?: Source;
}) {
  useLockBodyScroll(true);
  useDialogDismiss(onClose);
  const [source, setSource] = useState<Nav>(initialTab);
  const [favs, setFavs] = useState<IndicatorKind[]>([]);
  useEffect(() => { setFavs(readFavs()); }, []);
  const toggleFav = (k: IndicatorKind) => {
    const next = favs.includes(k) ? favs.filter((x) => x !== k) : [...favs, k];
    setFavs(next);
    try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const activeTotal = indicators.length + (customInd?.active.length ?? 0);
  const counts = useMemo(() => { const m: Record<string, number> = {}; for (const i of indicators) m[i.kind] = (m[i.kind] ?? 0) + 1; return m; }, [indicators]);
  const [cat, setCat] = useState<CatFilter>("all");
  const [q, setQ] = useState("");

  const add = (kind: IndicatorKind) => {
    const meta = INDICATOR_META[kind];
    const color = INDICATOR_COLORS[indicators.length % INDICATOR_COLORS.length];
    onChange([...indicators, { id: newIndicatorId(), kind, params: { ...meta.defaults }, color }]);
  };
  const patch = (id: string, p: Partial<IndicatorConfig>) => onChange(indicators.map((i) => (i.id === id ? { ...i, ...p } : i)));
  const setParam = (id: string, key: string, raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    const cur = indicators.find((i) => i.id === id);
    if (!cur) return;
    patch(id, { params: { ...cur.params, [key]: Math.max(0, Math.min(1000, n)) } });
  };

  const needle = q.trim().toLowerCase();
  const match = (k: IndicatorKind) => {
    const m = INDICATOR_META[k];
    return !needle || `${m.label} ${m.author} ${m.description ?? ""} ${k}`.toLowerCase().includes(needle);
  };
  const searchAll = needle !== "" && (source === "fav" || source === "active");
  const showList = source === "builtin" || (source === "fav" && !searchAll) || searchAll;
  const listKinds = useMemo(() => {
    if (searchAll) return KINDS.filter(match);
    if (source === "fav") return favs.filter((k) => KINDS.includes(k));
    return KINDS.filter((k) => (cat === "all" || INDICATOR_META[k].category === cat) && match(k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cat, source, favs, searchAll]);
  const hasSearch = source !== "community" && source !== "mine";

  const NAV: { group: string; items: { id: Nav; label: string; icon: ReactNode; badge?: number }[] }[] = [
    { group: "Personal", items: [
      { id: "fav", label: "Favorites", icon: <Star size={18} /> },
      { id: "mine", label: "My scripts", icon: <UserRound size={18} /> },
      { id: "active", label: "Active", icon: <Activity size={18} />, badge: activeTotal },
    ] },
    { group: "Built-in", items: [{ id: "builtin", label: "Technicals", icon: <LineChart size={18} /> }] },
    { group: "Community", items: [{ id: "community", label: "Community scripts", icon: <Users size={18} /> }] },
  ];

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog pi-dlg" role="dialog" aria-label="Indicators, metrics, and strategies">
        <div className="pi-head">
          <h3>Indicators, metrics, and strategies</h3>
          <button type="button" className="pi-x" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        {hasSearch && (
          <div className="pi-search">
            <Search size={18} aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search"
              aria-label="Search indicators"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        )}
        <div className="pi-main">
          <nav className="pi-side" aria-label="Indicator sections">
            {NAV.map((g) => (
              <div key={g.group} className="pi-grp">
                <div className="pi-grp-h">{g.group}</div>
                {g.items.map((it) => (
                  <button key={it.id} type="button" className={`pi-nav${source === it.id ? " is-on" : ""}`} onClick={() => setSource(it.id)}>
                    {it.icon}<span>{it.label}</span>
                    {it.badge ? <i className="pi-badge">{it.badge}</i> : null}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="pi-content">
            {source === "builtin" && !searchAll && (
              <div className="pi-cats" role="tablist" aria-label="Category">
                {CATS.map((c) => (
                  <button key={c} type="button" role="tab" aria-selected={cat === c} className={`pi-cat${cat === c ? " is-on" : ""}`} onClick={() => setCat(c)}>{catLabel(c)}</button>
                ))}
              </div>
            )}
            {showList && (
              <div className="pi-cols"><span /><span>Name</span><span>Author</span></div>
            )}
            <div className="pi-scroll">
              {showList ? (
                <ul className="pi-list">
                  {listKinds.map((k) => {
                    const m = INDICATOR_META[k];
                    const fav = favs.includes(k);
                    return (
                      <li key={k} className="pi-row" onClick={() => add(k)}>
                        <button type="button" className={`pi-star${fav ? " is-on" : ""}`} aria-label={fav ? "Remove from favorites" : "Add to favorites"} aria-pressed={fav}
                          onClick={(e) => { e.stopPropagation(); toggleFav(k); }}>
                          <Star size={16} />
                        </button>
                        <button type="button" className="pi-name" aria-label={`Add ${m.label}`}>
                          <span>{m.label}</span>
                          {counts[k] ? <i className="pi-badge">{counts[k]}</i> : null}
                        </button>
                        <span className="pi-author">{m.author && m.author !== "Classic" ? m.author : ""}</span>
                      </li>
                    );
                  })}
                  {listKinds.length === 0 && (
                    <li className="pi-empty">
                      {source === "fav" && !searchAll ? "No favorites yet. Click the star next to an indicator to save it here." : "No indicators found"}
                    </li>
                  )}
                </ul>
              ) : source === "active" ? (
                <div className="pi-active">
                  {activeTotal === 0 && <p className="pi-empty">No indicators on the chart yet. Add one from Technicals or Community scripts.</p>}
        {indicators.length > 0 && (
          <ul className="pc-ind-active">
            {indicators.map((ind) => {
              const meta = INDICATOR_META[ind.kind];
              return (
                <li key={ind.id} className={ind.hidden ? "is-hidden" : ""}>
                  <div className="pc-ind-top">
                    <input
                      type="color"
                      className="pc-color"
                      value={ind.color || INDICATOR_COLORS[0]}
                      onChange={(e) => patch(ind.id, { color: e.target.value })}
                      aria-label="Color"
                    />
                    <b>{meta.label}</b>
                    <span className="pc-grow" />
                    <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={ind.hidden ? "Show" : "Hide"} onClick={() => patch(ind.id, { hidden: !ind.hidden })}>
                      {ind.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Remove" onClick={() => onChange(indicators.filter((i) => i.id !== ind.id))}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="pc-ind-params">
                    {Object.keys(meta.defaults).map((k) => (
                      <label key={k} className="pc-param">
                        <span>{meta.paramLabels[k] || k}</span>
                        <input
                          className="wsearch-newform-name"
                          type="number"
                          inputMode="decimal"
                          step="any"
                          dir="ltr"
                          value={ind.params[k] ?? meta.defaults[k]}
                          onChange={(e) => setParam(ind.id, k, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
                  {customInd && <ProScriptActivePanel ctl={customInd} />}
                </div>
              ) : customInd ? (
                <ProCommunityIndicators host={host} ctl={customInd} onAddBuiltin={add} only={source === "community" ? "community" : "mine"} />
              ) : (
                <p className="pi-empty">Coming soon</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
