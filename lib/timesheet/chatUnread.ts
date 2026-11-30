// خوانده‌نشده‌های گفت‌وگوی تیم (فایل جدا تا server.ts و chatServer.ts دور هم import نشن)
import { prisma } from "@/lib/prisma";
import { unreadBoundary } from "./chat";

export async function unreadCounts(
  userId: string, bounds: { groupId: string; lastReadAt: Date | null; joinedAt: Date }[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!bounds.length) return out;
  const rows = await prisma.tsGroupMessage.groupBy({
    by: ["groupId"],
    where: {
      deletedAt: null, userId: { not: userId },
      OR: bounds.map((b) => ({ groupId: b.groupId, createdAt: { gt: unreadBoundary(b.lastReadAt, b.joinedAt) } })),
    },
    _count: { _all: true },
  });
  for (const r of rows) out.set(r.groupId, r._count._all);
  return out;
}
