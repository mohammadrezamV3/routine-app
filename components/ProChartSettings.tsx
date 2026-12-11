"use client";

// "Chart settings" dialog of the chart terminal (English-only, ltr): fixed-size dialog with a vertical tab list (Symbol, Status line,
// Scales and lines, Canvas) and grouped rows. Every change previews live on the chart; Cancel (button, X, Escape, mobile Back) restores the
// settings and timezone the dialog opened with, Ok (button, Enter) keeps them (ProChart persists them once the dialog is closed).
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CandlestickChart, Palette, Rows3, Ruler, X } from "lucide-react";
import { NumberInput } from "./NumberInput";
import { ProColorField } from "./ProColorField";
import { FloatMenu, StylePicker, TvCheck, TvSelect } from "./ProDrawControls";
import {
  applyAppearance, cleanAppearanceName, loadAppearanceTemplates, removeAppearance, resetAppearance, saveAppearanceTemplates, upsertAppearance,
  type ChartSettings, type NamedAppearance, type ScaleMode, type TitleMode,
} from "@/lib/proChart/chartSettings";
import { tzOptions, utcLabel } from "@/lib/proChart/tvFormat";
import { parseTyped, limitOf, type LimitKey } from "@/lib/numberLimits";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useDialogDismiss } from "@/lib/proChart/useDialogDismiss";
import { closeWithExit } from "@/lib/proChart/motion";
import "./pro-draw.css";
import "./pro-settings.css";

export type SettingsTab = "symbol" | "status" | "scales" | "canvas";

const TABS: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
  { id: "symbol", label: "Symbol", icon: <CandlestickChart size={18} strokeWidth={1.5} /> },
  { id: "status", label: "Status line", icon: <Rows3 size={18} strokeWidth={1.5} /> },
  { id: "scales", label: "Scales and lines", icon: <Ruler size={18} strokeWidth={1.5} /> },
  { id: "canvas", label: "Canvas", icon: <Palette size={18} strokeWidth={1.5} /> },
];

const PRECISION = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const SIZES = [10, 11, 12, 13, 14, 16].map((n) => ({ value: String(n), label: String(n) }));

function Sec({ title, first }: { title: string; first?: boolean }) {
  return <div className={`pcs-sec${first ? " is-first" : ""}`} role="presentation">{title}</div>;
}

/** one row: label (or checkbox + label) on the start side, controls on the end side */
function Row({ label, check, children, disabled }: { label: string; check?: { on: boolean; set: (v: boolean) => void }; children?: React.ReactNode; disabled?: boolean }) {
  return (
    <div className="pcs-row">
      <div className="pcs-rl">
        {check ? <TvCheck checked={check.on} onChange={check.set} disabled={disabled}>{label}</TvCheck> : <span className={disabled ? "is-off" : undefined}>{label}</span>}
      </div>
      {children != null && <div className={`pcs-rc${disabled ? " is-off" : ""}`}>{children}</div>}
    </div>
  );
}

/** integer box: only valid in-range values go out while typing; shows the stored value again on blur */
function NumBox({ value, onCommit, limit, label, suffix }: { value: number; onCommit: (n: number) => void; limit: LimitKey; label: string; suffix: string }) {
  const [txt, setTxt] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(String(value)); }, [value]);
  const l = limitOf(limit);
  return (
    <span className="pcs-num">
      <NumberInput
        className="tvd-input pcs-numin" dir="ltr" limit={limit} value={txt} aria-label={label}
        onFocus={() => { focused.current = true; }}
        onBlur={() => { focused.current = false; setTxt(String(value)); }}
        onChange={(t) => { setTxt(t); const n = parseTyped(t); if (n != null && n >= l.min && n <= l.max) onCommit(Math.round(n)); }}
      />
      <span className="pcs-suffix">{suffix}</span>
    </span>
  );
}

export function ProChartSettingsDialog({
  host, settings, onChange, onClose, themeColors, initialTab = "symbol", precisionAuto, timezone, onTimezone,
}: {
  host: HTMLElement | null;
  settings: ChartSettings;
  onChange: (next: ChartSettings) => void;
  onClose: () => void;
  /** real theme colors, shown as the value of every "default" color */
  themeColors: { bg: string; grid: string; cross: string; text: string; accent: string };
  initialTab?: SettingsTab;
  precisionAuto: number;
  timezone: string;
  onTimezone: (id: string) => void;
}) {
  useLockBodyScroll(true);
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const s = settings;

  // what the dialog opened with: Cancel puts all of it back
  const snap = useRef({ settings, timezone });
  const live = useRef({ onChange, onTimezone, onClose });
  live.current = { onChange, onTimezone, onClose };
  const done = useRef(false);
  const cancel = () => {
    if (done.current) return;
    done.current = true;
    live.current.onChange(snap.current.settings);
    if (snap.current.timezone !== timezoneRef.current) live.current.onTimezone(snap.current.timezone);
    closeWithExit(() => live.current.onClose());
  };
  const ok = () => { if (done.current) return; done.current = true; closeWithExit(() => live.current.onClose()); };
  const timezoneRef = useRef(timezone); timezoneRef.current = timezone;
  const cancelRef = useRef(cancel); cancelRef.current = cancel;
  const okRef = useRef(ok); okRef.current = ok;
  // Escape and the phone Back button = Cancel
  useDialogDismiss(() => cancelRef.current());
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.defaultPrevented || e.isComposing) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("button, select, textarea, a, .tvd-menu, .tvd-cpop, [role=menu], [role=tab]")) return;
      e.preventDefault();
      okRef.current();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);
  // phones: keep the active tab visible in the scrolling strip
  useEffect(() => { panel.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [tab]);

  // drag by the title (desktop)
  const [off, setOff] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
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

  const cd = (p: Partial<ChartSettings["candle"]>) => onChange({ ...s, candle: { ...s.candle, ...p } });
  const st = (p: Partial<ChartSettings["status"]>) => onChange({ ...s, status: { ...s.status, ...p } });
  const sc = (p: Partial<ChartSettings["scale"]>) => onChange({ ...s, scale: { ...s.scale, ...p } });
  const cv = (p: Partial<ChartSettings["canvas"]>) => onChange({ ...s, canvas: { ...s.canvas, ...p } });

  const swatch = (label: string, value: string | null, fallback: string, set: (v: string | null) => void, reset = true) => (
    <ProColorField host={host} label={label} value={value} fallback={fallback} allowReset={reset} onChange={(v) => set(v)} />
  );

  const candleRow = (label: string, onKey: "bodyOn" | "borderOn" | "wickOn", up: "upBody" | "upBorder" | "upWick", down: "downBody" | "downBorder" | "downWick") => (
    <Row label={label} check={{ on: s.candle[onKey], set: (v) => cd({ [onKey]: v }) }}>
      <div className="pcs-pair" role="group" aria-label={`${label} colors`}>
        {swatch(`${label}, up color`, s.candle[up], s.candle[up], (v) => v && cd({ [up]: v }), false)}
        {swatch(`${label}, down color`, s.candle[down], s.candle[down], (v) => v && cd({ [down]: v }), false)}
      </div>
    </Row>
  );

  // timezone list with offsets, like the picker in the bottom bar
  const tzOpts = useMemo(() => {
    const now = Math.floor(Date.now() / 1000);
    const list = tzOptions();
    if (!list.some((o) => o.id === timezone)) list.push({ id: timezone, label: timezone.split("/").pop()!.replace(/_/g, " ") });
    return list.map((o) => ({ value: o.id, label: o.id === "UTC" ? "UTC" : `(${utcLabel(now, o.id)}) ${o.label}` }));
  }, [timezone]);

  // ── template menu ──
  const [tplOpen, setTplOpen] = useState(false);
  const [tpls, setTpls] = useState<NamedAppearance[]>([]);
  const [tplName, setTplName] = useState("");
  const tplBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (tplOpen) setTpls(loadAppearanceTemplates()); }, [tplOpen]);
  const saveTpl = () => {
    const name = cleanAppearanceName(tplName);
    if (!name) return;
    const next = upsertAppearance(tpls, name, s);
    setTpls(next); saveAppearanceTemplates(next); setTplName(""); setTplOpen(false);
  };

  const body = (
    <>
      {tab === "symbol" && (
        <>
          <Sec title="Candles" first />
          <Row label="Color bars based on previous close" check={{ on: s.candle.colorByPrev, set: (v) => cd({ colorByPrev: v }) }} />
          {candleRow("Body", "bodyOn", "upBody", "downBody")}
          {candleRow("Borders", "borderOn", "upBorder", "downBorder")}
          {candleRow("Wick", "wickOn", "upWick", "downWick")}
          <Sec title="Line and area" />
          <Row label="Color">{swatch("Line and area color", s.lineColor, themeColors.accent, (v) => onChange({ ...s, lineColor: v }))}</Row>
          <Sec title="Data modification" />
          <Row label="Precision">
            <TvSelect<string> host={host} label="Precision" value={s.precision === null ? "auto" : String(s.precision)}
              options={[{ value: "auto", label: `Default (${precisionAuto})` }, ...PRECISION.map((n) => ({ value: String(n), label: String(n) }))]}
              onChange={(v) => onChange({ ...s, precision: v === "auto" ? null : Number(v) })} />
          </Row>
          <Row label="Timezone">
            <TvSelect<string> host={host} label="Timezone" className="pcs-wide" value={timezone} options={tzOpts} onChange={onTimezone} />
          </Row>
        </>
      )}

      {tab === "status" && (
        <>
          <Sec title="Symbol" first />
          <Row label="Logo" check={{ on: s.status.logo, set: (v) => st({ logo: v }) }} />
          <Row label="Title" check={{ on: s.status.symbol, set: (v) => st({ symbol: v }) }}>
            <TvSelect<TitleMode> host={host} label="Title" value={s.status.titleMode} options={[{ value: "description", label: "Description" }, { value: "ticker", label: "Ticker" }]} onChange={(v) => st({ titleMode: v })} />
          </Row>
          <Row label="Open market status" check={{ on: s.status.marketStatus, set: (v) => st({ marketStatus: v }) }} />
          <Sec title="OHLC values" />
          <Row label="Chart values" check={{ on: s.status.ohlc, set: (v) => st({ ohlc: v }) }} />
          <Row label="Bar change values" check={{ on: s.status.change, set: (v) => st({ change: v }) }} />
          <Row label="Volume" check={{ on: s.status.volume, set: (v) => st({ volume: v }) }} />
          <Sec title="Indicators" />
          <Row label="Titles" check={{ on: s.status.indTitles, set: (v) => st({ indTitles: v }) }} />
          <Row label="Arguments" check={{ on: s.status.indArgs, set: (v) => st({ indArgs: v }) }} />
          <Row label="Values" check={{ on: s.status.indValues, set: (v) => st({ indValues: v }) }} />
        </>
      )}

      {tab === "scales" && (
        <>
          <Sec title="Price scale" first />
          <Row label="Scale modes (A and L)" check={{ on: s.scale.buttons, set: (v) => sc({ buttons: v }) }} />
          <Row label="Scale type">
            <TvSelect<ScaleMode> host={host} label="Scale type" value={s.scale.mode} options={[{ value: "auto", label: "Regular" }, { value: "percent", label: "Percentage" }, { value: "log", label: "Logarithmic" }]} onChange={(v) => sc({ mode: v })} />
          </Row>
          <Row label="Scales placement">
            <TvSelect<"left" | "right"> host={host} label="Scales placement" value={s.scale.side} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} onChange={(v) => sc({ side: v })} />
          </Row>
          <Sec title="Labels" />
          <Row label="Symbol name" check={{ on: s.scale.nameLabel, set: (v) => sc({ nameLabel: v }) }} />
          <Row label="Symbol last value" check={{ on: s.scale.lastLabel, set: (v) => sc({ lastLabel: v }) }} />
          <Row label="Countdown to bar close" check={{ on: s.scale.closeTimer && s.scale.lastLabel, set: (v) => sc({ closeTimer: v }) }} disabled={!s.scale.lastLabel} />
        </>
      )}

      {tab === "canvas" && (
        <>
          <Sec title="Chart basic styles" first />
          <Row label="Background">
            <TvSelect<"solid" | "gradient"> host={host} label="Background type" value={s.canvas.bgType} options={[{ value: "solid", label: "Solid" }, { value: "gradient", label: "Gradient" }]} onChange={(v) => cv({ bgType: v })} />
            {swatch("Background color", s.canvas.bg1, themeColors.bg, (v) => cv({ bg1: v }))}
            {s.canvas.bgType === "gradient" && swatch("Gradient end color", s.canvas.bg2, themeColors.bg, (v) => cv({ bg2: v }))}
          </Row>
          <Row label="Vert grid lines" check={{ on: s.canvas.vGrid, set: (v) => cv({ vGrid: v }) }}>
            {swatch("Vertical grid color", s.canvas.vGridColor, themeColors.grid, (v) => cv({ vGridColor: v }))}
          </Row>
          <Row label="Horz grid lines" check={{ on: s.canvas.hGrid, set: (v) => cv({ hGrid: v }) }}>
            {swatch("Horizontal grid color", s.canvas.hGridColor, themeColors.grid, (v) => cv({ hGridColor: v }))}
          </Row>
          <Row label="Crosshair" check={{ on: s.canvas.crossOn, set: (v) => cv({ crossOn: v }) }}>
            {swatch("Crosshair color", s.canvas.crossColor, themeColors.cross, (v) => cv({ crossColor: v }))}
            <StylePicker host={host} label="Crosshair line style" value={s.canvas.crossStyle} onChange={(v) => cv({ crossStyle: v })} />
          </Row>
          <Row label="Watermark" check={{ on: s.canvas.watermark, set: (v) => cv({ watermark: v }) }}>
            {swatch("Watermark color", s.canvas.wmColor, "rgba(120,123,134,0.2)", (v) => cv({ wmColor: v }))}
          </Row>
          <Sec title="Scales" />
          <Row label="Text">
            {swatch("Text color", s.canvas.textColor, themeColors.text, (v) => cv({ textColor: v }))}
            <TvSelect<string> host={host} label="Text size" className="pcs-narrow" value={String(s.canvas.fontSize)} options={SIZES} onChange={(v) => cv({ fontSize: Number(v) })} />
          </Row>
          <Row label="Lines">{swatch("Scale lines color", s.canvas.linesColor, themeColors.grid, (v) => cv({ linesColor: v }))}</Row>
          <Sec title="Margins" />
          <Row label="Top"><NumBox value={s.canvas.marginTop} limit="chartMarginPct" label="Top margin" suffix="%" onCommit={(n) => cv({ marginTop: n })} /></Row>
          <Row label="Bottom"><NumBox value={s.canvas.marginBottom} limit="chartMarginPct" label="Bottom margin" suffix="%" onCommit={(n) => cv({ marginBottom: n })} /></Row>
          <Row label="Right"><NumBox value={s.canvas.marginRight} limit="chartMarginBars" label="Right margin" suffix="bars" onCommit={(n) => cv({ marginRight: n })} /></Row>
        </>
      )}
    </>
  );

  const onTabKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = TABS[(i + dir + TABS.length) % TABS.length].id;
    setTab(next);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus());
  };

  const node = (
    <>
      <div className="tvd-ov" onClick={cancel} />
      <div
        ref={panel} tabIndex={-1} className="tvd pc-dialog pcs-dlg pd-ui" role="dialog" aria-modal="true" aria-label="Chart settings" dir="ltr"
        style={off.x || off.y ? { translate: `${off.x}px ${off.y}px` } : undefined}
      >
        <div className="pcs-head" onPointerDown={onHeadDown} onPointerMove={onHeadMove} onPointerUp={onHeadUp} onPointerCancel={onHeadUp}>
          <h3>Chart settings</h3>
          <button type="button" className="tvd-ib" aria-label="Close" onClick={cancel}><X size={20} strokeWidth={1.5} /></button>
        </div>
        <div className="pcs-main">
          <div className="pcs-tabs" role="tablist" aria-orientation="vertical" aria-label="Settings section" onKeyDown={onTabKey}>
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" data-tab={t.id} tabIndex={tab === t.id ? 0 : -1} aria-selected={tab === t.id} className={`pcs-tab${tab === t.id ? " is-on" : ""}`} onClick={() => setTab(t.id)}>
                <span className="pcs-tab-ic" aria-hidden>{t.icon}</span><span>{t.label}</span>
              </button>
            ))}
          </div>
          <div className="pcs-pane" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)?.label}>{body}</div>
        </div>
        <div className="pcs-foot">
          <button ref={tplBtn} type="button" className="tvd-btn is-outline pcs-tpl" aria-haspopup="menu" aria-expanded={tplOpen} onClick={() => setTplOpen((o) => !o)}>
            Template
            <svg width="8" height="5" viewBox="0 0 8 5" aria-hidden><path d="M1 1l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {tplOpen && (
            <FloatMenu anchor={tplBtn.current} host={host} label="Template" minWidth={240} onClose={() => setTplOpen(false)}>
              <button type="button" role="menuitem" className="tvd-mi" onClick={() => { onChange(resetAppearance(s)); setTplOpen(false); }}><span className="tvd-ml">Apply defaults</span></button>
              <div className="pcs-tplsep" role="separator" />
              <div className="tvd-tplname">
                <input
                  className="tvd-tplinput" value={tplName} maxLength={40} placeholder="Template name" aria-label="Template name" dir="ltr"
                  onChange={(e) => setTplName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveTpl(); } }}
                />
                <button type="button" className="tvd-btn is-outline pcs-tplsave" disabled={!cleanAppearanceName(tplName)} onClick={saveTpl}>Save as</button>
              </div>
              {tpls.length > 0 && <div className="tvd-mh">Saved templates</div>}
              {tpls.map((t) => (
                <div key={t.name} className="tvd-mi tvd-trow">
                  <button type="button" role="menuitem" className="tvd-trow-main" onClick={() => { onChange(applyAppearance(s, t.settings)); setTplOpen(false); }}><span className="tvd-ml">{t.name}</span></button>
                  <button type="button" className="tvd-star pcs-tpldel" aria-label={`Delete template ${t.name}`} title="Delete" onClick={() => { const next = removeAppearance(tpls, t.name); setTpls(next); saveAppearanceTemplates(next); }}><X size={14} strokeWidth={1.5} /></button>
                </div>
              ))}
            </FloatMenu>
          )}
          <span className="pcs-grow" />
          <button type="button" className="tvd-btn is-outline" onClick={cancel}>Cancel</button>
          <button type="button" className="tvd-btn is-primary" onClick={ok}>Ok</button>
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}

