"use client";

// داده‌ی «مربی‌های من» برای صفحه‌ی ادغام‌شده‌ی /mentors: همکاری‌های شاگرد، فضای هر مربی فعال (هدف، برنامه‌ی
// منتظر، کارهای امروز) و درخواست‌های تازه‌فرستاده‌شده که هنوز در پاسخ سرور نیستن (نمایش فوری).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveRefresh, useVisiblePolling } from "@/lib/liveSync";
import type { CoachSpace } from "@/lib/coachTypes";
import type { MentorshipRow, MentorshipsResponse } from "@/lib/mentorTypes";
import { intersectsCategories } from "@/lib/mentorCategories";
import { networkError, readApiError } from "@/lib/mentorFormat";
import { orderStrip, recentRequests, rememberRequest, forgetRequest, type OptimisticRequest } from "@/lib/coachHub";
import { SECTION_META } from "@/lib/sections";
import { tr } from "@/lib/i18n";
import { mentorApi } from "./MentorDashKit";
import { useSection } from "./SectionProvider";

export type HubMine = ReturnType<typeof useHubMine>;

export function useHubMine(enabled: boolean) {
  const section = useSection();
  const [raw, setRaw] = useState<MentorshipRow[] | null>(null);
  const [spaces, setSpaces] = useState<Record<string, CoachSpace>>({});
  const [error, setError] = useState<string | null>(null);
  const [opt, setOpt] = useState<OptimisticRequest[]>([]);

  const load = useCallback(async () => {
    if (!enabled) return;
    setError(null);
    try {
      const res = await fetch("/api/mentorships?role=student", { cache: "no-store" });
      if (!res.ok) { setError(await readApiError(res, tr("فهرست مربی‌ها دریافت نشد؛ دوباره تلاش کن", "Couldn't load your mentors. Try again"))); return; }
      const d: MentorshipsResponse = await res.json();
      setRaw(d.mentorships || []);
    } catch {
      setError(networkError());
    }
  }, [enabled]);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh("mentor", () => { load(); });
  useVisiblePolling(() => { if (enabled) load(); }, 30_000);

  // روی زیردامنه‌ی یک بخش فقط همکاری‌هایی که حوزه‌شون با اون بخش اشتراک داره
  const rows = useMemo(() => {
    if (!raw) return null;
    if (!section) return raw;
    const allowed = SECTION_META[section].mentorCategories;
    return raw.filter((r) => intersectsCategories(r.categories, allowed));
  }, [raw, section]);

  const list = useMemo(() => rows ?? [], [rows]);
  const invites = useMemo(() => list.filter((r) => r.status === "PENDING" && r.initiatedBy === "MENTOR"), [list]);
  const activeRaw = useMemo(() => list.filter((r) => r.status === "ACTIVE"), [list]);
  const sent = useMemo(() => list.filter((r) => r.status === "PENDING" && r.initiatedBy === "STUDENT"), [list]);
  const past = useMemo(() => list.filter((r) => r.status === "ENDED" || r.status === "REJECTED" || r.status === "BLOCKED"), [list]);

  // نمای خوش‌بینانه: درخواستی که تازه فرستاده شد تا سرور به‌روز بشه
  useEffect(() => { setOpt(recentRequests([])); }, []);
  const knownIds = list.map((r) => r.counterpart.id);
  const pendingOpt = opt.filter((o) => !knownIds.includes(o.mentorId));
  // وقتی سرور ردیف رو برگردوند، از حافظه هم پاکش کن
  useEffect(() => { for (const o of opt) if (knownIds.includes(o.mentorId)) forgetRequest(o.mentorId); }, [opt, knownIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeKey = activeRaw.map((r) => r.id).join(",");
  const loadSpaces = useCallback(async () => {
    const ids = activeKey ? activeKey.split(",").slice(0, 8) : [];
    if (ids.length === 0) { setSpaces({}); return; }
    const out = await Promise.all(ids.map((id) => mentorApi<CoachSpace>(`/api/mentorships/${encodeURIComponent(id)}/space`)));
    const next: Record<string, CoachSpace> = {};
    out.forEach((r, i) => { if (r.ok) next[ids[i]] = r.data; });
    setSpaces(next);
  }, [activeKey]);
  useEffect(() => { loadSpaces(); }, [loadSpaces]);
  useLiveRefresh("mentor", () => { loadSpaces(); });

  const active = useMemo(() => orderStrip(activeRaw, spaces), [activeRaw, spaces]);

  const addOptimistic = useCallback((r: OptimisticRequest) => {
    rememberRequest(r);
    setOpt((p) => [...p.filter((x) => x.mentorId !== r.mentorId), r]);
    // یک بار هم از سرور بخون تا ردیف واقعی جایگزین بشه
    setTimeout(() => { load(); }, 600);
  }, [load]);

  /** رابطه‌ی من با هر مربی برای برچسب کارت‌های کشف */
  const relOf = useMemo(() => {
    const m = new Map<string, "ACTIVE" | "SENT" | "INVITED">();
    for (const r of list) {
      if (r.status === "ACTIVE") m.set(r.counterpart.id, "ACTIVE");
      else if (r.status === "PENDING") m.set(r.counterpart.id, r.initiatedBy === "MENTOR" ? "INVITED" : "SENT");
    }
    for (const o of pendingOpt) if (!m.has(o.mentorId)) m.set(o.mentorId, "SENT");
    return m;
  }, [list, pendingOpt]);

  return { rows, spaces, error, load, invites, active, sent, past, pendingOpt, addOptimistic, relOf, loading: enabled && rows === null && !error };
}
