"use client";

// «مربی‌ها» (/mentors): یک صفحه برای «مربی‌های من» و «پیدا کردن مربی» (مربی نسخه‌ی 4، docs/coach-v3.md).
// بالا: هیروی زنده + جست‌وجو و دسته؛ بعد نوار مربی‌های من (فقط واردشده‌ی دارای همکاری)؛ بعد کشف.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import { GraduationCap, LayoutDashboard, Search } from "lucide-react";
import { MENTOR_CATEGORIES, MENTOR_CATEGORY_META, isMentorCategory, restrictCategories, type MentorCategory } from "@/lib/mentorCategories";
import { SECTION_META } from "@/lib/sections";
import { SEARCH_QUERY_MAX } from "@/lib/mentorSearch";
import { fetchMentorProfile } from "@/lib/mentorProfileCache";
import { coachHref } from "./CoachDiscoverCard";
import type { MentorCard, MentorProfileResponse, MyMentorship } from "@/lib/mentorTypes";
import { tr } from "@/lib/i18n";
import { CoachHubDiscover } from "./CoachHubDiscover";
import { CoachHubMine } from "./CoachHubMine";
import { MentorPlatformNotice } from "./MentorPlatformNotice";
import { SavedMentorsProvider } from "./MentorSaved";
import { SegmentedTabs } from "./SegmentedTabs";
import { SmartLink } from "./SmartLink";
import { useSection } from "./SectionProvider";
import { useHubMine } from "./useHubMine";
import { useMentorSelf } from "./useMentorSelf";
import "./coach.css";
import "./coach-hub.css";

const RequestSheet = dynamic(() => import("./CoachRequestSheet").then((m) => m.CoachRequestSheet), { ssr: false });

export function CoachHub() {
  return (
    <Suspense fallback={<HubShell><HubHero /></HubShell>}>
      <SavedMentorsProvider>
        <Hub />
      </SavedMentorsProvider>
    </Suspense>
  );
}

function HubShell({ children }: { children: React.ReactNode }) {
  return <div className="ch-page hub-page">{children}</div>;
}

function HubHero({ chip }: { chip?: React.ReactNode }) {
  return (
    <header className="hub-hero">
      <span className="hub-aurora" aria-hidden="true" />
      <div className="hub-hero-row">
        <h1 className="hub-title"><span className="hub-title-in">{tr("مربی‌ها", "Mentors")}</span></h1>
        {chip}
      </div>
    </header>
  );
}

/** چیپ «پنل مربی» (فقط برای کسی که پروفایل مربی‌گری داره) */
function MentorChip() {
  const self = useMentorSelf();
  if (self.status !== "ready" || !self.profile) return null;
  return (
    <SmartLink href="/mentor" className="btn btn-outline btn-sm hub-chip">
      <LayoutDashboard size={15} aria-hidden="true" /> {tr("پنل مربی", "Mentor panel")}
    </SmartLink>
  );
}

/** ردیف نرم «مربی شو» ته صفحه برای کسی که هنوز مربی نیست */
function BecomeRow({ signedIn }: { signedIn: boolean }) {
  const self = useMentorSelf();
  if (self.status !== "ready" || self.profile) return null;
  return <BecomeLink signedIn={signedIn} />;
}
function BecomeLink({ signedIn }: { signedIn: boolean }) {
  const target = "/mentor/settings?open=profile";
  return (
    <SmartLink href={signedIn ? target : `/auth/signup?callbackUrl=${encodeURIComponent(target)}`} className="hub-become">
      <span className="hub-become-ico" aria-hidden="true"><GraduationCap size={18} /></span>
      <span className="hub-become-text">{tr("خودت مربی هستی؟", "Are you a mentor?")} <b>{tr("مربی شو", "Become a mentor")}</b></span>
    </SmartLink>
  );
}

function Hub() {
  const { status } = useSession();
  const signedIn = status === "authenticated";
  const router = useRouter();
  const sp = useSearchParams();
  const section = useSection();
  const cats = useMemo(() => restrictCategories(MENTOR_CATEGORIES, section ? SECTION_META[section].mentorCategories : null), [section]);

  const catRaw = sp.get("cat") ?? sp.get("category") ?? "";
  const [cat, setCat] = useState<string>(isMentorCategory(catRaw) && (cats as readonly string[]).includes(catRaw) ? catRaw : "");
  const [qInput, setQInput] = useState((sp.get("q") ?? "").replace(/\s+/g, " ").slice(0, SEARCH_QUERY_MAX));
  const q = qInput.replace(/\s+/g, " ").trim().slice(0, SEARCH_QUERY_MAX);
  const effQ = q.length >= 2 ? q : "";

  // نشانی همگام می‌مونه (قابل اشتراک) بدون ناوبری
  useEffect(() => {
    const p = new URLSearchParams();
    if (effQ) p.set("q", effQ);
    if (cat) p.set("cat", cat);
    const qs = p.toString();
    try { window.history.replaceState(window.history.state, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname); } catch { /* مهم نیست */ }
  }, [effQ, cat]);

  const mine = useHubMine(signedIn);

  // ── شروع سریع از روی کارت ──
  const [startingId, setStartingId] = useState<string | null>(null);
  // شیت درخواست mount می‌مونه تا جمع‌شدنش به دکمه تموم بشه؛ startKey هر بار شیت رو تازه می‌سازه (فرم پاک)
  const [startFor, setStartFor] = useState<{ card: MentorCard; detail: MentorProfileResponse; key: number } | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const startSeq = useRef(0);
  const [note, setNote] = useState<string | null>(null);
  const onStart = useCallback(async (card: MentorCard) => {
    setNote(null);
    if (!signedIn) {
      router.push(`/auth/signup?callbackUrl=${encodeURIComponent(`${coachHref(card, false)}?start=1`)}`);
      return;
    }
    setStartingId(card.userId);
    try {
      const res = await fetchMentorProfile(card.userId);
      if (!res.ok) { router.push(`/mentors/${card.userId}?start=1`); return; }
      const detail: MentorProfileResponse = await res.json();
      const mm = detail.myMentorship;
      if (mm && mm.status !== "ENDED" && mm.status !== "REJECTED") { router.push(`/mentors/${card.userId}`); return; }
      startSeq.current += 1;
      setStartFor({ card, detail, key: startSeq.current });
      setStartOpen(true);
    } catch {
      setNote(tr("اتصال برقرار نشد؛ دوباره تلاش کن", "Couldn't connect. Try again"));
    } finally {
      setStartingId(null);
    }
  }, [signedIn, router]);

  const mineRef = useRef<HTMLDivElement>(null);
  const onSent = (m: MyMentorship) => {
    if (!startFor) return;
    const c = startFor.card;
    mine.addOptimistic({ id: m.id, mentorId: c.userId, name: c.name, avatarUrl: c.avatarUrl, golden: c.golden, at: new Date().toISOString() });
  };
  const onDone = () => {
    setStartOpen(false);
    try { mineRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); } catch { /* مهم نیست */ }
  };

  const relOf = useCallback((id: string) => mine.relOf.get(id) ?? null, [mine.relOf]);

  return (
    <HubShell>
      <HubHero chip={signedIn ? <MentorChip /> : undefined} />

      <div className="hub-bar">
        <div className="hub-search">
          <Search size={18} className="hub-search-ico" aria-hidden="true" />
          <input
            type="search" inputMode="search" enterKeyHint="search" autoComplete="off"
            className="wsearch-newform-name trade-glass-field hub-search-input"
            value={qInput} maxLength={SEARCH_QUERY_MAX + 20} onChange={(e) => setQInput(e.target.value)}
            placeholder={tr("نام یا تخصص مربی", "Mentor name or specialty")} aria-label={tr("جست‌وجوی مربی", "Search mentors")}
          />
        </div>
        {cats.length > 1 && (
          <SegmentedTabs<string>
            className="hub-tabs"
            active={cat} onChange={setCat} ariaLabel={tr("دسته‌ی مربی", "Mentor category")}
            options={[{ value: "", label: tr("همه", "All") }, ...cats.map((c) => ({ value: c as string, label: MENTOR_CATEGORY_META[c as MentorCategory].short }))]}
          />
        )}
      </div>

      {note && <p className="hub-note" role="alert">{note}</p>}

      {signedIn && <div id="hub-mine" ref={mineRef} className="hub-mine-anchor"><CoachHubMine mine={mine} /></div>}

      <CoachHubDiscover q={effQ} cat={cat} signedIn={signedIn} relOf={relOf} startingId={startingId} onStart={onStart} />

      {signedIn ? <BecomeRow signedIn /> : <BecomeLink signedIn={false} />}
      <MentorPlatformNotice />

      {startFor && (
        <RequestSheet
          key={startFor.key}
          open={startOpen}
          mentorId={startFor.card.userId}
          mentorName={(startFor.card.name || "").trim().split(/\s+/)[0] || startFor.card.name}
          mentorCategories={startFor.detail.mentor.categories}
          intakeQuestions={startFor.detail.mentor.intakeQuestions ?? []}
          onClose={() => setStartOpen(false)}
          onSent={onSent}
          onDone={onDone}
          onStale={() => mine.load()}
        />
      )}
    </HubShell>
  );
}
