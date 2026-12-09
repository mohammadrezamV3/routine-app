"use client";

// Drawing settings dialog (English-only chart terminal): title = tool name, underlined tabs (Style / Text / Coordinates / Visibility),
// rows with the label on the start side and the controls on the end side, Template menu at the footer start and Cancel / Ok at the end.
// Changes preview live on the chart; Cancel restores everything and Ok commits one undo step.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { DrawingStore } from "@/lib/proChart/drawStore";
import { TF_SECONDS, type Candle, type Drawing, type DrawingStyle, type DrawLevel, type Timeframe } from "@/lib/marketData/types";
import {
  defaultFillAlpha, extendOf, FIB_TOOLS, groupOn, levelColor, levelsOf, lineStyleOf, loadTemplates, MAX_LEVELS, saveTemplate, setTfGroupRange, templateFrom,
  TF_GROUP_DOMAIN, TF_GROUPS, tfGroupRange, toggleGroup, toolCaps, withLineStyle, type TfGroupId,
} from "@/lib/proChart/drawStyle";
import { composeColor } from "@/lib/proChart/chartSettings";
import { indexToTime, TOOL_DEFAULT_COLOR, TV_BLUE, timeToIndex } from "@/lib/proChart/drawGeom";
import { toolLabel } from "@/lib/proChart/drawCatalog";
import { limitOf, parseTyped } from "@/lib/numberLimits";
import { NumberInput } from "./NumberInput";
import { ProColorField } from "./ProColorField";
import { FloatMenu, StylePicker, TvCheck, TvSelect, WidthPicker } from "./ProDrawControls";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import "./pro-draw.css";

type Tab = "style" | "text" | "coords" | "vis";

const p2 = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (sec: number) => { const d = new Date(sec * 1000); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fromLocalInput = (v: string): number | null => { const t = new Date(v).getTime(); return Number.isFinite(t) ? Math.floor(t / 1000) : null; };

const GROUP_LABEL: Record<TfGroupId, string> = { minutes: "Minutes", hours: "Hours", days: "Days", weeks: "Weeks", months: "Months" };

/** numeric input with local text: only valid in-range values go out (typing "1" on the way to "18" must not wreck the drawing) */
function NumField({ value, onCommit, limit, decimal, digits, className, ariaLabel, min, max }: {
  value: number; onCommit: (n: number) => void; limit?: "drawPrice" | "drawLevel" | "drawFontSize"; decimal?: boolean; digits?: number; className?: string; ariaLabel: string; min?: number; max?: number;
}) {
  const fmt = (n: number) => (digits != null ? String(Number(n.toFixed(digits))) : String(n));
  const [txt, setTxt] = useState(fmt(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(fmt(value)); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, digits]);
  const l = limit ? limitOf(limit) : { min: min ?? -1e9, max: max ?? 1e9 };
  return (
    <NumberInput
      className={`tvd-input ${className ?? ""}`}
      dir="ltr"
      decimal={decimal}
      limit={limit}
      value={txt}
      aria-label={ariaLabel}
      onFocus={() => { focused.current = true; }}
      onBlur={() => { focused.current = false; setTxt(fmt(value)); }}
      onChange={(t) => {
        setTxt(t);
        const n = parseTyped(t);
        if (n != null && n >= l.min && n <= l.max) onCommit(n);
      }}
    />
  );
}

const SIZES = [10, 11, 12, 14, 16, 20, 24, 28, 32, 40].map((n) => ({ value: String(n), label: String(n) }));

export function ProDrawingSettingsDialog({
  host, store, id, digits, tf, getCandles, onClose,
}: { host: HTMLElement | null; store: DrawingStore; id: string; digits: number; tf?: Timeframe; getCandles?: () => Candle[]; onClose: () => void }) {
  useLockBodyScroll(true);
  useSyncExternalStore(store.subscribe, store.getVersion, () => 0);
  const d = store.get(id);
  const caps = d ? toolCaps(d.tool) : null;
  const isFib = !!d && FIB_TOOLS.includes(d.tool);
  const textOnlyTool = !!d && d.tool === "text";
  const [tab, setTab] = useState<Tab>(() => {
    const req = store.dialogTab;
    store.dialogTab = null;
    const c = d ? toolCaps(d.tool) : null;
    if (req && (req !== "text" || c?.text)) return req;
    return d?.tool === "text" ? "text" : "style";
  });
  const [tplOpen, setTplOpen] = useState(false);
  const tplBtn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  const cancel = () => { store.cancelPreview(); onClose(); };
  const ok = () => { store.applyPreview(); onClose(); };
  const cancelRef = useRef(cancel); cancelRef.current = cancel;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); cancelRef.current(); } };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); store.cancelPreview(); };
  }, [store]);
  // drawing removed (e.g. by undo) -> dialog closes
  useEffect(() => { if (!d) onClose(); }, [d, onClose]);
  if (!d || !caps) return null;

  const st: DrawingStyle = d.style ?? {};
  const color = st.color ?? TOOL_DEFAULT_COLOR[d.tool] ?? TV_BLUE;
  const set = (next: Drawing) => store.preview(id, next);
  const patchStyle = (p: Partial<DrawingStyle>) => set({ ...d, style: { ...d.style, ...p } });
  const setPoint = (i: number, p: Partial<Drawing["points"][number]>) => set({ ...d, points: d.points.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  const ext = extendOf(d.tool, st);
  const fillCur = st.fill ?? composeColor(color, defaultFillAlpha(d.tool));
  const levels = levelsOf(d.tool, st);
  const setLevel = (i: number, p: Partial<DrawLevel>) => patchStyle({ levels: levels.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const colorOnly = ["arrowup", "arrowdown", "note", "callout", "pricelabel", "flag"].includes(d.tool);
  const hasStyleTab = !textOnlyTool;
  const tabs: { value: Tab; label: string }[] = [];
  if (hasStyleTab) tabs.push({ value: "style", label: "Style" });
  if (caps.text) tabs.push({ value: "text", label: "Text" });
  tabs.push({ value: "coords", label: "Coordinates" }, { value: "vis", label: "Visibility" });
  const curTab: Tab = tabs.some((t) => t.value === tab) ? tab : tabs[0].value;

  const onHeadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (window.innerWidth < 900 || (e.target as HTMLElement).closest("button")) return;
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: off.x, oy: off.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onHeadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = dragRef.current;
    if (!g) return;
    const r = panel.current?.getBoundingClientRect();
    let x = g.ox + e.clientX - g.sx, y = g.oy + e.clientY - g.sy;
    if (r) {
      const curX = r.left - off.x, curY = r.top - off.y;
      x = Math.max(-curX + 8, Math.min(window.innerWidth - r.width - curX - 8, x));
      y = Math.max(-curY + 8, Math.min(window.innerHeight - 60 - curY, y));
    }
    setOff({ x, y });
  };
  const onHeadUp = () => { dragRef.current = null; };

  const hasDefault = !!loadTemplates()[d.tool];
  const candles = getCandles?.() ?? [];
  const times = candles.map((c) => c.time);
  const tfSec = tf ? TF_SECONDS[tf] : 60;

  const lineRow = (lbl: string, opts?: { withTick?: { on: boolean; set: (v: boolean) => void }; color?: { v: string; set: (c: string) => void }; noWidth?: boolean; width?: number; setWidth?: (n: number) => void; style?: "solid" | "dashed" | "dotted"; setStyle?: (s: "solid" | "dashed" | "dotted") => void }) => (
    <div className="tvd-row">
      <div className="tvd-rl">{opts?.withTick ? <TvCheck checked={opts.withTick.on} onChange={opts.withTick.set}>{lbl}</TvCheck> : <span>{lbl}</span>}</div>
      <div className="tvd-rc">
        {opts?.color && <ProColorField host={host} label={`${lbl} color`} value={opts.color.v} fallback={opts.color.v} onChange={(v) => v && opts.color!.set(v)} />}
        {!opts?.noWidth && <WidthPicker host={host} value={opts?.width ?? st.width ?? 1} onChange={opts?.setWidth ?? ((n) => patchStyle({ width: n }))} />}
        {(opts?.setStyle || !opts?.noWidth) && <StylePicker host={host} value={opts?.style ?? lineStyleOf(st)} onChange={opts?.setStyle ?? ((v) => set({ ...d, style: withLineStyle(d.style, v) }))} />}
      </div>
    </div>
  );

  const styleBody = (
    <>
      {!isFib && caps.line && !colorOnly && lineRow(["rect", "ellipse", "circle", "triangle", "polyline", "flattop"].includes(d.tool) ? "Border" : "Line", { color: { v: color, set: (c) => patchStyle({ color: c }) } })}
      {colorOnly && (
        <div className="tvd-row">
          <div className="tvd-rl"><span>{d.tool === "arrowup" || d.tool === "arrowdown" || d.tool === "flag" ? "Color" : "Background"}</span></div>
          <div className="tvd-rc"><ProColorField host={host} label="Color" value={color} fallback={color} onChange={(v) => v && patchStyle({ color: v })} /></div>
        </div>
      )}
      {!isFib && caps.fill && (
        <div className="tvd-row">
          <div className="tvd-rl"><TvCheck checked={st.fillOn !== false} onChange={(v) => patchStyle({ fillOn: v })}>Background</TvCheck></div>
          <div className="tvd-rc"><ProColorField host={host} label="Background color" value={fillCur} fallback={fillCur} onChange={(v) => v && patchStyle({ fill: v, fillOn: true })} /></div>
        </div>
      )}
      {!isFib && caps.extend && (
        <>
          <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={ext.l} onChange={(v) => patchStyle({ extL: v, extR: ext.r })}>Extend left line</TvCheck></div></div>
          <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={ext.r} onChange={(v) => patchStyle({ extR: v, extL: ext.l })}>Extend right line</TvCheck></div></div>
          {(d.tool === "trend" || d.tool === "infoline" || d.tool === "extended" || d.tool === "ray") && (
            <>
              <div className="tvd-row"><div className="tvd-rl"><span>Left end</span></div><div className="tvd-rc"><TvSelect host={host} label="Left end" value={st.leftEnd ?? "normal"} onChange={(v) => patchStyle({ leftEnd: v })} options={[{ value: "normal", label: "Normal" }, { value: "arrow", label: "Arrow" }]} /></div></div>
              <div className="tvd-row"><div className="tvd-rl"><span>Right end</span></div><div className="tvd-rc"><TvSelect host={host} label="Right end" value={st.rightEnd ?? "normal"} onChange={(v) => patchStyle({ rightEnd: v })} options={[{ value: "normal", label: "Normal" }, { value: "arrow", label: "Arrow" }]} /></div></div>
              <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={!!st.midPoint} onChange={(v) => patchStyle({ midPoint: v })}>Middle point</TvCheck></div></div>
            </>
          )}
        </>
      )}
      {!isFib && caps.price && (
        <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={d.tool === "hline" || d.tool === "hray" || d.tool === "crossline" || d.tool === "pricenote" ? st.showPrice !== false : st.showPrice === true} onChange={(v) => patchStyle({ showPrice: v })}>Price label</TvCheck></div></div>
      )}
      {!isFib && !caps.price && !["hline", "hray", "vline", "crossline", "text", "note", "callout", "pricelabel", "flag", "arrowup", "arrowdown", "long", "short", "brush", "highlighter", "path", "pricenote"].includes(d.tool) && d.points.length >= 1 && (
        <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={st.showPrice === true} onChange={(v) => patchStyle({ showPrice: v })}>Price labels</TvCheck></div></div>
      )}
      {isFib && (
        <>
          {lineRow("Trend line", { withTick: { on: st.fibTrend !== false, set: (v) => patchStyle({ fibTrend: v }) }, color: { v: st.fibTrendColor ?? "#787B86", set: (c) => patchStyle({ fibTrendColor: c }) }, noWidth: true, style: "dashed", setStyle: () => { /* trend helper line is always dashed */ } })}
          {lineRow("Levels line", { width: st.lvlWidth ?? 1, setWidth: (n) => patchStyle({ lvlWidth: n }), style: st.lvlStyle ?? "solid", setStyle: (s) => patchStyle({ lvlStyle: s }) })}
          {d.tool === "fib" && (
            <>
              <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={!!st.extL} onChange={(v) => patchStyle({ extL: v })}>Extend lines left</TvCheck></div></div>
              <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={!!st.extR} onChange={(v) => patchStyle({ extR: v })}>Extend lines right</TvCheck></div></div>
            </>
          )}
          <div className="tvd-levels">
            {levels.map((l, i) => (
              <div key={i} className="tvd-level">
                <TvCheck checked={l.on} label={`Level ${i + 1}`} onChange={(v) => setLevel(i, { on: v })} />
                <NumField className="tvd-level-v" ariaLabel="Level value" limit="drawLevel" decimal value={l.v} onCommit={(n) => setLevel(i, { v: n })} />
                <ProColorField host={host} label="Level color" value={levelColor(l, i)} fallback={levelColor(l, i)} alpha={false} onChange={(v) => v && setLevel(i, { c: v })} />
              </div>
            ))}
          </div>
          {levels.length < MAX_LEVELS && <button type="button" className="tvd-btn-text tvd-addlevel" onClick={() => patchStyle({ levels: [...levels, { v: 1.414, on: true }] })}>+ Add level</button>}
          <div className="tvd-row">
            <div className="tvd-rl"><TvCheck checked={st.fillOn !== false} onChange={(v) => patchStyle({ fillOn: v })}>Background</TvCheck></div>
            <div className="tvd-rc">
              <input type="range" className="tvd-range" min={0} max={100} aria-label="Background opacity" value={Math.round((st.bgAlpha ?? 0.1) * 100)} onChange={(e) => patchStyle({ bgAlpha: Number(e.target.value) / 100 })}
                style={{ ["--c" as string]: "#2962ff", ["--p" as string]: `${Math.round((st.bgAlpha ?? 0.1) * 100)}%` }} />
              <span className="tvd-pct">{Math.round((st.bgAlpha ?? 0.1) * 100)}%</span>
            </div>
          </div>
          {d.tool === "fib" && <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={!!st.reverse} onChange={(v) => patchStyle({ reverse: v })}>Reverse</TvCheck></div></div>}
          <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={st.showPrices !== false} onChange={(v) => patchStyle({ showPrices: v })}>Prices</TvCheck></div></div>
          <div className="tvd-row"><div className="tvd-rl"><span>Levels</span></div><div className="tvd-rc"><TvSelect host={host} label="Levels" value={st.lvlMode ?? "values"} onChange={(v) => patchStyle({ lvlMode: v })} options={[{ value: "values", label: "Values" }, { value: "percents", label: "Percents" }]} /></div></div>
          <div className="tvd-row"><div className="tvd-rl"><span>Labels</span></div><div className="tvd-rc"><TvSelect host={host} label="Labels" value={st.lblSide ?? "left"} onChange={(v) => patchStyle({ lblSide: v })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} /></div></div>
        </>
      )}
    </>
  );

  const textBody = (
    <>
      <div className="tvd-row is-top"><div className="tvd-rl"><span>Text</span></div>
        <div className="tvd-rc is-grow">
          <textarea className="tvd-input tvd-textarea" dir="auto" maxLength={500} rows={3} value={st.text ?? ""} autoFocus onChange={(e) => patchStyle({ text: e.target.value })} />
        </div>
      </div>
      <div className="tvd-row"><div className="tvd-rl"><span>Text color</span></div>
        <div className="tvd-rc"><ProColorField host={host} label="Text color" value={st.textColor ?? (colorOnly ? "#FFFFFF" : color)} fallback={color} onChange={(v) => v && patchStyle({ textColor: v })} /></div>
      </div>
      <div className="tvd-row"><div className="tvd-rl"><span>Font size</span></div>
        <div className="tvd-rc">
          <TvSelect host={host} label="Font size" value={String(st.fontSize ?? (d.tool === "text" ? 14 : 12))} options={SIZES} onChange={(v) => patchStyle({ fontSize: Number(v) })} />
          <button type="button" className={`tvd-tog${st.bold ? " is-on" : ""}`} aria-pressed={!!st.bold} aria-label="Bold" onClick={() => patchStyle({ bold: !st.bold })}><b>B</b></button>
          <button type="button" className={`tvd-tog${st.italic ? " is-on" : ""}`} aria-pressed={!!st.italic} aria-label="Italic" onClick={() => patchStyle({ italic: !st.italic })}><i>I</i></button>
        </div>
      </div>
    </>
  );

  const coordsBody = (() => {
    if (d.points.length > 12) return <p className="tvd-note">This drawing has too many points to edit.</p>;
    const onlyPrice = d.tool === "hline" || d.tool === "hray";
    const onlyTime = d.tool === "vline";
    return d.points.map((p, i) => (
      <div key={i} className="tvd-row">
        <div className="tvd-rl"><span>#{i + 1}{onlyPrice ? " (price)" : onlyTime ? " (bar)" : " (price, bar)"}</span></div>
        <div className="tvd-rc">
          {!onlyTime && <NumField className="tvd-coord" ariaLabel={`Price #${i + 1}`} limit="drawPrice" decimal digits={Math.min(8, digits + 2)} value={p.price} onCommit={(n) => setPoint(i, { price: n })} />}
          {!onlyPrice && (times.length ? (
            <NumField className="tvd-coord" ariaLabel={`Bar #${i + 1}`} decimal={false} min={-1e6} max={1e7} value={Math.round(timeToIndex(times, tfSec, p.time))} onCommit={(n) => setPoint(i, { time: indexToTime(times, tfSec, n) })} />
          ) : (
            <input className="tvd-input tvd-time" type="datetime-local" value={toLocalInput(p.time)} aria-label={`Time #${i + 1}`} onChange={(e) => { const t = fromLocalInput(e.target.value); if (t) setPoint(i, { time: t }); }} />
          ))}
        </div>
      </div>
    ));
  })();

  const NOT_AVAILABLE = ["Ticks", "Seconds"];
  const visBody = (
    <>
      {NOT_AVAILABLE.map((n) => (
        <div key={n} className="tvd-row tvd-vis is-off" title="This interval type is not available for this chart">
          <TvCheck checked disabled onChange={() => {}}>{n}</TvCheck>
        </div>
      ))}
      {TF_GROUPS.map((g) => {
        const on = groupOn(d.tfs, g.id);
        const [lo, hi] = tfGroupRange(d.tfs, g.id);
        const [dmin, dmax] = TF_GROUP_DOMAIN[g.id];
        const setRange = (a: number, b: number) => {
          const next = setTfGroupRange(d.tfs, g.id, Math.min(a, b), Math.max(a, b));
          const { tfs: _o, ...rest } = d; void _o;
          set(next ? { ...rest, tfs: next as Timeframe[] } : rest);
        };
        const anyOn = !!d.tfs && d.tfs.length ? TF_GROUPS.find((x) => x.id === g.id)!.tfs.some((t) => d.tfs!.includes(t)) : true;
        return (
          <div key={g.id} className="tvd-row tvd-vis">
            <div className="tvd-vl"><TvCheck checked={anyOn || on} onChange={() => {
              const next = toggleGroup(d.tfs, g.id);
              const { tfs: _o, ...rest } = d; void _o;
              set(next ? { ...rest, tfs: next as Timeframe[] } : rest);
            }}>{GROUP_LABEL[g.id]}</TvCheck></div>
            <div className="tvd-vr">
              <NumField className="tvd-vnum" ariaLabel={`${GROUP_LABEL[g.id]} minimum`} min={dmin} max={dmax} value={lo} onCommit={(n) => setRange(n, hi)} />
              <div className="tvd-dual" style={{ ["--lo" as string]: `${((lo - dmin) / (dmax - dmin)) * 100}%`, ["--hi" as string]: `${((hi - dmin) / (dmax - dmin)) * 100}%` }}>
                <input type="range" min={dmin} max={dmax} value={lo} aria-label={`${GROUP_LABEL[g.id]} minimum slider`} onChange={(e) => setRange(Number(e.target.value), hi)} />
                <input type="range" min={dmin} max={dmax} value={hi} aria-label={`${GROUP_LABEL[g.id]} maximum slider`} onChange={(e) => setRange(lo, Number(e.target.value))} />
              </div>
              <NumField className="tvd-vnum" ariaLabel={`${GROUP_LABEL[g.id]} maximum`} min={dmin} max={dmax} value={hi} onCommit={(n) => setRange(lo, n)} />
            </div>
          </div>
        );
      })}
      <div className="tvd-row tvd-vis is-off" title="This interval type is not available for this chart"><TvCheck checked disabled onChange={() => {}}>Ranges</TvCheck></div>
      <div className="tvd-row"><div className="tvd-rl"><TvCheck checked={!d.hidden} onChange={(v) => set({ ...d, hidden: !v })}>Show on chart</TvCheck></div></div>
    </>
  );

  const node = (
    <>
      <div className="tvd-ov" onClick={cancel} />
      <div ref={panel} className="tvd tvd-dlg pd-ui" role="dialog" aria-label={`${toolLabel(d.tool)} settings`} dir="ltr" style={off.x || off.y ? { translate: `${off.x}px ${off.y}px` } : undefined}>
        <div className="tvd-dlg-head" onPointerDown={onHeadDown} onPointerMove={onHeadMove} onPointerUp={onHeadUp} onPointerCancel={onHeadUp}>
          <h3>{toolLabel(d.tool)}</h3>
          <button type="button" className="tvd-ib" aria-label="Close" onClick={cancel}><X size={20} strokeWidth={1.5} /></button>
        </div>
        <div className="tvd-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.value} type="button" role="tab" aria-selected={curTab === t.value} className={`tvd-tab${curTab === t.value ? " is-on" : ""}`} onClick={() => setTab(t.value)}>{t.label}</button>
          ))}
        </div>
        <div className="tvd-dlg-body">
          {curTab === "style" && styleBody}
          {curTab === "text" && caps.text && textBody}
          {curTab === "coords" && coordsBody}
          {curTab === "vis" && visBody}
        </div>
        <div className="tvd-dlg-foot">
          <button ref={tplBtn} type="button" className="tvd-btn is-outline tvd-tplfoot" aria-haspopup="menu" aria-expanded={tplOpen} onClick={() => setTplOpen((o) => !o)}>
            Template
            <svg width="8" height="5" viewBox="0 0 8 5" aria-hidden><path d="M1 1l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {tplOpen && (
            <FloatMenu anchor={tplBtn.current} host={host} label="Template" minWidth={240} onClose={() => setTplOpen(false)}>
              <button type="button" role="menuitem" className="tvd-mi" onClick={() => { saveTemplate(d.tool, templateFrom(d.style)); setTplOpen(false); }}><span className="tvd-ml">Save As Default</span></button>
              <button type="button" role="menuitem" className="tvd-mi" disabled={!hasDefault} onClick={() => { const tpl = loadTemplates()[d.tool]; if (tpl) set({ ...d, style: { ...d.style, ...tpl } }); setTplOpen(false); }}><span className="tvd-ml">Apply Default Drawing Template</span></button>
              <button type="button" role="menuitem" className="tvd-mi" onClick={() => { set({ ...d, style: { color: TOOL_DEFAULT_COLOR[d.tool] ?? TV_BLUE, width: 1, ...(d.style?.text != null ? { text: d.style.text } : {}) } }); setTplOpen(false); }}><span className="tvd-ml">Reset Settings</span></button>
            </FloatMenu>
          )}
          <span className="tvd-grow" />
          <button type="button" className="tvd-btn is-outline" onClick={cancel}>Cancel</button>
          <button type="button" className="tvd-btn is-primary" onClick={ok}>Ok</button>
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
