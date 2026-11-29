"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Search, X } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { isEn, tr } from "@/lib/i18n";
import { useSearchQuery } from "@/lib/useSearchQuery";
import { tsApi } from "@/lib/timesheet/client";
import { addDays, jalaliLabel } from "@/lib/timesheet/planUtil";
import { tsColorVar } from "@/lib/timesheet/ui";
import type { TsCategory, TsTask } from "@/lib/timesheet/types";
import { statusLabel } from "@/components/TsTaskList";

type Res = { items: TsTask[]; next: string | null };

// نوار جست‌وجو + تاریخچه‌ی کارها (روز به روز، بارگذاری بیشتر)
export function TsTaskSearchBar({ q, onQ, history, onHistory }: { q: string; onQ: (v: string) => void; history: boolean; onHistory: (v: boolean) => void }) {
  return (
    <div className="ts-searchbar ts-rise" style={{ ["--i" as string]: 3 }}>
      <label className="ts-search">
        <Search size={16} />
        <input id="ts-search-input" className="wsearch-newform-name" value={q} onChange={(e) => onQ(e.target.value)} placeholder={tr("جست‌وجوی کارها...", "Search tasks...")} maxLength={80} aria-label={tr("جست‌وجوی کارها", "Search tasks")} />
        {q && <button type="button" className="btn btn-ghost btn-icon btn-sm ts-search-x" onClick={() => onQ("")} aria-label={tr("پاک کردن", "Clear")}><X size={15} /></button>}
      </label>
      <button type="button" className={`btn ${history ? "btn-tonal" : "btn-outline"} btn-sm`} onClick={() => onHistory(!history)} aria-pressed={history}><History size={15} />{tr("تاریخچه", "History")}</button>
    </div>
  );
}

export function TsTaskSearchResults({ q, history, categories, categoryId, today, onOpen }: { q: string; history: boolean; categories: TsCategory[]; categoryId: string | null; today: string; onOpen: (t: TsTask) => void }) {
  const en = isEn();
  const live = useSearchQuery<Res>({
    query: q,
    enabled: !history,
    buildUrl: (s) => `/api/timesheet/tasks/search?q=${encodeURIComponent(s)}${categoryId ? `&categoryId=${categoryId}` : ""}`,
    parse: (j) => ({ items: (j.items ?? []) as TsTask[], next: (j.next ?? null) as string | null }),
  });
  const [hist, setHist] = useState<Res | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"" | "DONE" | "MISSED">("");

  const loadHist = useCallback(async (cursor?: string) => {
    setLoading(true);
    try {
      const r = await tsApi.searchTasks({ from: addDays(today, -60), to: today, categoryId: categoryId || undefined, status: status || undefined, q: q.trim().length >= 2 ? q.trim() : undefined, cursor });
      setHist((cur) => (cursor && cur ? { items: [...cur.items, ...r.items], next: r.next } : r));
    } catch { /* پیام در بالای صفحه نیست؛ لیست خالی می‌مونه */ } finally { setLoading(false); }
  }, [today, categoryId, status, q]);
  useEffect(() => { if (history) { setHist(null); void loadHist(); } }, [history, loadHist]);

  const res = history ? hist : live.data;
  const busy = history ? loading : live.loading;
  const catOf = (id: string | null) => categories.find((c) => c.id === id);
  return (
    <section className="ts-card ts-tasks ts-rise">
      <h2 className="ts-section-title">{history ? <><History />{tr("تاریخچه‌ی کارها", "Task history")}</> : <><Search />{tr("نتیجه‌ی جست‌وجو", "Search results")}</>}</h2>
      {history && (
        <div className="ts-chips">
          {([["", tr("همه", "All")], ["DONE", tr("انجام شده", "Done")], ["MISSED", tr("جا مونده", "Missed")]] as const).map(([v, l]) => (
            <button key={v} type="button" className={`ts-chip${status === v ? " is-on" : ""}`} style={{ ["--c" as string]: "var(--accent)" }} onClick={() => setStatus(v)}>{l}</button>
          ))}
        </div>
      )}
      {live.notice && !history && <div className="search-notice" role="status">{live.notice}</div>}
      {!res && busy && <div className="ts-empty"><Spinner size={18} /></div>}
      {res && res.items.length === 0 && <div className="ts-empty">{tr("چیزی پیدا نشد", "Nothing found")}</div>}
      {res && res.items.length > 0 && (
        <ul className="ts-tlist">
          {res.items.map((t) => {
            const c = catOf(t.categoryId);
            return (
              <li key={t.id} className="ts-srow">
                <button type="button" className="ts-srow-btn" onClick={() => onOpen(t)}>
                  <span className={`ts-chip ts-status is-${t.status.toLowerCase()}`}>{statusLabel(t.status)}</span>
                  <span className="ts-srow-title">{t.title}</span>
                  {c && <span className="ts-chip" style={{ ["--c" as string]: tsColorVar(c.color) }}>{c.name}</span>}
                  {t.day && <span className="ts-hint ts-num">{jalaliLabel(t.day, en)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {res?.next && <button type="button" className="btn btn-tonal btn-sm" style={{ alignSelf: "center" }} disabled={busy} onClick={() => (history ? loadHist(res.next!) : undefined)}>{busy ? <Spinner size={15} /> : tr("بیشتر", "More")}</button>}
    </section>
  );
}
