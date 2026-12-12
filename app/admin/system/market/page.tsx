"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { tr } from "@/lib/i18n";
import AdminMtFeederCard from "@/components/AdminMtFeederCard";
import type { MarketHealthReport, ProbeResult, ProbeQuality } from "@/lib/marketData/healthProbe";
import type { ProviderDiagnosis } from "@/lib/marketData/healthSummary";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const px = (v: number) => String(Math.round(v * 1e6) / 1e6);
const clock = (t: number) => new Date(t * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC";

function sampleText(s: { time: number; open: number; high: number; low: number; close: number } | null): string {
  return s ? `${clock(s.time)}  O ${px(s.open)}  H ${px(s.high)}  L ${px(s.low)}  C ${px(s.close)}` : "-";
}

function QualityCell({ q }: { q: ProbeQuality | null }) {
  if (!q) return <>-</>;
  return (
    <span>
      <span className={`admin-badge ${q.stairStep ? "red" : q.flatFraction > 0.3 ? "amber" : "green"}`}>{q.stairStep ? tr("پله‌ای", "Stair-step") : tr("سالم", "Healthy")}</span>
      <div className="admin-section-hint">{tr(`دارای بازه ${pct(q.rangeFraction)} · تخت ${pct(q.flatFraction)} · کاملا تخت ${pct(q.fullyFlatFraction)}`, `range ${pct(q.rangeFraction)} · flat ${pct(q.flatFraction)} · fully flat ${pct(q.fullyFlatFraction)}`)}</div>
    </span>
  );
}

const utcMs = (t: number) => new Date(t).toISOString().replace("T", " ").slice(0, 19) + " UTC";

/** ستون مدار: وضعیت قطع‌کننده و زمان تلاش بعدی */
function breakerCell(d: ProviderDiagnosis | null) {
  const b = d?.breaker;
  if (!b) return <>-</>;
  if (b.state === "open") return <span className="admin-badge red">{tr(`باز؛ ${b.reopensInSec ?? "?"} ثانیه تا تلاش دوباره`, `open; retry in ${b.reopensInSec ?? "?"} s`)}</span>;
  if (b.state === "half-open") return <span className="admin-badge amber">{tr("نیمه‌باز (یک پروب)", "half-open (one probe)")}</span>;
  return <span className="admin-badge green">{tr("بسته", "closed")}</span>;
}

/** دلیل: برای مدار باز، آخرین خطای واقعی منبع با زمانش؛ کدهای شناخته‌شده‌ی پروب ترجمه می‌شن */
function reasonText(p: ProbeResult) {
  const d = p.diagnosis;
  if (d?.kind === "circuit_open") {
    if (!d.reason) return <span>{tr("مدار باز است و خطای واقعی قبلی در این worker ثبت نشده", "Circuit is open and no earlier real error is recorded on this worker")}</span>;
    return (
      <span>
        {tr("مدار باز؛ آخرین خطای واقعی: ", "Circuit open; last real error: ")}{d.reason}
        {d.lastRealAt !== null && <div className="admin-section-hint">{tr("زمان خطای واقعی: ", "Real error at: ")}{utcMs(d.lastRealAt)}</div>}
      </span>
    );
  }
  if (p.error === "no probe symbol") return tr("نماد آزمایشی برای این منبع نیست", "No probe symbol for this source");
  if (p.error === "empty response") return tr("پاسخ خالی", "Empty response");
  return p.error ?? "-";
}

function explain(code: string): string {
  const [key, arg] = code.split(":");
  if (key === "dukascopy_down") return tr(`سرور به Dukascopy دسترسی نداره، پس کندل‌های اسپات فارکس از ${arg && arg !== "none" ? arg : "منبع پشتیبان"} میاد.`, `The server cannot reach Dukascopy; spot candles fall back to ${arg && arg !== "none" ? arg : "a backup source"}.`);
  if (key === "swissquote_down") return tr("سرور به Swissquote دسترسی نداره، پس قیمت زنده‌ی اسپات (bid/ask) و تعدیل basis کار نمی‌کنه.", "The server cannot reach Swissquote, so the live spot bid/ask and the basis adjustment do not work.");
  if (key === "chain_stair") return tr("زنجیره‌ی واقعی هنوز برای EURUSD 1m داده‌ی پله‌ای می‌ده (آخرین منبع ممکن).", "The real chain still serves stair-step data for EURUSD 1m (last possible source).");
  return tr("همه‌چیز سالم به نظر می‌رسه.", "Everything looks healthy.");
}

export default function AdminMarketHealthPage() {
  const [data, setData] = useState<MarketHealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const run = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    fetch("/api/admin/market/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: MarketHealthReport) => { setData(d); setFailed(false); })
      .catch(() => setFailed(true))
      .finally(() => { busy.current = false; setLoading(false); });
  }, []);

  useEffect(() => { run(); }, [run]);

  const head = (
    <div className="admin-page-head">
      <div>
        <div className="admin-page-kicker">{tr("سلامت داده‌ی بازار", "Market data health")}</div>
        <div className="admin-section-hint">{tr("از خود سرور برای هر منبع یک درخواست کوچک واقعی می‌فرسته. چند ثانیه طول می‌کشه.", "Sends one small real request per source from this server. Takes a few seconds.")}</div>
      </div>
      <div className="admin-head-actions">
        <button type="button" className="admin-btn" onClick={run} aria-busy={loading} disabled={loading}>
          <RefreshCw size={14} /> {tr("اجرای دوباره", "Run again")}
        </button>
      </div>
    </div>
  );

  if (!data) {
    return (
      <section>
        {head}
        <AdminMtFeederCard />
        <div className={loading ? "admin-empty is-loading" : "admin-empty"}>
          {loading ? tr("در حال بررسی منابع…", "Probing providers…") : tr("خطا در دریافت گزارش", "Couldn't load the report")}
          {!loading && failed && <button type="button" className="admin-btn" onClick={run}>{tr("تلاش دوباره", "Try again")}</button>}
        </div>
      </section>
    );
  }

  const rowStyle = (ok: boolean): React.CSSProperties => ({ boxShadow: `inset 3px 0 0 ${ok ? "var(--adm-accent, #22c55e)" : "var(--adm-red, #ef4444)"}` });
  const badge = (p: ProbeResult) => <span className={`admin-badge ${p.ok ? "green" : "red"}`}>{p.ok ? tr("سالم", "OK") : tr("خطا", "Failed")}</span>;

  return (
    <section style={loading ? { opacity: 0.7 } : undefined}>
      {head}
      <AdminMtFeederCard />
      {data.summary.map((c) => (
        <div key={c} className="admin-empty" style={{ textAlign: "start", marginBottom: 8 }}>
          <span className={`admin-badge ${c === "all_ok" ? "green" : "red"}`}>{c === "all_ok" ? tr("سالم", "OK") : tr("مشکل", "Problem")}</span> {explain(c)}
        </div>
      ))}
      <div className="admin-section-hint" dir="ltr" style={{ textAlign: "start" }}>
        {new Date(data.at).toISOString()} · OANDA {data.env.oanda ? "token set" : "no token"} · Twelve Data {data.env.twelvedata ? "key set" : "no key"} · MARKET_DATA_PROVIDER {data.env.forced ?? "-"}
      </div>

      <div className="admin-section-title">{tr("زنجیره‌ی واقعی (همین الان)", "Real chain (now)")}</div>
      <div className="admin-table-wrap">
        <table className="admin-table" dir="ltr">
          <thead><tr><th>Symbol</th><th>TF</th><th>{tr("منبع انتخاب‌شده", "Picked source")}</th><th>{tr("ترتیب زنجیره", "Chain order")}</th><th>{tr("کیفیت", "Quality")}</th><th>{tr("آخرین کندل", "Last bar")}</th><th>ms</th></tr></thead>
          <tbody>
            {data.chain.map((c) => (
              <tr key={`${c.symbol}-${c.tf}`} style={rowStyle(c.ok && !c.quality?.stairStep)}>
                <td>{c.symbol}</td><td>{c.tf}</td>
                <td>{c.ok ? <b>{c.source}</b> : <span className="admin-badge red">{c.error}</span>}</td>
                <td>{c.order.join(" > ")}</td>
                <td><QualityCell q={c.quality} /></td>
                <td className="mono">{sampleText(c.sample)}</td>
                <td>{c.latencyMs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="admin-section-title">{tr("هر منبع به‌صورت جدا", "Each provider")}</div>
      <div className="admin-table-wrap">
        <table className="admin-table" dir="ltr">
          <thead><tr><th>Provider</th><th>{tr("وضعیت", "State")}</th><th>{tr("مدار", "Breaker")}</th><th>HTTP</th><th>{tr("دلیل", "Reason")}</th><th>Probe</th><th>{tr("کیفیت", "Quality")}</th><th>{tr("نمونه", "Sample")}</th><th>ms</th></tr></thead>
          <tbody>
            {data.providers.map((p) => (
              <tr key={p.provider} style={rowStyle(p.ok)}>
                <td><b>{p.name}</b></td>
                <td>{badge(p)}</td>
                <td>{breakerCell(p.diagnosis)}</td>
                <td>{p.diagnosis?.status ?? p.status ?? "-"}</td>
                <td>{reasonText(p)}</td>
                <td>{p.kind === "quote" ? `${p.symbol} quote` : `${p.symbol} ${p.tf ?? ""}`}</td>
                <td>{p.kind === "quote" ? "-" : <QualityCell q={p.quality} />}</td>
                <td className="mono">{p.quote ? `bid ${px(p.quote.bid)}  ask ${px(p.quote.ask)}` : sampleText(p.sample)}</td>
                <td>{p.latencyMs}</td>
              </tr>
            ))}
            {!data.env.oanda && <tr><td><b>OANDA</b></td><td><span className="admin-badge gray">{tr("بدون توکن", "No token")}</span></td><td colSpan={7}>-</td></tr>}
            {!data.env.twelvedata && <tr><td><b>Twelve Data</b></td><td><span className="admin-badge gray">{tr("بدون کلید", "No key")}</span></td><td colSpan={7}>-</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="admin-section-title">{tr("آخرین خطاهای منابع (این worker، تا 50 مورد)", "Latest provider failures (this worker, up to 50)")}</div>
      <div className="admin-table-wrap">
        <table className="admin-table" dir="ltr">
          <thead><tr><th>Time</th><th>Provider</th><th>Symbol</th><th>TF</th><th>HTTP</th><th>{tr("دلیل", "Reason")}</th></tr></thead>
          <tbody>
            {data.failures.length === 0 && <tr><td colSpan={6}>{tr("خطایی ثبت نشده", "No failures recorded")}</td></tr>}
            {data.failures.map((f, i) => (
              <tr key={`${f.at}-${i}`}><td className="mono">{new Date(f.at).toISOString().slice(11, 19)}</td><td>{f.provider}</td><td>{f.symbol}</td><td>{f.tf ?? "-"}</td><td>{f.status ?? "-"}</td><td>{f.reason}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
