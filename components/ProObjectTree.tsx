"use client";

// Object tree (English-only chart terminal): every drawing of the current symbol with its tool icon and name, an eye (hide / show),
// a lock and a delete button; tapping a row selects the drawing. Phones: dark bottom sheet (same shell as the "..." sheet).
// Desktop: a panel over the chart opened from the left toolbar or the "More" menu.
import { useSyncExternalStore } from "react";
import { Eye, EyeOff, Lock, LockOpen, Shapes, Trash2, X } from "lucide-react";
import type { Drawing, Timeframe } from "@/lib/marketData/types";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import { entryOf, toolLabel } from "@/lib/proChart/drawCatalog";
import { DrawIcon } from "./ProDrawIcons";
import { ProDrawSheet, useNarrow } from "./ProDrawSheet";
import "./pro-draw.css";

/** front-most drawing first (like a layer list) */
export function treeOrder(items: Drawing[]): Drawing[] { return items.slice().reverse(); }

const offOnTf = (d: Drawing, tf: Timeframe) => !!d.tfs && d.tfs.length > 0 && !d.tfs.includes(tf);

function TreeRows({ store, tf, onPick }: { store: DrawingStore; tf: Timeframe; onPick?: () => void }) {
  const rows = treeOrder(store.items);
  if (!rows.length) return <div className="otree-empty">No drawings on this symbol yet.</div>;
  return (
    <ul className="otree-list">
      {rows.map((d) => {
        const e = entryOf(d.tool);
        const sel = store.selectedId === d.id;
        const hid = !!d.hidden, off = offOnTf(d, tf);
        return (
          <li key={d.id} className={`otree-row${sel ? " is-sel" : ""}${hid || off ? " is-off" : ""}`}>
            <button type="button" className="otree-main" aria-pressed={sel} onClick={() => { store.select(d.id); onPick?.(); }}>
              <span className="otree-ico">{e ? <DrawIcon name={e.icon} size={22} /> : <Shapes size={20} strokeWidth={1.5} />}</span>
              <span className="otree-name">{toolLabel(d.tool)}{off && !hid ? <small>Hidden on this interval</small> : null}</span>
            </button>
            <button type="button" className="otree-act" aria-label={hid ? "Show" : "Hide"} title={hid ? "Show" : "Hide"} aria-pressed={hid} onClick={() => store.update(d.id, { hidden: !hid })}>
              {hid ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}
            </button>
            <button type="button" className={`otree-act${d.locked ? " is-on" : ""}`} aria-label={d.locked ? "Unlock" : "Lock"} title={d.locked ? "Unlock" : "Lock"} aria-pressed={!!d.locked} onClick={() => store.update(d.id, { locked: !d.locked })}>
              {d.locked ? <Lock size={18} strokeWidth={1.5} /> : <LockOpen size={18} strokeWidth={1.5} />}
            </button>
            <button type="button" className="otree-act" aria-label="Delete" title="Delete" onClick={() => store.remove(d.id)}>
              <Trash2 size={18} strokeWidth={1.5} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** desktop: the object tree as a tab of the right side panel (re-renders with the drawing store) */
export function ProObjectTreePane({ store, tf }: { store: DrawingStore; tf: Timeframe }) {
  useSyncExternalStore(store.subscribe, store.getVersion, () => 0);
  return (
    <div className="otree-pane">
      <div className="otree-head"><b>Drawings</b><span>{store.items.length}</span></div>
      <TreeRows store={store} tf={tf} />
    </div>
  );
}

/** rendered once by the drawing layer; opens from `store.objectTree` */
export function ProObjectTree({ store, tf, host }: { store: DrawingStore; tf: Timeframe; host: HTMLElement | null }) {
  const narrow = useNarrow();
  if (!store.objectTree) return null;
  const close = () => store.setObjectTree(false);
  if (narrow) {
    return (
      <ProDrawSheet host={host} onClose={close} title="Object tree">
        <div className="otree-sheet">
          <div className="otree-head"><b>Object tree</b><span>{store.items.length}</span></div>
          <TreeRows store={store} tf={tf} onPick={close} />
        </div>
      </ProDrawSheet>
    );
  }
  return (
    <div className="tvd pd-ui otree-panel" dir="ltr" role="dialog" aria-label="Object tree">
      <div className="otree-head">
        <b>Object tree</b><span>{store.items.length}</span>
        <button type="button" className="tvd-ib otree-close" aria-label="Close" title="Close" onClick={close}><X size={18} strokeWidth={1.5} /></button>
      </div>
      <TreeRows store={store} tf={tf} />
    </div>
  );
}
