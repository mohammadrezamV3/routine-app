"use client";

// بخش «پیدا کردن مربی» صفحه‌ی ادغام‌شده: ویترین «محبوب» (چرخ افقی با اسنپ)، «ذخیره‌شده‌ها»، «تازه» و شبکه‌ی
// همه‌ی مربی‌ها با اسکرول بی‌نهایت. وقتی جست‌وجو یا دسته فعاله فقط نتیجه‌ها (همان شبکه) دیده می‌شن.
import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, SearchX, Users } from "lucide-react";
import { useSearchQuery } from "@/lib/useSearchQuery";
import { isBackoffStatus, limitNotice, parseRetryAfterSec } from "@/lib/searchClient";
import { networkError, readApiError } from "@/lib/mentorFormat";
import type { MentorCard, MentorsListResponse, MentorsPopularResponse } from "@/lib/mentorTypes";
import { tr, iso } from "@/lib/i18n";
import { CoachDiscoverCard, type CoachRel } from "./CoachDiscoverCard";
import { CoachEmpty } from "./CoachEmpty";
import { useSavedMentors } from "./MentorSaved";
import { Spinner } from "./Spinner";
import "./coach.css";
import "./coach-hub.css";

type CardProps = { signedIn: boolean; relOf: (id: string) => CoachRel; startingId: string | null; onStart: (m: MentorCard) => void };

function Rail({ title, icon, mentors, big, ...cp }: { title: string; icon?: React.ReactNode; mentors: MentorCard[]; big?: boolean } & CardProps) {
  return (
    <section className="hub-sec">
      <div className="hub-sec-head"><h2 className="hub-sec-title">{icon}{title}</h2></div>
      <ul className={`hub-rail${big ? " is-big" : ""}`}>
        {mentors.map((m) => (
          <li key={m.userId} className="hub-rail-item">
            <CoachDiscoverCard mentor={m} big={big} rel={cp.relOf(m.userId)} signedIn={cp.signedIn} starting={cp.startingId === m.userId} onStart={cp.onStart} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CoachHubDiscover({ q, cat, ...cp }: { q: string; cat: string } & CardProps) {
  const searching = !!q || !!cat;
  return (
    <div className="hub-discover">
      {!searching && <Showcase {...cp} />}
      <Grid q={q} cat={cat} searching={searching} {...cp} />
    </div>
  );
}

function Showcase(cp: CardProps) {
  const saved = useSavedMentors();
  const [data, setData] = useState<MentorsPopularResponse | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let off = false;
    fetch("/api/mentors/popular", { cache: "no-store" })
      .then(async (r) => { if (!r.ok) throw new Error(); const d: MentorsPopularResponse = await r.json(); if (!off) setData(d); })
      .catch(() => { if (!off) setFailed(true); });
    return () => { off = true; };
  }, []);
  const savedCards = cp.signedIn ? (saved?.cards ?? []) : [];
  if (failed) return null;
  if (!data) return <section className="hub-sec" aria-hidden="true"><div className="hub-sec-head"><span className="hub-sk hub-sk-title" /></div><ul className="hub-rail is-big"><li className="hub-rail-item"><span className="hub-sk hub-sk-big" /></li><li className="hub-rail-item"><span className="hub-sk hub-sk-big" /></li></ul></section>;
  return (
    <>
      {data.mentors.length > 0 && <Rail title={tr("محبوب", "Popular")} mentors={data.mentors} big {...cp} />}
      {savedCards.length > 0 && <Rail title={tr("ذخیره‌شده‌ها", "Saved")} icon={<Bookmark size={14} aria-hidden="true" />} mentors={savedCards} {...cp} />}
      {(data.newcomers?.length ?? 0) > 0 && <Rail title={tr("تازه", "New")} mentors={data.newcomers ?? []} {...cp} />}
    </>
  );
}

function Grid({ q, cat, searching, ...cp }: { q: string; cat: string; searching: boolean } & CardProps) {
  const key = `${cat}|${q}`;
  const first = useSearchQuery<MentorsListResponse>({
    query: key,
    minLength: 0,
    debounceMs: q ? 250 : 0,
    buildUrl: (k) => {
      const i = k.indexOf("|");
      const c = k.slice(0, i), qq = k.slice(i + 1);
      const p = new URLSearchParams();
      if (qq) p.set("q", qq);
      if (c) p.set("cat", c);
      p.set("page", "1");
      return `/api/mentors?${p}`;
    },
    parse: (j) => j as MentorsListResponse,
  });

  const [extra, setExtra] = useState<MentorCard[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  useEffect(() => { setExtra([]); setPage(1); setMoreError(null); setHasMore(!!first.data?.hasMore); }, [first.data]);

  const base = first.data?.mentors ?? null;
  const all = base ? [...base, ...extra.filter((m) => !base.some((x) => x.userId === m.userId))] : null;

  const loadMore = useCallback(async () => {
    if (moreBusy || !hasMore) return;
    setMoreBusy(true); setMoreError(null);
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (cat) p.set("cat", cat);
    p.set("page", String(page + 1));
    try {
      const res = await fetch(`/api/mentors?${p}`, { cache: "no-store" });
      if (!res.ok) {
        setMoreError(isBackoffStatus(res.status) ? limitNotice(res.status, parseRetryAfterSec(res.headers.get("Retry-After"))) : await readApiError(res, tr("فهرست مربی‌ها دریافت نشد؛ دوباره تلاش کن", "Couldn't load mentors. Try again")));
        return;
      }
      const d: MentorsListResponse = await res.json();
      setExtra((e) => [...e, ...d.mentors]);
      setHasMore(!!d.hasMore);
      setPage((n) => n + 1);
    } catch {
      setMoreError(networkError());
    } finally {
      setMoreBusy(false);
    }
  }, [moreBusy, hasMore, q, cat, page]);

  // اسکرول بی‌نهایت: نگهبان ته شبکه
  const sentinel = useRef<HTMLDivElement>(null);
  const loadRef = useRef(loadMore); loadRef.current = loadMore;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || moreError || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) loadRef.current(); }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, moreError, all?.length]);

  const title = searching ? tr("نتیجه‌ها", "Results") : tr("همه‌ی مربی‌ها", "All mentors");

  return (
    <section className="hub-sec" aria-live="polite">
      <div className="hub-sec-head"><h2 className="hub-sec-title">{title}</h2></div>
      {first.notice && <p className="search-notice" role="status">{first.notice}</p>}
      {!all && !first.notice && (
        <ul className="hub-grid" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <li key={i}><span className="hub-sk hub-sk-card" /></li>)}</ul>
      )}
      {all && all.length === 0 && (
        <CoachEmpty
          icon={searching ? <SearchX size={28} aria-hidden="true" /> : <Users size={28} aria-hidden="true" />}
          text={q ? tr(`مربی‌ای برای «${q}» پیدا نشد`, `No mentors found for "${iso(q)}"`) : searching ? tr("مربی‌ای در این دسته نیست", "No mentors in this category") : tr("هنوز مربی‌ای منتشر نشده", "No mentors have been published yet")}
        />
      )}
      {all && all.length > 0 && (
        <ul className="hub-grid m-stagger">
          {all.map((m) => (
            <li key={m.userId} className="hub-grid-item">
              <CoachDiscoverCard mentor={m} rel={cp.relOf(m.userId)} signedIn={cp.signedIn} starting={cp.startingId === m.userId} onStart={cp.onStart} />
            </li>
          ))}
        </ul>
      )}
      {all && hasMore && (
        <div className="hub-more" ref={sentinel}>
          {moreError && <p className="chpf-error" role="alert">{moreError}</p>}
          <button type="button" className="btn btn-ghost" onClick={loadMore} disabled={moreBusy}>
            {moreBusy ? <Spinner size={14} /> : moreError ? tr("تلاش دوباره", "Try again") : tr("بیشتر", "More")}
          </button>
        </div>
      )}
    </section>
  );
}
