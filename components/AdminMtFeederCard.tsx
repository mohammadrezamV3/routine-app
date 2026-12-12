"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Download, KeyRound } from "lucide-react";
import { tr } from "@/lib/i18n";
import { Spinner } from "@/components/Spinner";

type FeedStatus = {
  configured: boolean;
  createdAt: string | null;
  lastSeenAt: string | null;
  ea: string | null;
  broker: string | null;
  server: string | null;
  symbols: { code: string; lastQuoteAt: number | null; lastBarAt: number | null; bars: number }[];
};

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return tr(`${s} ثانیه پیش`, `${s}s ago`);
  if (s < 3600) return tr(`${Math.floor(s / 60)} دقیقه پیش`, `${Math.floor(s / 60)} min ago`);
  if (s < 86400) return tr(`${Math.floor(s / 3600)} ساعت پیش`, `${Math.floor(s / 3600)} h ago`);
  return tr(`${Math.floor(s / 86400)} روز پیش`, `${Math.floor(s / 86400)} d ago`);
}

export default function AdminMtFeederCard() {
  const [st, setSt] = useState<FeedStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(0);
  const inflight = useRef(false);

  const load = useCallback(() => {
    if (inflight.current || document.visibilityState === "hidden") return;
    inflight.current = true;
    fetch("/api/admin/market/feed", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: FeedStatus) => { setSt(d); setFailed(false); setNow(Date.now()); })
      .catch(() => setFailed(true))
      .finally(() => { inflight.current = false; });
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10_000);
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [load]);

  const makeToken = async () => {
    if (st?.configured && !window.confirm(tr("با ساخت توکن تازه، اکسپرتی که الان کار می‌کنه قطع می‌شه و باید توکن جدید رو توش بذاری. ادامه می‌دی؟", "Generating a new token disconnects the running EA; you must paste the new token into it. Continue?"))) return;
    setBusy(true);
    try {
      const r = await fetch("/api/admin/market/feed/token", { method: "POST" });
      if (!r.ok) throw new Error();
      const d = (await r.json()) as { token: string };
      setToken(d.token);
      setCopied(false);
      load();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!token) return;
    try { await navigator.clipboard.writeText(token); setCopied(true); } catch { /* ignore */ }
  };

  const seen = st?.lastSeenAt ? Date.parse(st.lastSeenAt) : null;
  const connected = seen != null && now - seen < 60_000;
  const quoteAge = (t: number | null) => (t ? ago(now - t * 1000) : "-");

  return (
    <section>
      <div className="admin-section-title">{tr("فیدر متاتریدر", "MetaTrader feeder")}</div>
      {!st ? (
        <div className={failed ? "admin-empty" : "admin-empty is-loading"}>
          {failed ? tr("خطا در دریافت وضعیت", "Couldn't load the status") : <Spinner />}
        </div>
      ) : (
        <>
          <div className="admin-empty" style={{ textAlign: "start", marginBottom: 8 }}>
            <span className={`admin-badge ${connected ? "green" : st.configured ? "amber" : "gray"}`}>
              {connected ? tr("متصل", "Connected") : st.configured ? tr("قطع", "Offline") : tr("راه‌اندازی نشده", "Not set up")}
            </span>{" "}
            {!connected && st.configured && (seen ? tr(`آخرین اتصال ${ago(now - seen)}`, `Last seen ${ago(now - seen)}`) : tr("هنوز وصل نشده", "Never connected"))}
          </div>
          <div className="admin-section-hint" dir="ltr" style={{ textAlign: "start" }}>
            EA {st.ea ?? "-"} · {tr("بروکر", "Broker")} {st.broker ?? "-"} · {tr("سرور", "Server")} {st.server ?? "-"}
          </div>

          <div className="admin-head-actions" style={{ margin: "10px 0" }}>
            <button type="button" className="admin-btn primary" onClick={makeToken} disabled={busy} aria-busy={busy}>
              {busy ? <Spinner /> : <KeyRound size={14} aria-hidden />} {st.configured ? tr("توکن تازه", "New token") : tr("ساخت توکن", "Create token")}
            </button>
            <a className="admin-btn" href="/api/admin/market/feed/ea" download>
              <Download size={14} aria-hidden /> {tr("دانلود اکسپرت", "Download EA")}
            </a>
          </div>

          {token && (
            <div className="admin-empty" style={{ textAlign: "start", marginBottom: 8 }}>
              <div className="admin-section-hint">{tr("این توکن فقط همین یک بار نشون داده می‌شه. الان کپی کن.", "This token is shown only once. Copy it now.")}</div>
              <code dir="ltr" style={{ display: "block", wordBreak: "break-all", margin: "6px 0" }}>{token}</code>
              <button type="button" className="admin-btn" onClick={copy}>
                <Copy size={14} aria-hidden /> {copied ? tr("کپی شد", "Copied") : tr("کپی", "Copy")}
              </button>
            </div>
          )}

          <div className="admin-table-wrap">
            <table className="admin-table" dir="ltr">
              <thead><tr><th>Symbol</th><th>{tr("آخرین قیمت", "Last quote")}</th><th>{tr("آخرین کندل", "Last bar")}</th><th>{tr("تعداد کندل", "Bars")}</th></tr></thead>
              <tbody>
                {st.symbols.length === 0 && <tr><td colSpan={4}>{tr("نمادی دریافت نشده", "No symbols fed yet")}</td></tr>}
                {st.symbols.map((s) => (
                  <tr key={s.code}><td><b>{s.code}</b></td><td>{quoteAge(s.lastQuoteAt)}</td><td>{quoteAge(s.lastBarAt)}</td><td>{s.bars}</td></tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="admin-section-hint" style={{ marginTop: 10 }}>
            <ol style={{ paddingInlineStart: 20, margin: 0 }}>
              <li>{tr("متاتریدر 5 رو روی یک ویندوز یا VPS که همیشه روشنه نصب کن.", "Install MT5 on an always-on Windows PC or VPS.")}</li>
              <li>{tr("وارد حساب بروکر شو (دمو هم کافیه).", "Log in to the broker account (a demo is fine).")}</li>
              <li>{tr("فایل mq5 رو توی پوشه‌ی MQL5/Experts کپی و کامپایل کن.", "Copy the .mq5 file into MQL5/Experts and compile it.")}</li>
              <li>{tr("آدرس سایت رو در Tools > Options > Expert Advisors > Allow WebRequest اضافه کن.", "Add the site URL under Tools > Options > Expert Advisors > Allow WebRequest.")}</li>
              <li>{tr("اکسپرت رو روی هر چارتی بذار و توکن رو توش بچسبون.", "Attach the EA to any chart and paste the token.")}</li>
            </ol>
          </div>
        </>
      )}
    </section>
  );
}
