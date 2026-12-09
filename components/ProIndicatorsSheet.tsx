"use client";

import { useDialogDismiss } from "@/lib/proChart/useDialogDismiss";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff, Plus, Search, Trash2, X } from "lucide-react";
import { INDICATOR_META, INDICATOR_ORDER, type IndicatorCategory } from "@/lib/indicators/meta";
import type { IndicatorConfig, IndicatorKind } from "@/lib/marketData/types";
import { INDICATOR_COLORS, newIndicatorId } from "@/lib/proChart/state";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { SegmentedTabs } from "./SegmentedTabs";
import type { CustomIndicatorsApi } from "./useCustomIndicators";
import { ProCommunityIndicators } from "./ProCommunityIndicators";
import { ProScriptActivePanel } from "./ProScriptActivePanel";

type Source = "active" | "builtin" | "community" | "mine";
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
  const [source, setSource] = useState<Source>(initialTab);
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

  const addable = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return KINDS.filter((k) => {
      const m = INDICATOR_META[k];
      if (cat !== "all" && m.category !== cat) return false;
      if (!needle) return true;
      return `${m.label} ${m.author} ${m.description ?? ""} ${k}`.toLowerCase().includes(needle);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cat]);

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog pc-ind-dialog" role="dialog" aria-label="Indicators">
        <div className="pc-dialog-head">
          <h3>Indicators</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>

        <SegmentedTabs<Source>
          options={[
            { value: "active", label: <>{"Active"}{activeTotal > 0 && <i className="pc-count pc-count-inline">{activeTotal}</i>}</> },
            { value: "builtin", label: "Built-in" },
            { value: "community", label: "Community" },
            { value: "mine", label: "Mine" },
          ]}
          active={source}
          onChange={setSource}
          ariaLabel="Indicator source"
        />
        {source === "builtin" && (
          <div className="pc-ind-filters">
            <div className="pc-search-field">
              <Search size={15} aria-hidden />
              <input
                className="wsearch-newform-name pc-search-input"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search indicator or author"
                aria-label="Search indicators"
                autoComplete="off"
              />
            </div>
            <div className="pc-scroll-x">
              <SegmentedTabs<CatFilter>
                options={CATS.map((c) => ({ value: c, label: catLabel(c) }))}
                active={cat}
                onChange={setCat}
                ariaLabel="Category"
              />
            </div>
          </div>
        )}
        <div className="pc-ind-scroll">
          {source === "active" ? (
            <>
              {activeTotal === 0 && <p className="pc-empty">No indicators on the chart yet. Add one from Built-in or Community.</p>}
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
            </>
          ) : source === "builtin" ? (
            <ul className="pc-sym-list pc-ind-list">
              {addable.map((k) => {
                const m = INDICATOR_META[k];
                return (
                  <li key={k}>
                    <button type="button" className="pc-sym-row pc-ind-row" onClick={() => add(k)} aria-label={`Add ${m.label}`}>
                      <span className="pc-ind-name"><b>{m.label}</b><em>{m.author}</em></span>
                      <span className="pc-ind-chip">{catLabel(m.category)}</span>
                      {counts[k] ? <i className="pc-count">{counts[k]}</i> : <span />}
                      <Plus size={15} aria-hidden />
                    </button>
                  </li>
                );
              })}
              {addable.length === 0 && <li className="pc-empty">No indicators found</li>}
            </ul>
          ) : customInd ? (
            <ProCommunityIndicators host={host} ctl={customInd} onAddBuiltin={add} only={source === "community" ? "community" : "mine"} />
          ) : (
            <p className="pc-empty">Coming soon</p>
          )}
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
