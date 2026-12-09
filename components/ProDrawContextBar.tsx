"use client";

// نوار شناور ویرایش ترسیم انتخاب‌شده (مثل تریدینگ‌ویو): دستگیره‌ی کشیدن، رنگ خط/پرکردن/متن، ضخامت، سبک،
// تنظیمات، هشدار، قفل، پنهان، حذف و «بیشتر». روی دسکتاپ بالای چارت و قابل جابه‌جایی (جاش روی همین دستگاه می‌مونه)،
// روی موبایل نوار فشرده‌ی ثابت بالای چارت.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BellPlus, BringToFront, Clock, Copy, EyeOff, GripVertical, Lock, LockOpen, MoreHorizontal, PaintBucket, PenLine, SendToBack, Settings, Trash2, Type } from "lucide-react";
import type { Drawing } from "@/lib/marketData/types";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import { defaultFillAlpha, floatToPx, lineStyleOf, pxToFloat, sanitizeFloatPos, toolCaps, withLineStyle, type FloatPos } from "@/lib/proChart/drawStyle";
import { composeColor } from "@/lib/proChart/chartSettings";
import { ProColorField } from "./ProColorField";
import { FloatMenu, StylePicker, WidthPicker } from "./ProDrawControls";
import { tr } from "@/lib/i18n";

const POS_KEY = "arion:proDrawBarPos";
const DEFAULT_POS: FloatPos = { x: 0.5, y: 0 };
function loadPos(): FloatPos {
  try { return sanitizeFloatPos(JSON.parse(localStorage.getItem(POS_KEY) || "null")) ?? DEFAULT_POS; } catch { return DEFAULT_POS; }
}

export type OpenTab = "style" | "text" | "coords" | "vis";

export function ProDrawContextBar({
  store, sel, host, onOpenSettings, onClone, onAlert,
}: {
  store: DrawingStore;
  sel: Drawing;
  host: HTMLElement | null;
  onOpenSettings: (id: string, tab?: OpenTab) => void;
  onClone: () => void;
  onAlert?: (price: number) => void;
}) {
  const barEl = useRef<HTMLDivElement>(null);
  const posRef = useRef<FloatPos>(DEFAULT_POS);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const caps = toolCaps(sel.tool);
  const st = sel.style ?? {};
  const color = st.color ?? "#4C9AFF";

  const place = useCallback(() => {
    const el = barEl.current, parent = el?.parentElement;
    if (!el || !parent) return;
    const px = floatToPx(posRef.current, { w: parent.clientWidth, h: parent.clientHeight }, { w: el.offsetWidth, h: el.offsetHeight });
    el.style.left = `${Math.round(px.left)}px`;
    el.style.top = `${Math.round(px.top)}px`;
    el.style.visibility = "visible";
  }, []);
  useLayoutEffect(() => { posRef.current = loadPos(); place(); }, [place]);
  useEffect(() => {
    const parent = barEl.current?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place());
    ro.observe(parent);
    if (barEl.current) ro.observe(barEl.current);
    return () => ro.disconnect();
  }, [place]);

  const drag = useRef<{ dx: number; dy: number; pid: number } | null>(null);
  const onGripDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = barEl.current;
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    const r = el.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, pid: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onGripMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current, el = barEl.current, parent = el?.parentElement;
    if (!d || !el || !parent) return;
    const pr = parent.getBoundingClientRect();
    const box = { w: parent.clientWidth, h: parent.clientHeight }, bar = { w: el.offsetWidth, h: el.offsetHeight };
    posRef.current = pxToFloat({ left: e.clientX - pr.left - d.dx, top: e.clientY - pr.top - d.dy }, box, bar);
    place();
  };
  const onGripUp = () => {
    if (!drag.current) return;
    drag.current = null;
    try { localStorage.setItem(POS_KEY, JSON.stringify(posRef.current)); } catch { /* */ }
  };

  const patch = (p: Partial<NonNullable<Drawing["style"]>>) => store.update(sel.id, (d) => ({ ...d, style: { ...d.style, ...p } }));
  const tweak = (p: Partial<NonNullable<Drawing["style"]>>, key: string) => store.tweak(sel.id, (d) => ({ ...d, style: { ...d.style, ...p } }), `${key}:${sel.id}`);
  const fillCur = st.fill ?? composeColor(color, defaultFillAlpha(sel.tool));
  const alertPrice = sel.points[0]?.price;

  return (
    <div ref={barEl} className="pd-ui pd-bar" style={{ visibility: "hidden" }} dir="ltr" role="toolbar" aria-label={tr("ویرایش ترسیم", "Edit drawing")}>
      <button type="button" className="pd-grip" aria-label={tr("جابه‌جایی نوار", "Move toolbar")} title={tr("جابه‌جایی", "Drag to move")} onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}>
        <GripVertical size={16} />
      </button>
      {caps.line && (
        <ProColorField className="pd-ctl-color" host={host} icon={<PenLine size={16} />} label={tr("رنگ خط", "Line color")} value={color} fallback={color} onChange={(v) => v && tweak({ color: v }, "color")} />
      )}
      {caps.fill && (
        <ProColorField className="pd-ctl-color" host={host} icon={<PaintBucket size={16} />} label={tr("رنگ پرکردن", "Fill color")} value={fillCur} fallback={fillCur} onChange={(v) => v && tweak({ fill: v, fillOn: true }, "fill")} />
      )}
      {caps.text && (
        <ProColorField className="pd-ctl-color" host={host} icon={<Type size={16} />} label={tr("رنگ متن", "Text color")} value={st.textColor ?? color} fallback={color} onChange={(v) => v && tweak({ textColor: v }, "textColor")} />
      )}
      {caps.line && <span className="pd-sep" aria-hidden />}
      {caps.line && <WidthPicker host={host} value={st.width ?? 2} onChange={(n) => patch({ width: n })} />}
      {caps.line && <StylePicker host={host} value={lineStyleOf(st)} onChange={(v) => store.update(sel.id, (d) => ({ ...d, style: withLineStyle(d.style, v) }))} />}
      <span className="pd-sep" aria-hidden />
      <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("تنظیمات", "Settings")} title={tr("تنظیمات", "Settings")} onClick={() => onOpenSettings(sel.id)}><Settings size={16} /></button>
      {caps.alert && onAlert && alertPrice != null && (
        <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("ساخت هشدار قیمت روی این خط", "Create price alert at this line")} title={tr("هشدار قیمت", "Price alert")} onClick={() => onAlert(alertPrice)}><BellPlus size={16} /></button>
      )}
      <button type="button" className={`btn btn-icon btn-bare btn-sm${sel.locked ? " btn-tonal" : ""}`} aria-pressed={!!sel.locked} aria-label={sel.locked ? tr("باز کردن قفل", "Unlock") : tr("قفل", "Lock")} title={sel.locked ? tr("باز کردن قفل", "Unlock") : tr("قفل", "Lock")} onClick={() => store.update(sel.id, { locked: !sel.locked })}>{sel.locked ? <Lock size={16} /> : <LockOpen size={16} />}</button>
      <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("پنهان کردن", "Hide")} title={tr("پنهان کردن", "Hide")} onClick={() => store.update(sel.id, { hidden: true })}><EyeOff size={16} /></button>
      <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("حذف", "Delete")} title={tr("حذف", "Delete")} onClick={() => store.remove(sel.id)}><Trash2 size={16} /></button>
      <button ref={moreBtn} type="button" className="btn btn-icon btn-bare btn-sm" aria-haspopup="menu" aria-expanded={moreOpen} aria-label={tr("بیشتر", "More")} title={tr("بیشتر", "More")} onClick={() => setMoreOpen((o) => !o)}><MoreHorizontal size={16} /></button>
      {moreOpen && (
        <FloatMenu anchor={moreBtn.current} host={host} onClose={() => setMoreOpen(false)} label={tr("بیشتر", "More")} minWidth={200}>
          <div dir={tr("rtl", "ltr")}>
            <button type="button" role="menuitem" className="pd-menu-item" onClick={() => { onClone(); setMoreOpen(false); }}><Copy size={15} /><span>{tr("کپی", "Clone")}</span></button>
            <button type="button" role="menuitem" className="pd-menu-item" onClick={() => { store.reorder(sel.id, "front"); setMoreOpen(false); }}><BringToFront size={15} /><span>{tr("آوردن به جلو", "Bring to front")}</span></button>
            <button type="button" role="menuitem" className="pd-menu-item" onClick={() => { store.reorder(sel.id, "back"); setMoreOpen(false); }}><SendToBack size={15} /><span>{tr("بردن به عقب", "Send to back")}</span></button>
            <button type="button" role="menuitem" className="pd-menu-item" onClick={() => { setMoreOpen(false); onOpenSettings(sel.id, "vis"); }}><Clock size={15} /><span>{tr("نمایش در تایم‌فریم‌ها", "Visibility on timeframes")}</span></button>
            <button type="button" role="menuitem" className="pd-menu-item is-danger" onClick={() => { store.remove(sel.id); setMoreOpen(false); }}><Trash2 size={15} /><span>{tr("حذف", "Remove")}</span></button>
          </div>
        </FloatMenu>
      )}
    </div>
  );
}
