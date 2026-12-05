"use client";

import "./coach.css";
import "./coach-pages.css";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import {
  BadgeCheck, Bell, ChevronLeft, Copy, DoorOpen, HelpCircle, LayoutTemplate, MessageSquare, MessageSquareText, Share2, ShieldCheck, Star, Tag, UserRound, Users,
} from "lucide-react";
import { SmartLink } from "./SmartLink";
import { CoachSkeleton } from "./CoachSkeleton";
import { SegmentedTabs } from "./SegmentedTabs";
import { TickOption } from "./TickOption";
import { CoachPanelShell } from "./CoachPanelShell";
import { CoachAvatar } from "./CoachAvatar";
import { CoachEmpty } from "./CoachEmpty";
import { CoachSheet } from "./CoachSheet";
import { MentorDashError, fa, mentorApi } from "./MentorDashKit";
import { setMentorSelf, useMentorSelf } from "./useMentorSelf";
import { alertToChoice, alertValueText, type AlertChoice } from "./MentorAlertsSettings";
import type { AlertsResponse } from "@/lib/mentorToolsTypes";
import type { MentorSelf, MentorSettingsResponse, StudentLabel } from "@/lib/mentorTypes";
import { tr } from "@/lib/i18n";

// شیت‌های سنگین فقط با باز شدن لود می‌شن
const ProfileForm = dynamic(() => import("./MentorProfileForm").then((m) => m.MentorProfileForm), { ssr: false });
const Verification = dynamic(() => import("./MentorProfileVerification").then((m) => m.MentorProfileVerification), { ssr: false });
const AvailabilityQuick = dynamic(() => import("./MentorAvailabilityQuick").then((m) => m.MentorAvailabilityQuick), { ssr: false });
const SettingsForm = dynamic(() => import("./MentorSettingsForm").then((m) => m.MentorSettingsForm), { ssr: false });
const AlertsSettings = dynamic(() => import("./MentorAlertsSettings").then((m) => m.MentorAlertsSettings), { ssr: false });
const LabelManager = dynamic(() => import("./MentorLabelManager").then((m) => m.MentorLabelManager), { ssr: false });
const TemplatesList = dynamic(() => import("./MentorTemplatesList").then((m) => m.MentorTemplatesList), { ssr: false });
const SavedReplies = dynamic(() => import("./MentorSavedReplies").then((m) => m.MentorSavedRepliesManager), { ssr: false });

type SheetKey = "profile" | "verification" | "availability" | "intake" | "alerts" | "labels" | "templates";
// آدرس‌های قدیمی (?open=capacity|response|replies) به شیت ادغام‌شده‌ی خودشون می‌رن
const SHEET_KEYS: SheetKey[] = ["profile", "verification", "availability", "intake", "alerts", "labels", "templates"];
const LEGACY_OPEN: Record<string, SheetKey> = { capacity: "availability", response: "intake", replies: "templates" };
type MsgTab = "templates" | "replies";

const sheetTitle = (): Record<SheetKey, string> => ({
  profile: tr("پروفایل", "Profile"),
  verification: tr("تایید هویت", "Identity check"),
  availability: tr("پذیرش شاگرد", "Taking students"),
  intake: tr("شروع همکاری", "Getting started"),
  alerts: tr("یادآور بی‌خبری", "Inactivity reminder"),
  labels: tr("برچسب‌ها", "Labels"),
  templates: tr("قالب‌ها و پیام‌های آماده", "Templates and saved replies"),
});

const identityText = (): Record<MentorSelf["identityStatus"], string> => ({
  VERIFIED: tr("تایید شده", "Verified"),
  PENDING: tr("در حال بررسی", "Under review"),
  REJECTED: tr("رد شد", "Declined"),
  NOT_PROVIDED: tr("نیاز به مدرک", "Document needed"),
});

type Loaded = { settings: MentorSettingsResponse; labels: StudentLabel[]; alert: AlertChoice };
type AccountLite = { username: string | null; name: string | null };

function Row({ icon, title, value, onClick }: { icon: ReactNode; title: string; value?: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" className="ch-row" onClick={onClick} aria-haspopup="dialog">
        <span aria-hidden="true">{icon}</span>
        <span className="ch-row-main">
          <span className="ch-row-title">{title}</span>
          {value && <span className="ch-row-sub">{value}</span>}
        </span>
        <ChevronLeft size={18} className="ch-chev dir-flip" aria-hidden="true" />
      </button>
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="chp-group">
      <h2 className="ch-section-title">{title}</h2>
      <ul className="ch-list">{children}</ul>
    </section>
  );
}

function PublicLink({ username }: { username: string | null }) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { setOrigin(window.location.origin); }, []);
  if (!username) {
    return (
      <SmartLink href="/account/profile" className="ch-row">
        <span className="ch-row-main">
          <span className="ch-row-title">{tr("لینک کوتاه صفحه‌ت", "Your short page link")}</span>
          <span className="ch-row-sub">{tr("اول یک نام کاربری برای خودت انتخاب کن", "Pick a username first")}</span>
        </span>
        <ChevronLeft size={18} className="ch-chev dir-flip" aria-hidden="true" />
      </SmartLink>
    );
  }
  const url = `${origin}/c/${username}`;
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* کلیپ‌بورد در دسترس نیست */ }
  }
  async function share() {
    try {
      if (typeof navigator.share === "function") { await navigator.share({ url }); return; }
    } catch (e) { if ((e as Error)?.name === "AbortError") return; }
    copy();
  }
  return (
    <div className="ch-card chp-link-box">
      <span className="chp-link-url" dir="ltr">{url}</span>
      <button type="button" className="btn btn-ghost btn-icon" onClick={copy} aria-label={copied ? tr("کپی شد", "Copied") : tr("کپی لینک", "Copy link")}>
        {copied ? <BadgeCheck size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
      </button>
      <button type="button" className="btn btn-ghost btn-icon" onClick={share} aria-label={tr("اشتراک‌گذاری", "Share")}>
        <Share2 size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

export function CoachSettingsPage() {
  const { data: session } = useSession();
  const self = useMentorSelf();
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error"; msg: string } | { kind: "none" } | ({ kind: "ok" } & Loaded)>({ kind: "loading" });
  const [account, setAccount] = useState<AccountLite | null>(null);
  const [sheet, setSheet] = useState<SheetKey | null>(null);
  const [msgTab, setMsgTab] = useState<MsgTab>("templates");
  const [pubBusy, setPubBusy] = useState(false);
  const [pubError, setPubError] = useState<string | null>(null);
  const openedFromUrl = useRef(false);

  const load = useCallback(async () => {
    const [s, l, a, acc] = await Promise.all([
      mentorApi<MentorSettingsResponse>("/api/mentor/settings"),
      mentorApi<{ labels: StudentLabel[] }>("/api/mentor/labels"),
      mentorApi<AlertsResponse>("/api/mentor/alerts"),
      mentorApi<{ user: AccountLite }>("/api/account"),
    ]);
    if (acc.ok) setAccount({ username: acc.data.user?.username ?? null, name: acc.data.user?.name ?? null });
    if (!s.ok) { setState(s.status === 403 ? { kind: "none" } : { kind: "error", msg: s.error }); return; }
    setState({ kind: "ok", settings: s.data, labels: l.ok ? l.data.labels : [], alert: a.ok ? alertToChoice(a.data.alertMissedDays) : "3" });
  }, []);
  useEffect(() => { load(); }, [load]);

  // ?open=<key> بعد از آماده شدن داده شیت رو باز می‌کنه
  useEffect(() => {
    if (openedFromUrl.current || state.kind === "loading" || state.kind === "error") return;
    openedFromUrl.current = true;
    try {
      const raw = new URLSearchParams(window.location.search).get("open");
      const k = (raw ? (LEGACY_OPEN[raw] ?? raw) : null) as SheetKey | null;
      if (k && SHEET_KEYS.includes(k)) setSheet(k);
      if (raw === "replies") setMsgTab("replies");
      if (raw) window.history.replaceState(null, "", window.location.pathname);
    } catch { /* بدون پارامتر */ }
  }, [state.kind]);

  const profile = self.profile;
  const close = () => setSheet(null);
  // جمع‌شدن پنجره به دکمه‌اش چند لحظه طول می‌کشه؛ تا اون موقع محتوای آخرین پنجره می‌مونه (نه پنل خالی)
  const lastSheet = useRef<SheetKey | null>(null);
  if (sheet) lastSheet.current = sheet;
  const shown = sheet ?? lastSheet.current;
  const patch = (p: Partial<Loaded>) => setState((x) => (x.kind === "ok" ? { ...x, ...p } : x));

  async function setPublished(v: boolean) {
    if (pubBusy) return;
    setPubBusy(true);
    setPubError(null);
    const r = await mentorApi<{ profile: MentorSelf }>("/api/mentors/me", { method: "PUT", body: { published: v } });
    setPubBusy(false);
    if (!r.ok) { setPubError(r.error); return; }
    setMentorSelf(r.data.profile);
  }

  let body: ReactNode;
  if (state.kind === "loading") body = <CoachSkeleton variant="settings" rows={5} />;
  else if (state.kind === "error") body = <MentorDashError message={state.msg} onRetry={() => { setState({ kind: "loading" }); load(); }} />;
  else if (state.kind === "none") {
    body = (
      <CoachEmpty
        icon={<UserRound size={28} aria-hidden="true" />}
        text={tr("هنوز صفحه‌ی مربی نداری. با ساخت پروفایل شروع کن.", "You do not have a coach page yet. Start by creating your profile.")}
        action={<button type="button" className="btn btn-primary" onClick={() => setSheet("profile")}>{tr("ساخت پروفایل", "Create profile")}</button>}
      />
    );
  } else {
    const { settings: data, labels, alert } = state;
    const s = data.settings;
    const identity = profile?.identityStatus ?? "NOT_PROVIDED";
    const name = account?.name || session?.user?.name || tr("مربی", "Coach");
    const accept = s.awayUntil ? tr("در دسترس نیستم", "Away") : s.acceptingStudents ? tr("می‌پذیرم", "Accepting") : tr("نمی‌پذیرم", "Not accepting");
    const capacity = s.maxActiveStudents != null ? tr(`${fa(data.activeStudents)} از ${fa(s.maxActiveStudents)} نفر`, `${fa(data.activeStudents)} of ${fa(s.maxActiveStudents)}`) : tr("بدون سقف", "No limit");
    const welcome = s.welcomeMessage ? tr("تنظیم شده", "Set") : tr("ندارم", "None");
    const qn = s.intakeQuestions.length;
    body = (
      <div className="chp-set-grid">
        <div className="chp-set-side">
        <section className="ch-card ch-card-lg chp-preview" aria-label={tr("صفحه‌ی عمومی", "Public page")}>
          <CoachAvatar user={{ id: profile?.userId ?? "me", name, lastName: null, username: account?.username ?? null, avatarUrl: session?.user?.image ?? null }} size={72} />
          <p className="chp-preview-name">{name}</p>
          {profile?.headline && <p className="chp-preview-head">{profile.headline}</p>}
          {profile && profile.ratingCount > 0 && (
            <span className="ch-pill is-accent"><Star size={14} fill="currentColor" aria-hidden="true" />{profile.ratingAvg.toFixed(1)} · {fa(profile.ratingCount)}</span>
          )}
        </section>
        <PublicLink username={account?.username ?? null} />
        </div>

        <div className="chp-set-main">
        <Group title={tr("صفحه‌ی من", "My page")}>
          <Row icon={<UserRound size={20} />} title={tr("پروفایل", "Profile")} value={profile?.bio?.trim() && profile.categories.length > 0 ? tr("کامل", "Complete") : tr("ناقص", "Incomplete")} onClick={() => setSheet("profile")} />
          <Row icon={<ShieldCheck size={20} />} title={tr("تایید هویت", "Identity check")} value={identityText()[identity]} onClick={() => setSheet("verification")} />
          <li>
            <div className="ch-row">
              <TickOption checked={!!profile?.published} onChange={setPublished} disabled={pubBusy || !profile}>
                {tr("نمایش در فهرست مربی‌ها", "Show in the coach listing")}
              </TickOption>
            </div>
            {pubError && <div className="form-inline-error" role="alert">{pubError}</div>}
          </li>
        </Group>

        <Group title={tr("پذیرش", "Taking students")}>
          <Row icon={<DoorOpen size={20} />} title={tr("پذیرش و ظرفیت", "Status and capacity")} value={`${accept} · ${capacity}`} onClick={() => setSheet("availability")} />
          <Row icon={<MessageSquare size={20} />} title={tr("شروع همکاری", "Getting started")} value={`${welcome}${tr(" · ", " · ")}${qn ? tr(`${fa(qn)} سوال`, `${fa(qn)} ${qn === 1 ? "question" : "questions"}`) : tr("بدون سوال", "No questions")}`} onClick={() => setSheet("intake")} />
        </Group>

        <Group title={tr("کار با شاگردها", "Working with students")}>
          <Row icon={<Bell size={20} />} title={tr("یادآور بی‌خبری", "Inactivity reminder")} value={alertValueText(alert)} onClick={() => setSheet("alerts")} />
          <Row icon={<Tag size={20} />} title={tr("برچسب‌ها", "Labels")} value={labels.length ? tr(`${fa(labels.length)} برچسب`, `${fa(labels.length)} ${labels.length === 1 ? "label" : "labels"}`) : tr("ندارم", "None")} onClick={() => setSheet("labels")} />
          <Row icon={<LayoutTemplate size={20} />} title={tr("قالب‌ها و پیام‌های آماده", "Templates and saved replies")} onClick={() => setSheet("templates")} />
        </Group>
        </div>
      </div>
    );
  }

  const okData = state.kind === "ok" ? state : null;
  return (
    <CoachPanelShell title={tr("صفحه‌ی من", "My page")}>
      {body}
      <CoachSheet open={sheet !== null} onClose={close} title={shown ? sheetTitle()[shown] : undefined} size={shown === "profile" || shown === "verification" || shown === "templates" ? "lg" : "md"}>
        {shown === "profile" && (
          <ProfileForm profile={profile} onSaved={(p) => { const first = !profile; setMentorSelf(p); if (first) load(); }} />
        )}
        {shown === "verification" && <Verification profile={profile} onChanged={() => self.reload(true)} />}
        {shown === "availability" && okData && (
          <div className="ch-sheet-body">
            <AvailabilityQuick bare initial={okData.settings} onChange={(d) => patch({ settings: d })} />
            <SettingsForm key="capacity" section="capacity" initial={okData.settings} onSaved={(d) => patch({ settings: d })} onDone={() => { /* ادامه‌ی همین پنجره */ }} />
          </div>
        )}
        {shown === "intake" && okData && (
          <div className="ch-sheet-body">
            <SettingsForm key="response" section="response" initial={okData.settings} onSaved={(d) => patch({ settings: d })} onDone={() => { /* ادامه‌ی همین پنجره */ }} />
            <SettingsForm key="intake" section="intake" initial={okData.settings} onSaved={(d) => patch({ settings: d })} onDone={close} />
          </div>
        )}
        {shown === "alerts" && okData && <AlertsSettings initial={okData.alert} onSaved={(v) => patch({ alert: v })} onDone={close} />}
        {shown === "labels" && okData && <LabelManager initial={okData.labels} onChange={(l) => patch({ labels: l })} />}
        {shown === "templates" && (
          <div className="ch-sheet-body">
            <SegmentedTabs<MsgTab>
              active={msgTab} onChange={setMsgTab} ariaLabel={tr("نوع پیام", "Message type")}
              options={[{ value: "templates", label: tr("قالب‌ها", "Templates") }, { value: "replies", label: tr("پیام‌های آماده", "Saved replies") }]}
            />
            {msgTab === "templates" ? <TemplatesList /> : <SavedReplies />}
          </div>
        )}
      </CoachSheet>
    </CoachPanelShell>
  );
}
