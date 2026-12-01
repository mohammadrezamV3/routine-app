"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { tr } from "@/lib/i18n";
import { formatNumber } from "@/lib/adminFormat";
import { useAdminAlerts } from "@/components/AdminAlerts";
import { useAdminAccess } from "@/components/admin/AdminAccess";
import { CountUp } from "@/components/admin/CountUp";
import type { OverviewDashboard } from "@/lib/adminOverviewServer";

type Pulse = { active: number | null; signups: number | null; revenue: number | null; tickets: number | null };

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}K`;
  return formatNumber(Math.round(n));
}

// نوار نبض: چند عدد زنده‌ی امروز بالای همه‌ی صفحه‌های ادمین. فقط وقتی تب
// دیده می‌شه هر 60 ثانیه تازه می‌شه و هر عدد فقط با دسترسی خودش میاد.
export function AdminPulseStrip() {
  const { total } = useAdminAlerts();
  const { can } = useAdminAccess();
  const [p, setP] = useState<Pulse | null>(null);
  const [live, setLive] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview?range=today", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const d: { dashboard: OverviewDashboard } = await res.json();
      const k = d.dashboard;
      const last = (a?: number[]) => (a && a.length ? a[a.length - 1] : null);
      setP({
        active: k.kpis.activeUsers?.value ?? null,
        signups: last(k.chart?.signups),
        revenue: k.can.finance ? last(k.chart?.revenue) : null,
        tickets: k.kpis.openTickets?.value ?? null,
      });
      setLive(true);
    } catch {
      setLive(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [load]);

  const cells: { key: string; label: string; value: number | null; href?: string; fmt?: (n: number) => string; tone?: "warn" }[] = [
    { key: "active", label: tr("فعال امروز", "Active today"), value: p?.active ?? null, href: can("analytics") ? "/admin/analytics/retention" : undefined },
    { key: "signups", label: tr("ثبت‌نام امروز", "Sign-ups today"), value: p?.signups ?? null, href: can("users.view") ? "/admin/users" : undefined },
    { key: "revenue", label: tr("درآمد امروز", "Revenue today"), value: p?.revenue ?? null, href: can("finance") ? "/admin/revenue" : undefined, fmt: (n) => compact(n) },
    { key: "tickets", label: tr("تیکت باز", "Open tickets"), value: p?.tickets ?? null, href: can("support") ? "/admin/support" : undefined },
  ];
  const shown = cells.filter((c) => c.value !== null || !p);

  return (
    <div className="mc-pulse" role="status" aria-label={tr("نبض امروز", "Today's pulse")}>
      <span className={`mc-live${live ? "" : " off"}`} aria-hidden="true"><i /></span>
      <span className="mc-pulse-tag">{live ? tr("زنده", "Live") : tr("قطع", "Offline")}</span>
      <div className="mc-pulse-cells">
        {shown.map((c) => {
          const inner = (
            <>
              <span className="mc-pulse-label">{c.label}</span>
              <span className="mc-pulse-val">{c.value === null ? "—" : <CountUp value={c.value} format={c.fmt ?? ((n) => formatNumber(Math.round(n)))} />}</span>
            </>
          );
          return c.href ? <Link key={c.key} href={c.href} className="mc-pulse-cell">{inner}</Link> : <span key={c.key} className="mc-pulse-cell">{inner}</span>;
        })}
        <Link href="/admin/alerts" className={`mc-pulse-cell${total > 0 ? " warn" : ""}`}>
          <span className="mc-pulse-label">{tr("هشدار", "Alerts")}</span>
          <span className="mc-pulse-val"><CountUp value={total} /></span>
        </Link>
      </div>
    </div>
  );
}
