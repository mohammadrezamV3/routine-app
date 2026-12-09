"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignJustify, ArrowUpRight, Star, Brush, Circle, Crosshair, Eye, EyeOff, GitFork, ListOrdered, Magnet, Minus, MoveUpRight, Pencil, Pin,
  Redo2, Ruler, SeparatorVertical, Square, StickyNote, Tag, Trash2, TrendingDown, TrendingUp, Triangle, Type, Undo2, ArrowRight, Columns2,
} from "lucide-react";
import type { DrawingTool } from "@/lib/marketData/types";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import { tr } from "@/lib/i18n";
import type { MagnetMode } from "@/lib/proChart/chartSettings";

type ToolDef = { tool: DrawingTool; label: () => string; icon: React.ReactNode };
type Group = { id: string; label: () => string; tools: ToolDef[] };
const I = 17;

export const DRAW_GROUPS: Group[] = [
  {
    id: "lines", label: () => tr("خط‌ها", "Lines"), tools: [
      { tool: "trend", label: () => tr("خط روند", "Trend line"), icon: <TrendingUp size={I} /> },
      { tool: "ray", label: () => tr("نیم‌خط", "Ray"), icon: <MoveUpRight size={I} /> },
      { tool: "extended", label: () => tr("خط امتدادی", "Extended line"), icon: <Minus size={I} /> },
      { tool: "hline", label: () => tr("خط افقی", "Horizontal line"), icon: <Minus size={I} /> },
      { tool: "hray", label: () => tr("نیم‌خط افقی", "Horizontal ray"), icon: <ArrowRight size={I} /> },
      { tool: "vline", label: () => tr("خط عمودی", "Vertical line"), icon: <SeparatorVertical size={I} /> },
      { tool: "channel", label: () => tr("کانال موازی", "Parallel channel"), icon: <Columns2 size={I} /> },
      { tool: "pitchfork", label: () => tr("چنگال اندروز", "Pitchfork"), icon: <GitFork size={I} /> },
    ],
  },
  {
    id: "fib", label: () => tr("فیبوناچی", "Fibonacci"), tools: [
      { tool: "fib", label: () => tr("بازگشت فیبوناچی", "Fib retracement"), icon: <ListOrdered size={I} /> },
      { tool: "fibExt", label: () => tr("امتداد فیبوناچی", "Fib extension"), icon: <AlignJustify size={I} /> },
    ],
  },
  {
    id: "shapes", label: () => tr("شکل‌ها", "Shapes"), tools: [
      { tool: "brush", label: () => tr("قلم آزاد", "Brush"), icon: <Brush size={I} /> },
      { tool: "rect", label: () => tr("مستطیل", "Rectangle"), icon: <Square size={I} /> },
      { tool: "ellipse", label: () => tr("بیضی", "Ellipse"), icon: <Circle size={I} /> },
      { tool: "triangle", label: () => tr("مثلث", "Triangle"), icon: <Triangle size={I} /> },
      { tool: "arrow", label: () => tr("فلش", "Arrow"), icon: <ArrowUpRight size={I} /> },
    ],
  },
  {
    id: "pos", label: () => tr("پوزیشن و اندازه‌گیری", "Positions and measure"), tools: [
      { tool: "long", label: () => tr("پوزیشن خرید", "Long position"), icon: <TrendingUp size={I} /> },
      { tool: "short", label: () => tr("پوزیشن فروش", "Short position"), icon: <TrendingDown size={I} /> },
      { tool: "measure", label: () => tr("اندازه‌گیری", "Measure"), icon: <Ruler size={I} /> },
    ],
  },
  {
    id: "notes", label: () => tr("یادداشت", "Annotations"), tools: [
      { tool: "text", label: () => tr("متن", "Text"), icon: <Type size={I} /> },
      { tool: "pricenote", label: () => tr("یادداشت قیمت", "Price note"), icon: <StickyNote size={I} /> },
    ],
  },
];

function useGroupMemory(): [Record<string, DrawingTool>, (g: string, t: DrawingTool) => void] {
  const [m, setM] = useState<Record<string, DrawingTool>>({});
  return [m, (g, t) => setM((p) => ({ ...p, [g]: t }))];
}

function Pop({ anchor, host, onClose, side, children }: { anchor: HTMLElement | null; host: HTMLElement | null; onClose: () => void; side: "end" | "below"; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const hr = host && host !== document.body ? host.getBoundingClientRect() : { top: 0, left: 0 };
    const top = side === "end" ? r.top : r.bottom + 6;
    const left = side === "end" ? r.right + 6 : Math.max(8, Math.min(window.innerWidth - 268, r.left));
    setPos({ top: Math.max(8, Math.min(window.innerHeight - 330, top)) - hr.top, left: left - hr.left });
  }, [anchor, host, side]);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (ref.current?.contains(e.target as Node) || anchor?.contains(e.target as Node)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [anchor, onClose]);
  return createPortal(
    <div ref={ref} className="pc-pop pd-pop" role="menu" style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden" }}>{children}</div>,
    host ?? document.body,
  );
}

type Common = {
  store: DrawingStore;
  version: number;
  tool: DrawingTool | null;
  onTool: (t: DrawingTool | null) => void;
  keep: boolean;
  onKeep: () => void;
  magnet: MagnetMode;
  onMagnet: () => void;
  /** ابزارهای محبوب (نوار شناور) */
  favs?: DrawingTool[];
  onFav?: (t: DrawingTool) => void;
  /** نمایش/پنهان‌کردن نوار شناور محبوب‌ها */
  favShow?: boolean;
  onFavShow?: () => void;
  host: HTMLElement | null;
};

function ToolItems({ g, tool, onPick, favs, onFav }: { g: Group; tool: DrawingTool | null; onPick: (t: DrawingTool) => void; favs?: DrawingTool[]; onFav?: (t: DrawingTool) => void }) {
  return (
    <>
      {g.tools.map((t) => (
        <div key={t.tool} className="pd-item-row">
          <button type="button" role="menuitem" className={`pc-pop-item${tool === t.tool ? " is-on" : ""}`} aria-label={t.label()} title={t.label()} onClick={() => onPick(t.tool)}>
            {t.icon}<span>{t.label()}</span>
          </button>
          {onFav && (
            <button type="button" className={`pd-star${favs?.includes(t.tool) ? " is-on" : ""}`} aria-pressed={!!favs?.includes(t.tool)} aria-label={tr("افزودن به ابزارهای محبوب", "Add to favorites")} title={tr("ابزار محبوب", "Favorite")} onClick={() => onFav(t.tool)}>
              <Star size={13} />
            </button>
          )}
        </div>
      ))}
    </>
  );
}

const magnetLabel = (m: MagnetMode) => (m === "off" ? tr("خاموش", "Off") : m === "weak" ? tr("ضعیف", "Weak") : tr("قوی", "Strong"));

function Actions({ store, keep, onKeep, magnet, onMagnet, version, favShow, onFavShow, favs }: Pick<Common, "store" | "keep" | "onKeep" | "magnet" | "onMagnet" | "version" | "favShow" | "onFavShow" | "favs">) {
  void version;
  return (
    <>
      <button type="button" className={`btn btn-icon btn-bare btn-sm pd-magnet ${magnet !== "off" ? "btn-tonal" : ""}`} data-mode={magnet} aria-pressed={magnet !== "off"} aria-label={tr("مغناطیس به قیمت کندل", "Magnet to candle prices") + ": " + magnetLabel(magnet)} title={`${tr("مغناطیس", "Magnet")}: ${magnetLabel(magnet)}`} onClick={onMagnet}><Magnet size={16} />{magnet === "strong" && <i className="pd-magnet-dot" aria-hidden />}</button>
      <button type="button" className={`btn btn-icon btn-bare btn-sm ${keep ? "btn-tonal" : ""}`} aria-pressed={keep} aria-label={tr("ادامه‌ی ترسیم با همان ابزار", "Keep drawing")} title={tr("ادامه‌ی ترسیم", "Keep drawing")} onClick={onKeep}><Pin size={16} /></button>
      <button type="button" className={`btn btn-icon btn-bare btn-sm ${store.hideAll ? "btn-tonal" : ""}`} aria-pressed={store.hideAll} aria-label={tr("پنهان‌کردن همه‌ی ترسیم‌ها", "Hide all drawings")} title={tr("پنهان‌کردن همه", "Hide all")} onClick={() => store.setHideAll(!store.hideAll)}>{store.hideAll ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      <button type="button" className="btn btn-icon btn-bare btn-sm" disabled={!store.canUndo} aria-label={tr("برگشت", "Undo")} title="Ctrl+Z" onClick={() => store.undo()}><Undo2 size={16} /></button>
      <button type="button" className="btn btn-icon btn-bare btn-sm" disabled={!store.canRedo} aria-label={tr("تکرار", "Redo")} title="Ctrl+Y" onClick={() => store.redo()}><Redo2 size={16} /></button>
      <button type="button" className="btn btn-icon btn-bare btn-sm" disabled={store.items.length === 0} aria-label={tr("حذف همه‌ی ترسیم‌ها", "Remove all drawings")} title={tr("حذف همه", "Remove all")} onClick={() => store.clear()}><Trash2 size={16} /></button>
      {onFavShow && (
        <button type="button" className={`btn btn-icon btn-bare btn-sm ${favShow && favs?.length ? "btn-tonal" : ""}`} aria-pressed={!!favShow} aria-label={tr("نوار ابزارهای محبوب", "Favorites toolbar")} title={tr("نوار ابزارهای محبوب", "Favorites toolbar") + ": " + (favShow ? tr("روشن", "On") : tr("خاموش", "Off"))} onClick={onFavShow}><Star size={16} /></button>
      )}
    </>
  );
}

/** ستون ابزار ترسیم (دسکتاپ، سمت چپ چارت) */
export function ProDrawToolbar(props: Common) {
  const { tool, onTool, host } = props;
  const [mem, setMem] = useGroupMemory();
  const [open, setOpen] = useState<string | null>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  return (
    <>
      <button type="button" className={`btn btn-icon btn-bare btn-sm ${tool === null ? "btn-tonal" : ""}`} aria-pressed={tool === null} aria-label={tr("نشانگر و انتخاب", "Cursor and select")} title={tr("نشانگر", "Cursor")} onClick={() => { onTool(null); setOpen(null); }}><Crosshair size={16} /></button>
      <span className="pc-left-sep" aria-hidden />
      {DRAW_GROUPS.map((g) => {
        const cur = g.tools.find((t) => t.tool === mem[g.id]) ?? g.tools[0];
        const active = g.tools.some((t) => t.tool === tool);
        const shown = active ? g.tools.find((t) => t.tool === tool)! : cur;
        return (
          <div key={g.id} className="pd-grp">
            <button
              ref={(el) => { refs.current[g.id] = el; }}
              type="button"
              className={`btn btn-icon btn-bare btn-sm ${active ? "btn-tonal" : ""}`}
              aria-pressed={active}
              aria-haspopup="menu"
              aria-label={shown.label()}
              title={`${g.label()}: ${shown.label()}`}
              onClick={() => { onTool(shown.tool); setMem(g.id, shown.tool); }}
            >{shown.icon}</button>
            <button type="button" className="pd-more" aria-label={g.label()} title={g.label()} onClick={() => setOpen(open === g.id ? null : g.id)}><span aria-hidden>›</span></button>
            {open === g.id && (
              <Pop anchor={refs.current[g.id]} host={host} side="end" onClose={() => setOpen(null)}>
                <ToolItems g={g} tool={tool} favs={props.favs} onFav={props.onFav} onPick={(t) => { onTool(t); setMem(g.id, t); setOpen(null); }} />
              </Pop>
            )}
          </div>
        );
      })}
      <span className="pc-left-sep" aria-hidden />
      <Actions {...props} />
    </>
  );
}

/** نسخه‌ی جمع‌وجور موبایل: یک دکمه که پنجره‌ی کشویی ابزارها رو باز می‌کنه */
export function ProDrawCompact(props: Common) {
  const { tool, onTool, host } = props;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const cur = DRAW_GROUPS.flatMap((g) => g.tools).find((t) => t.tool === tool);
  return (
    <>
      <button ref={ref} type="button" className={`btn btn-sm ${tool ? "btn-tonal" : "btn-ghost"}`} aria-haspopup="menu" aria-expanded={open} aria-label={tr("ابزار ترسیم", "Drawing tools")} onClick={() => setOpen((o) => !o)}>
        {cur ? cur.icon : <Pencil size={16} />}
      </button>
      {open && (
        <Pop anchor={ref.current} host={host} side="below" onClose={() => setOpen(false)}>
          <div className="pd-compact">
            <button type="button" className={`pc-pop-item${tool === null ? " is-on" : ""}`} onClick={() => { onTool(null); setOpen(false); }}><Crosshair size={I} /><span>{tr("نشانگر", "Cursor")}</span></button>
            {DRAW_GROUPS.map((g) => (
              <div key={g.id}>
                <div className="pd-compact-h">{g.label()}</div>
                <ToolItems g={g} tool={tool} favs={props.favs} onFav={props.onFav} onPick={(t) => { onTool(t); setOpen(false); }} />
              </div>
            ))}
            <div className="pd-compact-acts"><Actions {...props} /></div>
          </div>
        </Pop>
      )}
    </>
  );
}

/** آیکون و برچسب یک ابزار (برای نوار محبوب‌ها) */
export function drawToolMeta(tool: DrawingTool): { label: string; icon: React.ReactNode } | null {
  const t = DRAW_GROUPS.flatMap((g) => g.tools).find((x) => x.tool === tool);
  return t ? { label: t.label(), icon: t.icon } : null;
}
