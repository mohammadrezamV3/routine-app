"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, FolderKanban, FolderPlus, KeyRound, MessageCircle, Pencil, Plus, Users, UsersRound } from "lucide-react";
import { GradientRing, RING_GREEN } from "@/components/GradientRing";
import { SmartLink } from "@/components/SmartLink";
import { TsGroupAvatar } from "@/components/TsGroupAvatar";
import { TsBox, TsEmpty } from "@/components/TsBox";
import { TsHead } from "@/components/TsHead";
import "@/components/ts-groups.css";
import { TsGuestPrompt, colorVar, errMsg, roleLabel, useMq, useTsAuth } from "@/components/tsShared";
import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsGroupSummary, TsProject } from "@/lib/timesheet/types";

const TsGroupCreateSheet = dynamic(() => import("@/components/TsGroupSheets").then((m) => m.TsGroupCreateSheet), { ssr: false });
const TsProjectSheet = dynamic(() => import("@/components/TsProjectSheet").then((m) => m.TsProjectSheet), { ssr: false });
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
  const compact = useMq("(max-width:639px)");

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
                  <SmartLink key={g.id} href={`/timesheet/groups/${g.id}`} className="tg-row">
                    <TsGroupAvatar name={g.name} color={g.color} icon={g.icon} photoUrl={g.photoUrl} size={compact ? 44 : 52} className="tg-av" />
                    <span className="tg-main">
                      <span className="ts-row-title">{g.name}</span>
                      <span className="ts-row-sub">{tr(`${faNum(g.memberCount)} عضو`, `${g.memberCount} members`)} · {roleLabel(g.role)}</span>
                    </span>
                    <span className="tg-ring" title={tr("سهم از زمان گروه‌هات", "Share of your group time")}>
                      <GradientRing value={share} size={compact ? 40 : 52} stroke={compact ? 5 : 6} grad={RING_GREEN} delay={0.1}>
                        <b className="ts-num">{faNum(Math.round(share * 100))}%</b>
                      </GradientRing>
                    </span>
                    <span className="tg-stats">
                      <span className="tg-week">
                        <b className="ts-num">{fmtHM(g.weekMinutes)}</b>
                        <small>{tr("این هفته", "This week")}</small>
                      </span>
                      {g.liveCount > 0 && <span className="ts-livecount"><i className="ts-live-dot" aria-hidden />{tr(`${faNum(g.liveCount)} مشغول`, `${g.liveCount} live`)}</span>}
                      {(g.unreadCount ?? 0) > 0 && (
                        <span className="tg-unread ts-num" aria-label={tr("پیام خوانده‌نشده", "Unread messages")}><MessageCircle size={12} aria-hidden />{(g.unreadCount ?? 0) > 99 ? "99+" : g.unreadCount}</span>
                      )}
                    </span>
                  </SmartLink>
                );
              })}
            </div>
          )}
        </TsBox>
      )}
      {groups && <ProjectsBox groups={groups} />}
      {sheet === "create" && <TsGroupCreateSheet onClose={() => setSheet(null)} onCreated={(id) => router.push(`/timesheet/groups/${id}`)} />}
      {sheet === "join" && <TsGroupJoinSheet onClose={() => setSheet(null)} onJoined={(id) => router.push(`/timesheet/groups/${id}`)} />}
    </>
  );
}

type PRow = TsProject & { groupName: string | null; canEdit: boolean };

// پروژه‌ها: شخصی‌ها و پروژه‌ی گروه‌هایی که عضوشی؛ ساخت از همین‌جا (شخصی یا گروهی)
function ProjectsBox({ groups }: { groups: TsGroupSummary[] }) {
  const [projects, setProjects] = useState<TsProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ project: TsProject | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const load = useCallback(() => { tsApi.projects().then((r) => { setProjects(r.projects); setError(null); }).catch((e) => setError(errMsg(e))); }, []);
  useEffect(() => { load(); }, [load]);

  const byId = new Map(groups.map((g) => [g.id, g]));
  const managed = groups.filter((g) => g.role !== "MEMBER").map((g) => ({ id: g.id, name: g.name }));
  const rows: PRow[] = (projects ?? []).map((p) => {
    const g = p.groupId ? byId.get(p.groupId) : null;
    return { ...p, groupName: g?.name ?? null, canEdit: !p.groupId || (!!g && g.role !== "MEMBER") };
  }).sort((a, b) => Number(!!a.groupId) - Number(!!b.groupId));

  async function archive(p: PRow) {
    setBusyId(p.id); setError(null);
    try { await tsApi.updateProject(p.id, { archived: true }); load(); } catch (e) { setError(errMsg(e)); }
    setBusyId(null);
  }

  return (
    <>
      <TsBox
        className="tg-box tg-pbox m-rise"
        icon={<FolderKanban />}
        title={tr("پروژه‌ها", "Projects")}
        action={<button type="button" className="btn btn-outline btn-sm" onClick={() => setSheet({ project: null })}><Plus size={15} aria-hidden />{tr("پروژه‌ی جدید", "New project")}</button>}
      >
        {error && <p className="ts-error" role="alert">{error}</p>}
        {!projects && !error && <div className="ts-skel" />}
        {projects && rows.length === 0 && (
          <TsEmpty icon={<FolderPlus />} text={tr("هنوز پروژه‌ای نداری.", "No projects yet.")} />
        )}
        {rows.length > 0 && (
          <ul className="tg-plist m-stagger">
            {rows.map((p) => (
              <li key={p.id}>
                <i className="ts-dot" style={{ ["--c" as string]: colorVar(p.color) }} aria-hidden />
                <span className="tg-pmain">
                  <span className="ts-row-title">{p.name}</span>
                  <span className="ts-row-sub">{p.groupName ?? tr("شخصی", "Personal")}</span>
                </span>
                {p.canEdit && (
                  <>
                    <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("تغییر نام", "Rename")} title={tr("تغییر نام", "Rename")} onClick={() => setSheet({ project: p })}><Pencil size={15} aria-hidden /></button>
                    <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("بایگانی", "Archive")} title={tr("بایگانی", "Archive")} disabled={busyId === p.id} onClick={() => archive(p)}><Archive size={15} aria-hidden /></button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </TsBox>
      {sheet && <TsProjectSheet groups={managed} project={sheet.project} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />}
    </>
  );
}
