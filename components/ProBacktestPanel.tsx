"use client";

// تب «بک‌تست» پنل پایین چارت حرفه‌ای: سازنده‌ی بدون کد، اجرای غیرمسدودکننده، آمار، منحنی موجودی، جدول معاملات و علامت روی چارت.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSeriesMarkers, type ISeriesMarkersPluginApi, type SeriesMarker, type Time, type UTCTimestamp } from "lightweight-charts";
import { Plus, X, Play, Save, Trash2, Eye, EyeOff, ChevronDown } from "lucide-react";
import "./pro-panels.css";
import { SegmentedTabs } from "./SegmentedTabs";
import { NumberInput } from "./NumberInput";
import { Spinner } from "./Spinner";
import type { ProChartApi } from "./ProChart";
import { BT_PRESETS } from "@/lib/backtest/presets";
import { INDICATOR_META, INDICATOR_ORDER, type IndicatorCategory } from "@/lib/indicators/meta";
import { runBacktestAsync } from "@/lib/proPanels/btRunner";
import {
  COMPARATORS, COND_GROUPS, MAX_BT_STRATEGIES, MAX_CONDITIONS_PER_GROUP, blankCondition, comparatorText, draftToStrategy, emptyDraft,
  indicatorOperand, loadSavedStrategies, persistStrategies, strategyToDraft, upsertStrategy,
  type CondDraft, type CondGroup, type OperandDraft, type StrategyDraft,
} from "@/lib/proPanels/btBuilder";
import { TF_SECONDS, type BtResult, type BtStrategy, type BtTrade, type IndicatorKind } from "@/lib/marketData/types";
import { tr } from "@/lib/proChart/en";

const SKIP_KINDS = new Set<string>(["volume", "zigzag", "pivots", "fractals"]);
const KINDS = INDICATOR_ORDER.filter((k) => INDICATOR_META[k] && !SKIP_KINDS.has(k));
const CATEGORIES: IndicatorCategory[] = ["trend", "momentum", "volatility", "volume", "bands", "other"];
const catLabel = (c: IndicatorCategory) => ({
  trend: "Trend", momentum: "Momentum", volatility: "Volatility",
  volume: "Volume", bands: "Bands & channels", other: "Other",
}[c]);
const groupLabel = (g: CondGroup) => ({
  longEntry: "Long entry", shortEntry: "Short entry",
  longExit: "Long exit", shortExit: "Short exit",
}[g]);
const f2 = (v: number | null, d = 2) => (v === null || !Number.isFinite(v) ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const reasonText = (r: BtTrade["reason"]) => ({ sl: "Stop", tp: "Target", exit: "Exit rule", reverse: "Reversal", end: "End of data" }[r]);

// مقدار یکتای select برای نوع طرف شرط
const opKey = (o: OperandDraft) => (o.type === "price" ? `p:${o.field}` : o.type === "value" ? "v" : `i:${o.kind}`);
function opFromKey(k: string, prev: OperandDraft): OperandDraft {
  if (k === "v") return prev.type === "value" ? prev : { type: "value", value: "0" };
  if (k.startsWith("p:")) return { type: "price", field: k.slice(2) as "close" };
  const kind = k.slice(2) as IndicatorKind;
  return prev.type === "indicator" && prev.kind === kind ? prev : indicatorOperand(kind);
}

function OperandEditor({ o, onChange }: { o: OperandDraft; onChange: (o: OperandDraft) => void }) {
  const meta = o.type === "indicator" ? INDICATOR_META[o.kind] : null;
  return (
    <div className="pp-operand">
      <select className="wsearch-newform-name trade-glass-field" value={opKey(o)} aria-label="Type" onChange={(e) => onChange(opFromKey(e.target.value, o))}>
        <optgroup label="Price">
          <option value="p:close">Close</option><option value="p:open">Open</option>
          <option value="p:high">High</option><option value="p:low">Low</option>
        </optgroup>
        <option value="v">Value</option>
        {CATEGORIES.map((c) => {
          const ks = KINDS.filter((k) => INDICATOR_META[k].category === c);
          return ks.length ? (
            <optgroup key={c} label={catLabel(c)}>
              {ks.map((k) => <option key={k} value={`i:${k}`} title={[INDICATOR_META[k].description, INDICATOR_META[k].author].filter(Boolean).join(" · ")}>{INDICATOR_META[k].label}</option>)}
            </optgroup>
          ) : null;
        })}
      </select>
      {o.type === "value" && <NumberInput className="wsearch-newform-name trade-glass-field pp-num" decimal limit="btValue" value={o.value} onChange={(v) => onChange({ type: "value", value: v })} />}
      {o.type === "indicator" && meta && (
        <>
          {Object.keys(o.params).map((k) => (
            <label key={k} className="pp-param"><span>{meta.paramLabels[k] ?? k}</span>
              <NumberInput className="wsearch-newform-name trade-glass-field pp-num" decimal limit="btParam" value={o.params[k]} onChange={(v) => onChange({ ...o, params: { ...o.params, [k]: v } })} />
            </label>
          ))}
          {meta.outputs.length > 1 && (
            <select className="wsearch-newform-name trade-glass-field" value={o.output} aria-label="Output" onChange={(e) => onChange({ ...o, output: e.target.value })}>
              {meta.outputs.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select>
          )}
        </>
      )}
    </div>
  );
}

function CondGroupEditor({ g, list, onChange }: { g: CondGroup; list: CondDraft[]; onChange: (l: CondDraft[]) => void }) {
  const upd = (id: string, p: Partial<CondDraft>) => onChange(list.map((c) => (c.id === id ? { ...c, ...p } : c)));
  return (
    <div className="pp-group">
      <div className="pp-group-head">
        <b>{groupLabel(g)}</b>
        <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Add condition" disabled={list.length >= MAX_CONDITIONS_PER_GROUP} onClick={() => onChange([...list, blankCondition()])}><Plus size={15} /></button>
      </div>
      {list.length === 0 && <p className="pp-empty">{g.endsWith("Exit") ? "None: closes on stop/target or opposite signal" : "No conditions"}</p>}
      {list.map((c, i) => (
        <div key={c.id} className="pp-cond">
          {i > 0 && <span className="pp-and">AND</span>}
          <OperandEditor o={c.left} onChange={(left) => upd(c.id, { left })} />
          <select className="wsearch-newform-name trade-glass-field pp-op" value={c.op} aria-label="Operator" onChange={(e) => upd(c.id, { op: e.target.value as CondDraft["op"] })}>
            {COMPARATORS.map((o) => <option key={o} value={o}>{comparatorText(o)}</option>)}
          </select>
          <OperandEditor o={c.right} onChange={(right) => upd(c.id, { right })} />
          <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Remove condition" onClick={() => onChange(list.filter((x) => x.id !== c.id))}><X size={15} /></button>
        </div>
      ))}
    </div>
  );
}

function EquityCurve({ eq }: { eq: BtResult["equity"] }) {
  if (eq.length < 2) return null;
  const W = 300, H = 90;
  const vs = eq.map((e) => e.value);
  const lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const pts = eq.map((e, i) => `${((i / (eq.length - 1)) * W).toFixed(1)},${(H - 4 - ((e.value - lo) / span) * (H - 8)).toFixed(1)}`).join(" ");
  const up = eq[eq.length - 1].value >= eq[0].value;
  return (
    <svg className="pp-equity" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Equity curve">
      <polyline points={pts} fill="none" strokeWidth="1.6" vectorEffect="non-scaling-stroke" className={up ? "is-up" : "is-down"} />
    </svg>
  );
}

type SortKey = "entryTime" | "pnl" | "pips";

export default function ProBacktestPanel({ api }: { api: ProChartApi | null }) {
  const [draft, setDraft] = useState<StrategyDraft>(emptyDraft);
  const [presetId, setPresetId] = useState("");
  const [saved, setSaved] = useState<BtStrategy[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<{ r: BtResult; count: number; from: number; to: number; digits: number } | null>(null);
  const [showMarks, setShowMarks] = useState(true);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "entryTime", dir: 1 });
  const [openBuilder, setOpenBuilder] = useState(true);
  const markersRef = useRef<{ plugin: ISeriesMarkersPluginApi<Time>; series: unknown } | null>(null);
  const runSeq = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setSaved(loadSavedStrategies()); }, []);
  const patch = (p: Partial<StrategyDraft>) => setDraft((d) => ({ ...d, ...p }));
  const load = (s: BtStrategy) => { setDraft(strategyToDraft(s)); setResult(null); setError(null); };

  // علامت‌ها روی چارت
  const clearMarks = useCallback(() => {
    const m = markersRef.current;
    if (m) { try { m.plugin.detach(); } catch { /* سری از بین رفته */ } markersRef.current = null; }
  }, []);
  useEffect(() => {
    clearMarks();
    const series = api?.getMainSeries();
    if (!result || !showMarks || !series) return;
    const marks: SeriesMarker<Time>[] = [];
    for (const t of result.r.trades) {
      marks.push({ time: t.entryTime as UTCTimestamp, position: t.side === "long" ? "belowBar" : "aboveBar", shape: t.side === "long" ? "arrowUp" : "arrowDown", color: t.side === "long" ? "#22c55e" : "#ef4444", text: t.side === "long" ? "B" : "S" });
      marks.push({ time: t.exitTime as UTCTimestamp, position: t.side === "long" ? "aboveBar" : "belowBar", shape: "circle", color: t.pnl >= 0 ? "#22c55e" : "#ef4444", text: t.pnl.toFixed(0) });
    }
    marks.sort((a, b) => (a.time as number) - (b.time as number));
    try { markersRef.current = { plugin: createSeriesMarkers(series, marks), series }; } catch { /* */ }
    return clearMarks;
  }, [api, result, showMarks, clearMarks]);

  const run = async () => {
    setError(null); setNote(null);
    if (!api) { setError("The chart isn't ready yet"); return; }
    const built = draftToStrategy(draft);
    if (!built.ok) { setError(built.error); return; }
    const candles = api.getCandles();
    const sym = api.getSymbol();
    if (candles.length < 30 || !sym) { setError("Not enough candles on the chart"); return; }
    const my = ++runSeq.current;
    setRunning(true);
    try {
      const r = await runBacktestAsync(candles, built.value, { pip: sym.pip, digits: sym.digits });
      if (runSeq.current !== my) return;
      setResult({ r, count: candles.length, from: candles[0].time, to: candles[candles.length - 1].time, digits: sym.digits });
      if ((rootRef.current?.clientWidth ?? 0) < 860) setOpenBuilder(false);
      if (r.stats.trades === 0) setNote("No trades on these candles. Loosen the rules or load more history.");
    } catch { if (runSeq.current === my) setError("Couldn't run the backtest"); }
    finally { if (runSeq.current === my) setRunning(false); }
  };

  const save = () => {
    setError(null);
    const built = draftToStrategy(draft);
    if (!built.ok) { setError(built.error); return; }
    const next = upsertStrategy(saved, built.value);
    if (!next) { setError(tr(`حداکثر ${MAX_BT_STRATEGIES} استراتژی ذخیره می‌شه`, `You can save up to ${MAX_BT_STRATEGIES} strategies`)); return; }
    if (!persistStrategies(next)) { setError("Couldn't save on this device"); return; }
    setSaved(next); setNote("Saved");
  };
  const removeSaved = (name: string) => { const next = saved.filter((s) => s.name !== name); persistStrategies(next); setSaved(next); };

  const goTo = (t: BtTrade) => {
    if (!api) return;
    const span = TF_SECONDS[api.getTimeframe()] * 40;
    try { api.chart.timeScale().setVisibleRange({ from: (t.entryTime - span) as UTCTimestamp, to: (t.exitTime + span) as UTCTimestamp }); } catch { /* خارج از بازه */ }
  };

  const rows = useMemo(() => {
    if (!result) return [];
    return [...result.r.trades].sort((a, b) => (a[sort.key] - b[sort.key]) * sort.dir);
  }, [result, sort]);
  const th = (key: SortKey, label: string) => (
    <th><button type="button" className="pp-th" onClick={() => setSort((s) => (s.key === key ? { key, dir: (-s.dir) as 1 | -1 } : { key, dir: 1 }))}>{label}{sort.key === key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</button></th>
  );
  const st = result?.r.stats;
  const tiles: [string, string, string?][] = st ? [
    ["Net profit", f2(st.netProfit), st.netProfit >= 0 ? "pos" : "neg"],
    ["Net %", f2(st.netProfitPct) + "%", st.netProfitPct >= 0 ? "pos" : "neg"],
    ["Trades", String(st.trades)],
    ["Win rate", f2(st.winRate, 1) + "%"],
    ["Profit factor", f2(st.profitFactor)],
    ["Max drawdown", `${f2(st.maxDrawdown)} (${f2(st.maxDrawdownPct, 1)}%)`, "neg"],
    ["Expectancy", f2(st.expectancy), st.expectancy >= 0 ? "pos" : "neg"],
    ["Sharpe", f2(st.sharpe)],
  ] : [];

  const showLong = draft.direction !== "short";
  const showShort = draft.direction !== "long";
  const stopRow = (label: string, key: "sl" | "tp", modes: string[]) => (
    <div className="pp-field"><span>{label}</span>
      <div className="pp-row">
        <select className="wsearch-newform-name trade-glass-field" value={draft[key].mode} onChange={(e) => patch({ [key]: { ...draft[key], mode: e.target.value as "none" } })}>
          <option value="none">None</option>
          {modes.map((m) => <option key={m} value={m}>{({ pips: "Pips", percent: "Percent", atr: "ATR multiple", rr: "Risk/reward" } as Record<string, string>)[m]}</option>)}
        </select>
        {draft[key].mode !== "none" && <NumberInput className="wsearch-newform-name trade-glass-field pp-num" decimal limit="btStop" value={draft[key].value} onChange={(v) => patch({ [key]: { ...draft[key], value: v } })} />}
      </div>
    </div>
  );

  return (
    <div className="pp-panel pp-bt" ref={rootRef}>
      <div className="pp-toolbar">
        <select className="wsearch-newform-name trade-glass-field" value={presetId} aria-label="Preset"
          onChange={(e) => { const id = e.target.value; setPresetId(id); const p = BT_PRESETS.find((x) => x.id === id); if (p) load(p.build()); }}>
          <option value="">Preset strategy…</option>
          {BT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        {saved.length > 0 && (
          <select className="wsearch-newform-name trade-glass-field" value="" aria-label="Saved" onChange={(e) => { const s = saved.find((x) => x.name === e.target.value); if (s) load(s); }}>
            <option value="">Saved…</option>
            {saved.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </select>
        )}
        <span className="pp-grow" />
        <button type="button" className="btn btn-tonal btn-sm" onClick={save}><Save size={14} />Save</button>
        <button type="button" className={`btn btn-primary btn-sm ${running ? "is-loading" : ""}`} disabled={running} onClick={run}>{running ? <Spinner size={14} /> : <Play size={14} />}{"Run"}</button>
      </div>
      {error && <p className="pp-err" role="alert">{error}</p>}
      {note && !error && <p className="pp-note">{note}</p>}
      {api && <p className="pp-note">{tr(`روی ${api.getCandles().length} کندل فعلی چارت اجرا می‌شه. برای تاریخچه‌ی بیشتر چارت رو به عقب بکش تا بارگذاری بشه و دوباره اجرا کن.`, `Runs on the ${api.getCandles().length} candles currently loaded. Scroll the chart back to load more history, then run again.`)}</p>}

      <div className="pp-bt-cols">
        <section className="pp-bt-set" aria-label="Strategy settings">
          <button type="button" className="pp-sec-head" aria-expanded={openBuilder} onClick={() => setOpenBuilder((o) => !o)}>
            <b>Strategy</b>
            <ChevronDown size={15} className={openBuilder ? "" : "is-closed"} aria-hidden />
          </button>
        {openBuilder && (
        <div className="pp-builder">
          <div className="pp-row pp-wrap">
            <input className="wsearch-newform-name trade-glass-field" maxLength={60} value={draft.name} placeholder="Strategy name" onChange={(e) => patch({ name: e.target.value })} />
            <SegmentedTabs className="pp-seg" ariaLabel="Direction" active={draft.direction} onChange={(v) => patch({ direction: v })}
              options={[{ value: "long", label: "Long" }, { value: "short", label: "Short" }, { value: "both", label: "Both" }]} />
          </div>
          {COND_GROUPS.filter((g) => (g.startsWith("long") ? showLong : showShort)).map((g) => (
            <CondGroupEditor key={g} g={g} list={draft[g]} onChange={(l) => patch({ [g]: l } as Partial<StrategyDraft>)} />
          ))}
          <div className="pp-grid">
            {stopRow("Stop loss", "sl", ["pips", "percent", "atr"])}
            {stopRow("Take profit", "tp", ["pips", "percent", "atr", "rr"])}
            <div className="pp-field"><span>Sizing</span>
              <div className="pp-row pp-wrap">
                <SegmentedTabs className="pp-seg" ariaLabel="Sizing" active={draft.sizingMode} onChange={(v) => patch({ sizingMode: v })}
                  options={[{ value: "riskPercent", label: "Risk %" }, { value: "fixedLots", label: "Lots" }]} />
                <NumberInput className="wsearch-newform-name trade-glass-field pp-num" decimal limit={draft.sizingMode === "riskPercent" ? "riskPercent" : "btSize"} value={draft.sizingValue} onChange={(v) => patch({ sizingValue: v })} />
              </div>
            </div>
            <label className="pp-field"><span>Initial balance</span><NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="btBalance" value={draft.balance} onChange={(v) => patch({ balance: v })} /></label>
            <label className="pp-field"><span>Commission / lot</span><NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="btCommission" value={draft.commission} onChange={(v) => patch({ commission: v })} /></label>
            <label className="pp-field"><span>Spread (pips)</span><NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="btSpread" value={draft.spread} onChange={(v) => patch({ spread: v })} /></label>
          </div>
          {saved.length > 0 && (
            <div className="pp-saved">
              {saved.map((s) => (
                <span key={s.name} className="pp-chip">{s.name}<button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Delete" onClick={() => removeSaved(s.name)}><Trash2 size={13} /></button></span>
              ))}
            </div>
          )}
        </div>
      )}
        </section>
        <section className="pp-bt-res" aria-label="Results">
          {!result && <p className="pp-empty pp-bt-hint">Set up a strategy and press Run to see stats, the equity curve and trades here.</p>}
      {result && st && (
        <div className="pp-results">
          <div className="pp-tiles">
            {tiles.map(([l, v, tone]) => <div key={l} className={`pp-tile ${tone ? "is-" + tone : ""}`}><small>{l}</small><b dir="ltr">{v}</b></div>)}
          </div>
          <div className="pp-row pp-between">
            <EquityCurve eq={result.r.equity} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowMarks((s) => !s)}>{showMarks ? <EyeOff size={14} /> : <Eye size={14} />}{showMarks ? "Hide markers" : "Show markers"}</button>
          </div>
          {rows.length > 0 && (
            <div className="pp-table-wrap">
              <table className="pp-table">
                <thead><tr>{th("entryTime", "Time")}<th>Side</th><th>Entry</th><th>Exit</th>{th("pips", "Pips")}{th("pnl", "P/L")}<th>Reason</th></tr></thead>
                <tbody>
                  {rows.map((t, i) => (
                    <tr key={i} tabIndex={0} onClick={() => goTo(t)} onKeyDown={(e) => { if (e.key === "Enter") goTo(t); }}>
                      <td dir="ltr">{new Date(t.entryTime * 1000).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" })}</td>
                      <td>{t.side === "long" ? "Long" : "Short"}</td>
                      <td dir="ltr">{t.entryPrice.toFixed(result.digits)}</td><td dir="ltr">{t.exitPrice.toFixed(result.digits)}</td>
                      <td dir="ltr">{f2(t.pips, 1)}</td><td dir="ltr" className={t.pnl >= 0 ? "is-pos" : "is-neg"}>{f2(t.pnl)}</td><td>{reasonText(t.reason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
        </section>
      </div>
    </div>
  );
}
