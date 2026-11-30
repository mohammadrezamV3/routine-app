"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, KeyRound, MessagesSquare, Plus, Users, UsersRound } from "lucide-react";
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
              {groups.map((g) => (
                <div key={g.id} className="tg-row">
                  <SmartLink href={`/timesheet/groups/${g.id}`} className="tg-row-main">
                    <span className="ts-avatar" style={{ ["--c" as string]: colorVar(g.color) }} aria-hidden>{initialOf(g.name)}</span>
                    <span className="ts-grow">
                      <span className="ts-row-title">{g.name}</span>
                      <span className="ts-row-sub">{tr(`${faNum(g.memberCount)} عضو`, `${g.memberCount} members`)} · {roleLabel(g.role)}</span>
                    </span>
                    {g.liveCount > 0 && <span className="ts-livecount"><i className="ts-live-dot" aria-hidden />{faNum(g.liveCount)}</span>}
                    <span className="tg-week">
                      <b className="ts-num">{fmtHM(g.weekMinutes)}</b>
                      <small>{tr("این هفته", "This week")}</small>
                    </span>
                  </SmartLink>
                  <SmartLink href={`/timesheet/groups/${g.id}/chat`} className="btn btn-ghost btn-icon tg-chat" aria-label={tr("گفت‌وگوی تیم", "Team chat")} title={tr("گفت‌وگوی تیم", "Team chat")}>
                    <MessagesSquare size={18} aria-hidden />
                    {(g.unreadCount ?? 0) > 0 && <span className="tg-unread ts-num">{(g.unreadCount ?? 0) > 99 ? "99+" : g.unreadCount}</span>}
                  </SmartLink>
                  <ChevronLeft size={16} className="dir-flip tg-chev" aria-hidden />
                </div>
              ))}
            </div>
          )}
        </TsBox>
      )}
      {sheet === "create" && <TsGroupCreateSheet onClose={() => setSheet(null)} onCreated={(id) => router.push(`/timesheet/groups/${id}`)} />}
      {sheet === "join" && <TsGroupJoinSheet onClose={() => setSheet(null)} onJoined={(id) => router.push(`/timesheet/groups/${id}`)} />}
    </>
  );
}
