"use client";

// Left drawing toolbar of the chart terminal (English-only, LTR; layout, groups and behaviour follow the reference terminal):
// a 52px column of 32px buttons; every group button shows the last used tool of the group and has a corner arrow that opens
// a flyout with grey section headers, shortcut hints and a favorite star. Bottom actions: magnet, stay in drawing mode,
// lock all, hide all (submenu), remove objects (submenu), favorites toolbar toggle.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Eye, EyeOff, ListTree, Lock, LockOpen, Magnet, PenLine, Search, Star, Trash2, X, Pencil } from "lucide-react";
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
function GroupBtn({ icon, label, hotkey, active, open, onMain, onArrow, arrowRef, mainRef }: {
  icon: React.ReactNode; label: string; hotkey?: string; active: boolean; open: boolean; onMain: () => void; onArrow?: () => void;
  arrowRef?: (el: HTMLButtonElement | null) => void; mainRef?: (el: HTMLButtonElement | null) => void;
}) {
  return (
    <div className={`tvd-cell-grp${open ? " is-open" : ""}`}>
      <button ref={mainRef} type="button" className={`tvd-tb-btn${active ? " is-active" : ""}`} aria-pressed={active} aria-label={label} title={hotkey ? `${label}  ${hotkey}` : label} data-tip={label} onClick={onMain}>
        {icon}
      </button>
      {onArrow && (
        <button ref={arrowRef} type="button" className="tvd-tb-arrow" aria-haspopup="menu" aria-expanded={open} aria-label={`${label} - more tools`} title={`${label}: more tools`} onClick={onArrow}>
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
      if (document.querySelector(".tvd-dlg")) return; // drawing settings dialog open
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
  useHotkeys(props, rootRef);
  const closeMenu = useCallback(() => setMenu(null), []);
  const lastMagnet = useRef<MagnetMode>("weak");
  useEffect(() => { try { const v = localStorage.getItem(MAGNET_KEY); if (v === "weak" || v === "strong") lastMagnet.current = v; } catch { /* optional */ } }, []);
  useEffect(() => { if (magnet !== "off") { lastMagnet.current = magnet; try { localStorage.setItem(MAGNET_KEY, magnet); } catch { /* optional */ } } }, [magnet]);
  const setMagnet = (m: MagnetMode) => {
    if (props.onMagnetSet) props.onMagnetSet(m);
    else { let n = 0; let cur = magnet; while (cur !== m && n++ < 3) { props.onMagnet(); cur = cur === "off" ? "weak" : cur === "weak" ? "strong" : "off"; } }
  };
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
        onMain={() => { onTool(null); setMenu(null); }} onArrow={() => setMenu(menu === "cursor" ? null : "cursor")}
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
              onArrow={() => setMenu(menu === g.id ? null : g.id)}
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
        onMain={() => setMagnet(magnet === "off" ? lastMagnet.current : "off")} onArrow={() => setMenu(menu === "magnet" ? null : "magnet")}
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
        onMain={toggleHide} onArrow={() => setMenu(menu === "hide" ? null : "hide")}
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
        onMain={() => store.clear()} onArrow={() => setMenu(menu === "remove" ? null : "remove")}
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

/* ── phone "Drawings" sheet (iOS terminal look): grabber, big title, search, category pills, 3-column tile grid ───────── */
type SheetItem = { key: string; label: string; icon: React.ReactNode; on?: boolean; disabled?: boolean; fav?: DrawingTool; pick: () => void; keepOpen?: boolean };
type SheetTab = { id: string; title: string; items: SheetItem[] };

const SNAP_MID = 0.6;   // initial share of the viewport height
const SNAP_FULL = 0.94; // dragged-up share
const LONG_MS = 450;

function DrawTile({ it, isFav, pop, onFavToggle, onDone }: { it: SheetItem; isFav: boolean; pop: boolean; onFavToggle?: (t: DrawingTool) => void; onDone: () => void }) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const long = useRef(false);
  const clear = () => { if (timer.current != null) { window.clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => clear, []);
  return (
    <button
      type="button" className={`ds-tile${it.on ? " is-on" : ""}`} aria-label={it.label} aria-pressed={it.on ? true : undefined} disabled={it.disabled}
      onPointerDown={(e) => {
        long.current = false; start.current = { x: e.clientX, y: e.clientY };
        if (it.fav && onFavToggle) timer.current = window.setTimeout(() => { long.current = true; timer.current = null; onFavToggle(it.fav!); try { navigator.vibrate?.(8); } catch { /* optional */ } }, LONG_MS);
      }}
      onPointerMove={(e) => { const s = start.current; if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) clear(); }}
      onPointerUp={clear} onPointerCancel={clear} onPointerLeave={clear}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (long.current) { long.current = false; return; } it.pick(); if (!it.keepOpen) onDone(); }}
    >
      <span className="ds-ico">{it.icon}</span>
      <span className="ds-lbl">{it.label}</span>
      {isFav && <Star className={`ds-star${pop ? " is-pop" : ""}`} size={14} strokeWidth={1.5} fill="currentColor" aria-hidden />}
    </button>
  );
}

function DrawSheet(props: DrawToolbarProps & { onClose: () => void }) {
  const { tool, onTool, store, magnet, onClose, favs, onFav } = props;
  const sheet = useRef<HTMLDivElement>(null);
  const ov = useRef<HTMLDivElement>(null);
  const tabsEl = useRef<HTMLDivElement>(null);
  const snap = useRef<"mid" | "full">("mid");
  const [full, setFull] = useState(false);
  const closing = useRef(false);
  const [q, setQ] = useState("");
  const [pop, setPop] = useState<string | null>(null);

  const favSet = favs ?? [];
  const pickTool = (t: DrawingTool): SheetItem["pick"] => () => onTool(t);
  const toolItem = (e: ToolEntry): SheetItem => ({ key: e.tool, label: e.label, icon: <DrawIcon name={e.icon} size={28} />, on: tool === e.tool, fav: e.tool, pick: pickTool(e.tool) });

  const tabs = useMemo<SheetTab[]>(() => {
    const out: SheetTab[] = [];
    const fav = favSet.map((t) => entryOf(t)).filter((e): e is ToolEntry => !!e).map(toolItem);
    if (fav.length) out.push({ id: "favs", title: "Favorites", items: fav });
    for (const g of DRAW_GROUPS) out.push({ id: g.id, title: g.title, items: groupItems(g).map(toolItem) });
    const misc: SheetItem[] = [
      ...CURSORS.map((c): SheetItem => ({
        key: `cur-${c.id}`, label: c.label, icon: <DrawIcon name={c.icon} size={28} />,
        on: c.id === "eraser" ? tool === "eraser" : tool === null && store.cursor === c.id,
        pick: () => { if (c.id === "eraser") onTool("eraser"); else { store.setCursor(c.id); onTool(null); } },
      })),
      toolItem(MEASURE_ENTRY),
      { key: "act-magnet", label: magnet === "strong" ? "Magnet (strong)" : "Magnet", icon: <Magnet size={26} strokeWidth={1.5} />, on: magnet !== "off", pick: () => props.onMagnet(), keepOpen: true },
      { key: "act-keep", label: "Stay in drawing mode", icon: <Pencil size={26} strokeWidth={1.5} />, on: props.keep, pick: () => props.onKeep(), keepOpen: true },
      { key: "act-lock", label: "Lock all", icon: store.lockAll ? <Lock size={26} strokeWidth={1.5} /> : <LockOpen size={26} strokeWidth={1.5} />, on: store.lockAll, pick: () => store.setLockAll(!store.lockAll), keepOpen: true },
      { key: "act-hide", label: "Hide all", icon: store.hideAll ? <EyeOff size={26} strokeWidth={1.5} /> : <Eye size={26} strokeWidth={1.5} />, on: store.hideAll, pick: () => store.setHideAll(!store.hideAll), keepOpen: true },
      { key: "act-clear", label: "Remove drawings", icon: <Trash2 size={26} strokeWidth={1.5} />, disabled: store.items.length === 0, pick: () => store.clear(), keepOpen: true },
    ];
    out.push({ id: "misc", title: "Cursors and tools", items: misc });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favSet.join(","), tool, store.cursor, magnet, props.keep, store.lockAll, store.hideAll, store.items.length, store.items, store]);

  const [tabId, setTabId] = useState<string>(() => (favSet.length ? "favs" : DRAW_GROUPS[0].id));
  const [dir, setDir] = useState<0 | 1 | -1>(0);
  const idx = Math.max(0, tabs.findIndex((t) => t.id === tabId));
  const active = tabs[idx];
  const go = (i: number) => {
    const n = tabs[i]; if (!n || n.id === active.id) return;
    setDir(i > idx ? 1 : -1); setTabId(n.id);
  };
  const query = q.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!query) return active.items;
    const seen = new Set<string>(); const res: SheetItem[] = [];
    for (const t of tabs) { if (t.id === "favs") continue; for (const it of t.items) if (!seen.has(it.key) && it.label.toLowerCase().includes(query)) { seen.add(it.key); res.push(it); } }
    return res;
  }, [query, active, tabs]);

  // the active pill scrolls into the middle of the strip
  useEffect(() => {
    const row = tabsEl.current; const el = row?.querySelector<HTMLElement>(".ds-pill.is-on");
    if (!row || !el) return;
    row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [tabId, query]);

  // sheet position: translateY in px (mid 60% / full 94% of the viewport); the sheet is always 94dvh tall
  const offsetFor = (s: "mid" | "full") => { const h = window.innerHeight * SNAP_FULL; return Math.max(0, h - window.innerHeight * (s === "mid" ? SNAP_MID : SNAP_FULL)); };
  useLayoutEffect(() => { if (sheet.current) sheet.current.style.transform = `translateY(${offsetFor("mid")}px)`; }, []);

  const close = useCallback(() => {
    if (closing.current) return; closing.current = true;
    const el = sheet.current;
    if (el) { el.style.transition = "transform .22s cubic-bezier(.3,.6,.5,1)"; el.style.transform = "translateY(100%)"; }
    if (ov.current) { ov.current.style.transition = "opacity .22s ease-out"; ov.current.style.opacity = "0"; }
    window.setTimeout(onClose, 200);
  }, [onClose]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [close]);

  // drag on grabber / header: velocity based snap (mid <-> full, down from mid closes)
  const drag = useRef<{ y: number; base: number; s: { t: number; y: number }[] } | null>(null);
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { y: e.clientY, base: offsetFor(snap.current), s: [{ t: performance.now(), y: e.clientY }] };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, el = sheet.current; if (!d || !el) return;
    const top = offsetFor("full");
    const y = Math.max(top - 12, d.base + e.clientY - d.y);
    d.s.push({ t: performance.now(), y: e.clientY }); if (d.s.length > 8) d.s.shift();
    el.style.transition = "none"; el.style.transform = `translateY(${y}px)`;
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current, el = sheet.current; drag.current = null; if (!d || !el) return;
    const last = d.s[d.s.length - 1]; const ref = d.s.find((p) => last.t - p.t <= 100) ?? d.s[0];
    const v = last.t > ref.t ? (last.y - ref.y) / (last.t - ref.t) : 0; // px/ms, positive = down
    const cur = d.base + e.clientY - d.y; const mid = offsetFor("mid"), top = offsetFor("full"), h = window.innerHeight * SNAP_FULL;
    let target: "mid" | "full" | "close";
    if (v > 0.6) target = snap.current === "full" && cur < mid * 0.9 ? "mid" : "close";
    else if (v < -0.6) target = "full";
    else if (cur > mid + (h - mid) * 0.35) target = "close";
    else target = cur < (top + mid) / 2 ? "full" : "mid";
    if (target === "close") { close(); return; }
    snap.current = target; setFull(target === "full");
    el.style.transition = "transform .32s cubic-bezier(.2,.9,.25,1)"; el.style.transform = `translateY(${offsetFor(target)}px)`;
  };

  // horizontal swipe on the grid changes the group
  const sw = useRef<{ x: number; y: number } | null>(null);
  const toggleFav = (t: DrawingTool) => { onFav?.(t); setPop(t); window.setTimeout(() => setPop(null), 360); };

  return (
    <>
      <div ref={ov} className="ds-ov" onPointerDown={close} />
      <div ref={sheet} className={`tvd ds-sheet pd-ui${full ? " is-full" : ""}`} role="dialog" aria-modal="true" aria-label="Drawings" dir="ltr">
        <div className="ds-top" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="ds-grab"><i /></div>
          <div className="ds-head">
            <b className="ds-title">Drawings</b>
            <button type="button" className="ds-close" aria-label="Close" onClick={close}><X size={20} strokeWidth={2} /></button>
          </div>
        </div>
        <label className="ds-search">
          <Search size={18} strokeWidth={1.75} aria-hidden />
          <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search drawing tools" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" />
        </label>
        {!query && (
          <div className="ds-tabs" ref={tabsEl} role="tablist">
            {tabs.map((t, i) => (
              <button key={t.id} type="button" role="tab" aria-selected={t.id === active.id} className={`ds-pill${t.id === active.id ? " is-on" : ""}`} onClick={() => go(i)}>{t.title}</button>
            ))}
          </div>
        )}
        <div className="ds-body" style={full ? undefined : { paddingBottom: `calc(${offsetFor("mid")}px + 16px)` }}>
          <div
            key={query ? "search" : active.id} className={`ds-grid${!query && dir ? (dir > 0 ? " is-in-next" : " is-in-prev") : ""}`}
            onTouchStart={(e) => { const t = e.touches[0]; sw.current = { x: t.clientX, y: t.clientY }; }}
            onTouchEnd={(e) => {
              const s = sw.current; sw.current = null; if (!s || query) return;
              const t = e.changedTouches[0]; const dx = t.clientX - s.x, dy = t.clientY - s.y;
              if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) go(idx + (dx < 0 ? 1 : -1));
            }}
          >
            {shown.map((it) => <DrawTile key={it.key} it={it} isFav={!!it.fav && favSet.includes(it.fav)} pop={pop === it.fav} onFavToggle={onFav ? toggleFav : undefined} onDone={close} />)}
            {shown.length === 0 && <div className="ds-empty">{query ? "No tools found" : "Long press a tool to add it to Favorites"}</div>}
          </div>
        </div>
      </div>
    </>
  );
}

/** mobile: one button in the top bar that opens the "Drawings" bottom sheet */
export function ProDrawCompact(props: DrawToolbarProps) {
  const { tool, host, store } = props;
  const open = store.toolsSheet;
  const setOpen = (v: boolean) => store.setToolsSheet(v);
  const cur = tool && tool !== "eraser" ? entryOf(tool) : undefined;
  const sheet = open && createPortal(<DrawSheet {...props} onClose={() => setOpen(false)} />, host ?? document.body);
  return (
    <>
      <button type="button" className={`tvd-ib tvd-compact-btn${tool ? " is-active" : ""}`} aria-haspopup="dialog" aria-expanded={open} aria-label="Drawing tools" title="Drawing tools" onClick={() => setOpen(!open)}>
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
