"use client";

// پنجره‌ی «تنظیمات چارت»: چهار تب (نماد، خط وضعیت، مقیاس‌ها، بوم). همه‌ی تغییرها زنده روی چارت اعمال می‌شن.
import { useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { SegmentedTabs } from "./SegmentedTabs";
import { TickOption } from "./TickOption";
import { ProColorField } from "./ProColorField";
import { DEFAULT_CHART_SETTINGS, type ChartSettings } from "@/lib/proChart/chartSettings";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { useDialogDismiss } from "@/lib/proChart/useDialogDismiss";
import { tr } from "@/lib/proChart/en";
import "./pro-settings.css";

type Tab = "symbol" | "status" | "scales" | "canvas";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="pcs-row"><span className="pcs-label">{label}</span><div className="pcs-ctl">{children}</div></div>;
}

export function ProChartSettingsDialog({
  host, settings, onChange, onReset, onClose, themeColors, initialTab = "symbol", precisionAuto,
}: {
  host: HTMLElement | null;
  settings: ChartSettings;
  onChange: (next: ChartSettings) => void;
  onReset: () => void;
  onClose: () => void;
  /** رنگ‌های واقعی تم برای نمایش مقدار «پیش‌فرض» */
  themeColors: { bg: string; grid: string; cross: string; text: string; accent: string };
  initialTab?: Tab;
  precisionAuto: number;
}) {
  useLockBodyScroll(true);
  useDialogDismiss(onClose);
  const [tab, setTab] = useState<Tab>(initialTab);
  const s = settings;
  const cd = (p: Partial<ChartSettings["candle"]>) => onChange({ ...s, candle: { ...s.candle, ...p } });
  const st = (p: Partial<ChartSettings["status"]>) => onChange({ ...s, status: { ...s.status, ...p } });
  const sc = (p: Partial<ChartSettings["scale"]>) => onChange({ ...s, scale: { ...s.scale, ...p } });
  const cv = (p: Partial<ChartSettings["canvas"]>) => onChange({ ...s, canvas: { ...s.canvas, ...p } });

  const candleRow = (label: string, onKey: "bodyOn" | "borderOn" | "wickOn", up: "upBody" | "upBorder" | "upWick", down: "downBody" | "downBorder" | "downWick") => (
    <div className="pcs-row">
      <TickOption checked={s.candle[onKey]} onChange={(v) => cd({ [onKey]: v })}>{label}</TickOption>
      <div className="pcs-ctl">
        <ProColorField label={`${label} · Up`} value={s.candle[up]} fallback={s.candle[up]} onChange={(v) => v && cd({ [up]: v })} />
        <ProColorField label={`${label} · Down`} value={s.candle[down]} fallback={s.candle[down]} onChange={(v) => v && cd({ [down]: v })} />
      </div>
    </div>
  );

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog pcs-dialog" role="dialog" aria-label="Chart settings">
        <div className="pc-dialog-head">
          <h3>Chart settings</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="pc-scroll-x">
          <SegmentedTabs<Tab>
            ariaLabel="Settings section"
            active={tab}
            onChange={setTab}
            options={[
              { value: "symbol", label: "Symbol" },
              { value: "status", label: "Status line" },
              { value: "scales", label: "Scales" },
              { value: "canvas", label: "Canvas" },
            ]}
          />
        </div>

        <div className="pcs-body">
          {tab === "symbol" && (
            <>
              <p className="pcs-head">Candles</p>
              {candleRow("Body", "bodyOn", "upBody", "downBody")}
              {candleRow("Border", "borderOn", "upBorder", "downBorder")}
              {candleRow("Wick", "wickOn", "upWick", "downWick")}
              <Row label="Line and bar color">
                <ProColorField label="Line color" value={s.lineColor} fallback={themeColors.accent} allowReset onChange={(v) => onChange({ ...s, lineColor: v })} />
              </Row>
              <Row label="Price precision">
                <select className="wsearch-newform-name trade-glass-field" value={s.precision === null ? "auto" : String(s.precision)} aria-label="Price precision"
                  onChange={(e) => onChange({ ...s, precision: e.target.value === "auto" ? null : Number(e.target.value) })}>
                  <option value="auto">{tr(`خودکار (${precisionAuto})`, `Auto (${precisionAuto})`)}</option>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </Row>
            </>
          )}

          {tab === "status" && (
            <div className="pcs-ticks">
              <TickOption checked={s.status.symbol} onChange={(v) => st({ symbol: v })}>Symbol and timeframe</TickOption>
              <TickOption checked={s.status.ohlc} onChange={(v) => st({ ohlc: v })}>Open, high, low, close</TickOption>
              <TickOption checked={s.status.change} onChange={(v) => st({ change: v })}>Price change</TickOption>
              <TickOption checked={s.status.volume} onChange={(v) => st({ volume: v })}>Volume</TickOption>
              <TickOption checked={s.status.indTitles} onChange={(v) => st({ indTitles: v })}>Indicator titles</TickOption>
              <TickOption checked={s.status.indValues} onChange={(v) => st({ indValues: v })}>Indicator values</TickOption>
            </div>
          )}

          {tab === "scales" && (
            <>
              <Row label="Price scale position">
                <SegmentedTabs<"right" | "left"> className="pcs-seg" ariaLabel="Price scale position" active={s.scale.side} onChange={(v) => sc({ side: v })}
                  options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
              </Row>
              <Row label="Scale mode">
                <SegmentedTabs<"auto" | "log" | "percent"> className="pcs-seg" ariaLabel="Scale mode" active={s.scale.mode} onChange={(v) => sc({ mode: v })}
                  options={[{ value: "auto", label: "Regular" }, { value: "log", label: "Log" }, { value: "percent", label: "Percent" }]} />
              </Row>
              <div className="pcs-ticks">
                <TickOption checked={s.scale.lastLabel} onChange={(v) => sc({ lastLabel: v })}>Last price label</TickOption>
                <TickOption checked={s.scale.closeTimer} onChange={(v) => sc({ closeTimer: v })}>Countdown to bar close</TickOption>
              </div>
            </>
          )}

          {tab === "canvas" && (
            <>
              <Row label="Background">
                <SegmentedTabs<"solid" | "gradient"> className="pcs-seg" ariaLabel="Background type" active={s.canvas.bgType} onChange={(v) => cv({ bgType: v })}
                  options={[{ value: "solid", label: "Solid" }, { value: "gradient", label: "Gradient" }]} />
                <ProColorField label="Background color" value={s.canvas.bg1} fallback={themeColors.bg} allowReset onChange={(v) => cv({ bg1: v })} />
                {s.canvas.bgType === "gradient" && <ProColorField label="Gradient second color" value={s.canvas.bg2} fallback={themeColors.bg} allowReset onChange={(v) => cv({ bg2: v })} />}
              </Row>
              <div className="pcs-row">
                <TickOption checked={s.canvas.vGrid} onChange={(v) => cv({ vGrid: v })}>Vertical grid lines</TickOption>
                <div className="pcs-ctl"><ProColorField label="Vertical grid color" value={s.canvas.vGridColor} fallback={themeColors.grid} allowReset onChange={(v) => cv({ vGridColor: v })} /></div>
              </div>
              <div className="pcs-row">
                <TickOption checked={s.canvas.hGrid} onChange={(v) => cv({ hGrid: v })}>Horizontal grid lines</TickOption>
                <div className="pcs-ctl"><ProColorField label="Horizontal grid color" value={s.canvas.hGridColor} fallback={themeColors.grid} allowReset onChange={(v) => cv({ hGridColor: v })} /></div>
              </div>
              <Row label="Crosshair">
                <SegmentedTabs<"solid" | "dashed" | "dotted"> className="pcs-seg" ariaLabel="Crosshair line style" active={s.canvas.crossStyle} onChange={(v) => cv({ crossStyle: v })}
                  options={[{ value: "solid", label: "Solid" }, { value: "dashed", label: "Dashed" }, { value: "dotted", label: "Dotted" }]} />
                <ProColorField label="Crosshair color" value={s.canvas.crossColor} fallback={themeColors.cross} allowReset onChange={(v) => cv({ crossColor: v })} />
              </Row>
              <Row label="Text">
                <ProColorField label="Text color" value={s.canvas.textColor} fallback={themeColors.text} allowReset onChange={(v) => cv({ textColor: v })} />
                <select className="wsearch-newform-name trade-glass-field pcs-size" value={s.canvas.fontSize} aria-label="Font size" onChange={(e) => cv({ fontSize: Number(e.target.value) })}>
                  {[10, 11, 12, 13, 14, 16].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </Row>
              <div className="pcs-ticks">
                <TickOption checked={s.canvas.watermark} onChange={(v) => cv({ watermark: v })}>Symbol and timeframe watermark</TickOption>
              </div>
            </>
          )}
        </div>

        <div className="pcs-foot">
          <button type="button" className="btn btn-outline btn-sm" onClick={onReset}>Reset</button>
          <span className="pc-grow" />
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>Done</button>
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}

export { DEFAULT_CHART_SETTINGS };
