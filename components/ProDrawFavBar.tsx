"use client";

// نوار شناور ابزارهای محبوب روی چارت (مثل تریدینگ‌ویو): دستگیره‌ی کشیدن + دکمه‌ی هر ابزار؛ جاش با نسبت ذخیره می‌شه
// و همیشه داخل چارت می‌مونه. بدون محبوب یا خاموش‌شده نمایش داده نمی‌شه.
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { GripVertical } from "lucide-react";
import type { DrawingTool } from "@/lib/marketData/types";
import { floatToPx, pxToFloat, type FloatPos } from "@/lib/proChart/drawStyle";
import { drawToolMeta } from "./ProDrawToolbar";
import { tr } from "@/lib/i18n";

const DEFAULT_POS: FloatPos = { x: 0.5, y: 0.1 };

export function ProDrawFavBar({
  favs, tool, onTool, pos, onPos,
}: {
  favs: DrawingTool[];
  tool: DrawingTool | null;
  onTool: (t: DrawingTool | null) => void;
  pos: FloatPos | null;
  onPos: (p: FloatPos) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const live = useRef<FloatPos>(pos ?? DEFAULT_POS);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const place = useCallback(() => {
    const bar = el.current, parent = bar?.parentElement;
    if (!bar || !parent) return;
    const px = floatToPx(live.current, { w: parent.clientWidth, h: parent.clientHeight }, { w: bar.offsetWidth, h: bar.offsetHeight });
    bar.style.left = `${Math.round(px.left)}px`;
    bar.style.top = `${Math.round(px.top)}px`;
    bar.style.visibility = "visible";
  }, []);
  // جای ذخیره‌شده (از تنظیمات کاربر) وقتی عوض شد یا ابزارها کم/زیاد شدن
  useLayoutEffect(() => { if (!drag.current) live.current = pos ?? DEFAULT_POS; place(); }, [pos, favs.length, place]);
  useEffect(() => {
    const parent = el.current?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place());
    ro.observe(parent);
    if (el.current) ro.observe(el.current);
    return () => ro.disconnect();
  }, [place]);

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    const bar = el.current;
    if (!bar) return;
    e.preventDefault();
    e.stopPropagation();
    const r = bar.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current, bar = el.current, parent = bar?.parentElement;
    if (!d || !bar || !parent) return;
    const pr = parent.getBoundingClientRect();
    live.current = pxToFloat({ left: e.clientX - pr.left - d.dx, top: e.clientY - pr.top - d.dy }, { w: parent.clientWidth, h: parent.clientHeight }, { w: bar.offsetWidth, h: bar.offsetHeight });
    place();
  };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    onPos(live.current);
  };

  const items = favs.map((t) => ({ t, m: drawToolMeta(t) })).filter((x) => x.m);
  if (!items.length) return null;
  return (
    <div ref={el} className="pd-ui pd-fav" dir="ltr" role="toolbar" aria-label={tr("ابزارهای محبوب", "Favorite tools")}>
      <button type="button" className="pd-grip" aria-label={tr("جابه‌جایی نوار", "Move toolbar")} title={tr("جابه‌جایی", "Drag to move")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <GripVertical size={16} />
      </button>
      <div className="pd-fav-tools">
        {items.map(({ t, m }) => (
          <button key={t} type="button" className={`btn btn-icon btn-bare btn-sm${tool === t ? " btn-tonal" : ""}`} aria-pressed={tool === t} aria-label={m!.label} title={m!.label} onClick={() => onTool(tool === t ? null : t)}>{m!.icon}</button>
        ))}
      </div>
    </div>
  );
}
