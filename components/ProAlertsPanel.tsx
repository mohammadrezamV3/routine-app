"use client";

// پنل هشدارهای چارت حرفه‌ای (محتوای ریل/پنل کناری). منطق در useProAlerts؛ اینجا فقط نمایش و فرم.
import { useEffect, useState } from "react";
import { Bell, Trash2 } from "lucide-react";
import "./pro-panels.css";
import { SegmentedTabs } from "./SegmentedTabs";
import { TickButton } from "./TickButton";
import { NumberInput } from "./NumberInput";
import { Spinner } from "./Spinner";
import { MARKET_SYMBOLS } from "@/lib/marketData/catalog";
import type { AlertCondition } from "@/lib/marketData/types";
import { ALERT_CONDITIONS, conditionText, suggestCondition } from "@/lib/proPanels/alertLogic";
import { checkNumber } from "@/lib/numberLimits";
import { tr } from "@/lib/i18n";
import type { ProChartApi } from "./ProChart";
import type { useProAlerts } from "./useProAlerts";

type Ctrl = ReturnType<typeof useProAlerts>;
const fmt = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 8 });
const fmtTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" }) : "");

export default function ProAlertsPanel({ api, ctrl }: { api: ProChartApi | null; ctrl: Ctrl }) {
  const { alerts, loading, error, symbol, lastPrice } = ctrl;
  const [sym, setSym] = useState("");
  const [cond, setCond] = useState<AlertCondition>("crossUp");
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [once, setOnce] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [touched, setTouched] = useState({ sym: false, price: false });
  const digits = api?.getSymbol()?.digits ?? 5;

  // نماد و قیمت پیش‌فرض از چارت، تا وقتی کاربر دست نزده
  useEffect(() => { if (symbol && !touched.sym) setSym(symbol); }, [symbol, touched.sym]);
  useEffect(() => {
    if (lastPrice !== null && !touched.price && (!sym || sym === symbol)) setPrice(lastPrice.toFixed(Math.min(digits, 8)));
  }, [lastPrice, touched.price, sym, symbol, digits]);

  const submit = async () => {
    setMsg(null);
    const p = checkNumber(Number(price), "alertPrice");
    if (!sym) { setMsg(tr("نماد رو انتخاب کن", "Pick a symbol")); return; }
    if (!p.ok) { setMsg(p.error); return; }
    setBusy(true);
    try {
      await ctrl.create({ symbol: sym, condition: cond, price: p.value, note: note.trim() || undefined, once });
      setNote(""); setTouched({ sym: false, price: false });
    } catch (e) { setMsg(e instanceof Error ? e.message : tr("خطایی پیش اومد", "Something went wrong")); }
    finally { setBusy(false); }
  };
  const run = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { setMsg(e instanceof Error ? e.message : tr("خطایی پیش اومد", "Something went wrong")); } };

  return (
    <div className="pp-panel">
      <div className="pp-head"><Bell size={16} /><b>{tr("هشدارهای من", "My alerts")}</b>{loading && <Spinner size={14} />}</div>

      <div className="pp-form">
        <select className="wsearch-newform-name trade-glass-field" value={sym} aria-label={tr("نماد", "Symbol")}
          onChange={(e) => { setSym(e.target.value); setTouched((t) => ({ ...t, sym: true })); }}>
          {!sym && <option value="">{tr("نماد", "Symbol")}</option>}
          {MARKET_SYMBOLS.map((s) => <option key={s.code} value={s.code}>{s.code}</option>)}
        </select>
        <select className="wsearch-newform-name trade-glass-field" value={cond} aria-label={tr("شرط", "Condition")} onChange={(e) => setCond(e.target.value as AlertCondition)}>
          {ALERT_CONDITIONS.map((c) => <option key={c} value={c}>{conditionText(c)}</option>)}
        </select>
        <div className="pp-row">
          <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="alertPrice" value={price} placeholder={tr("قیمت", "Price")}
            onChange={(v) => { setPrice(v); setTouched((t) => ({ ...t, price: true })); }} />
          <button type="button" className="btn btn-ghost btn-sm" disabled={lastPrice === null}
            onClick={() => { if (lastPrice !== null) { setPrice(lastPrice.toFixed(Math.min(digits, 8))); setCond(suggestCondition(lastPrice, lastPrice)); } }}>
            {tr("قیمت فعلی", "Last")}
          </button>
        </div>
        <input className="wsearch-newform-name trade-glass-field" maxLength={140} value={note} placeholder={tr("یادداشت (اختیاری)", "Note (optional)")} onChange={(e) => setNote(e.target.value)} />
        <SegmentedTabs ariaLabel={tr("تکرار", "Repeat")} active={once ? "once" : "repeat"} onChange={(v) => setOnce(v === "once")}
          options={[{ value: "once", label: tr("یک بار", "Once") }, { value: "repeat", label: tr("هر بار", "Every time") }]} />
        <button type="button" className={`btn btn-primary ${busy ? "is-loading" : ""}`} disabled={busy} onClick={submit}>
          {busy ? <Spinner size={16} /> : tr("ساخت هشدار", "Create alert")}
        </button>
        {msg && <p className="pp-err" role="alert">{msg}</p>}
      </div>

      {error && <p className="pp-err">{error}</p>}
      {!loading && alerts.length === 0 && !error && <p className="pp-empty">{tr("هنوز هشداری نداری. روی چارت راست‌کلیک کن یا از فرم بالا بساز.", "No alerts yet. Right-click the chart or use the form above.")}</p>}
      <ul className="pp-list">
        {alerts.map((a) => (
          <li key={a.id} className={`pp-item ${a.active ? "" : "is-off"}`}>
            <TickButton checked={a.active} size={22} label={a.active ? tr("غیرفعال کن", "Turn off") : tr("فعال کن", "Turn on")} onToggle={() => run(() => ctrl.patch(a.id, { active: !a.active }))} />
            <div className="pp-item-main">
              <b className="pp-sym">{a.symbol}</b>
              <span>{conditionText(a.condition)} <b dir="ltr">{fmt(a.price)}</b></span>
              <small>{a.once ? tr("یک بار", "Once") : tr("هر بار", "Repeat")}{a.triggeredAt ? ` · ${tr("فعال شد", "Triggered")} ${fmtTime(a.triggeredAt)}` : ""}{a.note ? ` · ${a.note}` : ""}</small>
            </div>
            <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("حذف", "Delete")} onClick={() => run(() => ctrl.remove(a.id))}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
