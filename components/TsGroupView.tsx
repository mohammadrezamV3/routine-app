"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Copy, FolderKanban, FolderPlus, KeyRound, MessagesSquare, LogOut, MoreVertical, Plus, RefreshCw, Radio, Settings, Share2, Trash2, Trophy, UserRound } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { TsHead } from "@/components/TsHead";
import "@/components/ts-groups.css";
import { TsGuestPrompt, colorVar, errMsg, initialOf, relTime, roleLabel, useTsAuth } from "@/components/tsShared";
import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_COLORS, type TsColor, type TsGroupDetail, type TsGroupMember, type TsProject } from "@/lib/timesheet/types";

const MEMBER_COLORS: TsColor[] = TS_COLORS.filter((c) => c !== "gray");

const TsProjectSheet = dynamic(() => import("@/components/TsProjectSheet").then((m) => m.TsProjectSheet), { ssr: false });

export function TsGroupView({ id }: { id: string }) {
  const auth = useTsAuth();
  if (auth === "loading") return <><TsHead /><div className="ts-skel" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back={`/timesheet/groups/${id}`} /></>;
  return <View id={id} />;
}

function View({ id }: { id: string }) {
  const router = useRouter();
  const [g, setG] = useState<TsGroupDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actErr, setActErr] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [projSheet, setProjSheet] = useState<{ project: TsProject | null } | null>(null);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { tsApi.group(id).then((r) => { setG(r.group); setError(null); }).catch((e) => setError(errMsg(e))); }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"); }, []);

  async function act(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true); setActErr(null);
    try { await fn(); setMenu(null); if (after) after(); else load(); } catch (e) { setActErr(errMsg(e)); }
    setBusy(false);
  }

  if (error) return <><TsHead /><p className="ts-error" role="alert">{error}</p><SmartLink href="/timesheet/groups" className="btn btn-ghost">{tr("گروه‌های من", "My groups")}</SmartLink></>;
  if (!g) return <><TsHead /><div className="ts-skel" /></>;

  const unread = g.unreadCount ?? 0;
  const unreadTxt = unread > 99 ? "99+" : String(unread);
  const isOwner = g.role === "OWNER";
  const top = Math.max(1, ...g.members.map((m) => m.weekMinutes));
  const live = g.members.filter((m) => m.running).length;
  const projects = g.projects.filter((p) => !p.archived);
  const members = [...g.members].sort((a, b) => b.weekMinutes - a.weekMinutes);

  const inviteCode = g.inviteCode ?? "";
  const groupName = g.name;
  const inviteUrl = () => `${window.location.origin}/timesheet/join/${inviteCode}`;
  async function copyText(text: string, what: "code" | "link") {
    try { await navigator.clipboard.writeText(text); setCopied(what); window.setTimeout(() => setCopied(null), 1500); } catch { /* clipboard unavailable */ }
  }
  async function shareLink() {
    try { await navigator.share({ title: groupName, url: inviteUrl() }); } catch { /* cancelled */ }
  }
  const canTouch = (m: TsGroupMember) => g.canManage && !m.isMe && m.role !== "OWNER" && (isOwner || m.role === "MEMBER");

  return (
    <>
      <TsHead />
      <div className="ts-gv-head m-rise">
        <SmartLink href="/timesheet/groups" className="btn btn-ghost btn-icon ts-back" aria-label={tr("برگشت به گروه‌ها", "Back to groups")}><ChevronRight size={18} className="dir-flip" aria-hidden /></SmartLink>
        <span className="ts-avatar is-tile" style={{ ["--c" as string]: colorVar(g.color) }} aria-hidden>{initialOf(g.name)}</span>
        <div className="ts-gv-title">
          <h2 className="ts-h2">{g.name}</h2>
          <div className="ts-row-sub">{tr(`${faNum(g.memberCount)} عضو`, `${g.memberCount} members`)} <span className="ts-rolepill">{roleLabel(g.role)}</span></div>
        </div>
        <SmartLink href={`/timesheet/groups/${g.id}/chat`} className="btn btn-tonal ts-gv-report ts-gv-chatbtn"><MessagesSquare size={16} aria-hidden />{tr("گفت‌وگوی تیم", "Team chat")}{unread > 0 && <span className="tg-unread ts-num">{unreadTxt}</span>}</SmartLink>
        <SmartLink href={`/timesheet/reports?scope=group&group=${g.id}`} className="btn btn-primary ts-grad ts-gv-report">{tr("گزارش گروه", "Group report")}</SmartLink>
      </div>

      <SmartLink href={`/timesheet/groups/${g.id}/chat`} className="ts-card ts-box tg-chatrow m-rise">
        <span className="ts-box-ico" aria-hidden="true"><MessagesSquare /></span>
        <span className="ts-grow ts-row-title">{tr("گفت‌وگوی تیم", "Team chat")}</span>
        {unread > 0 && <span className="tg-unread ts-num">{unreadTxt}</span>}
        <ChevronLeft size={16} className="dir-flip tg-chev" aria-hidden />
      </SmartLink>

      <section className="ts-stats3 m-stagger">
        <div className="ts-card ts-stat"><b className="ts-num">{fmtHM(g.weekMinutes)}</b><span>{tr("این هفته", "This week")}</span></div>
        <div className="ts-card ts-stat is-live"><b className="ts-num">{faNum(live)}{live > 0 && <span className="ts-pulse" aria-hidden><i /><i /></span>}</b><span>{tr("الان مشغول", "Active now")}</span></div>
        <div className="ts-card ts-stat"><b className="ts-num">{faNum(projects.length)}</b><span>{tr("پروژه", "Projects")}</span></div>
      </section>

      <div className="ts-gv-grid">
        <div className="ts-col m-stagger">
          <TsBox className="tg-board" icon={<Trophy />} title={tr("جدول این هفته", "Weekly leaderboard")}>
            <div className="ts-rows m-stagger">
              {members.map((m, idx) => (
                <div key={m.userId} className="ts-memberwrap">
                  <div className={`ts-lb ts-card${idx === 0 && m.weekMinutes > 0 ? " is-top" : ""}`}>
                    <span className="ts-rank ts-num">{idx + 1}</span>
                    <span className="ts-avatar is-round" style={{ ["--c" as string]: colorVar(MEMBER_COLORS[idx % MEMBER_COLORS.length]) }} aria-hidden>
                      {initialOf(m.name)}
                      {m.running && <i className="ts-onl" />}
                    </span>
                    <div className="ts-lb-main">
                      <div className="ts-lb-top">
                        <span className="ts-row-title">{m.name}{m.isMe ? ` (${tr("تو", "you")})` : ""}</span>
                        <b className="ts-num">{fmtHM(m.weekMinutes)}</b>
                      </div>
                      <div className="ts-bar is-grad" aria-hidden><i style={{ ["--p" as string]: m.weekMinutes / top }} /></div>
                      <div className={`ts-lb-now${m.running ? " is-live" : ""}`}>
                        {m.running ? `${tr("الان", "Now")}: ${m.running.title}` : `${tr("آخرین ثبت", "Last entry")}: ${relTime(m.lastEntryAt)}`}
                      </div>
                    </div>
                    {canTouch(m) && (
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("مدیریت عضو", "Manage member")} aria-expanded={menu === m.userId} onClick={() => setMenu(menu === m.userId ? null : m.userId)}>
                        <MoreVertical size={16} aria-hidden />
                      </button>
                    )}
                  </div>
                  {menu === m.userId && (
                    <div className="ts-memberacts">
                      {isOwner && (
                        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => act(() => tsApi.setMemberRole(g.id, m.userId, m.role === "ADMIN" ? "MEMBER" : "ADMIN"))}>
                          {m.role === "ADMIN" ? tr("تبدیل به عضو", "Make member") : tr("تبدیل به مدیر", "Make admin")}
                        </button>
                      )}
                      <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => act(() => tsApi.removeMember(g.id, m.userId))}>{tr("حذف از گروه", "Remove from group")}</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {members.length === 1 && <p className="tg-solo"><UserRound size={16} aria-hidden />{tr("فعلا فقط خودتی. کد دعوت رو بفرست.", "It's just you for now. Send the invite code.")}</p>}
          </TsBox>

          <TsBox className="tg-projects" icon={<FolderKanban />} title={tr("پروژه‌ها", "Projects")} action={g.canManage && projects.length > 0 ? <button type="button" className="btn btn-outline btn-sm" onClick={() => setProjSheet({ project: null })}><Plus size={14} aria-hidden />{tr("پروژه", "Project")}</button> : undefined}>
            {projects.length === 0 ? (
              <TsEmpty
                icon={<FolderPlus />}
                text={g.canManage ? tr("هنوز پروژه‌ای نیست.", "No projects yet.") : tr("هنوز پروژه‌ای نیست.", "No projects yet.")}
                action={g.canManage ? <button type="button" className="btn btn-primary btn-sm" onClick={() => setProjSheet({ project: null })}><Plus size={14} aria-hidden />{tr("افزودن پروژه", "Add project")}</button> : undefined}
              />
            ) : (
              <ul className="ts-plist m-stagger">
                {projects.map((p) => (
                  <li key={p.id}>
                    <i className="ts-dot" style={{ ["--c" as string]: colorVar(p.color) }} aria-hidden />
                    <span className="ts-grow">{p.name}</span>
                    {g.canManage && (
                      <>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setProjSheet({ project: p })}>{tr("تغییر نام", "Rename")}</button>
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => tsApi.updateProject(p.id, { archived: true }))}>{tr("بایگانی", "Archive")}</button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </TsBox>
        </div>

        <div className="ts-col m-stagger">
          {g.canManage && g.inviteCode && (
            <TsBox className="ts-invite tg-invite" icon={<KeyRound />} title={tr("کد دعوت", "Invite code")}
              action={<button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={busy} aria-label={tr("کد جدید", "New code")} title={tr("کد جدید", "New code")} onClick={() => act(() => tsApi.updateGroup(g.id, { regenerateCode: true }))}><RefreshCw size={16} aria-hidden /></button>}>
              <div className="ts-invite-field">
                <span className="ts-code ts-num" dir="ltr">{g.inviteCode}</span>
                {copied === "code" && <span className="ts-invite-ok" role="status">{tr("کپی شد", "Copied")}</span>}
                <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("کپی کد", "Copy code")} title={tr("کپی کد", "Copy code")} onClick={() => copyText(inviteCode, "code")}>
                  {copied === "code" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                </button>
              </div>
              <div className="ts-invite-actions">
                <button type="button" className="btn btn-primary btn-sm ts-grow" onClick={() => copyText(inviteUrl(), "link")}>
                  {copied === "link" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied === "link" ? tr("کپی شد", "Copied") : tr("کپی لینک دعوت", "Copy invite link")}
                </button>
                {canShare && (
                  <button type="button" className="btn btn-outline btn-icon btn-sm" aria-label={tr("اشتراک‌گذاری لینک", "Share link")} title={tr("اشتراک‌گذاری لینک", "Share link")} onClick={shareLink}>
                    <Share2 size={16} aria-hidden />
                  </button>
                )}
              </div>
            </TsBox>
          )}

          <TsBox className="tg-live" icon={<Radio />} title={tr("الان مشغول", "Active now")}>
            {live === 0 ? (
              <TsEmpty icon={<Radio />} text={tr("الان کسی کار نمی‌کنه.", "Nobody is working right now.")} />
            ) : (
              <ul className="tg-livelist">
                {members.filter((m) => m.running).map((m) => (
                  <li key={m.userId}>
                    <i className="ts-live-dot" aria-hidden />
                    <span className="ts-grow"><span className="ts-row-title">{m.name}{m.isMe ? ` (${tr("تو", "you")})` : ""}</span><span className="ts-row-sub">{m.running?.title}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </TsBox>

          <TsBox className="tg-settings" icon={<Settings />} title={tr("تنظیمات گروه", "Group settings")}>
            {leaveConfirm ? (
              <>
                <p className="ts-hint">{isOwner ? tr("گروه و ثبت‌هاش پاک می‌شه. مطمئنی؟", "The group and its entries will be deleted. Sure?") : tr("مطمئنی می‌خوای بری؟", "Sure you want to leave?")}</p>
                <div className="ts-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setLeaveConfirm(false)}>{tr("انصراف", "Cancel")}</button>
                  <button type="button" className="btn btn-danger" disabled={busy} onClick={() => act(() => tsApi.leaveOrDeleteGroup(g.id), () => router.replace("/timesheet/groups"))}>{isOwner ? tr("بله، حذف گروه", "Yes, delete group") : tr("بله، ترک گروه", "Yes, leave")}</button>
                </div>
              </>
            ) : (
              <div className="tg-danger">
                <p className="ts-hint">{isOwner ? tr("با حذف گروه، ثبت‌های اعضا هم پاک می‌شه.", "Deleting the group deletes its entries too.") : tr("ثبت‌های قبلی‌ات تو گروه می‌مونه.", "Your past entries stay in the group.")}</p>
                <button type="button" className="btn btn-danger" onClick={() => setLeaveConfirm(true)}>{isOwner ? <Trash2 size={16} aria-hidden /> : <LogOut size={16} aria-hidden />}{isOwner ? tr("حذف گروه", "Delete group") : tr("ترک گروه", "Leave group")}</button>
              </div>
            )}
          </TsBox>
          {actErr && <p className="ts-error" role="alert">{actErr}</p>}
        </div>
      </div>

      <div className="ts-actions ts-gv-foot">
        <SmartLink href={`/timesheet/reports?scope=group&group=${g.id}`} className="btn btn-primary btn-lg ts-grad">{tr("گزارش گروه", "Group report")}</SmartLink>
      </div>
      {projSheet && <TsProjectSheet groupId={g.id} project={projSheet.project} onClose={() => setProjSheet(null)} onSaved={() => { setProjSheet(null); load(); }} />}
    </>
  );
}
