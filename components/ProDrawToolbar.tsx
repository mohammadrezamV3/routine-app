"use client";

// Left drawing toolbar of the chart terminal (English-only, LTR; layout, groups and behaviour follow the reference terminal):
// a 52px column of 32px buttons; every group button shows the last used tool of the group and has a corner arrow that opens
// a flyout with grey section headers, shortcut hints and a favorite star. Bottom actions: magnet, stay in drawing mode,
// lock all, hide all (submenu), remove objects (submenu), favorites toolbar toggle.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Eye, EyeOff, ListTree, Lock, LockOpen, Magnet, PenLine, Star, Trash2, X, Pencil } from "lucide-react";
import type { DrawingTool } from "@/lib/marketData/types";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import type { MagnetMode } from "@/lib/proChart/chartSettings";
import { CURSORS, DRAW_GROUPS, entryOf, groupItems, MEASURE_ENTRY, toolForHotkey, type ToolEntry, type ToolGroup } from "@/lib/proChart/drawCatalog";
import { DrawIcon } from "./ProDrawIcons";
import { FloatMenu } from "./ProDrawControls";
import "./pro-draw.css";

export type DrawToolbarProps = {
  store: DrawingStore;
  version: number;
  tool: DrawingTool | null;
  onTool: (t: DrawingTool | null) => void;
  keep: boolean;
  onKeep: () => void;
  magnet: MagnetMode;
  onMagnet: () => void;
  /** set a specific magnet mode (optional; falls back to cycling with onMagnet) */
  onMagnetSet?: (m: MagnetMode) => void;
  favs?: DrawingTool[];
  onFav?: (t: DrawingTool) => void;
  favShow?: boolean;
  onFavShow?: () => void;
  /** indicators (owned by the chart): hide / remove all */
  indCount?: number;
  indHidden?: boolean;
  onHideInd?: (hidden: boolean) => void;
  onClearInd?: () => void;
  host: HTMLElement | null;
};

const MEM_KEY = "arion:proDrawGroupMem";
const MAGNET_KEY = "arion:proMagnetMode";
function readMem(): Record<string, DrawingTool> { try { return JSON.parse(localStorage.getItem(MEM_KEY) || "{}") ?? {}; } catch { return {}; } }

function useGroupMemory(): [Record<string, DrawingTool>, (g: string, t: DrawingTool) => void] {
  const [m, setM] = useState<Record<string, DrawingTool>>({});
  useEffect(() => { setM(readMem()); }, []);
  const set = (g: string, t: DrawingTool) => setM((p) => { const n = { ...p, [g]: t }; try { localStorage.setItem(MEM_KEY, JSON.stringify(n)); } catch { /* optional */ } return n; });
  return [m, set];
}

/** one row of a flyout: icon, name, shortcut, favorite star */
function ToolRow({ e, active, fav, onPick, onFav }: { e: ToolEntry; active: boolean; fav: boolean; onPick: () => void; onFav?: () => void }) {
  return (
    <div className={`tvd-mi tvd-trow${active ? " is-on" : ""}`}>
      <button type="button" role="menuitem" className="tvd-trow-main" onClick={onPick}>
        <span className="tvd-mico"><DrawIcon name={e.icon} /></span>
        <span className="tvd-ml">{e.label}</span>
        {e.hotkey && <span className="tvd-mkey">{e.hotkey}</span>}
      </button>
      {onFav && (
        <button type="button" className={`tvd-star${fav ? " is-on" : ""}`} aria-pressed={fav} aria-label={fav ? `Remove ${e.label} from favorites` : `Add ${e.label} to favorites`} title={fav ? "Remove from favorites" : "Add to favorites"} onClick={onFav}>
          <Star size={16} strokeWidth={1.5} fill={fav ? "currentColor" : "none"} />
        </button>
      )}
    </div>
  );
}

function GroupFlyout({ g, tool, favs, onFav, onPick }: { g: ToolGroup; tool: DrawingTool | null; favs?: DrawingTool[]; onFav?: (t: DrawingTool) => void; onPick: (t: DrawingTool) => void }) {
  return (
    <>
      {g.sections.map((s, i) => (
        <div key={s.title} className="tvd-sec">
          <div className={`tvd-mh${i === 0 ? " is-first" : ""}`}>{s.title}</div>
          {s.items.map((e) => <ToolRow key={e.tool} e={e} active={tool === e.tool} fav={!!favs?.includes(e.tool)} onPick={() => onPick(e.tool)} onFav={onFav ? () => onFav(e.tool) : undefined} />)}
        </div>
      ))}
    </>
  );
}

type Menu = null | "cursor" | "magnet" | "hide" | "remove" | string;

/** the group button: main button + corner arrow */
function GroupBtn({ icon, label, hotkey, active, open, onMain, onArrow, arrowRef, mainRef, hover }: {
  icon: React.ReactNode; label: string; hotkey?: string; active: boolean; open: boolean; onMain: () => void; onArrow?: () => void;
  arrowRef?: (el: HTMLButtonElement | null) => void; mainRef?: (el: HTMLButtonElement | null) => void; hover?: () => void;
}) {
  return (
    <div className={`tvd-cell-grp${open ? " is-open" : ""}`}>
      <button ref={mainRef} type="button" className={`tvd-tb-btn${active ? " is-active" : ""}`} aria-pressed={active} aria-label={label} title={hotkey ? `${label}  ${hotkey}` : label} data-tip={label} onClick={onMain}>
        {icon}
      </button>
      {onArrow && (
        <button ref={arrowRef} type="button" className="tvd-tb-arrow" aria-haspopup="menu" aria-expanded={open} aria-label={`${label} - more tools`} title={`${label}: more tools`} onClick={onArrow} onMouseEnter={hover}>
          <svg width="6" height="9" viewBox="0 0 6 9" aria-hidden><path d="M1 1.2l3.6 3.3L1 7.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
    </div>
  );
}

function useHotkeys(props: DrawToolbarProps, rootRef: React.RefObject<HTMLElement | null>) {
  const P = useRef(props); P.current = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const root = rootRef.current?.closest(".pc-root") as HTMLElement | null;
      if (!root || !(root.matches(":hover") || root.contains(document.activeElement))) return;
      const tool = toolForHotkey(e);
      if (tool) {
        e.preventDefault();
        P.current.onTool(P.current.tool === tool ? null : tool);
        try { const n = readMem(); const g = DRAW_GROUPS.find((x) => groupItems(x).some((i) => i.tool === tool)); if (g) { n[g.id] = tool; localStorage.setItem(MEM_KEY, JSON.stringify(n)); } } catch { /* optional */ }
        return;
      }
      if (e.altKey && (e.ctrlKey || e.metaKey) && e.code === "KeyH") { e.preventDefault(); P.current.store.setHideAll(!P.current.store.hideAll); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rootRef]);
}

/** desktop column */
export function ProDrawToolbar(props: DrawToolbarProps) {
  const { tool, onTool, host, store, magnet } = props;
  const [mem, setMem] = useGroupMemory();
  const [menu, setMenu] = useState<Menu>(null);
  const anchors = useRef<Record<string, HTMLElement | null>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef(0);
  useHotkeys(props, rootRef);
  const closeMenu = useCallback(() => setMenu(null), []);
  const lastMagnet = useRef<MagnetMode>("weak");
  useEffect(() => { try { const v = localStorage.getItem(MAGNET_KEY); if (v === "weak" || v === "strong") lastMagnet.current = v; } catch { /* optional */ } }, []);
  useEffect(() => { if (magnet !== "off") { lastMagnet.current = magnet; try { localStorage.setItem(MAGNET_KEY, magnet); } catch { /* optional */ } } }, [magnet]);
  const setMagnet = (m: MagnetMode) => {
    if (props.onMagnetSet) props.onMagnetSet(m);
    else { let n = 0; let cur = magnet; while (cur !== m && n++ < 3) { props.onMagnet(); cur = cur === "off" ? "weak" : cur === "weak" ? "strong" : "off"; } }
  };
  const openLater = (id: string) => { window.clearTimeout(hoverTimer.current); hoverTimer.current = window.setTimeout(() => setMenu(id), 140); };
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  const anchor = (id: string) => (el: HTMLElement | null) => { anchors.current[id] = el; };

  const cursor = store.cursor;
  const cursorActive = tool === null || tool === "eraser";
  const cursorIcon = tool === "eraser" ? "eraser" : cursor === "dot" ? "dot" : cursor === "arrow" ? "arrowcur" : "cross";
  const hideBtnOn = store.hideAll || !!props.indHidden;
  const toggleHide = () => { store.setHideAll(!store.hideAll); };

  const MenuRow = ({ label, onClick, checked, disabled, danger, icon, hint }: { label: string; onClick: () => void; checked?: boolean; disabled?: boolean; danger?: boolean; icon?: React.ReactNode; hint?: string }) => (
    <button type="button" role="menuitem" className={`tvd-mi${danger ? " is-danger" : ""}`} disabled={disabled} onClick={() => { onClick(); closeMenu(); }}>
      {icon && <span className="tvd-mico is-sm">{icon}</span>}
      <span className="tvd-ml">{label}</span>
      {hint && <span className="tvd-mkey">{hint}</span>}
      {checked && <Check size={15} className="tvd-mcheck" aria-hidden />}
    </button>
  );

  return (
    <div ref={rootRef} className="tvd tvd-tb" role="toolbar" aria-orientation="vertical" aria-label="Drawing tools" dir="ltr">
      {/* cursors */}
      <GroupBtn
        icon={<DrawIcon name={cursorIcon} />} label={tool === "eraser" ? "Eraser" : cursor === "dot" ? "Dot" : cursor === "arrow" ? "Arrow" : "Cross"} active={cursorActive} open={menu === "cursor"}
        mainRef={anchor("cursor-main")} arrowRef={anchor("cursor")}
        onMain={() => { onTool(null); setMenu(null); }} onArrow={() => setMenu(menu === "cursor" ? null : "cursor")} hover={() => openLater("cursor")}
      />
      {menu === "cursor" && (
        <FloatMenu anchor={anchors.current["cursor-main"]} host={host} placement="end" label="Cursors" minWidth={232} onClose={closeMenu}>
          <div className="tvd-mh is-first">CURSORS</div>
          {CURSORS.map((c) => {
            const on = c.id === "eraser" ? tool === "eraser" : tool !== "eraser" && cursor === c.id;
            return (
              <button key={c.id} type="button" role="menuitemradio" aria-checked={on} className={`tvd-mi${on ? " is-on" : ""}`} onClick={() => {
                if (c.id === "eraser") onTool("eraser"); else { store.setCursor(c.id); onTool(null); }
                closeMenu();
              }}>
                <span className="tvd-mico"><DrawIcon name={c.icon} /></span><span className="tvd-ml">{c.label}</span>
              </button>
            );
          })}
        </FloatMenu>
      )}

      {DRAW_GROUPS.map((g, gi) => {
        const items = groupItems(g);
        const active = items.some((i) => i.tool === tool);
        const shown = (active ? items.find((i) => i.tool === tool) : items.find((i) => i.tool === mem[g.id])) ?? items[0];
        return (
          <div key={g.id} className="tvd-grp">
            {gi === 4 && <span className="tvd-sepline" aria-hidden />}
            <GroupBtn
              icon={<DrawIcon name={shown.icon} />} label={shown.label} hotkey={shown.hotkey} active={active} open={menu === g.id}
              mainRef={anchor(`${g.id}-main`)} arrowRef={anchor(g.id)}
              onMain={() => { onTool(tool === shown.tool ? null : shown.tool); setMem(g.id, shown.tool); setMenu(null); }}
              onArrow={() => setMenu(menu === g.id ? null : g.id)} hover={() => openLater(g.id)}
            />
            {menu === g.id && (
              <FloatMenu anchor={anchors.current[`${g.id}-main`]} host={host} placement="end" label={g.title} minWidth={276} className="tvd-flyout" onClose={closeMenu}>
                <GroupFlyout g={g} tool={tool} favs={props.favs} onFav={props.onFav} onPick={(t) => { onTool(t); setMem(g.id, t); closeMenu(); }} />
              </FloatMenu>
            )}
          </div>
        );
      })}

      <span className="tvd-sepline" aria-hidden />
      <GroupBtn
        icon={<DrawIcon name={MEASURE_ENTRY.icon} />} label="Measure" active={tool === "measure"} open={false}
        onMain={() => onTool(tool === "measure" ? null : "measure")}
      />

      <span className="tvd-sepline" aria-hidden />
      {/* magnet */}
      <GroupBtn
        icon={<Magnet size={24} strokeWidth={1.5} />} label={magnet === "off" ? "Magnet Mode" : magnet === "weak" ? "Weak Magnet" : "Strong Magnet"} active={magnet !== "off"} open={menu === "magnet"}
        mainRef={anchor("magnet-main")} arrowRef={anchor("magnet")}
        onMain={() => setMagnet(magnet === "off" ? lastMagnet.current : "off")} onArrow={() => setMenu(menu === "magnet" ? null : "magnet")} hover={() => openLater("magnet")}
      />
      {menu === "magnet" && (
        <FloatMenu anchor={anchors.current["magnet-main"]} host={host} placement="end" label="Magnet mode" minWidth={200} onClose={closeMenu}>
          <MenuRow label="Weak Magnet" checked={magnet === "weak"} onClick={() => setMagnet("weak")} />
          <MenuRow label="Strong Magnet" checked={magnet === "strong"} onClick={() => setMagnet("strong")} />
        </FloatMenu>
      )}
      <GroupBtn icon={<PenLine size={24} strokeWidth={1.5} />} label="Stay in Drawing Mode" active={props.keep} open={false} onMain={props.onKeep} />
      <GroupBtn icon={store.lockAll ? <Lock size={24} strokeWidth={1.5} /> : <LockOpen size={24} strokeWidth={1.5} />} label="Lock All Drawing Tools" active={store.lockAll} open={false} onMain={() => store.setLockAll(!store.lockAll)} />
      {/* hide */}
      <GroupBtn
        icon={hideBtnOn ? <EyeOff size={24} strokeWidth={1.5} /> : <Eye size={24} strokeWidth={1.5} />} label={hideBtnOn ? "Show all drawings" : "Hide All Drawing Tools"} active={hideBtnOn} open={menu === "hide"}
        mainRef={anchor("hide-main")} arrowRef={anchor("hide")}
        onMain={toggleHide} onArrow={() => setMenu(menu === "hide" ? null : "hide")} hover={() => openLater("hide")}
      />
      {menu === "hide" && (
        <FloatMenu anchor={anchors.current["hide-main"]} host={host} placement="end" label="Hide" minWidth={290} onClose={closeMenu}>
          <MenuRow label={store.hideAll ? "Show all drawings" : "Hide all drawings"} onClick={() => store.setHideAll(!store.hideAll)} hint="Ctrl+Alt+H" />
          <MenuRow label={props.indHidden ? "Show all indicators" : "Hide all indicators"} disabled={!props.onHideInd || !props.indCount} onClick={() => props.onHideInd?.(!props.indHidden)} />
          <MenuRow label={store.hideAll && props.indHidden ? "Show all drawings and indicators" : "Hide all drawings and indicators"} disabled={!props.onHideInd}
            onClick={() => { const hide = !(store.hideAll && (props.indHidden || !props.indCount)); store.setHideAll(hide); props.onHideInd?.(hide); }} />
        </FloatMenu>
      )}
      {/* remove */}
      <GroupBtn
        icon={<Trash2 size={24} strokeWidth={1.5} />} label="Remove Objects" active={false} open={menu === "remove"}
        mainRef={anchor("remove-main")} arrowRef={anchor("remove")}
        onMain={() => store.clear()} onArrow={() => setMenu(menu === "remove" ? null : "remove")} hover={() => openLater("remove")}
      />
      {menu === "remove" && (
        <FloatMenu anchor={anchors.current["remove-main"]} host={host} placement="end" label="Remove objects" minWidth={260} onClose={closeMenu}>
          <MenuRow label="Remove drawings" disabled={store.items.length === 0} onClick={() => store.clear()} />
          <MenuRow label="Remove indicators" disabled={!props.onClearInd || !props.indCount} onClick={() => props.onClearInd?.()} />
          <MenuRow label="Remove drawings and indicators" disabled={store.items.length === 0 && !props.indCount} onClick={() => { store.clear(); props.onClearInd?.(); }} />
        </FloatMenu>
      )}

      <GroupBtn icon={<ListTree size={24} strokeWidth={1.5} />} label="Object tree" active={store.objectTree} open={false} onMain={() => store.setObjectTree(!store.objectTree)} />

      {props.onFavShow && (
        <button type="button" className={`tvd-tb-btn tvd-fav-toggle${props.favShow && props.favs?.length ? " is-active" : ""}`} aria-pressed={!!props.favShow} aria-label="Show Favorite Drawing Tools Toolbar" title="Show Favorite Drawing Tools Toolbar" onClick={props.onFavShow}>
          <Star size={24} strokeWidth={1.5} fill={props.favShow && props.favs?.length ? "currentColor" : "none"} />
        </button>
      )}
    </div>
  );
}

/** mobile: one button in the top bar that opens a bottom tray with every tool (scrollable) and the quick actions */
export function ProDrawCompact(props: DrawToolbarProps) {
  const { tool, onTool, host, store, magnet } = props;
  const open = store.toolsSheet;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => store.setToolsSheet(typeof v === "function" ? v(store.toolsSheet) : v);
  const cur = tool && tool !== "eraser" ? entryOf(tool) : undefined;
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);
  const pick = (t: DrawingTool | null) => { onTool(t); setOpen(false); };
  const sheet = open && createPortal(
    <>
      <div className="tvd-sheet-ov" onPointerDown={() => setOpen(false)} />
      <div className="tvd tvd-sheet pd-ui" role="dialog" aria-label="Drawing tools" dir="ltr">
        <div className="tvd-sheet-head">
          <b>Drawing tools</b>
          <button type="button" className="tvd-ib" aria-label="Close" onClick={() => setOpen(false)}><X size={20} strokeWidth={1.5} /></button>
        </div>
        <div className="tvd-sheet-acts">
          <button type="button" className={`tvd-chip${magnet !== "off" ? " is-on" : ""}`} onClick={() => props.onMagnet()}><Magnet size={18} strokeWidth={1.5} />Magnet{magnet === "strong" ? " (strong)" : ""}</button>
          <button type="button" className={`tvd-chip${props.keep ? " is-on" : ""}`} onClick={props.onKeep}><Pencil size={18} strokeWidth={1.5} />Stay in drawing mode</button>
          <button type="button" className={`tvd-chip${store.lockAll ? " is-on" : ""}`} onClick={() => store.setLockAll(!store.lockAll)}>{store.lockAll ? <Lock size={18} strokeWidth={1.5} /> : <LockOpen size={18} strokeWidth={1.5} />}Lock all</button>
          <button type="button" className={`tvd-chip${store.hideAll ? " is-on" : ""}`} onClick={() => store.setHideAll(!store.hideAll)}>{store.hideAll ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}Hide all</button>
          <button type="button" className="tvd-chip" disabled={store.items.length === 0} onClick={() => store.clear()}><Trash2 size={18} strokeWidth={1.5} />Remove drawings</button>
        </div>
        <div className="tvd-sheet-body">
          <div className="tvd-mh is-first">CURSORS</div>
          {CURSORS.map((c) => (
            <button key={c.id} type="button" className={`tvd-mi${(c.id === "eraser" ? tool === "eraser" : tool === null && store.cursor === c.id) ? " is-on" : ""}`} onClick={() => { if (c.id === "eraser") pick("eraser"); else { store.setCursor(c.id); pick(null); } }}>
              <span className="tvd-mico"><DrawIcon name={c.icon} /></span><span className="tvd-ml">{c.label}</span>
            </button>
          ))}
          {DRAW_GROUPS.map((g) => <GroupFlyout key={g.id} g={g} tool={tool} favs={props.favs} onFav={props.onFav} onPick={(t) => pick(t)} />)}
          <div className="tvd-mh">MEASURE</div>
          <ToolRow e={MEASURE_ENTRY} active={tool === "measure"} fav={!!props.favs?.includes("measure")} onPick={() => pick("measure")} onFav={props.onFav ? () => props.onFav!("measure") : undefined} />
        </div>
      </div>
    </>,
    host ?? document.body,
  );
  return (
    <>
      <button type="button" className={`tvd-ib tvd-compact-btn${tool ? " is-active" : ""}`} aria-haspopup="dialog" aria-expanded={open} aria-label="Drawing tools" title="Drawing tools" onClick={() => setOpen((o) => !o)}>
        <DrawIcon name={cur ? cur.icon : "trend"} size={26} />
      </button>
      {sheet}
    </>
  );
}

/** icon + label of a tool (floating favorites bar, settings dialog title) */
export function drawToolMeta(tool: DrawingTool): { label: string; icon: React.ReactNode } | null {
  const e = entryOf(tool);
  return e ? { label: e.label, icon: <DrawIcon name={e.icon} /> } : null;
}
