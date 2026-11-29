"use client";

import "./coach.css";
import "./coach-pages.css";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import { Check, ChevronLeft, UserPlus, X } from "lucide-react";
import { SmartLink } from "./SmartLink";
import { CoachSkeleton } from "./CoachSkeleton";
import { GradientRing } from "./GradientRing";
import { CoachPanelShell } from "./CoachPanelShell";
import { CoachAvatar } from "./CoachAvatar";
import { CoachNomoLine } from "./CoachNomoLine";
import { CoachEmpty } from "./CoachEmpty";
import { CoachSheet } from "./CoachSheet";
import { CoachPress } from "./CoachPress";
import { MentorDashError, mentorApi } from "./MentorDashKit";
import { MentorAvailabilityQuick } from "./MentorAvailabilityQuick";
import { useMentorSelf } from "./useMentorSelf";
import { Spinner } from "./Spinner";
import { useLiveRefresh, useVisiblePolling } from "@/lib/liveSync";
import { jMonthName, toJalali, weekdayName } from "@/lib/jalali";
import { publicUserName } from "@/lib/mentorTypes";
import type { MentorshipRow, MentorshipsResponse } from "@/lib/mentorTypes";
import type { CoachInboxItem, CoachToday } from "@/lib/coachTypes";
import { coachOnboarding, coachStepHref, type CoachStepKey } from "@/lib/coachOnboarding";
import { tr } from "@/lib/i18n";

const RequestSheet = dynamic(() => import("./MentorTodayRequest").then((m) => m.MentorTodayRequestSheet), { ssr: false });

/** یک جمله‌ی انسانی برای دلیل حضور در «منتظر تو» */
function reasonText(it: CoachInboxItem): { text: string; warn: boolean } {
  const r = it.reason;
  switch (r.kind) {
    case "request": return { text: tr("می‌خواد شاگردت بشه", "Wants to be your student"), warn: false };
    case "unread": return { text: tr(`${r.count} پیام تازه فرستاده`, `Sent ${r.count} new ${r.count === 1 ? "message" : "messages"}`), warn: false };
    case "idle": return { text: tr(`${r.days} روزه خبری نیست`, `No news for ${r.days} ${r.days === 1 ? "day" : "days"}`), warn: true };
    case "change_request": return { text: tr(`برای «${r.programTitle}» تغییر خواسته`, `Asked for changes to "${r.programTitle}"`), warn: true };
    case "week_ready": return { text: tr("گزارش هفته‌ش آماده‌ست", "Their weekly report is ready"), warn: false };
    case "goal_done": return { text: tr(`هدف «${r.title}» تموم شد`, `Finished the goal "${r.title}"`), warn: false };
  }
}

function itemHref(it: CoachInboxItem): string {
  const base = `/mentor/students/${it.user.id}`;
  return it.reason.kind === "week_ready" ? `${base}/week?w=${it.reason.weekStart}` : base;
}

function availabilityInfo(a: "OPEN" | "CLOSED" | "AWAY" | "FULL"): { label: string; ok: boolean } {
  switch (a) {
    case "OPEN": return { label: tr("پذیرش باز", "Accepting"), ok: true };
    case "CLOSED": return { label: tr("پذیرش بسته", "Not accepting"), ok: false };
    case "AWAY": return { label: tr("در دسترس نیستم", "Away"), ok: false };
    case "FULL": return { label: tr("ظرفیت پره", "Full"), ok: false };
  }
}

function useTodayLabel(): string {
  const [label, setLabel] = useState("");
  useEffect(() => {
    const d = new Date();
    const j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    setLabel(`${weekdayName(d.getDay())} ${j[2]} ${jMonthName(j[1] - 1)}`);
  }, []);
  return label;
}

/** شروع مربی تازه: یک کارت سه‌قدمی و یک دکمه‌ی اصلی فقط برای قدم بعدی */
function OnboardingCard({ profile }: { profile: Parameters<typeof coachOnboarding>[0] }) {
  const o = coachOnboarding(profile);
  if (o.complete) return null;
  const label: Record<CoachStepKey, string> = {
    profile: tr("پروفایلت رو بساز", "Create your profile"),
    terms: tr("شرایط رو قبول کن", "Accept the terms"),
    publish: tr("منتشر کن تا پیدات کنن", "Publish so students find you"),
  };
  const cta: Record<CoachStepKey, string> = {
    profile: tr("ساخت پروفایل", "Create profile"),
    terms: tr("قبول شرایط", "Accept terms"),
    publish: tr("منتشر کردن", "Publish"),
  };
  return (
    <section className="ch-card ch-card-lg chp-onb" data-tilt aria-label={tr("شروع", "Getting started")}>
      <GradientRing value={o.ratio} size={92} stroke={9}>
        <span className="chp-ring-num">{o.doneCount}/3</span>
      </GradientRing>
      <div className="chp-onb-body">
        <p className="chp-hero-line">{tr("با سه قدم کوتاه مربی می‌شی", "Three short steps and you are a coach")}</p>
        <ol className="chp-onb-steps">
          {o.steps.map((st) => (
            <li key={st.key} className={`chp-onb-step${st.done ? " is-done" : st.key === o.next ? " is-next" : ""}`}>
              <span className="chp-onb-dot" aria-hidden="true">{st.done ? <Check size={12} strokeWidth={3} /> : null}</span>
              {label[st.key]}
            </li>
          ))}
        </ol>
        {o.next && <SmartLink href={coachStepHref(o.next)} className="btn btn-primary chp-onb-cta">{cta[o.next]}</SmartLink>}
      </div>
    </section>
  );
}

export function CoachTodayPage() {
  const { data: session } = useSession();
  const [data, setData] = useState<CoachToday | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [availOpen, setAvailOpen] = useState(false);
  const [reqRow, setReqRow] = useState<MentorshipRow | null>(null);
  const [reqBusy, setReqBusy] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [confirmNo, setConfirmNo] = useState<string | null>(null);
  const [rowErr, setRowErr] = useState<{ id: string; msg: string } | null>(null);
  const self = useMentorSelf();
  const dateLabel = useTodayLabel();

  const load = useCallback(async (silent = false) => {
    if (!silent) setError(null);
    const r = await mentorApi<CoachToday>("/api/mentor/today");
    if (!r.ok) { if (!silent) setError(r.error); return; }
    setData(r.data);
  }, []);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh("mentor", () => { load(true); });
  useVisiblePolling(() => { load(true); }, 30_000);

  async function openRequest(mentorshipId: string) {
    if (reqBusy) return;
    setReqBusy(mentorshipId);
    const r = await mentorApi<MentorshipsResponse>("/api/mentorships?role=mentor");
    setReqBusy(null);
    if (!r.ok) { setError(r.error); return; }
    const row = (r.data.mentorships || []).find((m) => m.id === mentorshipId);
    if (row) setReqRow(row); else load(true);
  }

  async function answer(mentorshipId: string, action: "accept" | "reject") {
    if (rowBusy) return;
    setRowBusy(mentorshipId);
    setRowErr(null);
    const r = await mentorApi<unknown>(`/api/mentorships/${mentorshipId}`, { method: "PATCH", body: { action } });
    setRowBusy(null);
    setConfirmNo(null);
    if (!r.ok) {
      setRowErr({ id: mentorshipId, msg: r.error });
      if (r.status === 409 || r.status === 404) load(true);
      return;
    }
    load(true);
  }

  const first = (session?.user?.name || "").trim().split(/\s+/)[0];
  const greet = (
    <span className="chp-greet">
      {dateLabel && <span className="chp-date">{dateLabel}</span>}
      <span>{first ? tr(`سلام ${first}`, `Hello ${first}`) : tr("سلام", "Hello")}</span>
    </span>
  );

  const profile = data?.profile ?? null;
  const av = profile ? availabilityInfo(profile.availability) : null;
  const pill = profile && av && (
    <button type="button" className={`ch-pill ${av.ok ? "is-ok" : "is-warn"}`} onClick={() => setAvailOpen(true)} aria-haspopup="dialog" aria-label={tr(`وضعیت پذیرش: ${av.label}`, `Availability: ${av.label}`)}>
      <span className="chp-avail-dot" aria-hidden="true" />
      {av.label}
    </button>
  );

  let body: React.ReactNode;
  if (error && !data) body = <MentorDashError message={error} onRetry={() => load()} />;
  else if (!data) body = <CoachSkeleton variant="today" rows={3} />;
  else if (!data.profile) body = <OnboardingCard profile={null} />;
  else {
    const { counts, hint, inbox, students } = data;
    body = (
      <>
        {error && <MentorDashError message={error} onRetry={() => load()} />}
        <OnboardingCard profile={self.profile} />
        {counts.students === 0 ? (
          <CoachEmpty
            icon={<UserPlus size={28} aria-hidden="true" />}
            text={tr("هنوز شاگردی نداری. یکی رو دعوت کن یا منتظر درخواست بمون.", "No students yet. Invite one or wait for a request.")}
            action={<SmartLink href="/mentor/students?invite=1" className="btn btn-primary">{tr("دعوت شاگرد", "Invite a student")}</SmartLink>}
          />
        ) : (
          <div className="chp-cols">
            <section className="ch-card ch-card-lg chp-hero chp-a-hero" data-tilt aria-label={tr("امروز", "Today")}>
              <div className="chp-hero-top">
              <GradientRing value={counts.students ? counts.doneToday / counts.students : 0} size={124} stroke={11}>
                <span className="chp-ring-num">{counts.doneToday}/{counts.students}</span>
              </GradientRing>
              <div className="chp-hero-body">
                <p className="chp-hero-line">{tr(`${counts.doneToday} نفر امروزشون رو کامل کردن`, `${counts.doneToday} ${counts.doneToday === 1 ? "person" : "people"} completed today`)}</p>
                <div className="chp-hero-nums">
                  <span className="chp-num"><b>{counts.students}</b><span>{tr("شاگرد", "Students")}</span></span>
                  <span className="chp-num"><b className={counts.waiting ? "is-warn" : undefined}>{counts.waiting}</b><span>{tr("منتظر تو", "Waiting for you")}</span></span>
                </div>
              </div>
              </div>
            {students.length > 0 && (
              <ul className="chp-strip" aria-label={tr("امروز شاگردها", "Students today")}>
                {students.map((s) => (
                  <li key={s.mentorshipId}>
                    <SmartLink href={`/mentor/students/${s.user.id}`}>
                      <CoachAvatar user={s.user} size={48} ring={s.todayRate} />
                      <span className="chp-strip-name">{s.user.name || s.user.username || publicUserName(s.user)}</span>
                    </SmartLink>
                  </li>
                ))}
              </ul>
            )}
            </section>

            {hint && <CoachNomoLine className="chp-a-nomo" text={<><b>{tr("نومو:", "Nomo:")}</b> {hint}</>} />}

            <section className="chp-col chp-a-inbox">
              <h2 className="ch-section-title">{tr("منتظر تو", "Waiting for you")}</h2>
              {inbox.length === 0 ? (
                <CoachEmpty text={tr("چیزی منتظرت نیست. دمت گرم!", "Nothing is waiting for you. Nice work!")} />
              ) : (
                <ul className="ch-list m-stagger">
                  {inbox.map((it) => {
                    const why = reasonText(it);
                    const mid = it.reason.mentorshipId;
                    const avatar = <CoachAvatar user={it.user} size={44} />;
                    if (it.reason.kind !== "request") {
                      return (
                        <li key={it.id}>
                          <SmartLink href={itemHref(it)} className="ch-row">
                            {avatar}
                            <span className="ch-row-main">
                              <span className="ch-row-title">{publicUserName(it.user)}</span>
                              <span className={`ch-row-sub${why.warn ? " chp-tone-warn" : ""}`}>{why.text}</span>
                            </span>
                            <ChevronLeft size={18} className="ch-chev dir-flip" aria-hidden="true" />
                          </SmartLink>
                        </li>
                      );
                    }
                    const busy = rowBusy === mid;
                    const asking = confirmNo === mid;
                    return (
                      <li key={it.id}>
                        <div className="ch-row chp-irow">
                          <CoachPress className="chp-irow-main" onPress={() => { if (!reqBusy && !busy) openRequest(mid); }}>
                            {avatar}
                            <span className="ch-row-main">
                              <span className="ch-row-title">{publicUserName(it.user)}</span>
                              <span className="ch-row-sub">{asking ? tr("رد بشه؟", "Decline this request?") : why.text}</span>
                            </span>
                          </CoachPress>
                          <span className="chp-irow-actions">
                            {busy || reqBusy === mid ? <Spinner size={16} label={null} /> : asking ? (
                              <>
                                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmNo(null)}>{tr("نه", "No")}</button>
                                <button type="button" className="btn btn-danger btn-sm" onClick={() => answer(mid, "reject")}>{tr("رد کن", "Decline")}</button>
                              </>
                            ) : (
                              <>
                                <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setConfirmNo(mid)} aria-label={tr("رد کردن", "Decline")}><X size={18} aria-hidden="true" /></button>
                                <button type="button" className="btn btn-primary btn-sm" disabled={!!profile?.suspended} onClick={() => answer(mid, "accept")}>{tr("قبول", "Accept")}</button>
                              </>
                            )}
                          </span>
                        </div>
                        {rowErr?.id === mid && <div className="form-inline-error" role="alert">{rowErr.msg}</div>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

          </div>
        )}
      </>
    );
  }

  return (
    <CoachPanelShell title={greet} action={pill} wide badges={{ today: data?.counts.waiting || undefined }}>
      {body}
      <CoachSheet open={availOpen} onClose={() => setAvailOpen(false)} title={tr("وضعیت پذیرش", "Accepting students")} size="sm">
        {availOpen && <MentorAvailabilityQuick bare onChange={() => load(true)} />}
      </CoachSheet>
      {reqRow && <RequestSheet row={reqRow} onClose={() => setReqRow(null)} suspended={!!profile?.suspended} onChanged={() => load(true)} />}
    </CoachPanelShell>
  );
}
