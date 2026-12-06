// لایه‌ی سروری تایم‌شیت: گیت‌ها، عضویت گروه، serializerها و بارگذاری داده. منطق خالص در فایل‌های هم‌پوشه است.
import { NextResponse } from "next/server";
import { ModuleKey, type Prisma, type TsGroupRole } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked, requireFeature } from "@/lib/featureFlagsServer";
import { tr } from "@/lib/i18n";
import { readJsonBody } from "@/lib/validate";
import { dayInTz, diffDays, isValidDay, safeTimezone, todayInTz, weekRange } from "./days";
import { unreadCounts } from "./chatUnread";
import { colorOf, entryMinutes, toTsEntry, type TsRow } from "./report";
import {
  TS_REPORT_MAX_DAYS,
  TS_GROUP_ICONS,
  type TsColor, type TsEntry, type TsGroupDetail, type TsGroupIcon, type TsGroupLite, type TsGroupMember, type TsGroupSummary, type TsProject, type TsRole,
} from "./types";

export type TsCtx = { userId: string; isSuperAdmin: boolean; tz: string; now: Date; today: string };
type CtxResult = { ok: true; ctx: TsCtx } | { ok: false; response: NextResponse };

export const err = (status: number, fa: string, en: string, extra?: Record<string, unknown>) =>
  NextResponse.json({ error: tr(fa, en), ...extra }, { status });
export const badRequest = (message: string) => NextResponse.json({ error: message }, { status: 400 });
export const notFound = () => err(404, "پیدا نشد", "Not found");
export const forbidden = () => err(403, "اجازه‌ی این کار را نداری", "You do not have permission to do this");

export async function userTimezone(userId: string): Promise<string> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  return safeTimezone(u?.timezone);
}

function build(g: { userId: string; isSuperAdmin: boolean }, tz: string): TsCtx {
  const now = new Date();
  return { userId: g.userId, isSuperAdmin: g.isSuperAdmin, tz, now, today: todayInTz(tz, now) };
}

/** گیت خواندن: وارد بودن + فلگ timesheet (خواندن آزاده، گیت ماژول نداره) */
export async function readCtx(): Promise<CtxResult> {
  const g = await requireFeature("timesheet");
  if (!g.ok) return g;
  return { ok: true, ctx: build(g, await userTimezone(g.userId)) };
}

/** گیت نوشتن: ماژول TASKS (پایه + دوره‌ی آزمایشی) + فلگ timesheet */
export async function writeCtx(): Promise<CtxResult> {
  const g = await requireModule(ModuleKey.TASKS);
  if (!g.ok) return g;
  const off = await featureBlocked("timesheet", g.userId);
  if (off) return { ok: false, response: off };
  return { ok: true, ctx: build(g, await userTimezone(g.userId)) };
}

/** دسترسی نوشتن بدون پاسخ (برای فیلد canWrite) */
export async function canWriteModule(userId: string, isSuperAdmin: boolean): Promise<boolean> {
  if (isSuperAdmin) return true;
  const a = await prisma.moduleAccess.findUnique({ where: { userId_module: { userId, module: ModuleKey.TASKS } }, select: { active: true, expiresAt: true } });
  return !!a && a.active && (!a.expiresAt || a.expiresAt.getTime() > Date.now());
}

export async function jsonBody<T = unknown>(req: Request, maxBytes = 16 * 1024): Promise<{ ok: true; body: T } | { ok: false; response: NextResponse }> {
  const p = await readJsonBody<T>(req, maxBytes);
  return p.ok ? p : { ok: false, response: NextResponse.json({ error: p.error }, { status: p.status }) };
}

/** پارامتر مسیر: فقط شناسه‌ی معقول (cuid)؛ هرچیز دیگه 404 */
export function idParamOk(id: string): boolean {
  return typeof id === "string" && id.length > 0 && id.length <= 64 && /^[A-Za-z0-9_-]+$/.test(id);
}

/** from/to اجباری، معتبر، ترتیب درست و سقف طول */
export function rangeParams(sp: URLSearchParams): { from: string; to: string } | { error: NextResponse } {
  const from = sp.get("from"), to = sp.get("to");
  if (!isValidDay(from) || !isValidDay(to)) return { error: badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)")) };
  if (from > to) return { error: badRequest(tr("شروع بازه بعد از پایان آن است", "The range starts after it ends")) };
  if (diffDays(from, to) + 1 > TS_REPORT_MAX_DAYS) return { error: badRequest(tr(`بازه حداکثر ${TS_REPORT_MAX_DAYS} روزه`, `The range is limited to ${TS_REPORT_MAX_DAYS} days`)) };
  return { from, to };
}

// ---------------------------------------------------------------- نام کاربر
type NameRow = { name: string | null; lastName: string | null; username: string | null };
export function displayName(u: NameRow): string {
  const full = [u.name, u.lastName].filter(Boolean).join(" ").trim();
  return full || u.username || tr("کاربر", "User");
}
export const NAME_SELECT = { name: true, lastName: true, username: true } as const;

// ---------------------------------------------------------------- ثبت‌ها
export const ENTRY_INCLUDE = {
  project: { select: { name: true, color: true } },
  group: { select: { name: true } },
  user: { select: { ...NAME_SELECT, avatarUrl: true } },
} satisfies Prisma.TsEntryInclude;
export type EntryRow = Prisma.TsEntryGetPayload<{ include: typeof ENTRY_INCLUDE }>;

export function entryRowToTsRow(r: EntryRow): TsRow {
  return {
    id: r.id, userId: r.userId, userName: displayName(r.user), userAvatar: safeAvatar(r.user.avatarUrl), title: r.title, note: r.note,
    groupId: r.groupId, groupName: r.group?.name ?? null,
    projectId: r.projectId, projectName: r.project?.name ?? null, projectColor: r.project?.color ?? null,
    routineKey: r.routineKey, routineTitle: r.routineTitle, source: r.source,
    startedAt: r.startedAt, endedAt: r.endedAt, day: r.day,
  };
}
export const entryToTs = (r: EntryRow, now: Date, withUser = false): TsEntry => toTsEntry(entryRowToTsRow(r), now, withUser);

export function projectToTs(r: { id: string; name: string; color: string; groupId: string | null; archived: boolean }): TsProject {
  return { id: r.id, name: r.name, color: colorOf(r.color) ?? "gray", groupId: r.groupId, archived: r.archived };
}

// ---------------------------------------------------------------- عضویت
export type Membership = { role: TsGroupRole; group: { id: string; name: string; color: string; archived: boolean } };

export async function membershipOf(groupId: string, userId: string): Promise<Membership | null> {
  if (!idParamOk(groupId)) return null;
  const m = await prisma.tsGroupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true, group: { select: { id: true, name: true, color: true, archived: true } } },
  });
  return m && !m.group.archived ? m : null;
}

/** عضو گروه فعال (غیرآرشیو)؛ غیرعضو = 404 (وجود گروه فاش نمی‌شه) */
export async function requireMember(groupId: string, userId: string): Promise<{ ok: true; m: Membership } | { ok: false; response: NextResponse }> {
  const m = await membershipOf(groupId, userId);
  return m ? { ok: true, m } : { ok: false, response: notFound() };
}

export const isManagerRole = (r: TsGroupRole) => r === "OWNER" || r === "ADMIN";

export async function requireManager(groupId: string, userId: string): Promise<{ ok: true; m: Membership } | { ok: false; response: NextResponse }> {
  const r = await requireMember(groupId, userId);
  if (!r.ok) return r;
  return isManagerRole(r.m.role) ? r : { ok: false, response: forbidden() };
}

/** گروه‌های فعال کاربر (برای today و تشخیص دسترسی) */
export async function myGroups(userId: string): Promise<(TsGroupLite & { role: TsGroupRole })[]> {
  const rows = await prisma.tsGroupMember.findMany({
    where: { userId, group: { archived: false } },
    select: { role: true, group: { select: { id: true, name: true, color: true, icon: true, photoAt: true } } },
    orderBy: { joinedAt: "asc" },
  });
  return rows.map((r) => ({ id: r.group.id, name: r.group.name, color: colorOf(r.group.color) ?? "gray", role: r.role, ...groupLookOf(r.group) }));
}

/**
 * ارجاع‌های یک ثبت: پروژه یا شخصی خود کاربره یا مال گروهیه که عضوشه (آرشیو نه)؛
 * پروژه‌ی گروهی همیشه groupId ثبت رو به گروه خودش می‌کنه؛ groupId صریح هم باید عضویت باشه.
 */
export async function resolveEntryRefs(userId: string, input: { groupId?: string | null; projectId?: string | null }, opts: { allowArchivedProject?: boolean } = {}): Promise<
  { ok: true; groupId: string | null; projectId: string | null } | { ok: false; response: NextResponse }
> {
  let groupId = input.groupId ?? null;
  const projectId = input.projectId ?? null;
  const bad = () => ({ ok: false as const, response: err(400, "یکی از موردهای انتخاب‌شده پیدا نشد", "One of the selected items was not found") });
  if (projectId) {
    if (!idParamOk(projectId)) return bad();
    const p = await prisma.tsProject.findFirst({ where: { id: projectId, ...(opts.allowArchivedProject ? {} : { archived: false }) }, select: { userId: true, groupId: true } });
    if (!p) return bad();
    if (p.groupId) groupId = p.groupId;
    else if (p.userId !== userId) return bad();
  }
  if (groupId) {
    if (!idParamOk(groupId) || !(await membershipOf(groupId, userId))) return bad();
  }
  return { ok: true, groupId, projectId };
}

// ---------------------------------------------------------------- گروه‌ها
/** آیکون معتبر + آدرس عکس (نسخه‌دار با زمان تغییر تا کش خصوصی مرورگر بی‌خطر باشه) */
export function groupLookOf(g: { id: string; icon: string | null; photoAt: Date | null }): { icon: TsGroupIcon | null; photoUrl: string | null } {
  return {
    icon: g.icon && (TS_GROUP_ICONS as readonly string[]).includes(g.icon) ? (g.icon as TsGroupIcon) : null,
    photoUrl: g.photoAt ? `/api/timesheet/groups/${g.id}/photo?v=${g.photoAt.getTime()}` : null,
  };
}

const AVATAR_MAX = 20_000;
export const safeAvatar = (u: string | null) => (u && u.length <= AVATAR_MAX ? u : null);

export async function loadGroupSummaries(userId: string, ctx: Pick<TsCtx, "tz" | "now" | "today">, onlyId?: string): Promise<TsGroupSummary[]> {
  const mem = await prisma.tsGroupMember.findMany({
    where: { userId, group: { archived: false }, ...(onlyId ? { groupId: onlyId } : {}) },
    select: { role: true, joinedAt: true, lastReadAt: true, group: { select: { id: true, name: true, color: true, icon: true, photoAt: true } } },
    orderBy: { joinedAt: "asc" },
  });
  if (!mem.length) return [];
  const ids = mem.map((m) => m.group.id);
  const wk = weekRange(ctx.today);
  const [counts, weekRows, live, unread] = await Promise.all([
    prisma.tsGroupMember.groupBy({ by: ["groupId"], where: { groupId: { in: ids } }, _count: { _all: true } }),
    prisma.tsEntry.findMany({ where: { groupId: { in: ids }, day: { gte: wk.from, lte: wk.to } }, select: { groupId: true, startedAt: true, endedAt: true }, take: 100_000 }),
    prisma.tsEntry.findMany({ where: { groupId: { in: ids }, endedAt: null }, select: { groupId: true, userId: true } }),
    unreadCounts(userId, mem.map((m) => ({ groupId: m.group.id, lastReadAt: m.lastReadAt, joinedAt: m.joinedAt }))),
  ]);
  const cnt = new Map(counts.map((c) => [c.groupId, c._count._all]));
  const week = new Map<string, number>();
  for (const r of weekRows) if (r.groupId) week.set(r.groupId, (week.get(r.groupId) ?? 0) + entryMinutes(r.startedAt, r.endedAt, ctx.now));
  const liveBy = new Map<string, Set<string>>();
  for (const r of live) if (r.groupId) { const s = liveBy.get(r.groupId) ?? new Set<string>(); s.add(r.userId); liveBy.set(r.groupId, s); }
  return mem.map((m) => ({
    id: m.group.id, name: m.group.name, color: colorOf(m.group.color) ?? "gray", role: m.role as TsRole, ...groupLookOf(m.group),
    memberCount: cnt.get(m.group.id) ?? 1, weekMinutes: week.get(m.group.id) ?? 0, liveCount: liveBy.get(m.group.id)?.size ?? 0,
    unreadCount: unread.get(m.group.id) ?? 0,
  }));
}

export async function loadGroupDetail(groupId: string, ctx: TsCtx): Promise<TsGroupDetail | null> {
  const m = await membershipOf(groupId, ctx.userId);
  if (!m) return null;
  const wk = weekRange(ctx.today);
  const [summary, members, weekRows, running, lastRows, projects, code] = await Promise.all([
    loadGroupSummaries(ctx.userId, ctx, groupId),
    prisma.tsGroupMember.findMany({
      where: { groupId }, orderBy: { joinedAt: "asc" },
      select: { userId: true, role: true, user: { select: { ...NAME_SELECT, avatarUrl: true } } },
    }),
    prisma.tsEntry.findMany({ where: { groupId, day: { gte: wk.from, lte: wk.to } }, select: { userId: true, startedAt: true, endedAt: true }, take: 100_000 }),
    prisma.tsEntry.findMany({ where: { groupId, endedAt: null }, select: { userId: true, title: true, startedAt: true } }),
    prisma.tsEntry.groupBy({ by: ["userId"], where: { groupId }, _max: { startedAt: true } }),
    prisma.tsProject.findMany({ where: { groupId, archived: false }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, color: true, groupId: true, archived: true } }),
    prisma.tsGroup.findUnique({ where: { id: groupId }, select: { inviteCode: true, bio: true } }),
  ]);
  const s = summary[0];
  if (!s) return null;
  const wkBy = new Map<string, number>();
  for (const r of weekRows) wkBy.set(r.userId, (wkBy.get(r.userId) ?? 0) + entryMinutes(r.startedAt, r.endedAt, ctx.now));
  const runBy = new Map(running.map((r) => [r.userId, r]));
  const lastBy = new Map(lastRows.map((r) => [r.userId, r._max.startedAt]));
  const rank = { OWNER: 0, ADMIN: 1, MEMBER: 2 } as const;
  const list: TsGroupMember[] = members.map((x) => {
    const run = runBy.get(x.userId);
    return {
      userId: x.userId, name: displayName(x.user), avatar: safeAvatar(x.user.avatarUrl), role: x.role as TsRole,
      weekMinutes: wkBy.get(x.userId) ?? 0,
      running: run ? { title: run.title, startedAt: run.startedAt.toISOString() } : null,
      lastEntryAt: lastBy.get(x.userId)?.toISOString() ?? null,
      isMe: x.userId === ctx.userId,
    };
  }).sort((a, b) => rank[a.role] - rank[b.role] || b.weekMinutes - a.weekMinutes);
  return { ...s, members: list, projects: projects.map(projectToTs), canManage: isManagerRole(m.role), inviteCode: isManagerRole(m.role) ? code?.inviteCode ?? null : null, bio: code?.bio ?? null };
}

/** قفل سبک سطح کاربر داخل تراکنش (یک تایمر فعال)؛ lock پارامتری، بدون SQL دستی */
export async function lockUser(tx: Prisma.TransactionClient, userId: string, scope: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId + ":" + scope}))`;
}

export type { TsColor };
export { dayInTz };
