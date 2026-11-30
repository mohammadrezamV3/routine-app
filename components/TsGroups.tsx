"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { TsHead } from "@/components/TsHead";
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
      <div className="ts-actions m-rise">
        <button type="button" className="btn btn-outline" onClick={() => setSheet("join")}>{tr("پیوستن با کد", "Join with code")}</button>
        <button type="button" className="btn btn-primary" onClick={() => setSheet("create")}><Plus size={16} aria-hidden />{tr("ساخت گروه", "Create group")}</button>
      </div>
      {error && <p className="ts-error" role="alert">{error}</p>}
      {!groups && !error && <div className="ts-skel" />}
      {groups && groups.length === 0 && <p className="ts-empty m-fade-in">{tr("گروه یعنی چند نفر که زمان کارشون رو کنار هم می‌بینن و گزارش مشترک می‌گیرن.", "A group lets a few people see each other's tracked time and share one report.")}</p>}
      {groups && groups.length > 0 && (
        <div className="ts-glist m-stagger">
          {groups.map((g) => (
            <SmartLink key={g.id} href={`/timesheet/groups/${g.id}`} className="ts-card ts-grow-row">
              <span className="ts-avatar" style={{ ["--c" as string]: colorVar(g.color) }} aria-hidden>{initialOf(g.name)}</span>
              <span className="ts-grow">
                <span className="ts-row-title">{g.name}</span>
                <span className="ts-row-sub">{tr(`${faNum(g.memberCount)} عضو`, `${g.memberCount} members`)} · {roleLabel(g.role)}</span>
              </span>
              {g.liveCount > 0 && <span className="ts-livecount"><i className="ts-live-dot" aria-hidden />{faNum(g.liveCount)}</span>}
              <span className="ts-num ts-row-dur" title={tr("این هفته", "This week")}>{fmtHM(g.weekMinutes)}</span>
            </SmartLink>
          ))}
        </div>
      )}
      {sheet === "create" && <TsGroupCreateSheet onClose={() => setSheet(null)} onCreated={(id) => router.push(`/timesheet/groups/${id}`)} />}
      {sheet === "join" && <TsGroupJoinSheet onClose={() => setSheet(null)} onJoined={(id) => router.push(`/timesheet/groups/${id}`)} />}
    </>
  );
}
