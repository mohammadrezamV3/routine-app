"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff, Plus, Trash2, X } from "lucide-react";
import { INDICATOR_META } from "@/lib/indicators/meta";
import type { IndicatorConfig, IndicatorKind } from "@/lib/marketData/types";
import { INDICATOR_COLORS, newIndicatorId } from "@/lib/proChart/state";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { SegmentedTabs } from "./SegmentedTabs";
import { tr } from "@/lib/i18n";

type Group = "overlay" | "pane";

// حجم کارت‌های «افزودن» با فهرست متا همیشه از خود INDICATOR_META میاد
const KINDS = (Object.keys(INDICATOR_META) as IndicatorKind[]).filter((k) => k !== "volume");

/** پنجره‌ی شاخص‌ها: افزودن، ویرایش پارامتر و رنگ، مخفی و حذف */
export function ProIndicatorsSheet({
  host, indicators, onChange, onClose,
}: {
  host: HTMLElement | null;
  indicators: IndicatorConfig[];
  onChange: (next: IndicatorConfig[]) => void;
  onClose: () => void;
}) {
  useLockBodyScroll(true);
  const [group, setGroup] = useState<Group>("overlay");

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

  const addable = KINDS.filter((k) => (INDICATOR_META[k].overlay ? "overlay" : "pane") === group);

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog" role="dialog" aria-label={tr("شاخص‌ها", "Indicators")}>
        <div className="pc-dialog-head">
          <h3>{tr("شاخص‌ها", "Indicators")}</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button>
        </div>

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
                      aria-label={tr("رنگ", "Color")}
                    />
                    <b>{meta.label}</b>
                    <span className="pc-grow" />
                    <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={ind.hidden ? tr("نمایش", "Show") : tr("پنهان کردن", "Hide")} onClick={() => patch(ind.id, { hidden: !ind.hidden })}>
                      {ind.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("حذف", "Remove")} onClick={() => onChange(indicators.filter((i) => i.id !== ind.id))}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="pc-ind-params">
                    {Object.keys(meta.defaults).map((k) => (
                      <label key={k} className="pc-param">
                        <span dir="ltr">{k}</span>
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

        <SegmentedTabs<Group>
          options={[{ value: "overlay", label: tr("روی قیمت", "On price") }, { value: "pane", label: tr("پنل جدا", "Separate pane") }]}
          active={group}
          onChange={setGroup}
          ariaLabel={tr("نوع شاخص", "Indicator type")}
        />
        <ul className="pc-sym-list">
          {addable.map((k) => (
            <li key={k}>
              <button type="button" className="pc-sym-row pc-ind-row" onClick={() => add(k)}>
                <b>{INDICATOR_META[k].label}</b>
                <Plus size={15} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
