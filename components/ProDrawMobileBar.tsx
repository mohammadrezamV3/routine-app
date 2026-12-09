"use client";

// Phone-only slim dark bar docked at the bottom of the chart pane while a drawing tool is armed or a drawing is selected:
// current tool (opens the drawing tools sheet), magnet, stay in drawing mode, lock all, hide all | object tree, remove drawings.
// Every action uses the same store / chart calls as the drawing tools sheet. Sits above the time axis (never covers it).
import { Eye, EyeOff, ListTree, Lock, LockOpen, Magnet, PenLine, Trash2 } from "lucide-react";
import type { DrawingTool } from "@/lib/marketData/types";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import type { MagnetMode } from "@/lib/proChart/chartSettings";
import { entryOf } from "@/lib/proChart/drawCatalog";
import { DrawIcon } from "./ProDrawIcons";
import { useNarrow } from "./ProDrawSheet";
import "./pro-draw.css";

export function ProDrawMobileBar({ store, tool, keep, onKeep, magnet, onMagnet }: {
  store: DrawingStore; tool: DrawingTool | null; keep: boolean; onKeep: () => void; magnet: MagnetMode; onMagnet: () => void;
}) {
  const narrow = useNarrow();
  const selTool = store.get(store.selectedId)?.tool ?? null;
  const cur = tool && tool !== "eraser" ? tool : selTool;
  if (!narrow || !(tool || store.selectedId)) return null;
  const e = cur ? entryOf(cur) : undefined;
  const hid = store.hideAll;
  return (
    <div className="tvd pd-ui pd-mbar" dir="ltr" role="toolbar" aria-label="Drawing actions">
      <button type="button" className="pd-mbar-tool" aria-haspopup="dialog" aria-label="Drawing tools" title="Drawing tools" onClick={() => store.setToolsSheet(true)}>
        <DrawIcon name={e ? e.icon : "trend"} size={26} />
      </button>
      <span className="pd-mbar-fill" />
      <button type="button" className={`pd-mbar-btn${magnet !== "off" ? " is-on" : ""}`} aria-pressed={magnet !== "off"} aria-label="Magnet" title="Magnet" onClick={onMagnet}><Magnet size={24} strokeWidth={1.5} /></button>
      <button type="button" className={`pd-mbar-btn${keep ? " is-on" : ""}`} aria-pressed={keep} aria-label="Stay in drawing mode" title="Stay in drawing mode" onClick={onKeep}><PenLine size={24} strokeWidth={1.5} /></button>
      <button type="button" className={`pd-mbar-btn${store.lockAll ? " is-on" : ""}`} aria-pressed={store.lockAll} aria-label="Lock all drawings" title="Lock all drawings" onClick={() => store.setLockAll(!store.lockAll)}>
        {store.lockAll ? <Lock size={24} strokeWidth={1.5} /> : <LockOpen size={24} strokeWidth={1.5} />}
      </button>
      <button type="button" className={`pd-mbar-btn${hid ? " is-on" : ""}`} aria-pressed={hid} aria-label={hid ? "Show all drawings" : "Hide all drawings"} title={hid ? "Show all drawings" : "Hide all drawings"} onClick={() => store.setHideAll(!hid)}>
        {hid ? <EyeOff size={24} strokeWidth={1.5} /> : <Eye size={24} strokeWidth={1.5} />}
      </button>
      <span className="pd-mbar-sep" aria-hidden />
      <button type="button" className="pd-mbar-btn" aria-label="Object tree" title="Object tree" onClick={() => store.setObjectTree(true)}><ListTree size={24} strokeWidth={1.5} /></button>
      <button type="button" className="pd-mbar-btn" aria-label="Remove drawings" title="Remove drawings" disabled={store.items.length === 0} onClick={() => store.clear()}><Trash2 size={24} strokeWidth={1.5} /></button>
    </div>
  );
}
