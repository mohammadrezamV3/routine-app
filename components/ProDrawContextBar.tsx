"use client";

// Floating toolbar for the selected drawing (English-only chart terminal): drag handle, template, line / fill / text colour,
// width, style, settings, alert, lock, delete and "More" (clone, copy, visual order, visibility on intervals, hide, remove).
// Desktop: floating above the chart, draggable (position remembered on this device). Mobile: compact scrollable bar docked on top.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlarmClockPlus, Check, ChevronRight, Copy, EyeOff, LayoutTemplate, Lock, LockOpen, MoreHorizontal, PaintBucket, Pencil, Settings, Trash2, Type } from "lucide-react";
import { TIMEFRAMES, type Drawing, type Timeframe } from "@/lib/marketData/types";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import { defaultFillAlpha, floatToPx, lineStyleOf, loadTemplates, pxToFloat, sanitizeFloatPos, saveTemplate, templateFrom, toolCaps, withLineStyle, type FloatPos } from "@/lib/proChart/drawStyle";
import { composeColor } from "@/lib/proChart/chartSettings";
import { TV_BLUE, TOOL_DEFAULT_COLOR } from "@/lib/proChart/drawGeom";
import { ProColorField } from "./ProColorField";
import { FloatMenu, StylePicker, WidthPicker } from "./ProDrawControls";
import { GripDots } from "./ProDrawIcons";
import "./pro-draw.css";

const POS_KEY = "arion:proDrawBarPos";
const DEFAULT_POS: FloatPos = { x: 0.5, y: 0 };
function loadPos(): FloatPos {
  try { return sanitizeFloatPos(JSON.parse(localStorage.getItem(POS_KEY) || "null")) ?? DEFAULT_POS; } catch { return DEFAULT_POS; }
}

export type OpenTab = "style" | "text" | "coords" | "vis";

type Sub = null | "order" | "vis";

export function ProDrawContextBar({
  store, sel, host, tf, onOpenSettings, onClone, onCopy, onAlert,
}: {
  store: DrawingStore;
  sel: Drawing;
  host: HTMLElement | null;
  tf: Timeframe;
  onOpenSettings: (id: string, tab?: OpenTab) => void;
  onClone: () => void;
  onCopy?: () => void;
  onAlert?: (price: number) => void;
}) {
  const barEl = useRef<HTMLDivElement>(null);
  const posRef = useRef<FloatPos>(DEFAULT_POS);
  const [menu, setMenu] = useState<null | "more" | "tpl">(null);
  const [sub, setSub] = useState<Sub>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const tplBtn = useRef<HTMLButtonElement>(null);
  const subRow = useRef<HTMLButtonElement | null>(null);
  const caps = toolCaps(sel.tool);
  const st = sel.style ?? {};
  const color = st.color ?? TOOL_DEFAULT_COLOR[sel.tool] ?? TV_BLUE;
  const locked = store.isLocked(sel);
  const closeMenu = useCallback(() => { setMenu(null); setSub(null); }, []);

  const place = useCallback(() => {
    const el = barEl.current, parent = el?.parentElement;
    if (!el || !parent) return;
    const px = floatToPx(posRef.current, { w: parent.clientWidth, h: parent.clientHeight }, { w: el.offsetWidth, h: el.offsetHeight }, 8);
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

  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const onGripDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = barEl.current;
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    const r = el.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onGripMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current, el = barEl.current, parent = el?.parentElement;
    if (!d || !el || !parent) return;
    const pr = parent.getBoundingClientRect();
    posRef.current = pxToFloat({ left: e.clientX - pr.left - d.dx, top: e.clientY - pr.top - d.dy }, { w: parent.clientWidth, h: parent.clientHeight }, { w: el.offsetWidth, h: el.offsetHeight }, 8);
    place();
  };
  const onGripUp = () => {
    if (!drag.current) return;
    drag.current = null;
    try { localStorage.setItem(POS_KEY, JSON.stringify(posRef.current)); } catch { /* optional */ }
  };

  const patch = (p: Partial<NonNullable<Drawing["style"]>>) => store.update(sel.id, (d) => ({ ...d, style: { ...d.style, ...p } }));
  const tweak = (p: Partial<NonNullable<Drawing["style"]>>, key: string) => store.tweak(sel.id, (d) => ({ ...d, style: { ...d.style, ...p } }), `${key}:${sel.id}`);
  const fillCur = st.fill ?? composeColor(color, defaultFillAlpha(sel.tool));
  const alertPrice = sel.points[0]?.price;
  const textOnly = caps.text && !caps.line;
  const showTextColor = caps.text && !!(st.text || textOnly || sel.tool === "note" || sel.tool === "callout" || sel.tool === "pricelabel");

  const setVis = (mode: "above" | "below" | "only" | "all") => {
    const i = TIMEFRAMES.indexOf(tf);
    const tfs: Timeframe[] | undefined = mode === "all" ? undefined : mode === "only" ? [tf] : mode === "above" ? TIMEFRAMES.filter((_, k) => k >= i) : TIMEFRAMES.filter((_, k) => k <= i);
    store.update(sel.id, (d) => { const { tfs: _o, ...rest } = d; void _o; return tfs && tfs.length < TIMEFRAMES.length ? { ...rest, tfs } : rest; });
  };
  const applyTpl = () => { const tpl = loadTemplates()[sel.tool]; if (tpl) store.update(sel.id, (d) => ({ ...d, style: { ...d.style, ...tpl } })); };
  const hasTpl = !!loadTemplates()[sel.tool];

  const row = (label: string, onClick: () => void, opts?: { icon?: React.ReactNode; hint?: string; danger?: boolean; disabled?: boolean; checked?: boolean }) => (
    <button type="button" role="menuitem" className={`tvd-mi${opts?.danger ? " is-danger" : ""}`} disabled={opts?.disabled} onClick={() => { onClick(); closeMenu(); }}>
      {opts?.icon && <span className="tvd-mico is-sm">{opts.icon}</span>}
      <span className="tvd-ml">{label}</span>
      {opts?.hint && <span className="tvd-mkey">{opts.hint}</span>}
      {opts?.checked && <Check size={15} className="tvd-mcheck" aria-hidden />}
    </button>
  );

  return (
    <div ref={barEl} className="tvd pd-ui pd-bar" style={{ visibility: "hidden" }} dir="ltr" role="toolbar" aria-label="Drawing settings toolbar">
      <button type="button" className="tvd-grip" aria-label="Drag to move" title="Drag to move" onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}>
        <GripDots />
      </button>
      <button ref={tplBtn} type="button" className="tvd-ib tvd-tplbtn" aria-haspopup="menu" aria-expanded={menu === "tpl"} aria-label="Templates" title="Templates" onClick={() => setMenu(menu === "tpl" ? null : "tpl")}>
        <LayoutTemplate size={20} strokeWidth={1.5} /><svg width="8" height="5" viewBox="0 0 8 5" aria-hidden><path d="M1 1l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {menu === "tpl" && (
        <FloatMenu anchor={tplBtn.current} host={host} onClose={closeMenu} label="Templates" minWidth={250}>
          {row("Save Drawing Template As...", () => saveTemplate(sel.tool, templateFrom(sel.style)))}
          {row("Apply Default Drawing Template", applyTpl, { disabled: !hasTpl })}
          {row("Reset Settings", () => store.update(sel.id, (d) => ({ ...d, style: { color: TOOL_DEFAULT_COLOR[d.tool] ?? TV_BLUE, width: 1, ...(d.style?.text != null ? { text: d.style.text } : {}) } })))}
        </FloatMenu>
      )}
      <span className="tvd-sep" aria-hidden />
      {caps.line && (
        <ProColorField host={host} icon={<Pencil size={20} strokeWidth={1.5} />} label="Line color" value={color} fallback={color} onChange={(v) => v && tweak({ color: v }, "color")} />
      )}
      {caps.fill && (
        <ProColorField host={host} icon={<PaintBucket size={20} strokeWidth={1.5} />} label="Fill color" value={fillCur} fallback={fillCur} onChange={(v) => v && tweak({ fill: v, fillOn: true }, "fill")} />
      )}
      {showTextColor && (
        <ProColorField host={host} icon={<Type size={20} strokeWidth={1.5} />} label="Text color" value={st.textColor ?? (textOnly ? color : "#FFFFFF")} fallback={color} onChange={(v) => v && tweak({ textColor: v }, "textColor")} />
      )}
      {caps.line && <span className="tvd-sep" aria-hidden />}
      {caps.line && <WidthPicker compact host={host} value={st.width ?? 1} onChange={(n) => patch({ width: n })} />}
      {caps.line && <StylePicker host={host} value={lineStyleOf(st)} onChange={(v) => store.update(sel.id, (d) => ({ ...d, style: withLineStyle(d.style, v) }))} />}
      <span className="tvd-sep" aria-hidden />
      <button type="button" className="tvd-ib" aria-label="Settings" title="Settings" onClick={() => onOpenSettings(sel.id)}><Settings size={20} strokeWidth={1.5} /></button>
      {caps.alert && onAlert && alertPrice != null && (
        <button type="button" className="tvd-ib" aria-label="Add alert" title="Add alert" onClick={() => onAlert(alertPrice)}><AlarmClockPlus size={20} strokeWidth={1.5} /></button>
      )}
      <button type="button" className={`tvd-ib${sel.locked ? " is-active" : ""}`} aria-pressed={!!sel.locked} aria-label={sel.locked ? "Unlock" : "Lock"} title={sel.locked ? "Unlock" : "Lock"} onClick={() => store.update(sel.id, { locked: !sel.locked })}>
        {locked ? <Lock size={20} strokeWidth={1.5} /> : <LockOpen size={20} strokeWidth={1.5} />}
      </button>
      <button type="button" className="tvd-ib" aria-label="Remove" title="Remove" onClick={() => store.remove(sel.id)}><Trash2 size={20} strokeWidth={1.5} /></button>
      <button ref={moreBtn} type="button" className="tvd-ib" aria-haspopup="menu" aria-expanded={menu === "more"} aria-label="More" title="More" onClick={() => { setSub(null); setMenu(menu === "more" ? null : "more"); }}><MoreHorizontal size={20} strokeWidth={1.5} /></button>
      {menu === "more" && (
        <FloatMenu anchor={moreBtn.current} host={host} onClose={closeMenu} label="More" minWidth={240}>
          {row("Clone", onClone, { icon: <Copy size={16} strokeWidth={1.5} />, hint: "Ctrl + Drag" })}
          {row("Copy", () => onCopy?.(), { hint: "Ctrl + C", disabled: !onCopy })}
          <div className="tvd-msep" />
          <button type="button" role="menuitem" className="tvd-mi" aria-haspopup="menu" onClick={(e) => { subRow.current = e.currentTarget; setSub(sub === "order" ? null : "order"); }}>
            <span className="tvd-ml">Visual order</span><ChevronRight size={15} className="tvd-mcheck" aria-hidden />
          </button>
          <button type="button" role="menuitem" className="tvd-mi" aria-haspopup="menu" onClick={(e) => { subRow.current = e.currentTarget; setSub(sub === "vis" ? null : "vis"); }}>
            <span className="tvd-ml">Visibility on intervals</span><ChevronRight size={15} className="tvd-mcheck" aria-hidden />
          </button>
          <div className="tvd-msep" />
          {row("Hide", () => store.update(sel.id, { hidden: true }), { icon: <EyeOff size={16} strokeWidth={1.5} /> })}
          {row("Remove", () => store.remove(sel.id), { icon: <Trash2 size={16} strokeWidth={1.5} />, hint: "Del", danger: true })}
          {sub && subRow.current && (
            <FloatMenu anchor={subRow.current} host={host} placement="end" label={sub === "order" ? "Visual order" : "Visibility on intervals"} minWidth={230} onClose={() => setSub(null)}>
              {sub === "order" ? (
                <>
                  {row("Bring to Front", () => store.reorder(sel.id, "front"))}
                  {row("Bring Forward", () => store.reorder(sel.id, "forward"))}
                  {row("Send Backward", () => store.reorder(sel.id, "backward"))}
                  {row("Send to Back", () => store.reorder(sel.id, "back"))}
                </>
              ) : (
                <>
                  {row("Current interval and above", () => setVis("above"))}
                  {row("Current interval and below", () => setVis("below"))}
                  {row("Current interval only", () => setVis("only"))}
                  {row("All intervals", () => setVis("all"), { checked: !sel.tfs || sel.tfs.length === 0 })}
                  <div className="tvd-msep" />
                  {row("Settings...", () => onOpenSettings(sel.id, "vis"))}
                </>
              )}
            </FloatMenu>
          )}
        </FloatMenu>
      )}
    </div>
  );
}
