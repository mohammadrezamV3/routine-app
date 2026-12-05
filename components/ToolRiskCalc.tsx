"use client";

import { useMemo, useState } from "react";
import { NumberInput } from "@/components/NumberInput";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { fmtNum, positionSize, priceDecimals, symbolSpec } from "@/lib/riskCalc";
import { TRADE_PAIRS } from "@/lib/tradePairs";
import { numErr, toolNum } from "@/lib/toolInput";
import { tr } from "@/lib/i18n";

// نمادهای پرکاربرد اول؛ بقیه‌ی فهرست استاندارد سایت بعدش
const TOP = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "USDCAD", "AUDUSD", "GBPJPY", "EURJPY", "US30", "BTCUSD"];
const RISK_CHIPS = ["0.5", "1", "1.5", "2"];
type SlMode = "pips" | "price";

/** ماشین حساب رایگان ریسک: لات، مبلغ ریسک و هدف 1:1 تا 1:3 با همان منطق ماشین حساب ژورنال (positionSize) */
export function ToolRiskCalc() {
  const [balance, setBalance] = useState("");
  const [riskPct, setRiskPct] = useState("1");
  const [symbol, setSymbol] = useState("EURUSD");
  const [mode, setMode] = useState<SlMode>("pips");
  const [pips, setPips] = useState("");
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");

  const unit = symbolSpec(symbol).unit;
  const unitWord = unit === "point" ? tr("پوینت", "points") : tr("پیپ", "pips");
  const topPairs = TOP.map((c) => TRADE_PAIRS.find((p) => p.code === c)).filter((p): p is (typeof TRADE_PAIRS)[number] => !!p);
  const restPairs = TRADE_PAIRS.filter((p) => !TOP.includes(p.code));

  const out = useMemo(() => {
    const filled = balance.trim() && (mode === "pips" ? pips.trim() : entry.trim() && stop.trim());
    if (!filled) return null;
    const err =
      numErr(balance, "accountBalance") || numErr(riskPct, "riskPercent") ||
      (mode === "pips" ? numErr(pips, "pips") : numErr(entry, "tradePrice") || numErr(stop, "tradePrice"));
    if (err) return { error: err } as const;
    const r = positionSize({
      symbol, balance: toolNum(balance), riskPercent: toolNum(riskPct),
      slPips: mode === "pips" ? toolNum(pips) : null,
      entry: mode === "price" ? toolNum(entry) : null,
      stopLoss: mode === "price" ? toolNum(stop) : null,
      rewardRatios: [1, 2, 3],
    });
    return r.ok ? ({ res: r } as const) : ({ error: r.error } as const);
  }, [balance, riskPct, symbol, mode, pips, entry, stop]);

  const res = out && "res" in out ? out.res : null;
  const dec = priceDecimals(symbol);

  return (
    <div>
      <div className="stl-form">
        <div className="stl-field">
          <label className="stl-label" htmlFor="rc-balance">{tr("موجودی حساب (دلار)", "Account balance (USD)")}</label>
          <NumberInput id="rc-balance" className="wsearch-newform-name" dir="ltr" limit="accountBalance" value={balance} onChange={setBalance} placeholder="1000" />
        </div>
        <div className="stl-field">
          <label className="stl-label" htmlFor="rc-symbol">{tr("نماد", "Symbol")}</label>
          <select id="rc-symbol" className="wsearch-newform-name stl-select" dir="ltr" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
            {topPairs.map((p) => <option key={p.code} value={p.code}>{p.code} — {p.label}</option>)}
            <option disabled>──────────</option>
            {restPairs.map((p) => <option key={p.code} value={p.code}>{p.code} — {p.label}</option>)}
          </select>
        </div>
        <div className="stl-field wide">
          <label className="stl-label" htmlFor="rc-risk">{tr("ریسک هر معامله (درصد)", "Risk per trade (%)")}</label>
          <SegmentedTabs
            ariaLabel={tr("درصد ریسک", "Risk percent")}
            active={RISK_CHIPS.includes(riskPct) ? riskPct : null}
            onChange={setRiskPct}
            options={RISK_CHIPS.map((c) => ({ value: c, label: <span dir="ltr">{c}%</span> }))}
          />
          <div className="stl-unit">
            <NumberInput id="rc-risk" className="wsearch-newform-name" dir="ltr" limit="riskPercent" value={riskPct} onChange={setRiskPct} placeholder="1" />
            <span>%</span>
          </div>
        </div>
        <div className="stl-field wide">
          <span className="stl-label">{tr("حد ضرر را چطور وارد می‌کنی؟", "How do you enter the stop loss?")}</span>
          <SegmentedTabs
            ariaLabel={tr("روش ورود حد ضرر", "Stop loss input method")}
            active={mode}
            onChange={setMode}
            options={[
              { value: "pips", label: tr("فاصله به پیپ", "Distance in pips") },
              { value: "price", label: tr("قیمت ورود و حد ضرر", "Entry and stop prices") },
            ]}
          />
        </div>
        {mode === "pips" ? (
          <div className="stl-field wide">
            <label className="stl-label" htmlFor="rc-pips">{tr(`فاصله‌ی حد ضرر (${unitWord})`, `Stop-loss distance (${unitWord})`)}</label>
            <div className="stl-unit">
              <NumberInput id="rc-pips" className="wsearch-newform-name" dir="ltr" limit="pips" value={pips} onChange={setPips} placeholder="20" />
              <span>{unitWord}</span>
            </div>
          </div>
        ) : (
          <>
            <div className="stl-field">
              <label className="stl-label" htmlFor="rc-entry">{tr("قیمت ورود", "Entry price")}</label>
              <NumberInput id="rc-entry" className="wsearch-newform-name" dir="ltr" limit="tradePrice" value={entry} onChange={setEntry} placeholder="1.0850" />
            </div>
            <div className="stl-field">
              <label className="stl-label" htmlFor="rc-stop">{tr("قیمت حد ضرر", "Stop loss price")}</label>
              <NumberInput id="rc-stop" className="wsearch-newform-name" dir="ltr" limit="tradePrice" value={stop} onChange={setStop} placeholder="1.0830" />
            </div>
          </>
        )}
      </div>

      {out && "error" in out && <p className="stl-error" role="alert">{out.error}</p>}

      {res && (
        <div className="stl-result" aria-live="polite">
          <div className="stl-tiles three">
            <div className="stl-tile strong">
              <div className="stl-tile-label">{tr("حجم لات", "Lot size")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.lots, 2)}</span> <small>{tr("لات", "lots")}</small></div>
              <div className="stl-tile-note">{tr(`مقدار دقیق: ${fmtNum(res.lotsRaw, 4)}`, `Exact: ${fmtNum(res.lotsRaw, 4)}`)}</div>
            </div>
            <div className="stl-tile">
              <div className="stl-tile-label">{tr("ریسک واقعی", "Actual risk")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">${fmtNum(res.riskAmount, 2)}</span></div>
              <div className="stl-tile-note">{tr(`هدف: $${fmtNum(res.riskWanted, 2)}`, `Target: $${fmtNum(res.riskWanted, 2)}`)}</div>
            </div>
            <div className="stl-tile">
              <div className="stl-tile-label">{tr("فاصله‌ی حد ضرر", "Stop distance")}</div>
              <div className="stl-tile-value"><span className="stl-ltr">{fmtNum(res.slPips, 1)}</span> <small>{unitWord}</small></div>
              <div className="stl-tile-note">{tr(`ارزش هر ${unit === "point" ? "پوینت" : "پیپ"} برای 1 لات: $${fmtNum(res.pipValue, 3)}`, `Value of 1 ${unit} per 1 lot: $${fmtNum(res.pipValue, 3)}`)}</div>
            </div>
          </div>
          <div className="stl-tiles three">
            {res.rewards.map((w) => (
              <div key={w.ratio} className="stl-tile">
                <div className="stl-tile-label">{tr(`هدف ریسک به سود 1:${w.ratio}`, `Target at 1:${w.ratio} risk to reward`)}</div>
                <div className="stl-tile-value"><span className="stl-ltr">+${fmtNum(w.profit, 2)}</span></div>
                <div className="stl-tile-note">
                  <span className="stl-ltr">{fmtNum(w.pips, 1)} {unitWord}{w.price != null ? ` | ${w.price.toFixed(dec)}` : ""}</span>
                </div>
              </div>
            ))}
          </div>
          {res.warnings.map((w) => <p key={w} className="stl-warn">{w}</p>)}
          <p className="stl-note">
            {tr(
              "لات به پایین و تا دو رقم اعشار گرد می‌شود تا ریسک هیچ‌وقت از هدف بیشتر نشود. کمیسیون، اسپرد و سواپ حساب نمی‌شوند و اندازه‌ی قرارداد بین بروکرها کمی فرق دارد. این ابزار آموزشی است و توصیه‌ی مالی نیست.",
              "The lot size is rounded down to two decimals so risk never exceeds your target. Commission, spread and swap are not included, and contract size differs slightly between brokers. This tool is educational, not financial advice.",
            )}
          </p>
        </div>
      )}
    </div>
  );
}
