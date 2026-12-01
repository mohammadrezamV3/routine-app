"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, FolderKanban, MessageCircle, Radio, Settings, Trophy, UserRound } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { TsGroupAvatar } from "@/components/TsGroupAvatar";
import { TsRing } from "@/components/TsRings";
import { TsBox } from "@/components/TsBox";
import { TsHead } from "@/components/TsHead";
import "@/components/ts-groups.css";
import { TsGuestPrompt, colorVar, errMsg, initialOf, relTime, roleLabel, useTsAuth } from "@/components/tsShared";
import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_COLORS, type TsColor, type TsGroupDetail } from "@/lib/timesheet/types";

const MEMBER_COLORS: TsColor[] = TS_COLORS.filter((c) => c !== "gray");
const TsMemberSheet = dynamic(() => import("@/components/TsMemberSheet").then((m) => m.TsMemberSheet), { ssr: false });

function BigTime({ min }: { min: number }) {
  const t = Math.max(0, Math.round(min || 0));
  const h = Math.floor(t / 60), m = t % 60;
  return (
    <b className="tgh-num ts-num" aria-label={fmtHM(t)}>
      {h > 0 && <><span>{h}</span><u>h</u></>}
      <span>{h > 0 ? String(m).padStart(2, "0") : m}</span><u>m</u>
    </b>
  );
}

export function TsGroupView({ id }: { id: string }) {
  const auth = useTsAuth();
  if (auth === "loading") return <><TsHead /><div className="ts-skel" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back={`/timesheet/groups/${id}`} /></>;
  return <View id={id} />;
}

function View({ id }: { id: string }) {
  const [g, setG] = useState<TsGroupDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(null);

  const load = useCallback(() => { tsApi.group(id).then((r) => { setG(r.group); setError(null); }).catch((e) => setError(errMsg(e))); }, [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <><TsHead /><p className="ts-error" role="alert">{error}</p><SmartLink href="/timesheet/groups" className="btn btn-ghost">{tr("گروه‌های من", "My groups")}</SmartLink></>;
  if (!g) return <><TsHead /><div className="ts-skel" /></>;

  const unread = g.unreadCount ?? 0;
  const top = Math.max(1, ...g.members.map((m) => m.weekMinutes));
  const members = [...g.members].sort((a, b) => b.weekMinutes - a.weekMinutes);
  const liveList = members.filter((m) => m.running);
  const live = liveList.length;
  const projects = g.projects.filter((p) => !p.archived);
  const n = Math.max(1, g.members.length);
  const activeN = g.members.filter((m) => m.weekMinutes > 0).length;
  const picked = who ? members.find((m) => m.userId === who) ?? null : null;

  return (
    <>
      <TsHead />
      <section className={`ts-card tgh-hero m-rise${g.members.length > 1 ? "" : " is-solo"}`}>
        <SmartLink href={`/timesheet/groups/${g.id}/chat`} className="tgh-hit" aria-label={tr("گفت‌وگوی تیم", "Team chat")} />
        <div className="tgh-main">
          <div className="tgh-bar">
            <SmartLink href="/timesheet/groups" className="btn btn-ghost btn-icon ts-back" aria-label={tr("برگشت به گروه‌ها", "Back to groups")}><ChevronRight size={18} className="dir-flip" aria-hidden /></SmartLink>
            <span className="ts-spacer" />
            {unread > 0 && <span className="tg-unread tgh-unread ts-num" aria-label={tr("پیام خوانده‌نشده", "Unread messages")}><MessageCircle size={13} aria-hidden />{unread > 99 ? "99+" : unread}</span>}
            <SmartLink href={`/timesheet/groups/${g.id}/settings`} className="btn btn-ghost btn-icon" aria-label={tr("تنظیمات گروه", "Group settings")} title={tr("تنظیمات گروه", "Group settings")}><Settings size={18} aria-hidden /></SmartLink>
          </div>
          <div className="tgh-id">
            <TsGroupAvatar name={g.name} color={g.color} icon={g.icon} photoUrl={g.photoUrl} size={104} orbit={{ total: g.memberCount, live }} className="tgh-av" />
            <div className="tgh-title">
              <h2 className="ts-h2">{g.name}</h2>
              <div className="tgh-meta">{tr(`${faNum(g.memberCount)} عضو`, `${g.memberCount} members`)}<span className="ts-rolepill">{roleLabel(g.role)}</span></div>
              {g.bio && <p className="tgh-bio">{g.bio}</p>}
            </div>
          </div>
          <div className="tgh-total">
            <span className="tgh-cap">{tr("این هفته", "This week")}{live > 0 && <span className="tgh-livepill"><i className="ts-live-dot" aria-hidden />{tr(`${faNum(live)} نفر مشغول`, `${live} working`)}</span>}</span>
            <BigTime min={g.weekMinutes} />
          </div>
          <div className="tgh-actions">
            <SmartLink href={`/timesheet/reports?scope=group&group=${g.id}`} className="btn btn-primary ts-grad">{tr("گزارش گروه", "Group report")}</SmartLink>
          </div>
        </div>
        {g.members.length > 1 && (
          <div className="tgh-side">
            <TsRing
              value={activeN / n}
              size={184}
              center={<b className="tsr-pct">{faNum(activeN)}/{faNum(n)}</b>}
              caption={tr("فعال این هفته", "Active this week")}
              ariaLabel={tr("اعضای فعال این هفته", "Members active this week")}
            />
          </div>
        )}
      </section>

      <div className="ts-gv-grid">
        <div className="ts-col m-stagger">
          <TsBox className="tg-board" icon={<Trophy />} title={tr("جدول این هفته", "Weekly leaderboard")}>
            <div className="ts-rows m-stagger">
              {members.map((m, idx) => (
                <div
                  key={m.userId}
                  role="button"
                  tabIndex={0}
                  className={`ts-lb ts-card tg-lbrow${idx === 0 && m.weekMinutes > 0 ? " is-top" : ""}`}
                  onClick={() => setWho(m.userId)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setWho(m.userId); } }}
                >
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
                      {m.running ? `${tr("الان", "Now")}: ${m.running.title}` : m.lastEntryAt ? `${tr("آخرین ثبت", "Last entry")}: ${relTime(m.lastEntryAt)}` : relTime(null)}
                    </div>
                  </div>
                  <ChevronRight size={16} className="tg-chev dir-flip" aria-hidden />
                </div>
              ))}
            </div>
            {members.length === 1 && <p className="tg-solo"><UserRound size={16} aria-hidden />{tr("فعلا فقط خودتی.", "Just you for now.")}</p>}
          </TsBox>
        </div>

        <div className="ts-col m-stagger">
          <TsBox className="tg-live" icon={<Radio />} title={tr("الان مشغول", "Active now")}>
            {live === 0 ? (
              <p className="ts-hint tg-nobody">{tr("الان کسی مشغول نیست.", "Nobody is working right now.")}</p>
            ) : (
              <ul className="tg-livelist">
                {liveList.map((m) => (
                  <li key={m.userId}>
                    <i className="ts-live-dot" aria-hidden />
                    <span className="ts-grow"><span className="ts-row-title">{m.name}{m.isMe ? ` (${tr("تو", "you")})` : ""}</span><span className="ts-row-sub">{m.running?.title}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </TsBox>

          {projects.length > 0 && (
            <TsBox className="tg-projects" icon={<FolderKanban />} title={tr("پروژه‌ها", "Projects")}>
              <ul className="ts-plist m-stagger">
                {projects.map((p) => (
                  <li key={p.id}>
                    <i className="ts-dot" style={{ ["--c" as string]: colorVar(p.color) }} aria-hidden />
                    <span className="ts-grow">{p.name}</span>
                  </li>
                ))}
              </ul>
            </TsBox>
          )}
        </div>
      </div>

      {picked && <TsMemberSheet groupId={g.id} userId={picked.userId} name={picked.name} color={MEMBER_COLORS[members.indexOf(picked) % MEMBER_COLORS.length]} onClose={() => setWho(null)} />}
    </>
  );
}
