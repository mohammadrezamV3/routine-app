"use client";

import { useEffect, useMemo, useState } from "react";
import { tr } from "@/lib/i18n";
import {
  FOREX_SESSIONS,
  isForexOpen,
  isSessionOpen,
  nextSessionOpen,
  sessionArcs,
  wallClockIn,
  type SessionKey,
} from "@/lib/forexSessions";
import { IRAN_TZ, buildSessionRows, fmtTime, tehranNoon } from "@/lib/forexPublic";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import "@/components/fx-public.css";

function clockStr(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(d);
}

function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${h}:${p(m)}:${p(sec)}`;
}

/** ابزار زنده: ساعت ایران، سشن‌های باز، شمارش معکوس، نوار 24 ساعته و مبدل زمان */
export function ForexPublicLive() {
  const [now, setNow] = useState<Date | null>(null);
  const [pick, setPick] = useState<SessionKey>("LONDON");

  // now فقط بعد از mount ست می‌شود تا هیدریشن mismatch نشود
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const data = useMemo(() => {
    if (!now) return null;
    const arcs = sessionArcs(now);
    // رویداد بعدی: نزدیک‌ترین بسته‌شدن یک سشن باز یا بازشدن یک سشن بسته
    let next: { at: Date; label: string; kind: "open" | "close" } | null = null;
    for (const a of arcs) {
      const open = isSessionOpen(a.key, now);
      const at = open ? a.closeAt : nextSessionOpen(a.key, now);
      if (at && (!next || at < next.at)) next = { at, label: a.label, kind: open ? "close" : "open" };
    }
    return { arcs, next, marketOpen: isForexOpen(now) };
  }, [now]);

  const ref = now ? tehranNoon(now) : null;
  const rows = useMemo(() => (now ? buildSessionRows(now) : []), [now]);
  const sel = rows.find((r) => r.key === pick);
  const localTz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";

  if (!now || !data || !ref) return <div className="fxp-live fxp-live-skel" aria-hidden="true" />;

  const nowMin = wallClockIn(now, IRAN_TZ).minutes + now.getSeconds() / 60;

  return (
    <div className="fxp-live">
      <div className="fxp-live-top">
        <div>
          <div className="fxp-label">{tr("ساعت الان در ایران", "Current time in Iran")}</div>
          <div className="fxp-clock" dir="ltr">{clockStr(now, IRAN_TZ)}</div>
        </div>
        {data.next && (
          <div>
            <div className="fxp-label">
              {data.next.kind === "open"
                ? tr(`باز شدن ${data.next.label} تا`, `${data.next.label} opens in`)
                : tr(`بسته شدن ${data.next.label} تا`, `${data.next.label} closes in`)}
            </div>
            <div className="fxp-clock fxp-count" dir="ltr">{countdown(data.next.at.getTime() - now.getTime())}</div>
          </div>
        )}
      </div>

      <div className="fxp-badges">
        {FOREX_SESSIONS.map((s) => {
          const open = isSessionOpen(s.key, now);
          return (
            <span key={s.key} className={`fxp-badge${open ? " on" : ""}`}>
              <i aria-hidden="true" /> {s.flag} {s.label}: {open ? tr("باز", "Open") : tr("بسته", "Closed")}
            </span>
          );
        })}
        {!data.marketOpen && <span className="fxp-badge">{tr("بازار تعطیل است (آخر هفته)", "Market closed (weekend)")}</span>}
      </div>

      <div className="fxp-tl" dir="ltr" role="img" aria-label={tr("نوار 24 ساعته سشن‌ها به وقت ایران", "24-hour session bar in Iran time")}>
        {rows.map((r) => {
          const start = wallClockIn(r.openAt, IRAN_TZ).minutes;
          const dur = Math.round((r.closeAt.getTime() - r.openAt.getTime()) / 60_000);
          const segs = start + dur > 1440
            ? [[start, 1440 - start], [0, start + dur - 1440]]
            : [[start, dur]];
          return (
            <div className="fxp-tl-row" key={r.key}>
              <span className="fxp-tl-name">{r.label}</span>
              <div className="fxp-tl-track">
                {segs.map(([s, d], i) => (
                  <b key={i} className={`fxp-tl-bar k-${r.key}`} style={{ left: `${(s / 1440) * 100}%`, width: `${(d / 1440) * 100}%` }} />
                ))}
              </div>
            </div>
          );
        })}
        <div className="fxp-tl-now" style={{ left: `calc(4.6rem + (100% - 4.6rem) * ${nowMin / 1440})` }} />
        <div className="fxp-tl-ticks">
          {[0, 6, 12, 18, 24].map((h) => <span key={h}>{String(h).padStart(2, "0")}</span>)}
        </div>
      </div>

      <div className="fxp-conv">
        <div className="fxp-label">{tr("مبدل زمان سشن", "Session time converter")}</div>
        <SegmentedTabs
          ariaLabel={tr("انتخاب سشن", "Choose session")}
          options={FOREX_SESSIONS.map((s) => ({ value: s.key, label: s.label }))}
          active={pick}
          onChange={setPick}
        />
        {sel && (
          <div className="fxp-conv-grid">
            <div><span className="fxp-label">{tr("ایران", "Iran")}</span><b className="fxp-num" dir="ltr">{sel.iranOpen} - {sel.iranClose}</b></div>
            <div><span className="fxp-label">UTC</span><b className="fxp-num" dir="ltr">{sel.utcOpen} - {sel.utcClose}</b></div>
            <div><span className="fxp-label">{tr("ساعت محلی تو", "Your local time")}{localTz ? ` (${localTz})` : ""}</span><b className="fxp-num" dir="ltr">{fmtTime(sel.openAt, localTz || "UTC")} - {fmtTime(sel.closeAt, localTz || "UTC")}</b></div>
          </div>
        )}
      </div>
    </div>
  );
}
