"use client";

// Right icon strip of the chart terminal (desktop). Buttons use `title` so the shared ProTip label shows (to the LEFT of the button, after ~500ms);
// `data-ptip-side="left"` tells ProTip where to put it. Nothing here changes size or position on hover (background / colour only).
import type React from "react";

export type RailStripTab = { id: string; label: string; icon: React.ReactNode; badge?: number };

export function ProRailStrip({ tabs, openId, onPick }: { tabs: RailStripTab[]; openId: string | null; onPick: (id: string) => void }) {
  return (
    <div className="pc-rail-strip" role="tablist" aria-orientation="vertical" aria-label="Side panels">
      {tabs.map((t) => {
        const on = openId === t.id;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} className={`pc-rail-btn${on ? " is-on" : ""}`} aria-label={t.label} title={t.label} data-ptip-side="left" onClick={() => onPick(t.id)}>
            {t.icon}{t.badge ? <i className="pc-count pc-rail-badge">{t.badge}</i> : null}
          </button>
        );
      })}
    </div>
  );
}
