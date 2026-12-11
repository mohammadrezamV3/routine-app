"use client";

// Chart right-click menu (English-only terminal, TradingView layout): Reset chart view, Copy price, Paste, Add alert, Lock vertical cursor line,
// Object tree, Chart template submenu, Remove drawings / indicators, Settings. Also owns Alt+A and the locked vertical line overlay.
// Phones: long press opens the same menu. Flat surface with a thin border (no shadow).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { AlarmClockPlus, Check, ChevronRight, History, RotateCcw, Settings, X } from "lucide-react";
import type { ProChartApi } from "./ProChart";
import { hasDrawingClip, pasteDrawingClipAt } from "./ProDrawingLayer";
import { fmtPriceTv } from "@/lib/proChart/tvFormat";
import { getSetting, setSetting } from "@/lib/storage";
import { useSubmenu } from "@/lib/proChart/useSubmenu";
import {
  applyTemplateSettings, CHART_TEMPLATES_KEY, cleanChartTemplateName, MAX_CHART_TEMPLATE_NAME, removeChartTemplate, sanitizeChartTemplates,
  templateIndicators, upsertChartTemplate, type ChartTemplate,
} from "@/lib/proChart/chartTemplates";

type Pos = { x: number; y: number; price: number; time: number | null };

type Props = {
  api: ProChartApi | null;
  onAlertAt: (price: number) => void;
  /** start the replay at a bar time (only when the host offers replay) */
  onReplayFrom?: (time: number) => void;
};

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
};

export function ProChartContextMenu({ api, onAlertAt, onReplayFrom }: Props) {
  const [menu, setMenu] = useState<Pos | null>(null);
  const sm = useSubmenu<"tpl">();
  const sub = sm.open === "tpl";
  const closeSub = sm.close;
  const [templates, setTemplates] = useState<ChartTemplate[]>([]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [lockTime, setLockTime] = useState<number | null>(null);
  const [, tick] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; flip: boolean } | null>(null);
  const hoverRef = useRef<{ in: boolean; price: number | null; time: number | null }>({ in: false, price: null, time: null });
  const apiRef = useRef(api); apiRef.current = api;
  const alertRef = useRef(onAlertAt); alertRef.current = onAlertAt;

  const store = api?.getDrawStore?.() ?? null;
  const emptySub = useCallback(() => () => {}, []);
  useSyncExternalStore(store ? store.subscribe : emptySub, store ? store.getVersion : () => 0, () => 0);

  // open on right click / long press; track the pointer for Alt+A
  useEffect(() => {
    if (!api) return;
    const el = api.container;
    const read = (clientX: number, clientY: number) => {
      const series = api.getMainSeries();
      if (!series) return null;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left, y = clientY - rect.top;
      const p = series.coordinateToPrice(y);
      if (p === null || !Number.isFinite(p)) return null;
      const t = api.chart.timeScale().coordinateToTime(x);
      return { x, y, price: p as number, time: typeof t === "number" ? t : null };
    };
    const open = (cx: number, cy: number) => {
      const r = read(cx, cy);
      if (!r) return;
      closeSub(); setNaming(false); setPos(null);
      setMenu(r);
    };
    const onCtx = (e: MouseEvent) => { e.preventDefault(); open(e.clientX, e.clientY); };
    let timer: ReturnType<typeof setTimeout> | null = null;
    let sx = 0, sy = 0;
    const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      sx = e.clientX; sy = e.clientY; clear();
      timer = setTimeout(() => open(sx, sy), 550);
    };
    const onMove = (e: PointerEvent) => {
      if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) clear();
      if (e.pointerType === "mouse") { const r = read(e.clientX, e.clientY); hoverRef.current.price = r?.price ?? null; hoverRef.current.time = r?.time ?? null; }
    };
    const enter = () => { hoverRef.current.in = true; };
    const leave = () => { hoverRef.current.in = false; };
    el.addEventListener("contextmenu", onCtx);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", clear);
    el.addEventListener("pointercancel", clear);
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    return () => {
      clear();
      el.removeEventListener("contextmenu", onCtx);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", clear);
      el.removeEventListener("pointercancel", clear);
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
    };
  }, [api]);

  // keyboard: Escape closes, Alt+A = add alert at the cursor price (Alt+R lives in the chart itself)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menu) { setMenu(null); return; }
      if (isTyping(e.target)) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === "KeyA")) {
        if (!hoverRef.current.in && !menu) return;
        if (document.querySelector(".pc-dialog, .tvd-dlg")) return;
        const p = menu ? menu.price : hoverRef.current.price;
        if (p == null) return;
        e.preventDefault();
        alertRef.current(p);
        setMenu(null);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [menu]);

  // a press anywhere outside the menu (toolbars, side panels too, not only the chart backdrop) closes everything
  useEffect(() => {
    if (!menu) return;
    const down = (e: PointerEvent) => { if (!(e.target as HTMLElement | null)?.closest?.(".pcm")) setMenu(null); };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [menu]);

  // load saved templates when the menu opens
  useEffect(() => {
    if (!menu) return;
    let live = true;
    void getSetting<unknown>(CHART_TEMPLATES_KEY, []).then((v) => { if (live) setTemplates(sanitizeChartTemplates(v)); });
    return () => { live = false; };
  }, [menu]);

  // keep the menu inside the chart (measured, so a taller menu flips up instead of being clipped)
  useLayoutEffect(() => {
    if (!menu || !boxRef.current || !api) return;
    const b = boxRef.current.getBoundingClientRect();
    const W = api.container.clientWidth, H = api.container.clientHeight;
    const left = Math.max(4, Math.min(menu.x, W - b.width - 4));
    const top = Math.max(4, Math.min(menu.y, H - b.height - 4));
    setPos({ left, top, flip: left + b.width + 250 > W });
  }, [menu, api, templates.length, naming]);

  // locked vertical line follows pan / zoom
  useEffect(() => {
    if (!api || lockTime === null) return;
    const ts = api.chart.timeScale();
    const f = () => tick((n) => n + 1);
    ts.subscribeVisibleLogicalRangeChange(f);
    window.addEventListener("resize", f);
    return () => { try { ts.unsubscribeVisibleLogicalRangeChange(f); } catch { /* chart gone */ } window.removeEventListener("resize", f); };
  }, [api, lockTime]);
  useEffect(() => { setLockTime(null); }, [api?.getSymbol()?.code, api?.getTimeframe()]);

  const close = () => setMenu(null);
  const run = (fn: () => void) => () => { fn(); close(); };
  const digits = api?.getSymbol()?.digits ?? 5;
  const code = api?.getSymbol()?.code ?? "";

  const saveTemplate = () => {
    const n = cleanChartTemplateName(name);
    if (!n || !api?.getSettings) return;
    const next = upsertChartTemplate(templates, { name: n, settings: api.getSettings(), indicators: api.getIndicators?.() ?? [] });
    setTemplates(next);
    void setSetting(CHART_TEMPLATES_KEY, next);
    setNaming(false); setName("");
  };
  const applyTemplate = (t: ChartTemplate) => {
    api?.updateSettings?.((cur) => applyTemplateSettings(cur, t));
    api?.setIndicators?.(templateIndicators(t));
    close();
  };
  const deleteTemplate = (n: string) => {
    const next = removeChartTemplate(templates, n);
    setTemplates(next);
    void setSetting(CHART_TEMPLATES_KEY, next);
  };
  const copyPrice = (p: number) => {
    const txt = p.toFixed(digits);
    try { void navigator.clipboard?.writeText(txt); } catch { /* clipboard blocked */ }
  };

  const nDraw = store?.items.length ?? 0;
  const nInd = api?.getIndicators?.().length ?? 0;
  const canPaste = !!store && hasDrawingClip() && menu?.time != null;
  const lineX = lockTime !== null && api ? api.chart.timeScale().timeToCoordinate(lockTime as never) : null;
  const axisH = api ? api.chart.timeScale().height() : 0;

  return (
    <>
      {lockTime !== null && lineX !== null && api && (
        <div className="pcm-lock" style={{ left: lineX, height: Math.max(0, api.container.clientHeight - axisH) }} aria-hidden />
      )}
      {menu && (
        <>
          <div className="pp-menu-backdrop" onPointerDown={close} onContextMenu={(e) => { e.preventDefault(); close(); }} />
          <div ref={boxRef} className="pcm" style={{ left: pos?.left ?? menu.x, top: pos?.top ?? menu.y, visibility: pos ? "visible" : "hidden" }} role="menu" dir="ltr" onContextMenu={(e) => e.preventDefault()} {...sm.root}>
            <button type="button" role="menuitem" className="pcm-item" onClick={run(() => api?.resetView?.())}>
              <span className="pcm-ico"><RotateCcw size={18} strokeWidth={1.2} /></span><span className="pcm-lbl">Reset chart view</span><span className="pcm-key">Alt + R</span>
            </button>
            <div className="pcm-sep" role="separator" />
            <button type="button" role="menuitem" className="pcm-item" onClick={run(() => copyPrice(menu.price))}>
              <span className="pcm-ico" /><span className="pcm-lbl">Copy price {fmtPriceTv(menu.price, digits)}</span>
            </button>
            <button type="button" role="menuitem" className="pcm-item" disabled={!canPaste} onClick={run(() => { if (store && menu.time != null) pasteDrawingClipAt(store, menu.time, menu.price); })}>
              <span className="pcm-ico" /><span className="pcm-lbl">Paste</span><span className="pcm-key">Ctrl + V</span>
            </button>
            <div className="pcm-sep" role="separator" />
            <button type="button" role="menuitem" className="pcm-item" onClick={run(() => onAlertAt(menu.price))}>
              <span className="pcm-ico"><AlarmClockPlus size={18} strokeWidth={1.2} /></span><span className="pcm-lbl">Add alert on {code} at {fmtPriceTv(menu.price, digits)}...</span><span className="pcm-key">Alt + A</span>
            </button>
            {onReplayFrom && (
              <button type="button" role="menuitem" className="pcm-item" disabled={menu.time === null} onClick={run(() => { if (menu.time !== null) onReplayFrom(menu.time); })}>
                <span className="pcm-ico"><History size={18} strokeWidth={1.2} /></span><span className="pcm-lbl">Replay from here</span>
              </button>
            )}
            <div className="pcm-sep" role="separator" />
            <button type="button" role="menuitemcheckbox" aria-checked={lockTime !== null} className="pcm-item" disabled={menu.time === null && lockTime === null} onClick={run(() => setLockTime(lockTime !== null ? null : menu.time))}>
              <span className="pcm-ico">{lockTime !== null ? <Check size={18} strokeWidth={1.4} /> : null}</span><span className="pcm-lbl">Lock vertical cursor line by time</span>
            </button>
            <div className="pcm-sep" role="separator" />
            <button type="button" role="menuitem" className="pcm-item" onClick={run(() => api?.openObjectTree?.())}>
              <span className="pcm-ico" /><span className="pcm-lbl">Object tree</span>
            </button>
            <div className="pcm-subwrap">
              <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={sub} className={`pcm-item${sub ? " is-open" : ""}`} {...sm.trigger("tpl")}>
                <span className="pcm-ico" /><span className="pcm-lbl">Chart template</span><ChevronRight size={16} strokeWidth={1.4} className="pcm-chev" />
              </button>
              {sub && (
                <div className={`pcm pcm-subm${pos?.flip ? " is-flip" : ""}`} role="menu" {...sm.sub}>
                  {naming ? (
                    <form className="pcm-name" onSubmit={(e) => { e.preventDefault(); saveTemplate(); }}>
                      <input autoFocus value={name} maxLength={MAX_CHART_TEMPLATE_NAME} placeholder="Template name" aria-label="Template name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setNaming(false); } }} />
                      <button type="submit" disabled={!cleanChartTemplateName(name)} aria-label="Save template" title="Save template"><Check size={18} strokeWidth={1.6} /></button>
                    </form>
                  ) : (
                    <button type="button" role="menuitem" className="pcm-item" onClick={() => setNaming(true)}><span className="pcm-lbl">Save chart template as...</span></button>
                  )}
                  {templates.length > 0 && <div className="pcm-sep" role="separator" />}
                  {templates.map((t) => (
                    <div key={t.name} className="pcm-trow">
                      <button type="button" role="menuitem" className="pcm-item" onClick={() => applyTemplate(t)}><span className="pcm-lbl">{t.name}</span></button>
                      <button type="button" className="pcm-del" aria-label={`Delete ${t.name}`} title="Delete" onClick={() => deleteTemplate(t.name)}><X size={16} strokeWidth={1.4} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {(nDraw > 0 || nInd > 0) && <div className="pcm-sep" role="separator" />}
            {nDraw > 0 && (
              <button type="button" role="menuitem" className="pcm-item" onClick={run(() => store?.clear())}>
                <span className="pcm-ico" /><span className="pcm-lbl">Remove {nDraw} drawing{nDraw === 1 ? "" : "s"}</span>
              </button>
            )}
            {nInd > 0 && (
              <button type="button" role="menuitem" className="pcm-item" onClick={run(() => api?.setIndicators?.([]))}>
                <span className="pcm-ico" /><span className="pcm-lbl">Remove {nInd} indicator{nInd === 1 ? "" : "s"}</span>
              </button>
            )}
            <div className="pcm-sep" role="separator" />
            <button type="button" role="menuitem" className="pcm-item" onClick={run(() => api?.openSettings?.())}>
              <span className="pcm-ico"><Settings size={18} strokeWidth={1.2} /></span><span className="pcm-lbl">Settings...</span>
            </button>
          </div>
        </>
      )}
    </>
  );
}
