"use client";

// Floating toolbar for the selected drawing (English-only chart terminal): drag handle, template, line / fill / text colour,
// width, style, settings, alert, lock, delete and "More" (clone, copy, visual order, visibility on intervals, hide, remove).
// Desktop: floating above the chart, draggable (position remembered on this device). Mobile (max-width 899px): dark floating bar (8px inset,
// still draggable) whose Settings / Lock / Alert live in the "..." bottom sheet.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlarmClockPlus, Check, ChevronRight, Copy, EyeOff, LayoutTemplate, Lock, LockOpen, ListTree, MoreHorizontal, PaintBucket, Pencil, Settings, Trash2, Type } from "lucide-react";
import { TIMEFRAMES, type Drawing, type Timeframe } from "@/lib/marketData/types";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import { cleanTemplateName, defaultFillAlpha, deleteNamedTemplate, floatToPx, lineStyleOf, loadNamedTemplates, loadTemplates, MAX_TEMPLATE_NAME, pxToFloat, sanitizeFloatPos, saveNamedTemplate, saveTemplate, templateFrom, toolCaps, withLineStyle, type FloatPos, type NamedTemplate } from "@/lib/proChart/drawStyle";
import { useSubmenu } from "@/lib/proChart/useSubmenu";
import { toolLabel } from "@/lib/proChart/drawCatalog";
import { composeColor } from "@/lib/proChart/chartSettings";
import { TV_BLUE, TOOL_DEFAULT_COLOR } from "@/lib/proChart/drawGeom";
import { ProColorField } from "./ProColorField";
import { FloatMenu, StatsPicker, StylePicker, WidthPicker } from "./ProDrawControls";
import { isStatsTool } from "@/lib/proChart/drawStats";
import { GripDots } from "./ProDrawIcons";
import { ProDrawSheet, SheetRow, useNarrow } from "./ProDrawSheet";
import "./pro-draw.css";

const POS_KEY = "arion:proDrawBarPos";
const DEFAULT_POS: FloatPos = { x: 0.5, y: 0 };
/** phones: start about a quarter down the chart (clear of the legend / OHLC row) */
/** px from the chart top: the legend / OHLC rows live above this on phones */
const PHONE_TOP_FLOOR = 76;
const DEFAULT_POS_NARROW: FloatPos = { x: 0.5, y: 0.25 };
function loadSavedPos(): FloatPos | null {
  try { return sanitizeFloatPos(JSON.parse(localStorage.getItem(POS_KEY) || "null")); } catch { return null; }
}

/** Template items (shared by the dropdown and the mobile sheet): save as a named template, default template, saved names with delete. */
function TemplateItems({ sel, store, done, sheet }: { sel: Drawing; store: DrawingStore; done: () => void; sheet?: boolean }) {
  const [named, setNamed] = useState<NamedTemplate[]>([]);
  const [hasDef, setHasDef] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  useEffect(() => { setNamed(loadNamedTemplates()[sel.tool] ?? []); setHasDef(!!loadTemplates()[sel.tool]); }, [sel.tool]);
  const apply = (st: NonNullable<Drawing["style"]>) => { store.update(sel.id, (d) => ({ ...d, style: { ...d.style, ...st } })); done(); };
  const save = () => {
    const n = cleanTemplateName(name);
    if (!n) return;
    setNamed(saveNamedTemplate(sel.tool, n, templateFrom(sel.style)));
    setNaming(false); setName("");
  };
  const cls = sheet ? "tvd-sheet2-row" : "tvd-mi";
  const lbl = sheet ? "tvd-sheet2-lbl" : "tvd-ml";
  return (
    <>
      {naming ? (
        <form className="tvd-tplname" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <input autoFocus className="tvd-tplinput" value={name} maxLength={MAX_TEMPLATE_NAME} placeholder="Template name" aria-label="Template name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setNaming(false); } }} />
          <button type="submit" className="tvd-tplok" disabled={!cleanTemplateName(name)} aria-label="Save template" title="Save template"><Check size={18} strokeWidth={1.8} /></button>
        </form>
      ) : (
        <button type="button" role="menuitem" className={cls} onClick={() => setNaming(true)}><span className={lbl}>Save Drawing Template As...</span></button>
      )}
      <button type="button" role="menuitem" className={cls} disabled={!hasDef} onClick={() => { const t = loadTemplates()[sel.tool]; if (t) apply(t); }}><span className={lbl}>Apply Default Drawing Template</span></button>
      {!sheet && (
        <button type="button" role="menuitem" className={`${cls} tvd-desk-only`} onClick={() => { saveTemplate(sel.tool, templateFrom(sel.style)); setHasDef(true); }}><span className={lbl}>Save as Default Drawing Template</span></button>
      )}
      {named.length > 0 && <div className="tvd-msep" />}
      {named.map((t) => (
        <div key={t.name} className={`tvd-tplrow${sheet ? " is-sheet" : ""}`}>
          <button type="button" role="menuitem" className={`${cls} tvd-tplpick`} onClick={() => apply(t.style)}><span className={lbl}>{t.name}</span></button>
          <button type="button" className="tvd-tpldel" aria-label={`Delete template ${t.name}`} title="Delete template" onClick={() => setNamed(deleteNamedTemplate(sel.tool, t.name))}><Trash2 size={sheet ? 20 : 16} strokeWidth={1.5} /></button>
        </div>
      ))}
    </>
  );
}

export type OpenTab = "style" | "text" | "coords" | "vis";

type Sub = null | "order" | "vis";
type SheetPage = "root" | "tpl" | "order" | "vis";

export function ProDrawContextBar({
  store, sel, host, tf, onOpenSettings, onClone, onCopy, onAlert, onAlertLine, getAvoid,
}: {
  store: DrawingStore;
  sel: Drawing;
  host: HTMLElement | null;
  tf: Timeframe;
  onOpenSettings: (id: string, tab?: OpenTab) => void;
  onClone: () => void;
  onCopy?: () => void;
  onAlert?: (price: number) => void;
  /** alert on a line drawing (trend, ray, extended, horizontal line / ray); wired by the chart when available */
  onAlertLine?: (d: Drawing) => void;
  /** selection bounding box (wrap coordinates); on phones the bar moves above / below it when it would cover it */
  getAvoid?: () => { l: number; t: number; r: number; b: number }[] | null;
}) {
  const barEl = useRef<HTMLDivElement>(null);
  const posRef = useRef<FloatPos>(DEFAULT_POS);
  const [menu, setMenu] = useState<null | "more" | "tpl">(null);
  const sm = useSubmenu<NonNullable<Sub>>();
  const sub: Sub = sm.open;
  const setSub = (v: Sub) => { if (v === null) sm.close(); };
  const [page, setPage] = useState<SheetPage>("root");
  const narrow = useNarrow();
  const mcls = narrow ? "tvd-mdark" : undefined;
  const moreBtn = useRef<HTMLButtonElement>(null);
  const tplBtn = useRef<HTMLButtonElement>(null);
  const subRow = useRef<HTMLButtonElement | null>(null);
  const caps = toolCaps(sel.tool);
  const st = sel.style ?? {};
  const color = st.color ?? TOOL_DEFAULT_COLOR[sel.tool] ?? TV_BLUE;
  const locked = store.isLocked(sel);
  const closeSub = sm.close;
  const subTrigger = (k: NonNullable<Sub>) => {
    const t = sm.trigger(k);
    return { ...t, onPointerEnter: (e: React.PointerEvent<HTMLButtonElement>) => { subRow.current = e.currentTarget; t.onPointerEnter(e); }, onClick: (e: React.MouseEvent<HTMLButtonElement>) => { subRow.current = e.currentTarget; t.onClick(e); } };
  };
  const closeMenu = useCallback(() => { setMenu(null); closeSub(); setPage("root"); }, [closeSub]);

  const saved = useRef<FloatPos | null>(null);
  const narrowRef = useRef(narrow);
  narrowRef.current = narrow;
  const avoidRef = useRef(getAvoid);
  avoidRef.current = getAvoid;
  const place = useCallback(() => {
    const el = barEl.current, parent = el?.parentElement;
    if (!el || !parent) return;
    const box = { w: parent.clientWidth, h: parent.clientHeight }, bar = { w: el.offsetWidth, h: el.offsetHeight };
    const px = floatToPx(posRef.current, box, bar, 8);
    let top = px.top;
    if (narrowRef.current) {
      // forbidden zones on phones: the bottom drawing bar (+ 8px gap) and the legend / OHLC rows at the top
      const mb = parent.querySelector<HTMLElement>(".pd-mbar");
      const mbTop = mb ? mb.getBoundingClientRect().top - parent.getBoundingClientRect().top : box.h;
      const maxTop = Math.max(8, Math.min(box.h - bar.h - 8, mbTop - 8 - bar.h));
      const minTop = Math.min(PHONE_TOP_FLOOR, maxTop);
      if (!saved.current) top = Math.max(top, minTop);
      top = Math.min(top, maxTop);
      const avs = saved.current ? null : avoidRef.current?.();
      if (avs?.length) {
        // nothing is covered when a free band exists; otherwise take the candidate with the least overlap (selection / its labels weigh most, the legend least)
        const pad = 8, ov = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
        const cost = (t: number) => avs.reduce((n, av) => n + ov(px.left, px.left + bar.w, av.l - pad, av.r + pad) * ov(t, t + bar.h, av.t - pad, av.b + pad) * 40, 0) + bar.w * ov(t, t + bar.h, 0, PHONE_TOP_FLOOR);
        let best = top, bestCost = cost(top);
        const cands = [maxTop, minTop, 8];
        for (const av of avs) cands.push(av.t - pad - bar.h, av.b + pad);
        for (const c of cands) {
          const t = Math.min(Math.max(c, 8), maxTop), k = cost(t);
          if (k < bestCost) { best = t; bestCost = k; }
        }
        top = best;
      }
    }
    el.style.left = `${Math.round(px.left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.visibility = "visible";
  }, []);
  useLayoutEffect(() => { saved.current = loadSavedPos(); posRef.current = saved.current ?? (narrowRef.current ? DEFAULT_POS_NARROW : DEFAULT_POS); place(); }, [place, narrow]);
  // the selection moved (new drawing / dragged): re-evaluate the automatic placement
  useLayoutEffect(() => { place(); }, [place, sel.id, sel.points, sel.style]);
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
    saved.current = posRef.current;
    try { localStorage.setItem(POS_KEY, JSON.stringify(posRef.current)); } catch { /* optional */ }
  };

  const patch = (p: Partial<NonNullable<Drawing["style"]>>) => store.update(sel.id, (d) => ({ ...d, style: { ...d.style, ...p } }));
  const tweak = (p: Partial<NonNullable<Drawing["style"]>>, key: string) => store.tweak(sel.id, (d) => ({ ...d, style: { ...d.style, ...p } }), `${key}:${sel.id}`);
  const fillCur = st.fill ?? composeColor(color, defaultFillAlpha(sel.tool));
  const alertPrice = sel.points[0]?.price;
  // alert action of this drawing: sloped lines use the line alert, horizontal ones keep the price alert (line alert only when there is no price one)
  const alertFn: (() => void) | null =
    onAlertLine && (sel.tool === "trend" || sel.tool === "ray" || sel.tool === "extended") ? () => onAlertLine(sel)
    : caps.alert && onAlert && alertPrice != null ? () => onAlert(alertPrice)
    : onAlertLine && (sel.tool === "hline" || sel.tool === "hray") ? () => onAlertLine(sel)
    : null;
  const patchStyle = (p: Partial<NonNullable<Drawing["style"]>>) => store.update(sel.id, (d) => ({ ...d, style: { ...d.style, ...p } }));
  const textOnly = caps.text && !caps.line;
  // single-colour glyph / label tools (same list as the settings dialog): one colour picker, no width / style
  const colorOnly = ["arrowup", "arrowdown", "note", "callout", "pricelabel", "flag"].includes(sel.tool);
  const showTextColor = caps.text && !!(st.text || textOnly || sel.tool === "note" || sel.tool === "callout" || sel.tool === "pricelabel");

  const setVis = (mode: "above" | "below" | "only" | "all") => {
    const i = TIMEFRAMES.indexOf(tf);
    const tfs: Timeframe[] | undefined = mode === "all" ? undefined : mode === "only" ? [tf] : mode === "above" ? TIMEFRAMES.filter((_, k) => k >= i) : TIMEFRAMES.filter((_, k) => k <= i);
    store.update(sel.id, (d) => { const { tfs: _o, ...rest } = d; void _o; return tfs && tfs.length < TIMEFRAMES.length ? { ...rest, tfs } : rest; });
  };
  const resetStyle = () => store.update(sel.id, (d) => ({ ...d, style: { color: TOOL_DEFAULT_COLOR[d.tool] ?? TV_BLUE, width: 1, ...(d.style?.text != null ? { text: d.style.text } : {}) } }));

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
        <FloatMenu anchor={tplBtn.current} host={host} onClose={closeMenu} label="Templates" minWidth={narrow ? 270 : 250} className={mcls}>
          <TemplateItems sel={sel} store={store} done={closeMenu} />
          <button type="button" role="menuitem" className="tvd-mi tvd-desk-only" onClick={() => { resetStyle(); closeMenu(); }}><span className="tvd-ml">Reset Settings</span></button>
        </FloatMenu>
      )}
      <span className="tvd-sep" aria-hidden />
      {(caps.line || colorOnly) && (
        <ProColorField host={host} popClass={mcls} icon={caps.line ? <Pencil size={20} strokeWidth={1.5} /> : <PaintBucket size={20} strokeWidth={1.5} />} label={caps.line ? "Line color" : "Color"} value={color} fallback={color} onChange={(v) => v && tweak({ color: v }, "color")} />
      )}
      {caps.fill && (
        <ProColorField host={host} popClass={mcls} icon={<PaintBucket size={20} strokeWidth={1.5} />} label="Fill color" value={fillCur} fallback={fillCur} onChange={(v) => v && tweak({ fill: v, fillOn: true }, "fill")} />
      )}
      {showTextColor && (
        <ProColorField host={host} popClass={mcls} icon={<Type size={20} strokeWidth={1.5} />} label="Text color" value={st.textColor ?? (textOnly ? color : "#FFFFFF")} fallback={color} onChange={(v) => v && tweak({ textColor: v }, "textColor")} />
      )}
      {caps.line && !colorOnly && <span className="tvd-sep" aria-hidden />}
      {caps.line && !colorOnly && <WidthPicker compact host={host} menuClass={mcls} value={st.width ?? 1} onChange={(n) => patch({ width: n })} />}
      {caps.line && !colorOnly && <StylePicker host={host} menuClass={mcls} mobile={narrow} value={lineStyleOf(st)} onChange={(v) => store.update(sel.id, (d) => ({ ...d, style: withLineStyle(d.style, v) }))} />}
      {isStatsTool(sel.tool) && <StatsPicker tool={sel.tool} style={st} onPatch={patchStyle} host={host} menuClass={mcls} />}
      <span className="tvd-sep tvd-desk-only" aria-hidden />
      <button type="button" className="tvd-ib tvd-desk-only" aria-label="Settings" title="Settings" onClick={() => onOpenSettings(sel.id)}><Settings size={20} strokeWidth={1.5} /></button>
      {alertFn && (
        <button type="button" className="tvd-ib tvd-desk-only" aria-label="Add alert" title="Add alert" onClick={alertFn}><AlarmClockPlus size={20} strokeWidth={1.5} /></button>
      )}
      <button type="button" className={`tvd-ib tvd-desk-only${sel.locked ? " is-active" : ""}`} aria-pressed={!!sel.locked} aria-label={sel.locked ? "Unlock" : "Lock"} title={sel.locked ? "Unlock" : "Lock"} onClick={() => store.update(sel.id, { locked: !sel.locked })}>
        {locked ? <Lock size={20} strokeWidth={1.5} /> : <LockOpen size={20} strokeWidth={1.5} />}
      </button>
      <button type="button" className="tvd-ib" aria-label="Remove" title="Remove" onClick={() => store.remove(sel.id)}><Trash2 size={20} strokeWidth={1.5} /></button>
      <button ref={moreBtn} type="button" className="tvd-ib" aria-haspopup="menu" aria-expanded={menu === "more"} aria-label="More" title="More" onClick={() => { sm.close(); setPage("root"); setMenu(menu === "more" ? null : "more"); }}><MoreHorizontal size={20} strokeWidth={1.5} /></button>
      {menu === "more" && !narrow && (
        <FloatMenu anchor={moreBtn.current} host={host} onClose={closeMenu} label="More" minWidth={240} rootProps={sm.root}>
          {alertFn && row(`Add alert on ${toolLabel(sel.tool)}...`, alertFn, { icon: <AlarmClockPlus size={16} strokeWidth={1.5} /> })}
          {row("Clone", onClone, { icon: <Copy size={16} strokeWidth={1.5} />, hint: "Ctrl + Drag" })}
          {row("Copy", () => onCopy?.(), { hint: "Ctrl + C", disabled: !onCopy })}
          <div className="tvd-msep" />
          <button type="button" role="menuitem" className={`tvd-mi${sub === "order" ? " is-open" : ""}`} aria-haspopup="menu" aria-expanded={sub === "order"} {...subTrigger("order")}>
            <span className="tvd-ml">Visual order</span><ChevronRight size={15} className="tvd-mcheck" aria-hidden />
          </button>
          <button type="button" role="menuitem" className={`tvd-mi${sub === "vis" ? " is-open" : ""}`} aria-haspopup="menu" aria-expanded={sub === "vis"} {...subTrigger("vis")}>
            <span className="tvd-ml">Visibility on intervals</span><ChevronRight size={15} className="tvd-mcheck" aria-hidden />
          </button>
          <div className="tvd-msep" />
          {row("Object tree...", () => store.setObjectTree(true), { icon: <ListTree size={16} strokeWidth={1.5} /> })}
          {row("Hide", () => store.update(sel.id, { hidden: true }), { icon: <EyeOff size={16} strokeWidth={1.5} /> })}
          {row("Remove", () => store.remove(sel.id), { icon: <Trash2 size={16} strokeWidth={1.5} />, hint: "Del", danger: true })}
          {sub && subRow.current && (
            <FloatMenu anchor={subRow.current} host={host} placement="end" label={sub === "order" ? "Visual order" : "Visibility on intervals"} minWidth={230} onClose={sm.close} rootProps={{ onPointerEnter: sm.sub.onPointerEnter }} boxRef={sm.sub.ref}>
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
      {menu === "more" && narrow && (
        <ProDrawSheet host={host} onClose={closeMenu} onBack={page === "root" ? undefined : () => setPage("root")} title={page === "tpl" ? "Template" : page === "order" ? "Visual order" : page === "vis" ? "Visibility on intervals" : undefined}>
          {page === "root" && (
            <>
              {alertFn && (
                <SheetRow first icon={<AlarmClockPlus size={26} strokeWidth={1.4} />} label={`Add alert on ${toolLabel(sel.tool)}...`} onClick={() => { alertFn(); closeMenu(); }} />
              )}
              <SheetRow first={!alertFn} label="Template" chevron onClick={() => setPage("tpl")} />
              <SheetRow label="Visual order" chevron onClick={() => setPage("order")} />
              <SheetRow label="Visibility on intervals" chevron onClick={() => setPage("vis")} />
              <SheetRow first icon={<Copy size={26} strokeWidth={1.4} />} label="Clone" onClick={() => { onClone(); closeMenu(); }} />
              <SheetRow first icon={locked ? <LockOpen size={26} strokeWidth={1.4} /> : <Lock size={26} strokeWidth={1.4} />} label={sel.locked ? "Unlock" : "Lock"} onClick={() => { store.update(sel.id, { locked: !sel.locked }); closeMenu(); }} />
              <SheetRow icon={<EyeOff size={26} strokeWidth={1.4} />} label="Hide" onClick={() => { store.update(sel.id, { hidden: true }); closeMenu(); }} />
              <SheetRow icon={<Trash2 size={26} strokeWidth={1.4} />} label="Remove" onClick={() => { store.remove(sel.id); closeMenu(); }} />
              <SheetRow first icon={<ListTree size={26} strokeWidth={1.4} />} label="Object tree..." onClick={() => { store.setObjectTree(true); closeMenu(); }} />
              <SheetRow icon={<Settings size={26} strokeWidth={1.4} />} label="Settings..." onClick={() => { onOpenSettings(sel.id); closeMenu(); }} />
            </>
          )}
          {page === "tpl" && <TemplateItems sel={sel} store={store} done={closeMenu} sheet />}
          {page === "order" && (
            <>
              <SheetRow label="Bring to Front" onClick={() => { store.reorder(sel.id, "front"); closeMenu(); }} />
              <SheetRow label="Bring Forward" onClick={() => { store.reorder(sel.id, "forward"); closeMenu(); }} />
              <SheetRow label="Send Backward" onClick={() => { store.reorder(sel.id, "backward"); closeMenu(); }} />
              <SheetRow label="Send to Back" onClick={() => { store.reorder(sel.id, "back"); closeMenu(); }} />
            </>
          )}
          {page === "vis" && (
            <>
              <SheetRow label="Current interval and above" onClick={() => { setVis("above"); closeMenu(); }} />
              <SheetRow label="Current interval and below" onClick={() => { setVis("below"); closeMenu(); }} />
              <SheetRow label="Current interval only" onClick={() => { setVis("only"); closeMenu(); }} />
              <SheetRow label="All intervals" on={!sel.tfs || sel.tfs.length === 0} onClick={() => { setVis("all"); closeMenu(); }} />
              <SheetRow first label="Settings..." onClick={() => { onOpenSettings(sel.id, "vis"); closeMenu(); }} />
            </>
          )}
        </ProDrawSheet>
      )}
    </div>
  );
}
