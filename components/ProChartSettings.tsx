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
import { tr } from "@/lib/i18n";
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
        <ProColorField label={`${label} · ${tr("صعودی", "Up")}`} value={s.candle[up]} fallback={s.candle[up]} onChange={(v) => v && cd({ [up]: v })} />
        <ProColorField label={`${label} · ${tr("نزولی", "Down")}`} value={s.candle[down]} fallback={s.candle[down]} onChange={(v) => v && cd({ [down]: v })} />
      </div>
    </div>
  );

  const node = (
    <>
      <div className="modal-overlay open pc-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog pcs-dialog" role="dialog" aria-label={tr("تنظیمات چارت", "Chart settings")}>
        <div className="pc-dialog-head">
          <h3>{tr("تنظیمات چارت", "Chart settings")}</h3>
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button>
        </div>
        <div className="pc-scroll-x">
          <SegmentedTabs<Tab>
            ariaLabel={tr("بخش تنظیمات", "Settings section")}
            active={tab}
            onChange={setTab}
            options={[
              { value: "symbol", label: tr("نماد", "Symbol") },
              { value: "status", label: tr("خط وضعیت", "Status line") },
              { value: "scales", label: tr("مقیاس‌ها", "Scales") },
              { value: "canvas", label: tr("بوم", "Canvas") },
            ]}
          />
        </div>

        <div className="pcs-body">
          {tab === "symbol" && (
            <>
              <p className="pcs-head">{tr("کندل", "Candles")}</p>
              {candleRow(tr("بدنه", "Body"), "bodyOn", "upBody", "downBody")}
              {candleRow(tr("حاشیه", "Border"), "borderOn", "upBorder", "downBorder")}
              {candleRow(tr("سایه", "Wick"), "wickOn", "upWick", "downWick")}
              <Row label={tr("رنگ خط و میله", "Line and bar color")}>
                <ProColorField label={tr("رنگ خط", "Line color")} value={s.lineColor} fallback={themeColors.accent} allowReset onChange={(v) => onChange({ ...s, lineColor: v })} />
              </Row>
              <Row label={tr("دقت قیمت", "Price precision")}>
                <select className="wsearch-newform-name trade-glass-field" value={s.precision === null ? "auto" : String(s.precision)} aria-label={tr("دقت قیمت", "Price precision")}
                  onChange={(e) => onChange({ ...s, precision: e.target.value === "auto" ? null : Number(e.target.value) })}>
                  <option value="auto">{tr(`خودکار (${precisionAuto})`, `Auto (${precisionAuto})`)}</option>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </Row>
            </>
          )}

          {tab === "status" && (
            <div className="pcs-ticks">
              <TickOption checked={s.status.symbol} onChange={(v) => st({ symbol: v })}>{tr("نام نماد و تایم‌فریم", "Symbol and timeframe")}</TickOption>
              <TickOption checked={s.status.ohlc} onChange={(v) => st({ ohlc: v })}>{tr("باز، بالا، پایین، بسته", "Open, high, low, close")}</TickOption>
              <TickOption checked={s.status.change} onChange={(v) => st({ change: v })}>{tr("تغییر قیمت", "Price change")}</TickOption>
              <TickOption checked={s.status.volume} onChange={(v) => st({ volume: v })}>{tr("حجم", "Volume")}</TickOption>
              <TickOption checked={s.status.indTitles} onChange={(v) => st({ indTitles: v })}>{tr("عنوان شاخص‌ها", "Indicator titles")}</TickOption>
              <TickOption checked={s.status.indValues} onChange={(v) => st({ indValues: v })}>{tr("مقدار شاخص‌ها", "Indicator values")}</TickOption>
            </div>
          )}

          {tab === "scales" && (
            <>
              <Row label={tr("جای مقیاس قیمت", "Price scale position")}>
                <SegmentedTabs<"right" | "left"> className="pcs-seg" ariaLabel={tr("جای مقیاس قیمت", "Price scale position")} active={s.scale.side} onChange={(v) => sc({ side: v })}
                  options={[{ value: "left", label: tr("چپ", "Left") }, { value: "right", label: tr("راست", "Right") }]} />
              </Row>
              <Row label={tr("نوع مقیاس", "Scale mode")}>
                <SegmentedTabs<"auto" | "log" | "percent"> className="pcs-seg" ariaLabel={tr("نوع مقیاس", "Scale mode")} active={s.scale.mode} onChange={(v) => sc({ mode: v })}
                  options={[{ value: "auto", label: tr("عادی", "Regular") }, { value: "log", label: tr("لگاریتمی", "Log") }, { value: "percent", label: tr("درصدی", "Percent") }]} />
              </Row>
              <div className="pcs-ticks">
                <TickOption checked={s.scale.lastLabel} onChange={(v) => sc({ lastLabel: v })}>{tr("برچسب آخرین قیمت", "Last price label")}</TickOption>
                <TickOption checked={s.scale.closeTimer} onChange={(v) => sc({ closeTimer: v })}>{tr("شمارش معکوس تا بسته‌شدن کندل", "Countdown to bar close")}</TickOption>
              </div>
            </>
          )}

          {tab === "canvas" && (
            <>
              <Row label={tr("پس‌زمینه", "Background")}>
                <SegmentedTabs<"solid" | "gradient"> className="pcs-seg" ariaLabel={tr("نوع پس‌زمینه", "Background type")} active={s.canvas.bgType} onChange={(v) => cv({ bgType: v })}
                  options={[{ value: "solid", label: tr("ساده", "Solid") }, { value: "gradient", label: tr("گرادیان", "Gradient") }]} />
                <ProColorField label={tr("رنگ پس‌زمینه", "Background color")} value={s.canvas.bg1} fallback={themeColors.bg} allowReset onChange={(v) => cv({ bg1: v })} />
                {s.canvas.bgType === "gradient" && <ProColorField label={tr("رنگ دوم گرادیان", "Gradient second color")} value={s.canvas.bg2} fallback={themeColors.bg} allowReset onChange={(v) => cv({ bg2: v })} />}
              </Row>
              <div className="pcs-row">
                <TickOption checked={s.canvas.vGrid} onChange={(v) => cv({ vGrid: v })}>{tr("خطوط شبکه‌ی عمودی", "Vertical grid lines")}</TickOption>
                <div className="pcs-ctl"><ProColorField label={tr("رنگ شبکه‌ی عمودی", "Vertical grid color")} value={s.canvas.vGridColor} fallback={themeColors.grid} allowReset onChange={(v) => cv({ vGridColor: v })} /></div>
              </div>
              <div className="pcs-row">
                <TickOption checked={s.canvas.hGrid} onChange={(v) => cv({ hGrid: v })}>{tr("خطوط شبکه‌ی افقی", "Horizontal grid lines")}</TickOption>
                <div className="pcs-ctl"><ProColorField label={tr("رنگ شبکه‌ی افقی", "Horizontal grid color")} value={s.canvas.hGridColor} fallback={themeColors.grid} allowReset onChange={(v) => cv({ hGridColor: v })} /></div>
              </div>
              <Row label={tr("نشانگر (کراس‌هیر)", "Crosshair")}>
                <SegmentedTabs<"solid" | "dashed" | "dotted"> className="pcs-seg" ariaLabel={tr("سبک خط نشانگر", "Crosshair line style")} active={s.canvas.crossStyle} onChange={(v) => cv({ crossStyle: v })}
                  options={[{ value: "solid", label: tr("ساده", "Solid") }, { value: "dashed", label: tr("خط‌چین", "Dashed") }, { value: "dotted", label: tr("نقطه‌چین", "Dotted") }]} />
                <ProColorField label={tr("رنگ نشانگر", "Crosshair color")} value={s.canvas.crossColor} fallback={themeColors.cross} allowReset onChange={(v) => cv({ crossColor: v })} />
              </Row>
              <Row label={tr("متن", "Text")}>
                <ProColorField label={tr("رنگ متن", "Text color")} value={s.canvas.textColor} fallback={themeColors.text} allowReset onChange={(v) => cv({ textColor: v })} />
                <select className="wsearch-newform-name trade-glass-field pcs-size" value={s.canvas.fontSize} aria-label={tr("اندازه‌ی متن", "Font size")} onChange={(e) => cv({ fontSize: Number(e.target.value) })}>
                  {[10, 11, 12, 13, 14, 16].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </Row>
              <div className="pcs-ticks">
                <TickOption checked={s.canvas.watermark} onChange={(v) => cv({ watermark: v })}>{tr("نشان نماد و تایم‌فریم پشت چارت", "Symbol and timeframe watermark")}</TickOption>
              </div>
            </>
          )}
        </div>

        <div className="pcs-foot">
          <button type="button" className="btn btn-outline btn-sm" onClick={onReset}>{tr("پیش‌فرض", "Reset")}</button>
          <span className="pc-grow" />
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>{tr("تمام", "Done")}</button>
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}

export { DEFAULT_CHART_SETTINGS };
