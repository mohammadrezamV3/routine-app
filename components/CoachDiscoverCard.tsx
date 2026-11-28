"use client";

import "./coach.css";
import "./coach-hub.css";
import { useRouter } from "next/navigation";
import { Bookmark } from "lucide-react";
import { SmartLink } from "./SmartLink";
import { CoachAvatar } from "./CoachAvatar";
import { GoldenName } from "./GoldenName";
import { Spinner } from "./Spinner";
import { useSavedMentors } from "./MentorSaved";
import { categoryLabel } from "./MentorBadges";
import { prefetchMentorProfile } from "@/lib/mentorProfileCache";
import { isPlainClick, openWithTransition, vtAvatarName, vtNameName } from "@/lib/coachViewTransition";
import { useCardTilt } from "@/lib/useCardTilt";
import { toEnDigits } from "@/lib/schedule";
import { faNum } from "@/lib/jalali";
import type { MentorCard } from "@/lib/mentorTypes";
import { tr, iso } from "@/lib/i18n";
import { useRef } from "react";

/** تیک تایید کنار نام مربی (فقط وقتی هویتش تایید شده) */
export function CoachVerifiedMark({ size = 16 }: { size?: number }) {
  return (
    <span className="chd-verified" role="img" aria-label={tr("تایید شده", "Verified")}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--bg)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/** خط وضعیت جای خالی: «جای خالی دارد» / «پر» / بسته */
export function coachSeatLine(m: Pick<MentorCard, "availability" | "acceptingStudents">): { text: string; tone: "open" | "full" | "none" } {
  const a = m.availability ?? (m.acceptingStudents ? "OPEN" : "CLOSED");
  if (a === "OPEN") return { text: tr("جای خالی دارد", "Has openings"), tone: "open" };
  if (a === "FULL") return { text: tr("پر", "Full"), tone: "full" };
  if (a === "AWAY") return { text: tr("فعلا در دسترس نیست", "Away for now"), tone: "none" };
  return { text: tr("فعلا شاگرد نمی‌پذیرد", "Not taking students"), tone: "none" };
}

/** رابطه‌ی من با این مربی (برای برچسب جای دکمه‌ی شروع) */
export type CoachRel = "ACTIVE" | "SENT" | "INVITED" | null;

export function coachCanStart(m: Pick<MentorCard, "availability" | "acceptingStudents">): boolean {
  return (m.availability ?? (m.acceptingStudents ? "OPEN" : "CLOSED")) === "OPEN" && m.acceptingStudents;
}

/** نشانی صفحه‌ی مربی؛ مهمان با نام کاربری از صفحه‌ی عمومی (SSR) میره */
export function coachHref(m: Pick<MentorCard, "userId" | "username">, signedIn: boolean): string {
  return !signedIn && m.username ? `/c/${m.username}` : `/mentors/${m.userId}`;
}

/**
 * کارت مربی (فهرست و ویترین «محبوب»): آواتار با حلقه‌ی امتیاز، نام + تیک، عنوان، امتیاز، شاگرد، جای خالی،
 * دسته‌ها، ذخیره و دکمه‌ی «شروع». باز شدن صفحه‌ی مربی با انتقال نرم آواتار و نام.
 */
export function CoachDiscoverCard({
  mentor, big, rel = null, signedIn = false, starting = false, onStart,
}: {
  mentor: MentorCard;
  big?: boolean;
  rel?: CoachRel;
  signedIn?: boolean;
  starting?: boolean;
  onStart?: (m: MentorCard) => void;
}) {
  const router = useRouter();
  const saved = useSavedMentors();
  const isSaved = saved?.isSaved(mentor.userId) ?? false;
  const seat = coachSeatLine(mentor);
  const line = toEnDigits([mentor.routineRole, mentor.headline].filter(Boolean).join(" · "));
  const hasRating = mentor.ratingCount > 0 && mentor.ratingAvg > 0;
  const user = { id: mentor.userId, name: mentor.name, lastName: null, username: mentor.username ?? null, avatarUrl: mentor.avatarUrl, golden: mentor.golden };
  const href = coachHref(mentor, signedIn);
  const tilt = useCardTilt<HTMLElement>(big ? 5 : 3);
  const avRef = useRef<HTMLSpanElement>(null);
  const nmRef = useRef<HTMLSpanElement>(null);
  const first = (mentor.name || "").trim().split(/\s+/)[0] || mentor.name;

  function open(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!isPlainClick(e)) return;
    const ok = openWithTransition(
      () => router.push(href),
      [{ el: avRef.current, name: vtAvatarName(mentor.userId) }, { el: nmRef.current, name: vtNameName(mentor.userId) }],
      `[data-vt="${vtAvatarName(mentor.userId)}"]`,
    );
    if (ok) e.preventDefault();
  }

  const label = rel === "ACTIVE" ? tr("مربی تو", "Your mentor") : rel === "SENT" ? tr("منتظر جواب", "Waiting for a reply") : rel === "INVITED" ? tr("دعوتت کرده", "Invited you") : null;
  const startable = !rel && coachCanStart(mentor);

  return (
    <article ref={tilt} className={`ch-card hub-card hub-hair hub-tilt${big ? " is-big" : ""}`}>
      <SmartLink
        href={href}
        prefetch={false}
        className="hub-card-link"
        draggable={false}
        onClick={open}
        onPointerDown={() => signedIn && prefetchMentorProfile(mentor.userId)}
        onMouseEnter={() => signedIn && prefetchMentorProfile(mentor.userId)}
      >
        <span ref={avRef} className="hub-card-av"><CoachAvatar user={user} size={big ? 84 : 60} ring={hasRating ? (mentor.ratingAvg / 5) * 100 : null} /></span>
        <span className="hub-card-main">
          <span className="hub-name">
            <span ref={nmRef}><GoldenName golden={mentor.golden} staff={mentor.staff}>{mentor.name}</GoldenName></span>
            {mentor.identityVerified && <CoachVerifiedMark size={big ? 18 : 16} />}
          </span>
          {line && <span className="hub-head" title={line}>{line}</span>}
          <span className="hub-meta">
            {hasRating && <span><b>{faNum(mentor.ratingAvg.toFixed(1))}</b> ({faNum(mentor.ratingCount)})</span>}
            <span>{tr(`${faNum(mentor.activeStudents)} شاگرد`, `${faNum(mentor.activeStudents)} ${mentor.activeStudents === 1 ? "student" : "students"}`)}</span>
            <span className={seat.tone === "open" ? "chd-open" : seat.tone === "full" ? "chd-full" : undefined}>{seat.text}</span>
          </span>
          {mentor.categories.length > 0 && (
            <span className="hub-cats">{mentor.categories.slice(0, 3).map((c) => <span key={c} className="hub-cat">{categoryLabel(c)}</span>)}</span>
          )}
        </span>
      </SmartLink>
      <div className="hub-card-actions">
        {saved && signedIn && (
          <button
            type="button"
            className="btn btn-ghost btn-icon chd-save"
            aria-pressed={isSaved}
            aria-label={isSaved ? tr(`برداشتن ${mentor.name} از ذخیره‌ها`, `Remove ${iso(mentor.name)} from saved`) : tr(`ذخیره‌ی ${mentor.name}`, `Save ${iso(mentor.name)}`)}
            onClick={() => saved.toggle(mentor)}
          >
            <Bookmark size={20} fill={isSaved ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        )}
        {label && <span className="hub-rel">{label}</span>}
        {startable && onStart && (
          <button type="button" className={`btn btn-primary btn-sm${starting ? " is-loading" : ""}`} onClick={() => onStart(mentor)} disabled={starting}>
            {starting ? <Spinner size={14} /> : (big ? tr(`شروع با ${first}`, `Start with ${iso(first)}`) : tr("شروع", "Start"))}
          </button>
        )}
      </div>
    </article>
  );
}
