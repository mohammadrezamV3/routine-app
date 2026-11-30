"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, MessagesSquare, Plus, Users, UsersRound } from "lucide-react";
import { GradientRing, RING_GREEN } from "@/components/GradientRing";
import { SmartLink } from "@/components/SmartLink";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { TsHead } from "@/components/TsHead";
import "@/components/ts-groups.css";
import { TsGuestPrompt, colorVar, errMsg, initialOf, roleLabel, useTsAuth } from "@/components/tsShared";
import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsGroupSummary } from "@/lib/timesheet/types";

const TsGroupCreateSheet = dynamic(() => import("@/components/TsGroupSheets").then((m) => m.TsGroupCreateSheet), { ssr: false });
const TsGroupJoinSheet = dynamic(() => import("@/components/TsGroupSheets").then((m) => m.TsGroupJoinSheet), { ssr: false });

export function TsGroups() {
  const auth = useTsAuth();
  if (auth === "loading") return <><TsHead /><div className="ts-skel" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back="/timesheet/groups" /></>;
  return <List />;
}

function List() {
  const router = useRouter();
  const [groups, setGroups] = useState<TsGroupSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"create" | "join" | null>(null);

  const load = useCallback(() => { tsApi.groups().then((r) => { setGroups(r.groups); setError(null); }).catch((e) => setError(errMsg(e))); }, []);
  useEffect(() => { load(); }, [load]);

  const totalMin = (groups ?? []).reduce((a, g) => a + g.weekMinutes, 0);
  return (
    <>
      <TsHead />
      {error && <p className="ts-error" role="alert">{error}</p>}
      {!groups && !error && <div className="ts-skel" />}
      {groups && (
        <TsBox
          className="tg-box m-rise"
          icon={<Users />}
          title={tr("گروه‌های من", "My groups")}
          action={
            <>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSheet("join")}><KeyRound size={15} aria-hidden />{tr("پیوستن با کد", "Join with code")}</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setSheet("create")}><Plus size={15} aria-hidden />{tr("ساخت گروه", "Create group")}</button>
            </>
          }
        >
          {groups.length === 0 ? (
            <TsEmpty
              icon={<UsersRound />}
              text={tr("هنوز تو هیچ گروهی نیستی.", "You're not in any group yet.")}
              action={<button type="button" className="btn btn-primary" onClick={() => setSheet("create")}><Plus size={16} aria-hidden />{tr("ساخت گروه", "Create group")}</button>}
            />
          ) : (
            <div className="tg-list m-stagger">
              {groups.map((g) => {
                const share = totalMin > 0 ? g.weekMinutes / totalMin : 0;
                return (
                  <div key={g.id} className="tg-row">
                    <SmartLink href={`/timesheet/groups/${g.id}`} className="tg-row-main">
                      <span className="ts-avatar is-tile" style={{ ["--c" as string]: colorVar(g.color) }} aria-hidden>{initialOf(g.name)}</span>
                      <span className="tg-main">
                        <span className="ts-row-title">{g.name}</span>
                        <span className="ts-row-sub">{tr(`${faNum(g.memberCount)} عضو`, `${g.memberCount} members`)} · {roleLabel(g.role)}</span>
                      </span>
                      <span className="tg-stats">
                        <span className="tg-week">
                          <b className="ts-num">{fmtHM(g.weekMinutes)}</b>
                          <small>{tr("این هفته", "This week")}</small>
                        </span>
                        {g.liveCount > 0 && <span className="ts-livecount"><i className="ts-live-dot" aria-hidden />{tr(`${faNum(g.liveCount)} مشغول`, `${g.liveCount} live`)}</span>}
                      </span>
                      <span className="tg-ring" title={tr("سهم از زمان گروه‌هات", "Share of your group time")}>
                        <GradientRing value={share} size={52} stroke={6} grad={RING_GREEN} delay={0.1}>
                          <b className="ts-num">{faNum(Math.round(share * 100))}%</b>
                        </GradientRing>
                      </span>
                    </SmartLink>
                    <SmartLink href={`/timesheet/groups/${g.id}/chat`} className="btn btn-ghost btn-icon tg-chat" aria-label={tr("گفت‌وگوی تیم", "Team chat")} title={tr("گفت‌وگوی تیم", "Team chat")}>
                      <MessagesSquare size={18} aria-hidden />
                      {(g.unreadCount ?? 0) > 0 && <span className="tg-unread ts-num">{(g.unreadCount ?? 0) > 99 ? "99+" : g.unreadCount}</span>}
                    </SmartLink>
                  </div>
                );
              })}
            </div>
          )}
        </TsBox>
      )}
      {sheet === "create" && <TsGroupCreateSheet onClose={() => setSheet(null)} onCreated={(id) => router.push(`/timesheet/groups/${id}`)} />}
      {sheet === "join" && <TsGroupJoinSheet onClose={() => setSheet(null)} onJoined={(id) => router.push(`/timesheet/groups/${id}`)} />}
    </>
  );
}
