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
import { tr } from "@/lib/i18n";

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
    return <div className="pp-panel pp-paper"><p className="pp-note">{tr("برای معامله‌ی تمرینی باید وارد حساب بشی و ماژول ترید فعال باشه", "Sign in with the Trade module to paper trade")}</p></div>;
  }
  if (accounts === null) return <div className="pp-panel pp-paper"><Spinner /></div>;

  // مرحله‌ی حساب
  if (!account || !state) {
    const list = accounts;
    const showNew = mode === "new" || list.length === 0;
    return (
      <div className="pp-panel pp-paper">
        <p className="pp-note">{tr("یه حساب بک‌تست انتخاب کن یا بساز تا معامله‌هات توی ژورنال ثبت بشه", "Pick or create a backtest account so your trades land in the journal")}</p>
        {list.length > 0 && (
          list.length <= 3
            ? <SegmentedTabs<string> className="pp-seg" ariaLabel={tr("حساب", "Account")} active={showNew ? "__new" : null} onChange={(v) => { if (v === "__new") setMode("new"); else void paper.selectAccount(v); }}
                options={[...list.map((a) => ({ value: a.id, label: a.name })), { value: "__new", label: tr("حساب تازه", "New account") }]} />
            : <div className="pp-row">
                <select className="wsearch-newform-name trade-glass-field" defaultValue="" aria-label={tr("حساب", "Account")} onChange={(e) => { if (e.target.value === "__new") setMode("new"); else if (e.target.value) void paper.selectAccount(e.target.value); }}>
                  <option value="" disabled>{tr("انتخاب حساب…", "Choose account…")}</option>
                  {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  <option value="__new">{tr("حساب تازه", "New account")}</option>
                </select>
              </div>
        )}
        {showNew && (
          <div className="pp-form">
            <div className="pp-grid">
              <label className="pp-field"><span>{tr("نام حساب", "Account name")}</span>
                <input className="wsearch-newform-name trade-glass-field" value={name} maxLength={60} placeholder={`${tr("بک‌تست", "Backtest")} ${symbol}`} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="pp-field"><span>{tr("موجودی اولیه (دلار)", "Initial balance (USD)")}</span>
                <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="accountBalance" value={balance} onChange={setBalance} />
              </label>
            </div>
            <div className="pp-row">
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || !(+balance > 0)} onClick={() => void paper.createAccount(name.trim() || `${tr("بک‌تست", "Backtest")} ${symbol}`, +balance)}>
                {busy && <Spinner />}{tr("ساخت و شروع", "Create and start")}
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
        lots: tr("حجم باید بیشتر از صفر باشه", "Lots must be above zero"),
        sl: side === "BUY" ? tr("حد ضرر باید زیر قیمت باشه", "Stop loss must be below price") : tr("حد ضرر باید بالای قیمت باشه", "Stop loss must be above price"),
        tp: side === "BUY" ? tr("حد سود باید بالای قیمت باشه", "Take profit must be above price") : tr("حد سود باید زیر قیمت باشه", "Take profit must be below price"),
        price: tr("اول بازپخش رو شروع کن", "Start the replay first"),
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
          <SmartLink className="btn btn-ghost btn-sm" href={`/trade/accounts/${account.id}`}>{tr("دیدن نتیجه‌ی حساب", "View account result")}<ArrowUpRight size={14} className="dir-flip" /></SmartLink>
          <button type="button" className="btn btn-ghost btn-sm" onClick={paper.leaveAccount}>{tr("عوض‌کردن حساب", "Change account")}</button>
        </span>
      </div>

      {stats && (
        <div className="pp-tiles pp-paper-tiles">
          <div className="pp-tile"><small>{tr("موجودی", "Balance")}</small><b dir="ltr">{money(stats.balance)}</b></div>
          <div className="pp-tile"><small>{tr("اکوییتی", "Equity")}</small><b dir="ltr">{money(stats.equity)}</b></div>
          <div className={`pp-tile ${tone(stats.openPnl)}`}><small>{tr("سود و زیان باز", "Open P/L")}</small><b dir="ltr">{signed(stats.openPnl)}</b></div>
          <div className="pp-tile"><small>{tr("معامله‌ی بسته", "Closed")}</small><b dir="ltr">{stats.closedCount}</b></div>
          <div className="pp-tile"><small>{tr("نرخ برد", "Win rate")}</small><b dir="ltr">{stats.winRate === null ? "—" : `${stats.winRate.toFixed(0)}%`}</b></div>
        </div>
      )}

      <div className="pp-paper-ticket">
        <div className="pp-grid pp-paper-fields">
          <label className="pp-field"><span>{tr("حجم (لات)", "Lots")}</span>
            <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="tradeVolumeLot" value={lots} onChange={setLots} />
          </label>
          <label className="pp-field"><span>{tr("حد ضرر", "Stop loss")}</span>
            <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="tradePrice" value={sl} onChange={setSl} placeholder="—" />
          </label>
          <label className="pp-field"><span>{tr("حد سود", "Take profit")}</span>
            <NumberInput className="wsearch-newform-name trade-glass-field" decimal limit="tradePrice" value={tp} onChange={setTp} placeholder="—" />
          </label>
        </div>
        <div className="pp-row pp-paper-btns">
          <button type="button" className="btn btn-outline pp-buy" disabled={lastPrice === null} onClick={() => place("BUY")}>{tr("خرید", "Buy")}{lastPrice !== null && <small dir="ltr">{fmt(lastPrice)}</small>}</button>
          <button type="button" className="btn btn-outline pp-sell" disabled={lastPrice === null} onClick={() => place("SELL")}>{tr("فروش", "Sell")}{lastPrice !== null && <small dir="ltr">{fmt(lastPrice)}</small>}</button>
        </div>
        {msg && <p className="pp-err" role="alert">{msg}</p>}
        {paper.quoteMissing && <p className="pp-note">{tr("نرخ تبدیل این جفت پیدا نشد، سود و زیان تقریبی حساب می‌شه", "Could not get the conversion rate, P/L is approximate")}</p>}
      </div>

      {state.positions.length > 0 && (
        <ul className="pp-list">
          {state.positions.map((p) => {
            const v = sym && lastPrice !== null ? pnlUsd(sym, p.side, p.entryPrice, lastPrice, p.lots) : 0;
            return (
              <li key={p.id} className="pp-item">
                <span className="pp-item-main">
                  <span><b className={p.side === "BUY" ? "is-pos" : "is-neg"}>{p.side === "BUY" ? tr("خرید", "Buy") : tr("فروش", "Sell")}</b> <span dir="ltr">{p.lots} {p.symbol} @ {fmt(p.entryPrice)}</span></span>
                  <small dir="ltr">{p.sl !== undefined ? `SL ${fmt(p.sl)}` : ""} {p.tp !== undefined ? `TP ${fmt(p.tp)}` : ""}</small>
                </span>
                <b className={tone(v)} dir="ltr">{signed(v)}</b>
                <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن معامله", "Close trade")} onClick={() => paper.closeOne(p.id)}><X size={14} /></button>
              </li>
            );
          })}
        </ul>
      )}

      {recent.length > 0 && (
        <ul className="pp-list pp-paper-recent">
          {recent.map((c, i) => (
            <li key={`${c.id}-${i}`} className="pp-item">
              <span className="pp-item-main"><span dir="ltr">{c.side === "BUY" ? tr("خرید", "Buy") : tr("فروش", "Sell")} {c.lots} {c.symbol} {fmt(c.entryPrice)} → {fmt(c.exitPrice)}</span>
                <small>{({ sl: tr("حد ضرر", "Stop"), tp: tr("حد سود", "Target"), manual: tr("دستی", "Manual"), end: tr("پایان بازپخش", "Replay end") })[c.reason]}</small></span>
              <b className={tone(c.pnl)} dir="ltr">{signed(c.pnl)}</b>
            </li>
          ))}
        </ul>
      )}

      {pending.map((p) => (
        <div key={p.key} className="pp-item pp-paper-pending" role="alert">
          <span className="pp-item-main"><span className="pp-err">{tr("ثبت یک معامله توی ژورنال نشد", "A trade was not saved to the journal")}</span><small>{p.error}</small></span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void paper.retry(p.key)}><RefreshCw size={13} />{tr("تلاش دوباره", "Retry")}</button>
        </div>
      ))}
    </div>
  );
}
