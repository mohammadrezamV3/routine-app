"use client";

// اندیکاتورهای سفارشی (Arion Script) روی چارت حرفه‌ای: فهرست فعال (localStorage)، اجرای اسکریپت روی کندل‌های
// چارت (با تغییر داده دوباره، throttle)، و رسم: overlay روی پنل اصلی، غیر overlay در پنل جدا؛ hline = خط قیمت،
// plotshape = مارکر. اجرا روی ترد اصلی با try/catch (مفسر خودش سقف بودجه داره).
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { IPriceLine, ISeriesApi, SeriesType, UTCTimestamp } from "lightweight-charts";
import type { ProChartApi } from "./ProChart";
import { parseScript, runScript, type ScriptError, type ScriptInput } from "@/lib/indicatorScript";
import type { ParseResult, RunResult } from "@/lib/indicatorScript";
import type { Candle } from "@/lib/marketData/types";
import { INDICATOR_COLORS } from "@/lib/proChart/state";
import { activeReducer, candleSignature, loadActive, newActiveId, saveActive, type ActiveInd, type InputVals } from "@/lib/proScript/activeList";

export const PREVIEW_ID = "__preview__";

export type AddSource = { indId?: string; name: string; source: string; overlay?: boolean; authorName?: string; inputs?: InputVals };
export type CustomIndicatorsApi = {
  active: ActiveInd[];
  /** پیش‌نمایش موقت (ذخیره نمی‌شه) */
  previewItem: ActiveInd | null;
  /** خطای اجرای هر اندیکاتور فعال (کلید = id نمونه) */
  runErrors: Record<string, string>;
  add: (src: AddSource) => string;
  remove: (id: string) => void;
  update: (id: string, inputs: InputVals) => void;
  toggleHidden: (id: string) => void;
  /** وقتی اندیکاتور ذخیره‌شده ویرایش شد، نمونه‌های فعالش هم عوض بشن */
  syncSaved: (indId: string, name: string, source: string, overlay: boolean) => void;
  preview: (source: string, inputs: InputVals) => { ok: true } | { ok: false; message: string };
  clearPreview: () => void;
};

const parseCache = new Map<string, ParseResult>();
export function parseCached(src: string): ParseResult {
  const hit = parseCache.get(src);
  if (hit) return hit;
  let r: ParseResult;
  try { r = parseScript(src); } catch { r = { ok: false, errors: [{ line: 1, col: 1, code: "internal", message: "Script can't be read" }] }; }
  if (parseCache.size > 40) parseCache.clear();
  parseCache.set(src, r);
  return r;
}

export function defaultInputs(inputs: ScriptInput[]): InputVals {
  const v: InputVals = {};
  for (const i of inputs) v[i.key] = i.default;
  return v;
}

const errText = (e: ScriptError[]) => (e[0] ? `${e[0].line}:${e[0].col} ${e[0].message}` : "Couldn't run");

function runItem(it: ActiveInd, candles: Candle[]): RunResult {
  const p = parseCached(it.source);
  if (!p.ok) return { ok: false, errors: p.errors };
  try { return runScript(p, candles, { ...defaultInputs(p.meta.inputs), ...it.inputs }); }
  catch { return { ok: false, errors: [{ line: 1, col: 1, code: "internal", message: "The script failed to run" }] }; }
}

type Drawn = { series: ISeriesApi<SeriesType>[]; lines: { s: ISeriesApi<SeriesType>; l: IPriceLine }[]; markers: { detach: () => void }[] };

export function useCustomIndicators(api: ProChartApi | null): CustomIndicatorsApi {
  const [active, dispatch] = useReducer(activeReducer, [] as ActiveInd[]);
  const [loaded, setLoaded] = useState(false);
  const [previewItem, setPreviewItem] = useState<ActiveInd | null>(null);
  const [runErrors, setRunErrors] = useState<Record<string, string>>({});
  const [tick, setTick] = useState(0);
  const drawn = useRef<Drawn>({ series: [], lines: [], markers: [] });
  const sigRef = useRef("");
  const mainRef = useRef<unknown>(null);

  // خواندن بعد از mount (هیدریشن امن)
  useEffect(() => { dispatch({ type: "replace", list: loadActive() }); setLoaded(true); }, []);
  useEffect(() => { if (loaded) saveActive(active); }, [active, loaded]);

  const add = useCallback((src: AddSource) => {
    const id = newActiveId();
    const p = parseCached(src.source);
    dispatch({
      type: "add",
      item: {
        id, indId: src.indId, name: src.name, source: src.source,
        overlay: src.overlay ?? (p.ok ? p.meta.overlay : false),
        inputs: src.inputs ?? (p.ok ? defaultInputs(p.meta.inputs) : {}), hidden: false, authorName: src.authorName,
      },
    });
    return id;
  }, []);
  const remove = useCallback((id: string) => dispatch({ type: "remove", id }), []);
  const update = useCallback((id: string, inputs: InputVals) => dispatch({ type: "inputs", id, inputs }), []);
  const toggleHidden = useCallback((id: string) => dispatch({ type: "hidden", id }), []);
  const syncSaved = useCallback((indId: string, name: string, source: string, overlay: boolean) => dispatch({ type: "source", indId, name, source, overlay }), []);

  const preview = useCallback((source: string, inputs: InputVals): { ok: true } | { ok: false; message: string } => {
    const p = parseCached(source);
    if (!p.ok) return { ok: false, message: errText(p.errors) };
    setPreviewItem({ id: PREVIEW_ID, name: p.meta.name, source, overlay: p.meta.overlay, inputs, hidden: false });
    return { ok: true };
  }, []);
  const clearPreview = useCallback(() => setPreviewItem(null), []);

  // نظارت بر تغییر داده/سری اصلی/پنل‌ها: هر 1.2 ثانیه امضا رو می‌سنجه
  const idleRef = useRef(true);
  useEffect(() => {
    if (!api) return;
    const t = setInterval(() => {
      // no active / preview scripts and nothing drawn: nothing to keep in sync (saves a signature pass over all candles every tick)
      if (idleRef.current && !drawn.current.series.length && !drawn.current.lines.length && !drawn.current.markers.length) return;
      let bad = false;
      try {
        const sig = candleSignature(api.getCandles());
        const main = api.getMainSeries();
        if (sig !== sigRef.current || main !== mainRef.current) bad = true;
        if (!bad) for (const s of drawn.current.series) { try { s.getPane(); } catch { bad = true; break; } }
      } catch { /* */ }
      if (bad) setTick((x) => x + 1);
    }, 1200);
    return () => clearInterval(t);
  }, [api]);

  const items = useMemo(() => (previewItem ? [...active, previewItem] : active), [active, previewItem]);
  idleRef.current = items.length === 0;

  // رسم (با debounce کوتاه تا تغییرهای پشت‌سرهم یک بار اجرا بشن)
  useEffect(() => {
    if (!api) return;
    let dead = false;
    const timer = setTimeout(async () => {
      const lw = await import("lightweight-charts");
      if (dead) return;
      const { chart } = api;
      clearDrawn(chart, drawn.current);
      const candles = api.getCandles();
      sigRef.current = candleSignature(candles);
      mainRef.current = api.getMainSeries();
      const main = api.getMainSeries();
      const errs: Record<string, string> = {};
      if (!candles.length) { setRunErrors(errs); return; }
      let ci = 0;
      const markerAcc: { time: UTCTimestamp; position: "aboveBar" | "belowBar"; shape: "arrowUp" | "arrowDown"; color: string; text?: string }[] = [];
      for (const it of items) {
        if (it.hidden) continue;
        const res = runItem(it, candles);
        if (!res.ok) { errs[it.id] = errText(res.errors); continue; }
        const overlay = res.overlay;
        const paneIdx = overlay ? 0 : chart.panes().length;
        let first: ISeriesApi<SeriesType> | null = null;
        res.plots.forEach((pl, pi) => {
          const color = pl.color || INDICATOR_COLORS[(ci + pi) % INDICATOR_COLORS.length];
          const style = pl.style ?? (pl.histogram ? "histogram" : "line");
          const common = { lastValueVisible: !overlay, priceLineVisible: false, crosshairMarkerVisible: false } as const;
          let s: ISeriesApi<SeriesType>;
          if (style === "histogram") s = chart.addSeries(lw.HistogramSeries, { ...common, color }, paneIdx) as ISeriesApi<SeriesType>;
          else if (style === "area") s = chart.addSeries(lw.AreaSeries, { ...common, lineColor: color, topColor: `${color}55`, bottomColor: `${color}00`, lineWidth: 2 }, paneIdx) as ISeriesApi<SeriesType>;
          else if (style === "dots") s = chart.addSeries(lw.LineSeries, { ...common, color, lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2.5 }, paneIdx) as ISeriesApi<SeriesType>;
          else s = chart.addSeries(lw.LineSeries, { ...common, color, lineWidth: (overlay ? 2 : 1.5) as 1 | 2 }, paneIdx) as ISeriesApi<SeriesType>;
          const data: { time: UTCTimestamp; value: number }[] = [];
          for (let i = 0; i < candles.length; i++) { const v = pl.values[i]; if (v != null && Number.isFinite(v)) data.push({ time: candles[i].time as UTCTimestamp, value: v }); }
          s.setData(data as never);
          drawn.current.series.push(s);
          if (!first) first = s;
        });
        ci += res.plots.length;
        if (first) {
          for (const lv of res.levels) {
            try { drawn.current.lines.push({ s: first, l: (first as ISeriesApi<SeriesType>).createPriceLine({ price: lv, color: "#9ca3af", lineStyle: lw.LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" }) }); } catch { /* */ }
          }
        }
        for (const sh of res.shapes) {
          const above = sh.location === "above";
          const color = sh.color || (above ? "#ef4444" : "#22c55e");
          for (let i = 0; i < candles.length; i++) {
            if (sh.points[i]) markerAcc.push({ time: candles[i].time as UTCTimestamp, position: above ? "aboveBar" : "belowBar", shape: above ? "arrowDown" : "arrowUp", color });
          }
        }
        if (!overlay && paneIdx > 0) { try { chart.panes()[paneIdx]?.setStretchFactor(0.32); } catch { /* */ } }
      }
      if (markerAcc.length && main) {
        markerAcc.sort((a, b) => a.time - b.time);
        try { drawn.current.markers.push(lw.createSeriesMarkers(main as never, markerAcc as never)); } catch { /* */ }
      }
      setRunErrors(errs);
    }, 250);
    return () => { dead = true; clearTimeout(timer); };
  }, [api, items, tick]);

  // پاکسازی موقع جدا شدن
  useEffect(() => () => { if (api) clearDrawn(api.chart, drawn.current); }, [api]);

  return { active, previewItem, runErrors, add, remove, update, toggleHidden, syncSaved, preview, clearPreview };
}

function clearDrawn(chart: ProChartApi["chart"], d: Drawn) {
  for (const m of d.markers) { try { m.detach(); } catch { /* */ } }
  for (const x of d.lines) { try { x.s.removePriceLine(x.l); } catch { /* */ } }
  for (const s of d.series) { try { chart.removeSeries(s); } catch { /* */ } }
  d.markers = []; d.lines = []; d.series = [];
  // پنل‌های خالی‌مونده (ساخته‌ی ما) پاک بشن؛ پنل اصلی هیچ‌وقت
  try {
    for (let i = chart.panes().length - 1; i > 0; i--) {
      const p = chart.panes()[i];
      if (p.getSeries().length === 0) chart.removePane(i);
    }
  } catch { /* */ }
}
