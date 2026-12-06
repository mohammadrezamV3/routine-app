"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FolderKanban, MessageCircle, Play, Radio, Settings, Square, Trophy } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { LiveClock } from "@/components/TsLive";
import { SmartLink } from "@/components/SmartLink";
import { TsGroupAvatar } from "@/components/TsGroupAvatar";
import { TsBox } from "@/components/TsBox";
import { TsHead } from "@/components/TsHead";
import "@/components/ts-today.css";
import "@/components/ts-groups.css";
import { TsGuestPrompt, colorVar, errMsg, initialOf, relTime, roleLabel, useMq, useTsAuth } from "@/components/tsShared";
import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import { TS_COLORS, type TsColor, type TsGroupDetail, type TsToday } from "@/lib/timesheet/types";

const MEMBER_COLORS: TsColor[] = TS_COLORS.filter((c) => c !== "gray");
const TsStartSheet = dynamic(() => import("@/components/TsStartSheet").then((m) => m.TsStartSheet), { ssr: false });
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
  const desk = useMq("(min-width:1024px)");
  const [today, setToday] = useState<TsToday | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serr, setSerr] = useState<string | null>(null);

  const load = useCallback(() => { tsApi.group(id).then((r) => { setG(r.group); setError(null); }).catch((e) => setError(errMsg(e))); }, [id]);
  useEffect(() => { load(); }, [load]);
  const loadToday = useCallback(() => { tsApi.today().then(setToday).catch(() => setToday(null)); }, []);
  useEffect(() => { loadToday(); }, [loadToday]);
  async function stop() {
    setBusy(true); setSerr(null);
    try { await tsApi.stop(); loadToday(); load(); } catch (e) { setSerr(errMsg(e)); }
    setBusy(false);
  }

  if (error) return <><TsHead /><p className="ts-error" role="alert">{error}</p><SmartLink href="/timesheet#groups" className="btn btn-ghost">{tr("گروه‌های من", "My groups")}</SmartLink></>;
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
      <section className="ts-card tgh-hero m-rise">
        <div className="tgh-id">
          <SmartLink href="/timesheet#groups" className="btn btn-ghost btn-icon ts-back" aria-label={tr("برگشت به گروه‌ها", "Back to groups")}><ChevronRight size={20} className="dir-flip" aria-hidden /></SmartLink>
          <TsGroupAvatar name={g.name} color={g.color} icon={g.icon} photoUrl={g.photoUrl} size={desk ? 64 : 52} orbit={{ total: g.memberCount, live }} className="tgh-av" />
          <div className="tgh-title">
            <h2 className="ts-h2">{g.name}</h2>
            <div className="tgh-meta">{tr(`${faNum(g.memberCount)} عضو`, `${g.memberCount} members`)}<span className="ts-rolepill">{roleLabel(g.role)}</span></div>
          </div>
          <SmartLink href={`/timesheet/groups/${g.id}/settings`} className="btn btn-ghost btn-icon tgh-set" aria-label={tr("تنظیمات گروه", "Group settings")} title={tr("تنظیمات گروه", "Group settings")}><Settings size={20} aria-hidden /></SmartLink>
        </div>
        {g.bio && <p className="tgh-bio">{g.bio}</p>}
        <div className="tgh-stats">
          <div className="tgh-stat">
            <small>{tr("این هفته", "This week")}</small>
            <BigTime min={g.weekMinutes} />
          </div>
          {g.members.length > 1 && (
            <div className="tgh-stat">
              <small>{tr("فعال این هفته", "Active this week")}</small>
              <b className="tgh-num ts-num">{faNum(activeN)}/{faNum(n)}</b>
            </div>
          )}
          {live > 0 && <span className="tgh-livepill"><i className="ts-live-dot" aria-hidden />{tr(`${faNum(live)} نفر مشغول`, `${live} working`)}</span>}
        </div>
        {today?.canWrite && (() => {
          const run = today.running && today.running.groupId === g.id ? today.running : null;
          return run ? (
            <div className="tgh-run">
              <div className="tgh-run-info">
                <span className="tgh-run-title"><i className="ts-live-dot" aria-hidden />{run.title}{run.projectName ? ` · ${run.projectName}` : ""}</span>
                <LiveClock run={run} />
              </div>
              <button type="button" className={`btn btn-danger${busy ? " is-loading" : ""}`} disabled={busy} onClick={stop}>
                {busy ? <Spinner size={16} label={null} /> : <Square size={15} fill="currentColor" aria-hidden />}{tr("توقف و ذخیره", "Stop and save")}
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-primary tgh-start" onClick={() => setStartOpen(true)}>
              <Play size={15} fill="currentColor" aria-hidden />{tr("شروع", "Start")}
            </button>
          );
        })()}
        {serr && <p className="ts-error" role="alert">{serr}</p>}
        <div className="tgh-actions">
          <SmartLink href={`/timesheet/groups/${g.id}/chat`} className="btn btn-primary tgh-chat">
            <MessageCircle size={17} aria-hidden />{tr("گفت‌وگو", "Chat")}
            {unread > 0 && <span className="tg-unread tgh-unread ts-num" aria-label={tr("پیام خوانده‌نشده", "Unread messages")}>{unread > 99 ? "99+" : faNum(unread)}</span>}
          </SmartLink>
          <SmartLink href={`/timesheet?report=1&scope=group&group=${g.id}`} className="btn btn-outline">{tr("گزارش گروه", "Group report")}</SmartLink>
        </div>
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
                  <ChevronLeft size={16} className="tg-chev dir-flip" aria-hidden />
                </div>
              ))}
            </div>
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

      {startOpen && today && <TsStartSheet today={today} tasks={[]} lockGroupId={g.id} onClose={() => setStartOpen(false)} onStarted={() => { setStartOpen(false); loadToday(); load(); }} />}
      {picked && <TsMemberSheet groupId={g.id} userId={picked.userId} name={picked.name} color={MEMBER_COLORS[members.indexOf(picked) % MEMBER_COLORS.length]} onClose={() => setWho(null)} />}
    </>
  );
}
