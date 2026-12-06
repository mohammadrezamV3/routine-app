"use client";

// پنجره‌ی تنظیمات یک ترسیم (دابل‌کلیک): ظاهر، متن، مختصات و دیده‌شدن در هر تایم‌فریم.
import { useState } from "react";
import { createPortal } from "react-dom";
import { Trash2, X } from "lucide-react";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import { TIMEFRAMES, type Drawing, type Timeframe } from "@/lib/marketData/types";
import { SegmentedTabs } from "./SegmentedTabs";
import { TickOption } from "./TickOption";
import { ProColorField } from "./ProColorField";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { tr } from "@/lib/i18n";
import "./pro-settings.css";

type Tab = "style" | "coords" | "vis";

const p2 = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (sec: number) => { const d = new Date(sec * 1000); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fromLocalInput = (v: string): number | null => { const t = new Date(v).getTime(); return Number.isFinite(t) ? Math.floor(t / 1000) : null; };
const HAS_TEXT = new Set(["text", "pricenote", "long", "short"]);

export function ProDrawingSettingsDialog({
  host, store, id, digits, onClose,
}: { host: HTMLElement | null; store: DrawingStore; id: string; digits: number; onClose: () => void }) {
  useLockBodyScroll(true);
  const [tab, setTab] = useState<Tab>("style");
  const d = store.get(id);
  if (!d) return null;
  const patchStyle = (p: Partial<NonNullable<Drawing["style"]>>) => store.update(id, (x) => ({ ...x, style: { ...x.style, ...p } }));
  const setPoint = (i: number, p: Partial<Drawing["points"][number]>) => store.update(id, (x) => ({ ...x, points: x.points.map((q, j) => (j === i ? { ...q, ...p } : q)) }));
  const tfs = d.tfs && d.tfs.length ? d.tfs : null;
  const toggleTf = (t: Timeframe) => {
    const cur = new Set<Timeframe>(tfs ?? TIMEFRAMES);
    if (cur.has(t)) cur.delete(t); else cur.add(t);
    const next = TIMEFRAMES.filter((x) => cur.has(x));
    store.update(id, (x) => { const { tfs: _o, ...rest } = x; void _o; return next.length === 0 || next.length === TIMEFRAMES.length ? rest : { ...rest, tfs: next }; });
  };
  const on = (t: Timeframe) => (tfs ? tfs.includes(t) : true);
  const color = d.style?.color ?? "#4C9AFF";

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog pcs-dialog pcs-dialog-sm" role="dialog" aria-label={tr("تنظیمات ترسیم", "Drawing settings")}>
        <div className="pc-dialog-head">
          <h3>{tr("تنظیمات ترسیم", "Drawing settings")}</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button>
        </div>
        <SegmentedTabs<Tab> ariaLabel={tr("بخش تنظیمات", "Settings section")} active={tab} onChange={setTab}
          options={[{ value: "style", label: tr("سبک", "Style") }, { value: "coords", label: tr("مختصات", "Coordinates") }, { value: "vis", label: tr("نمایش", "Visibility") }]} />
        <div className="pcs-body">
          {tab === "style" && (
            <>
              <div className="pcs-row"><span className="pcs-label">{tr("رنگ", "Color")}</span><div className="pcs-ctl"><ProColorField label={tr("رنگ", "Color")} value={color} fallback={color} onChange={(v) => v && patchStyle({ color: v })} /></div></div>
              <div className="pcs-row"><span className="pcs-label">{tr("ضخامت", "Thickness")}</span>
                <div className="pcs-ctl"><SegmentedTabs<string> className="pcs-seg" ariaLabel={tr("ضخامت", "Thickness")} active={String(Math.round(d.style?.width ?? 2))} onChange={(v) => patchStyle({ width: Number(v) })} options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))} /></div>
              </div>
              <div className="pcs-ticks">
                <TickOption checked={!!d.style?.dash} onChange={(v) => patchStyle({ dash: v })}>{tr("خط‌چین", "Dashed")}</TickOption>
                <TickOption checked={!!d.locked} onChange={(v) => store.update(id, { locked: v })}>{tr("قفل", "Locked")}</TickOption>
              </div>
              {HAS_TEXT.has(d.tool) && (
                <label className="pcs-row"><span className="pcs-label">{tr("متن", "Text")}</span>
                  <input className="wsearch-newform-name trade-glass-field" dir="auto" maxLength={200} value={d.style?.text ?? ""} onChange={(e) => patchStyle({ text: e.target.value })} />
                </label>
              )}
            </>
          )}
          {tab === "coords" && d.points.length <= 8 && d.points.map((p, i) => (
            <div key={i} className="pcs-row pcs-point">
              <span className="pcs-label">{tr("نقطه", "Point")} {i + 1}</span>
              <div className="pcs-ctl" dir="ltr">
                <input className="wsearch-newform-name trade-glass-field" type="datetime-local" value={toLocalInput(p.time)} onChange={(e) => { const t = fromLocalInput(e.target.value); if (t) setPoint(i, { time: t }); }} aria-label={tr("زمان", "Time")} />
                <input className="wsearch-newform-name trade-glass-field pcs-price" type="number" step="any" inputMode="decimal" value={Number(p.price.toFixed(digits))} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setPoint(i, { price: v }); }} aria-label={tr("قیمت", "Price")} />
              </div>
            </div>
          ))}
          {tab === "coords" && d.points.length > 8 && <p className="pc-empty">{tr("این ترسیم نقطه‌های زیادی داره و مختصاتش قابل ویرایش نیست.", "This drawing has too many points to edit.")}</p>}
          {tab === "vis" && (
            <>
              <div className="pcs-tfgrid">
                {TIMEFRAMES.map((t) => (
                  <button key={t} type="button" className={`btn btn-sm ${on(t) ? "btn-tonal" : "btn-outline"}`} aria-pressed={on(t)} onClick={() => toggleTf(t)}>{t}</button>
                ))}
              </div>
              <TickOption checked={!d.hidden} onChange={(v) => store.update(id, { hidden: !v })}>{tr("نمایش روی چارت", "Show on chart")}</TickOption>
            </>
          )}
        </div>
        <div className="pcs-foot">
          <button type="button" className="btn btn-danger btn-sm" onClick={() => { store.remove(id); onClose(); }}><Trash2 size={14} />{tr("حذف", "Delete")}</button>
          <span className="pc-grow" />
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>{tr("تمام", "Done")}</button>
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
