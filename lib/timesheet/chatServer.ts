// لایه‌ی سروری گفت‌وگوی تیم: serializer، فهرست‌گیری، خوانده‌نشده‌ها و پاک‌سازی صدای قدیمی.
// هیچ‌جا متن پیام لاگ یا وارد اعلان نمی‌شه.
import { prisma } from "@/lib/prisma";
import { NAME_SELECT, displayName, isManagerRole, safeAvatar } from "./server";
import { TS_CHAT_PAGE, TS_CHAT_VOICE_KEEP_DAYS, type TsChatMessage, type TsChatPage } from "./types";
import { CHAT_PIN_MAX, normalizeChatBackground, replyPreviewText } from "./chat";
import type { TsGroupRole } from "@/lib/generated/prisma/client";

export const CHAT_SELECT = {
  id: true, groupId: true, userId: true, kind: true, text: true, audioMime: true, durationSec: true, deletedAt: true, createdAt: true,
  replyToId: true, editedAt: true, pinnedAt: true,
  user: { select: { ...NAME_SELECT, avatarUrl: true } },
} as const;

export type ChatRow = {
  id: string; groupId: string; userId: string; kind: "TEXT" | "VOICE"; text: string | null; audioMime: string | null;
  durationSec: number | null; deletedAt: Date | null; createdAt: Date;
  replyToId?: string | null; editedAt?: Date | null; pinnedAt?: Date | null;
  user: { name: string | null; lastName: string | null; username: string | null; avatarUrl: string | null };
};

export function chatAudioUrl(groupId: string, msgId: string) {
  return `/api/timesheet/groups/${groupId}/messages/${msgId}/audio`;
}

export type ReplyMap = Map<string, NonNullable<TsChatMessage["replyTo"]>>;

export function toChatMessage(r: ChatRow, viewerId: string, viewerRole: TsGroupRole, replies?: ReplyMap): TsChatMessage {
  const deleted = !!r.deletedAt;
  const isMe = r.userId === viewerId;
  return {
    id: r.id, kind: r.kind, userId: r.userId, userName: displayName(r.user), avatar: safeAvatar(r.user.avatarUrl), isMe,
    text: deleted || r.kind !== "TEXT" ? null : r.text,
    audioUrl: !deleted && r.kind === "VOICE" && r.audioMime ? chatAudioUrl(r.groupId, r.id) : null,
    durationSec: deleted ? null : r.durationSec,
    createdAt: r.createdAt.toISOString(), deleted,
    canDelete: !deleted && (isMe || isManagerRole(viewerRole)),
    canEdit: !deleted && isMe && r.kind === "TEXT",
    editedAt: !deleted && r.editedAt ? r.editedAt.toISOString() : null,
    pinnedAt: !deleted && r.pinnedAt ? r.pinnedAt.toISOString() : null,
    replyTo: r.replyToId ? (replies?.get(r.replyToId) ?? null) : null,
  };
}

/** پیش‌نمایش پیام‌های مرجع با یک کوئری (فقط همین گروه) */
export async function loadReplyMap(groupId: string, rows: { replyToId?: string | null }[]): Promise<ReplyMap> {
  const ids = Array.from(new Set(rows.map((r) => r.replyToId).filter((x): x is string => !!x)));
  const map: ReplyMap = new Map();
  if (!ids.length) return map;
  const found = await prisma.tsGroupMessage.findMany({
    where: { groupId, id: { in: ids } },
    select: { id: true, kind: true, text: true, deletedAt: true, user: { select: NAME_SELECT } },
  });
  for (const f of found) {
    const deleted = !!f.deletedAt;
    map.set(f.id, { id: f.id, userName: displayName(f.user), kind: f.kind, text: deleted || f.kind !== "TEXT" ? null : replyPreviewText(f.text), deleted });
  }
  return map;
}

/** سریال‌سازی چند ردیف با پیش‌نمایش پاسخ‌ها */
export async function toChatMessages(groupId: string, rows: ChatRow[], viewerId: string, viewerRole: TsGroupRole): Promise<TsChatMessage[]> {
  const replies = await loadReplyMap(groupId, rows);
  return rows.map((r) => toChatMessage(r, viewerId, viewerRole, replies));
}

/** پیام‌های سنجاق‌شده (جدیدترین سنجاق اول) */
export async function loadPinned(groupId: string, viewerId: string, viewerRole: TsGroupRole): Promise<TsChatMessage[]> {
  const rows = await prisma.tsGroupMessage.findMany({
    where: { groupId, pinnedAt: { not: null }, deletedAt: null },
    select: CHAT_SELECT, orderBy: { pinnedAt: "desc" }, take: CHAT_PIN_MAX,
  });
  return toChatMessages(groupId, rows, viewerId, viewerRole);
}

type Cursor = { createdAt: Date; id: string };

/** صفحه‌ی پیام‌ها: بدون پارامتر = جدیدترین صفحه؛ before = قدیمی‌تر؛ after = جدیدتر (پولینگ)؛ جدیدترین آخر */
export async function loadChatPage(
  groupId: string, viewerId: string, viewerRole: TsGroupRole, canPost: boolean,
  q: { after?: string; before?: string },
): Promise<TsChatPage | null> {
  const ref = q.after ?? q.before;
  let cur: Cursor | null = null;
  if (ref) {
    cur = await prisma.tsGroupMessage.findFirst({ where: { id: ref, groupId }, select: { createdAt: true, id: true } });
    if (!cur) return null;
  }
  if (q.after && cur) {
    const rows = await prisma.tsGroupMessage.findMany({
      where: { groupId, OR: [{ createdAt: { gt: cur.createdAt } }, { createdAt: cur.createdAt, id: { gt: cur.id } }] },
      select: CHAT_SELECT, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: TS_CHAT_PAGE,
    });
    return { messages: await toChatMessages(groupId, rows, viewerId, viewerRole), hasMore: false, canPost };
  }
  const rows = await prisma.tsGroupMessage.findMany({
    where: { groupId, ...(cur ? { OR: [{ createdAt: { lt: cur.createdAt } }, { createdAt: cur.createdAt, id: { lt: cur.id } }] } : {}) },
    select: CHAT_SELECT, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: TS_CHAT_PAGE + 1,
  });
  const hasMore = rows.length > TS_CHAT_PAGE;
  const page = rows.slice(0, TS_CHAT_PAGE).reverse();
  const messages = await toChatMessages(groupId, page, viewerId, viewerRole);
  if (cur) return { messages, hasMore, canPost };
  const [pinned, mem] = await Promise.all([
    loadPinned(groupId, viewerId, viewerRole),
    prisma.tsGroupMember.findFirst({ where: { groupId, userId: viewerId }, select: { chatBg: true } }),
  ]);
  return { messages, hasMore, canPost, pinned, background: normalizeChatBackground(mem?.chatBg) };
}

// پاک‌سازی صدای قدیمی: حداکثر یک بار در ساعت برای هر گروه (حافظه‌ی همین worker)
const lastPrune = new Map<string, number>();
const PRUNE_EVERY_MS = 3600_000;

export function pruneOldVoice(groupId: string): void {
  const now = Date.now();
  if (now - (lastPrune.get(groupId) ?? 0) < PRUNE_EVERY_MS) return;
  if (lastPrune.size > 5000) lastPrune.clear();
  lastPrune.set(groupId, now);
  const cutoff = new Date(now - TS_CHAT_VOICE_KEEP_DAYS * 86_400_000);
  void prisma.tsGroupMessage
    .updateMany({ where: { groupId, audioMime: { not: null }, createdAt: { lt: cutoff } }, data: { audio: null, audioMime: null } })
    .catch(() => {});
}
