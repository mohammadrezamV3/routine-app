"use client";

// تب «معامله‌ی تمرینی» پنل پایین چارت حرفه‌ای: وسط بازپخش با یک حساب BACKTEST ژورنال معامله می‌کنی
// و نتیجه همون صفحه‌ی حساب (/trade/accounts/[id]) با همه‌ی آمارشه. وضعیت در useProPaper نگه داشته می‌شه.
import { useState } from "react";
import { ArrowUpRight, RefreshCw, X } from "lucide-react";
import "./pro-panels.css";
import "./pro-paper.css";
import { NumberInput } from "./NumberInput";
import { SegmentedTabs } from "./SegmentedTabs";
import { SmartLink } from "./SmartLink";
import { Spinner } from "./Spinner";
import type { ProPaper } from "./useProPaper";
import { pnlUsd } from "@/lib/proChart/paperTrade";

const money = (v: number) => `${v < 0 ? "-" : ""}${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
const tone = (v: number) => (v > 0.004 ? "is-pos" : v < -0.004 ? "is-neg" : "");

export default function ProPaperTrade({ paper, digits, symbol }: { paper: ProPaper; digits: number; symbol: string }) {
  const [mode, setMode] = useState<"pick" | "new">("pick");
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("10000");
  const [lots, setLots] = useState("0.1");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const { accounts, accountsError, account, state, stats, pending, busy, error, sym, lastPrice } = paper;

  if (accountsError && (accountsError.status === 401 || accountsError.status === 403)) {
    return <div className="pp-panel pp-paper"><p className="pp-note">Sign in with the Trade module to paper trade</p></div>;
  }
  if (accounts === null) return <div className="pp-panel pp-paper"><Spinner /></div>;

  // مرحله‌ی حساب
  if (!account || !state) {
    const list = accounts;
    const showNew = mode === "new" || list.length === 0;
    return (
      <div className="pp-panel pp-paper">
        <p className="pp-note">Pick or create a backtest account so your trades land in the journal</p>
        {list.length > 0 && (
          list.length <= 3
            ? <SegmentedTabs<string> className="pp-seg" ariaLabel="Account" active={showNew ? "__new" : null} onChange={(v) => { if (v === "__new") setMode("new"); else void paper.selectAccount(v); }}
                options={[...list.map((a) => ({ value: a.id, label: a.name })), { value: "__new", label: "New account" }]} />
            : <div className="pp-row">
                <select className="wsearch-newform-name trade-glass-field" defaultValue="" aria-label="Account" onChange={(e) => { if (e.target.value === "__new") setMode("new"); else if (e.target.value) void paper.selectAccount(e.target.value); }}>
                  <option value="" disabled>Choose account…</option>
                  {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  <option value="__new">New account</option>
                </select>
              </div>
        )}
        {showNew && (
          <div className="pp-form">
            <div className="pp-grid">
              <label className="pp-field"><span>Account name</span>
                <input className="wsearch-newform-name trade-glass-field" value={name} maxLength={60} placeholder={`Backtest ${symbol}`} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="pp-field"><span>Initial balance (USD)</span>
                <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="accountBalance" value={balance} onChange={setBalance} />
              </label>
            </div>
            <div className="pp-row">
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || !(+balance > 0)} onClick={() => void paper.createAccount(name.trim() || `Backtest ${symbol}`, +balance)}>
                {busy && <Spinner />}{"Create and start"}
              </button>
            </div>
          </div>
        )}
        {busy && !showNew && <Spinner />}
        {error && <p className="pp-err" role="alert">{error}</p>}
      </div>
    );
  }

  const place = (side: "BUY" | "SELL") => {
    setMsg(null);
    const r = paper.open(side, +lots, sl ? +sl : undefined, tp ? +tp : undefined);
    if ("error" in r) {
      setMsg({
        lots: "Lots must be above zero",
        sl: side === "BUY" ? "Stop loss must be below price" : "Stop loss must be above price",
        tp: side === "BUY" ? "Take profit must be above price" : "Take profit must be below price",
        price: "Start the replay first",
      }[r.error]);
    }
  };
  const fmt = (v: number) => v.toFixed(digits);
  const recent = state.closed.slice(-5).reverse();

  return (
    <div className="pp-panel pp-paper">
      <div className="pp-row pp-wrap pp-between">
        <span className="pp-paper-acc"><b>{account.name}</b> <small>USD</small></span>
        <span className="pp-row">
          <SmartLink className="btn btn-ghost btn-sm" href={`/trade/accounts/${account.id}`}>View account result<ArrowUpRight size={14} /></SmartLink>
          <button type="button" className="btn btn-ghost btn-sm" onClick={paper.leaveAccount}>Change account</button>
        </span>
      </div>

      {stats && (
        <div className="pp-tiles pp-paper-tiles">
          <div className="pp-tile"><small>Balance</small><b dir="ltr">{money(stats.balance)}</b></div>
          <div className="pp-tile"><small>Equity</small><b dir="ltr">{money(stats.equity)}</b></div>
          <div className={`pp-tile ${tone(stats.openPnl)}`}><small>Open P/L</small><b dir="ltr">{signed(stats.openPnl)}</b></div>
          <div className="pp-tile"><small>Closed</small><b dir="ltr">{stats.closedCount}</b></div>
          <div className="pp-tile"><small>Win rate</small><b dir="ltr">{stats.winRate === null ? "—" : `${stats.winRate.toFixed(0)}%`}</b></div>
        </div>
      )}

      <div className="pp-paper-ticket">
        <div className="pp-grid pp-paper-fields">
          <label className="pp-field"><span>Lots</span>
            <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="tradeVolumeLot" value={lots} onChange={setLots} />
          </label>
          <label className="pp-field"><span>Stop loss</span>
            <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="tradePrice" value={sl} onChange={setSl} placeholder="—" />
          </label>
          <label className="pp-field"><span>Take profit</span>
            <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="tradePrice" value={tp} onChange={setTp} placeholder="—" />
          </label>
        </div>
        <div className="pp-row pp-paper-btns">
          <button type="button" className="btn btn-outline pp-buy" disabled={lastPrice === null} onClick={() => place("BUY")}>{"Buy"}{lastPrice !== null && <small dir="ltr">{fmt(lastPrice)}</small>}</button>
          <button type="button" className="btn btn-outline pp-sell" disabled={lastPrice === null} onClick={() => place("SELL")}>{"Sell"}{lastPrice !== null && <small dir="ltr">{fmt(lastPrice)}</small>}</button>
        </div>
        {msg && <p className="pp-err" role="alert">{msg}</p>}
        {paper.quoteMissing && <p className="pp-note">Could not get the conversion rate, P/L is approximate</p>}
      </div>

      {state.positions.length > 0 && (
        <ul className="pp-list">
          {state.positions.map((p) => {
            const v = sym && lastPrice !== null ? pnlUsd(sym, p.side, p.entryPrice, lastPrice, p.lots) : 0;
            return (
              <li key={p.id} className="pp-item">
                <span className="pp-item-main">
                  <span><b className={p.side === "BUY" ? "is-pos" : "is-neg"}>{p.side === "BUY" ? "Buy" : "Sell"}</b> <span dir="ltr">{p.lots} {p.symbol} @ {fmt(p.entryPrice)}</span></span>
                  <small dir="ltr">{p.sl !== undefined ? `SL ${fmt(p.sl)}` : ""} {p.tp !== undefined ? `TP ${fmt(p.tp)}` : ""}</small>
                </span>
                <b className={tone(v)} dir="ltr">{signed(v)}</b>
                <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label="Close trade" onClick={() => paper.closeOne(p.id)}><X size={14} /></button>
              </li>
            );
          })}
        </ul>
      )}

      {recent.length > 0 && (
        <ul className="pp-list pp-paper-recent">
          {recent.map((c, i) => (
            <li key={`${c.id}-${i}`} className="pp-item">
              <span className="pp-item-main"><span dir="ltr">{c.side === "BUY" ? "Buy" : "Sell"} {c.lots} {c.symbol} {fmt(c.entryPrice)} → {fmt(c.exitPrice)}</span>
                <small>{({ sl: "Stop", tp: "Target", manual: "Manual", end: "Replay end" })[c.reason]}</small></span>
              <b className={tone(c.pnl)} dir="ltr">{signed(c.pnl)}</b>
            </li>
          ))}
        </ul>
      )}

      {pending.map((p) => (
        <div key={p.key} className="pp-item pp-paper-pending" role="alert">
          <span className="pp-item-main"><span className="pp-err">A trade was not saved to the journal</span><small>{p.error}</small></span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void paper.retry(p.key)}><RefreshCw size={13} />Retry</button>
        </div>
      ))}
    </div>
  );
}
