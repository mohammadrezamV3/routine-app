"use client";

// پنجره‌ی تنظیمات ترسیم (دابل‌کلیک یا چرخ‌دنده‌ی نوار شناور) به سبک تریدینگ‌ویو: عنوان = اسم ابزار،
// تب‌ها: سبک، متن، مختصات، نمایش. تغییرها زنده روی چارت پیش‌نمایش می‌شن؛ «لغو» همه رو برمی‌گردونه و «تایید» یک مرحله‌ی برگشت می‌سازه.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, LayoutTemplate, X } from "lucide-react";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import type { Drawing, DrawingStyle, DrawLevel, Timeframe } from "@/lib/marketData/types";
import {
  defaultFillAlpha, extendOf, groupOn, levelColor, levelsOf, lineStyleOf, loadTemplates, MAX_LEVELS, saveTemplate, templateFrom, TF_GROUPS, toggleGroup, toolCaps,
  withLineStyle, type TfGroupId,
} from "@/lib/proChart/drawStyle";
import { composeColor } from "@/lib/proChart/chartSettings";
import { limitOf, parseTyped } from "@/lib/numberLimits";
import { SegmentedTabs } from "./SegmentedTabs";
import { TickOption } from "./TickOption";
import { NumberInput } from "./NumberInput";
import { ProColorField } from "./ProColorField";
import { FloatMenu, StylePicker, WidthPicker } from "./ProDrawControls";
import { drawToolMeta } from "./ProDrawToolbar";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { tr } from "@/lib/i18n";
import "./pro-settings.css";
import "./pro-draw.css";

type Tab = "style" | "text" | "coords" | "vis";

const p2 = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (sec: number) => { const d = new Date(sec * 1000); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fromLocalInput = (v: string): number | null => { const t = new Date(v).getTime(); return Number.isFinite(t) ? Math.floor(t / 1000) : null; };

const GROUP_LABEL: Record<TfGroupId, () => string> = {
  minutes: () => tr("دقیقه", "Minutes"),
  hours: () => tr("ساعت", "Hours"),
  days: () => tr("روز", "Days"),
  weeks: () => tr("هفته", "Weeks"),
  months: () => tr("ماه", "Months"),
};
const GROUP_RANGE: Record<TfGroupId, string> = { minutes: "1m  5m  15m  30m", hours: "1h  4h", days: "1D", weeks: "1W", months: "1M" };

/** ورودی عددی با متن محلی: فقط مقدار معتبر در بازه به بیرون می‌ره (تایپ «1» در راه «18» ترسیم رو خراب نمی‌کنه) */
function NumField({ value, onCommit, limit, decimal, digits, className, ariaLabel }: {
  value: number; onCommit: (n: number) => void; limit: "drawPrice" | "drawLevel" | "drawFontSize"; decimal?: boolean; digits?: number; className?: string; ariaLabel: string;
}) {
  const fmt = (n: number) => (digits != null ? String(Number(n.toFixed(digits))) : String(n));
  const [txt, setTxt] = useState(fmt(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(fmt(value)); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, digits]);
  const l = limitOf(limit);
  return (
    <NumberInput
      className={`wsearch-newform-name trade-glass-field ${className ?? ""}`}
      dir="ltr"
      decimal={decimal}
      limit={limit}
      value={txt}
      aria-label={ariaLabel}
      onFocus={() => { focused.current = true; }}
      onBlur={() => { focused.current = false; setTxt(fmt(value)); }}
      onChange={(t) => {
        setTxt(t);
        const n = parseTyped(t);
        if (n != null && n >= l.min && n <= l.max) onCommit(n);
      }}
    />
  );
}

export function ProDrawingSettingsDialog({
  host, store, id, digits, onClose,
}: { host: HTMLElement | null; store: DrawingStore; id: string; digits: number; onClose: () => void }) {
  useLockBodyScroll(true);
  useSyncExternalStore(store.subscribe, store.getVersion, () => 0);
  const d = store.get(id);
  const caps = d ? toolCaps(d.tool) : null;
  const [tab, setTab] = useState<Tab>(() => {
    const req = store.dialogTab;
    store.dialogTab = null;
    const c = d ? toolCaps(d.tool) : null;
    if (req && (req !== "text" || c?.text)) return req;
    return c?.text && !c.line ? "text" : "style";
  });
  const [tplOpen, setTplOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const tplBtn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  const cancel = () => { store.cancelPreview(); onClose(); };
  const ok = () => { store.applyPreview(); onClose(); };
  const cancelRef = useRef(cancel); cancelRef.current = cancel;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); cancelRef.current(); } };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); store.cancelPreview(); };
  }, [store]);
  // ترسیم حذف شد (مثلا با برگشت) → پنجره بسته می‌شه
  useEffect(() => { if (!d) onClose(); }, [d, onClose]);
  if (!d || !caps) return null;

  const st: DrawingStyle = d.style ?? {};
  const color = st.color ?? "#4C9AFF";
  const set = (next: Drawing) => store.preview(id, next);
  const patchStyle = (p: Partial<DrawingStyle>) => set({ ...d, style: { ...d.style, ...p } });
  const setPoint = (i: number, p: Partial<Drawing["points"][number]>) => set({ ...d, points: d.points.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  const meta = drawToolMeta(d.tool);
  const ext = extendOf(d.tool, st);
  const fillCur = st.fill ?? composeColor(color, defaultFillAlpha(d.tool));
  const levels = levelsOf(d.tool, st);
  const setLevel = (i: number, p: Partial<DrawLevel>) => patchStyle({ levels: levels.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const tabs: { value: Tab; label: string }[] = [{ value: "style", label: tr("سبک", "Style") }];
  if (caps.text) tabs.push({ value: "text", label: tr("متن", "Text") });
  tabs.push({ value: "coords", label: tr("مختصات", "Coordinates") }, { value: "vis", label: tr("نمایش", "Visibility") });

  const onHeadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (window.innerWidth < 900 || (e.target as HTMLElement).closest("button")) return;
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: off.x, oy: off.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onHeadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = dragRef.current;
    if (!g) return;
    const r = panel.current?.getBoundingClientRect();
    let x = g.ox + e.clientX - g.sx, y = g.oy + e.clientY - g.sy;
    if (r) {
      // داخل صفحه بمونه
      const curX = r.left - off.x, curY = r.top - off.y;
      x = Math.max(-curX + 8, Math.min(window.innerWidth - r.width - curX - 8, x));
      y = Math.max(-curY + 8, Math.min(window.innerHeight - 60 - curY, y));
    }
    setOff({ x, y });
  };
  const onHeadUp = () => { dragRef.current = null; };

  const applyDefault = () => {
    const tpl = loadTemplates()[d.tool];
    if (tpl) set({ ...d, style: { ...d.style, ...tpl } });
  };
  const hasDefault = !!loadTemplates()[d.tool];

  const coordRows = (() => {
    if (d.points.length > 8) return <p className="pc-empty">{tr("این ترسیم نقطه‌های زیادی داره و مختصاتش قابل ویرایش نیست.", "This drawing has too many points to edit.")}</p>;
    const onlyPrice = d.tool === "hline" || d.tool === "hray";
    const onlyTime = d.tool === "vline";
    return d.points.map((p, i) => (
      <div key={i} className="pdd-point">
        {d.points.length > 1 && <h4 className="pcs-head">{tr("نقطه", "Point")} {i + 1}</h4>}
        {!onlyTime && (
          <div className="pcs-row"><span className="pcs-label">{tr("قیمت", "Price")}</span>
            <div className="pcs-ctl"><NumField className="pcs-price" ariaLabel={tr("قیمت", "Price")} limit="drawPrice" decimal digits={Math.min(8, digits + 2)} value={p.price} onCommit={(n) => setPoint(i, { price: n })} /></div>
          </div>
        )}
        {!onlyPrice && (
          <div className="pcs-row"><span className="pcs-label">{tr("زمان کندل", "Bar time")}</span>
            <div className="pcs-ctl" dir="ltr">
              <input className="wsearch-newform-name trade-glass-field pdd-time" type="datetime-local" value={toLocalInput(p.time)} aria-label={tr("زمان", "Time")} onChange={(e) => { const t = fromLocalInput(e.target.value); if (t) setPoint(i, { time: t }); }} />
            </div>
          </div>
        )}
      </div>
    ));
  })();

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={cancel} />
      <div ref={panel} className="modal-panel liquid-glass-panel open pc-dialog pdd-dialog" role="dialog" aria-label={meta?.label ?? tr("تنظیمات ترسیم", "Drawing settings")} style={off.x || off.y ? { translate: `${off.x}px ${off.y}px` } : undefined}>
        <div className="pc-dialog-head pdd-head" onPointerDown={onHeadDown} onPointerMove={onHeadMove} onPointerUp={onHeadUp} onPointerCancel={onHeadUp}>
          <h3>{meta?.label ?? tr("تنظیمات ترسیم", "Drawing settings")}</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={cancel}><X size={16} /></button>
        </div>
        <SegmentedTabs<Tab> className="pdd-tabs" ariaLabel={tr("بخش تنظیمات", "Settings section")} active={tab} onChange={setTab} options={tabs} />
        <div className="pcs-body pdd-body">
          {tab === "style" && (
            <>
              {caps.line && (
                <div className="pcs-row"><span className="pcs-label">{tr("خط", "Line")}</span>
                  <div className="pcs-ctl pdd-composite">
                    <ProColorField host={host} label={tr("رنگ خط", "Line color")} value={color} fallback={color} onChange={(v) => v && patchStyle({ color: v })} />
                    <WidthPicker host={host} value={st.width ?? 2} onChange={(n) => patchStyle({ width: n })} />
                    <StylePicker host={host} value={lineStyleOf(st)} onChange={(v) => set({ ...d, style: withLineStyle(d.style, v) })} />
                  </div>
                </div>
              )}
              {caps.fill && (
                <div className="pcs-row">
                  <TickOption checked={st.fillOn !== false} onChange={(v) => patchStyle({ fillOn: v })}>{tr("پرکردن", "Fill")}</TickOption>
                  <div className="pcs-ctl"><ProColorField host={host} label={tr("رنگ پرکردن", "Fill color")} value={fillCur} fallback={fillCur} onChange={(v) => v && patchStyle({ fill: v, fillOn: true })} /></div>
                </div>
              )}
              {caps.extend && (
                <div className="pcs-ticks">
                  <TickOption checked={ext.l} onChange={(v) => patchStyle({ extL: v, extR: ext.r })}>{tr("امتداد به چپ", "Extend left")}</TickOption>
                  <TickOption checked={ext.r} onChange={(v) => patchStyle({ extR: v, extL: ext.l })}>{tr("امتداد به راست", "Extend right")}</TickOption>
                </div>
              )}
              {caps.price && (
                <div className="pcs-ticks">
                  <TickOption checked={st.showPrice !== false} onChange={(v) => patchStyle({ showPrice: v })}>{tr("نمایش برچسب قیمت", "Show price label")}</TickOption>
                </div>
              )}
              {caps.levels && (
                <>
                  <h4 className="pcs-head">{tr("سطح‌ها", "Levels")}</h4>
                  <div className="pdd-levels">
                    {levels.map((l, i) => (
                      <div key={i} className="pdd-level">
                        <TickOption checked={l.on} onChange={(v) => setLevel(i, { on: v })}><span className="pdd-sr">{tr("سطح", "Level")} {i + 1}</span></TickOption>
                        <NumField className="pdd-level-v" ariaLabel={tr("مقدار سطح", "Level value")} limit="drawLevel" decimal value={l.v} onCommit={(n) => setLevel(i, { v: n })} />
                        <ProColorField host={host} label={tr("رنگ سطح", "Level color")} value={levelColor(l, i)} fallback={levelColor(l, i)} onChange={(v) => v && setLevel(i, { c: v })} />
                      </div>
                    ))}
                  </div>
                  {levels.length < MAX_LEVELS && (
                    <button type="button" className="btn btn-ghost btn-sm pdd-addlevel" onClick={() => patchStyle({ levels: [...levels, { v: 1.414, on: true }] })}>+ {tr("افزودن سطح", "Add level")}</button>
                  )}
                </>
              )}
            </>
          )}
          {tab === "text" && caps.text && (
            <>
              <label className="pcs-row"><span className="pcs-label">{tr("متن", "Text")}</span>
                <input className="wsearch-newform-name trade-glass-field pdd-text" dir="auto" maxLength={200} value={st.text ?? ""} autoFocus onChange={(e) => patchStyle({ text: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") ok(); }} />
              </label>
              <div className="pcs-row"><span className="pcs-label">{tr("رنگ متن", "Text color")}</span>
                <div className="pcs-ctl"><ProColorField host={host} label={tr("رنگ متن", "Text color")} value={st.textColor ?? color} fallback={color} onChange={(v) => v && patchStyle({ textColor: v })} /></div>
              </div>
              <div className="pcs-row"><span className="pcs-label">{tr("اندازه", "Size")}</span>
                <div className="pcs-ctl"><NumField className="pcs-size" ariaLabel={tr("اندازه‌ی متن", "Text size")} limit="drawFontSize" value={st.fontSize ?? (d.tool === "text" ? 14 : 12)} onCommit={(n) => patchStyle({ fontSize: n })} /></div>
              </div>
              <div className="pcs-ticks">
                <TickOption checked={st.bold ?? d.tool === "text"} onChange={(v) => patchStyle({ bold: v })}>{tr("ضخیم", "Bold")}</TickOption>
              </div>
            </>
          )}
          {tab === "coords" && coordRows}
          {tab === "vis" && (
            <>
              <div className="pdd-vis">
                {TF_GROUPS.map((g) => (
                  <TickOption key={g.id} className="pdd-vis-tick" checked={groupOn(d.tfs, g.id)} onChange={() => {
                    const next = toggleGroup(d.tfs, g.id);
                    const { tfs: _o, ...rest } = d; void _o;
                    set(next ? { ...rest, tfs: next as Timeframe[] } : rest);
                  }}>
                    <span className="pdd-vis-line"><span>{GROUP_LABEL[g.id]()}</span><span className="pdd-vis-range" dir="ltr">{GROUP_RANGE[g.id]}</span></span>
                  </TickOption>
                ))}
              </div>
              <TickOption checked={!d.hidden} onChange={(v) => set({ ...d, hidden: !v })}>{tr("نمایش روی چارت", "Show on chart")}</TickOption>
            </>
          )}
        </div>
        <div className="pcs-foot pdd-foot">
          <button ref={tplBtn} type="button" className="btn btn-outline btn-sm" aria-haspopup="menu" aria-expanded={tplOpen} onClick={() => setTplOpen((o) => !o)}>
            {flash ? <Check size={14} /> : <LayoutTemplate size={14} />}{tr("الگو", "Template")}
          </button>
          {tplOpen && (
            <FloatMenu anchor={tplBtn.current} host={host} label={tr("الگو", "Template")} minWidth={200} onClose={() => setTplOpen(false)}>
              <div dir={tr("rtl", "ltr")}>
                <button type="button" role="menuitem" className="pd-menu-item" onClick={() => { saveTemplate(d.tool, templateFrom(d.style)); setTplOpen(false); setFlash(true); setTimeout(() => setFlash(false), 1600); }}><span>{tr("ذخیره به‌عنوان پیش‌فرض", "Save as default")}</span></button>
                <button type="button" role="menuitem" className="pd-menu-item" disabled={!hasDefault} onClick={() => { applyDefault(); setTplOpen(false); }}><span>{tr("اعمال پیش‌فرض", "Apply default")}</span></button>
                <button type="button" role="menuitem" className="pd-menu-item" onClick={() => { set({ ...d, style: { color: "#4C9AFF", width: 2, ...(d.style?.text != null ? { text: d.style.text } : {}) } }); setTplOpen(false); }}><span>{tr("بازنشانی تنظیمات", "Reset settings")}</span></button>
              </div>
            </FloatMenu>
          )}
          <span className="pc-grow" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={cancel}>{tr("لغو", "Cancel")}</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={ok}>{tr("تایید", "OK")}</button>
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
