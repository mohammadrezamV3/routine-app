"use client";

// نوار «مربی‌های من» در صفحه‌ی ادغام‌شده‌ی /mentors: کارت افقی هر مربی فعال (آواتار با حلقه‌ی امروز، هدف،
// مهم‌ترین چیز منتظر)، دعوت‌ها با قبول/نه روی خود کارت، درخواست‌های فرستاده با «لغو» و سابقه در یک ردیف لینک.
import { useState } from "react";
import { ChevronLeft, Target } from "lucide-react";
import { publicUserName, type MentorshipAction, type MentorshipRow } from "@/lib/mentorTypes";
import { fmtDate, fmtRelative } from "@/lib/mentorFormat";
import { pickPending, todayRate } from "@/lib/coachHub";
import { useAsyncAction } from "@/lib/useAsyncAction";
import { faNum } from "@/lib/jalali";
import { tr, iso } from "@/lib/i18n";
import { toEnDigits } from "@/lib/schedule";
import { CoachAvatar } from "./CoachAvatar";
import { GoldenName } from "./GoldenName";
import { categoryLabel } from "./MentorBadges";
import { MentorConfirmDialog } from "./MentorConfirmDialog";
import { MentorTermsAcceptance, isMentorTermsError, mentorTermsPayload, useMentorTermsStatus } from "./MentorTermsAcceptance";
import { SmartLink } from "./SmartLink";
import { Spinner } from "./Spinner";
import type { HubMine } from "./useHubMine";
import "./coach.css";
import "./coach-hub.css";

const pastLabel = (): Record<string, string> => ({ ENDED: tr("همکاری تموم شده", "Mentorship ended"), REJECTED: tr("قبول نشد", "Declined"), BLOCKED: tr("مسدود شده", "Blocked") });

export function CoachHubMine({ mine }: { mine: HubMine }) {
  const { rows, error, load, invites, active, sent, past, pendingOpt, spaces } = mine;
  const { pendingKey, error: actionError, run, clearError } = useAsyncAction();
  const [actionFor, setActionFor] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<MentorshipRow | null>(null);
  const [openPast, setOpenPast] = useState(false);
  const terms = useMentorTermsStatus();
  const [termsChecked, setTermsChecked] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [forceTerms, setForceTerms] = useState(false);
  const needTerms = forceTerms || (!terms.loading && !terms.studentAccepted);

  async function act(row: MentorshipRow, action: MentorshipAction) {
    setActionFor(row.id);
    const withTerms = action === "accept" && row.initiatedBy === "MENTOR";
    if (withTerms && needTerms && !termsChecked) { setTermsError(tr("برای قبول کردن، شرایط رو بپذیر", "Accept the terms to continue")); return; }
    const ok = await run(`${action}:${row.id}`, async () => {
      const res = await fetch(`/api/mentorships/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...(withTerms ? mentorTermsPayload(needTerms && termsChecked) : {}) }),
      });
      if (!res.ok && withTerms) {
        const j = await res.clone().json().catch(() => null);
        if (isMentorTermsError(j)) { setForceTerms(true); setTermsChecked(false); setTermsError(j?.error ?? null); }
      }
      return res;
    });
    if (ok && withTerms) { setForceTerms(false); terms.refresh(); }
    if (ok) { setConfirmCancel(null); setActionFor(null); await load(); }
  }

  const busy = (key: string) => pendingKey === key;
  const nameOf = (r: MentorshipRow) => <GoldenName golden={r.counterpart.golden} staff={r.counterpart.staff}>{publicUserName(r.counterpart)}</GoldenName>;
  const rowError = (id: string) => (actionFor === id && actionError && !confirmCancel ? <p className="chpf-error" role="alert">{actionError}</p> : null);

  const total = active.length + invites.length + sent.length + pendingOpt.length;
  if (rows === null && !error) return <MineSkeleton />;
  if (error && !rows) {
    return (
      <section className="hub-mine" aria-label={tr("مربی‌های من", "My mentors")}>
        <div className="hub-note" role="alert"><span>{error}</span><button type="button" className="btn btn-ghost btn-sm" onClick={load}>{tr("تلاش دوباره", "Try again")}</button></div>
      </section>
    );
  }
  if (total === 0 && past.length === 0) return null;

  return (
    <section className="hub-mine" aria-label={tr("مربی‌های من", "My mentors")}>
      {total > 0 && (
        <>
          <div className="hub-sec-head">
            <h2 className="hub-sec-title">{tr("مربی‌های من", "My mentors")}</h2>
            <span className="hub-count">{faNum(active.length + invites.length)}</span>
          </div>
          <ul className="hub-track m-stagger">
            {invites.map((r) => (
              <li key={r.id} className="hub-slot">
                <article className="ch-card hub-mc hub-hair is-invite">
                  <div className="hub-mc-top">
                    <span className="hub-mc-av"><CoachAvatar user={r.counterpart} size={52} /><i className="hub-dot" aria-hidden="true" /></span>
                    <span className="hub-mc-who">
                      <SmartLink href={`/mentors/${r.counterpart.id}`} className="hub-mc-name"><b>{nameOf(r)}</b></SmartLink>
                      <small>{tr("دعوتت کرده مربی‌ت باشه", "invited you to be your mentor")}</small>
                    </span>
                  </div>
                  {r.categories.length > 0 && <span className="hub-pill">{r.categories.map((c) => categoryLabel(c)).join(tr("، ", ", "))}</span>}
                  {r.message && <p className="hub-quote" dir="auto">{r.message}</p>}
                  {needTerms && <MentorTermsAcceptance role="student" checked={termsChecked} onChange={(v) => { setTermsChecked(v); setTermsError(null); }} error={termsError} />}
                  {rowError(r.id)}
                  <div className="hub-mc-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => { clearError(); act(r, "reject"); }} disabled={!!pendingKey}>
                      {busy(`reject:${r.id}`) ? <Spinner size={14} /> : tr("نه، ممنون", "No, thanks")}
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => { clearError(); act(r, "accept"); }} disabled={!!pendingKey || (needTerms && !termsChecked)}>
                      {busy(`accept:${r.id}`) ? <Spinner size={14} /> : tr("قبول", "Accept")}
                    </button>
                  </div>
                </article>
              </li>
            ))}

            {active.map((r) => {
              const sp = spaces[r.id];
              const rate = todayRate(sp);
              const pend = pickPending(r, sp);
              const goal = sp?.goal && sp.goal.status !== "ENDED" ? sp.goal : null;
              const tasks = sp?.todayTasks ?? null;
              const done = tasks ? tasks.filter((t) => t.done).length : 0;
              const line =
                pend.kind === "program" ? tr(`برنامه‌ی تازه منتظر جواب توئه: ${toEnDigits(pend.title)}`, `A new program is waiting for you: ${toEnDigits(pend.title)}`)
                : pend.kind === "unread" ? tr(`${faNum(pend.count)} پیام تازه`, `${faNum(pend.count)} new ${pend.count === 1 ? "message" : "messages"}`)
                : pend.kind === "week" ? tr("گزارش این هفته آماده‌ست", "This week's report is ready")
                : tasks && tasks.length ? tr(`امروز ${faNum(done)} از ${faNum(tasks.length)}`, `Today ${faNum(done)} of ${faNum(tasks.length)}`)
                : tr("برای امروز کاری نیست", "Nothing for today");
              return (
                <li key={r.id} className="hub-slot">
                  <SmartLink href={`/mentorship/${r.id}`} className="ch-card hub-mc hub-hair is-active" prefetch={false}>
                    <span className="hub-mc-top">
                      <span className="hub-mc-av">
                        <CoachAvatar user={r.counterpart} size={52} ring={rate} />
                        {pend.kind !== "none" && <i className="hub-dot" aria-hidden="true" />}
                      </span>
                      <span className="hub-mc-who">
                        <b className="hub-mc-name">{nameOf(r)}</b>
                        <small>{r.categories.map((c) => categoryLabel(c)).join(tr("، ", ", "))}</small>
                      </span>
                      <ChevronLeft size={18} className="hub-chev dir-flip" aria-hidden="true" />
                    </span>
                    {goal && <span className="hub-pill"><Target size={13} aria-hidden="true" /> {toEnDigits(goal.title)}</span>}
                    <span className={`hub-pend is-${pend.kind}`}>{line}</span>
                  </SmartLink>
                </li>
              );
            })}

            {sent.map((r) => (
              <li key={r.id} className="hub-slot">
                <article className="ch-card hub-mc hub-hair is-sent">
                  <div className="hub-mc-top">
                    <span className="hub-mc-av"><CoachAvatar user={r.counterpart} size={44} /></span>
                    <span className="hub-mc-who">
                      <SmartLink href={`/mentors/${r.counterpart.id}`} className="hub-mc-name"><b>{nameOf(r)}</b></SmartLink>
                      <small>{tr("منتظر جواب", "Waiting for a reply")} · {fmtRelative(r.createdAt)}</small>
                    </span>
                  </div>
                  {rowError(r.id)}
                  <div className="hub-mc-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => { clearError(); setActionFor(r.id); setConfirmCancel(r); }} disabled={!!pendingKey}>{tr("لغو", "Cancel")}</button>
                  </div>
                </article>
              </li>
            ))}

            {pendingOpt.map((o) => (
              <li key={`opt-${o.id}`} className="hub-slot">
                <article className="ch-card hub-mc hub-hair is-sent is-fresh">
                  <div className="hub-mc-top">
                    <span className="hub-mc-av"><CoachAvatar user={{ id: o.mentorId, name: o.name, lastName: null, username: null, avatarUrl: o.avatarUrl }} size={44} golden={o.golden} /></span>
                    <span className="hub-mc-who">
                      <b className="hub-mc-name">{o.name}</b>
                      <small>{tr("منتظر جواب", "Waiting for a reply")}</small>
                    </span>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </>
      )}

      {past.length > 0 && (
        <div className="hub-past">
          <button type="button" className="btn btn-ghost btn-sm" aria-expanded={openPast} onClick={() => setOpenPast((v) => !v)}>
            {tr("همکاری‌های قبلی", "Past mentorships")} <span className="hub-count">{faNum(past.length)}</span>
          </button>
          {openPast && (
            <ul className="hub-past-list">
              {past.map((r) => (
                <li key={r.id} className="hub-past-row">
                  <CoachAvatar user={r.counterpart} size={32} />
                  <span className="hub-past-main">
                    <SmartLink href={r.status === "ENDED" ? `/mentorship/${r.id}` : `/mentors/${r.counterpart.id}`} className="hub-mc-name"><b>{nameOf(r)}</b></SmartLink>
                    <small>{pastLabel()[r.status] ?? ""}{r.status === "ENDED" && r.endedAt ? ` · ${fmtDate(r.endedAt)}` : ""}</small>
                    {rowError(r.id)}
                  </span>
                  {r.status === "BLOCKED" && r.blockedByMe && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => { clearError(); act(r, "unblock"); }} disabled={!!pendingKey}>
                      {busy(`unblock:${r.id}`) ? <Spinner size={14} /> : tr("رفع مسدودی", "Unblock")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {confirmCancel && (
        <MentorConfirmDialog
          message={tr(`درخواست به ${publicUserName(confirmCancel.counterpart)} لغو بشه؟`, `Cancel your request to ${iso(publicUserName(confirmCancel.counterpart))}?`)}
          hint={tr("بعدا می‌تونی دوباره درخواست بدی.", "You can send a request again later.")}
          confirmLabel={tr("لغو درخواست", "Cancel request")}
          busy={busy(`cancel:${confirmCancel.id}`)}
          error={actionError}
          onConfirm={() => act(confirmCancel, "cancel")}
          onCancel={() => { setConfirmCancel(null); clearError(); }}
        />
      )}
    </section>
  );
}

function MineSkeleton() {
  return (
    <section className="hub-mine" aria-hidden="true">
      <div className="hub-sec-head"><span className="hub-sk hub-sk-title" /></div>
      <ul className="hub-track"><li className="hub-slot"><span className="hub-sk hub-sk-mc" /></li><li className="hub-slot"><span className="hub-sk hub-sk-mc" /></li></ul>
    </section>
  );
}
