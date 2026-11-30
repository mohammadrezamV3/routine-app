// لایه‌ی سروری گفت‌وگوی تیم: serializer، فهرست‌گیری، خوانده‌نشده‌ها و پاک‌سازی صدای قدیمی.
// هیچ‌جا متن پیام لاگ یا وارد اعلان نمی‌شه.
import { prisma } from "@/lib/prisma";
import { NAME_SELECT, displayName, isManagerRole, safeAvatar } from "./server";
import { TS_CHAT_PAGE, TS_CHAT_VOICE_KEEP_DAYS, type TsChatMessage, type TsChatPage } from "./types";
import type { TsGroupRole } from "@prisma/client";

export const CHAT_SELECT = {
  id: true, groupId: true, userId: true, kind: true, text: true, audioMime: true, durationSec: true, deletedAt: true, createdAt: true,
  user: { select: { ...NAME_SELECT, avatarUrl: true } },
} as const;

export type ChatRow = {
  id: string; groupId: string; userId: string; kind: "TEXT" | "VOICE"; text: string | null; audioMime: string | null;
  durationSec: number | null; deletedAt: Date | null; createdAt: Date;
  user: { name: string | null; lastName: string | null; username: string | null; avatarUrl: string | null };
};

export function chatAudioUrl(groupId: string, msgId: string) {
  return `/api/timesheet/groups/${groupId}/messages/${msgId}/audio`;
}

export function toChatMessage(r: ChatRow, viewerId: string, viewerRole: TsGroupRole): TsChatMessage {
  const deleted = !!r.deletedAt;
  const isMe = r.userId === viewerId;
  return {
    id: r.id, kind: r.kind, userId: r.userId, userName: displayName(r.user), avatar: safeAvatar(r.user.avatarUrl), isMe,
    text: deleted || r.kind !== "TEXT" ? null : r.text,
    audioUrl: !deleted && r.kind === "VOICE" && r.audioMime ? chatAudioUrl(r.groupId, r.id) : null,
    durationSec: deleted ? null : r.durationSec,
    createdAt: r.createdAt.toISOString(), deleted,
    canDelete: !deleted && (isMe || isManagerRole(viewerRole)),
  };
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
    return { messages: rows.map((r) => toChatMessage(r, viewerId, viewerRole)), hasMore: false, canPost };
  }
  const rows = await prisma.tsGroupMessage.findMany({
    where: { groupId, ...(cur ? { OR: [{ createdAt: { lt: cur.createdAt } }, { createdAt: cur.createdAt, id: { lt: cur.id } }] } : {}) },
    select: CHAT_SELECT, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: TS_CHAT_PAGE + 1,
  });
  const hasMore = rows.length > TS_CHAT_PAGE;
  const page = rows.slice(0, TS_CHAT_PAGE).reverse();
  return { messages: page.map((r) => toChatMessage(r, viewerId, viewerRole)), hasMore, canPost };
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
