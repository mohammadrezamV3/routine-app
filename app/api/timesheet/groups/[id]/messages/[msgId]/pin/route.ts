import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { forbidden, idParamOk, isManagerRole, notFound, requireMember, writeCtx } from "@/lib/timesheet/server";
import { canPinMessage, pinsToDrop } from "@/lib/timesheet/chat";
import { CHAT_SELECT, loadPinned, loadReplyMap, toChatMessage } from "@/lib/timesheet/chatServer";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; msgId: string }> };

// POST: سنجاق (مدیر یا فرستنده)؛ سقف 5 تا و قدیمی‌ترین برداشته می‌شه. DELETE: برداشتن سنجاق
async function handle(method: "POST" | "DELETE", props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id) || !idParamOk(params.msgId)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const m = await requireMember(params.id, userId);
  if (!m.ok) return m.response;
  const manager = isManagerRole(m.m.role);
  const msg = await prisma.tsGroupMessage.findFirst({ where: { id: params.msgId, groupId: params.id }, select: { userId: true, deletedAt: true, pinnedAt: true } });
  if (!msg || msg.deletedAt) return notFound();
  if (!canPinMessage(msg, userId, manager)) return forbidden();
  if (method === "POST") {
    await prisma.$transaction(async (tx) => {
      const current = await tx.tsGroupMessage.findMany({
        where: { groupId: params.id, pinnedAt: { not: null }, deletedAt: null, id: { not: params.msgId } },
        select: { id: true, pinnedAt: true },
      });
      const drop = pinsToDrop(current.map((c) => ({ id: c.id, pinnedAt: c.pinnedAt as Date })));
      if (drop.length) await tx.tsGroupMessage.updateMany({ where: { groupId: params.id, id: { in: drop } }, data: { pinnedAt: null, pinnedById: null } });
      await tx.tsGroupMessage.updateMany({ where: { id: params.msgId, groupId: params.id, deletedAt: null }, data: { pinnedAt: new Date(), pinnedById: userId } });
    });
  } else if (msg.pinnedAt) {
    await prisma.tsGroupMessage.updateMany({ where: { id: params.msgId, groupId: params.id }, data: { pinnedAt: null, pinnedById: null } });
  }
  const row = await prisma.tsGroupMessage.findFirst({ where: { id: params.msgId, groupId: params.id }, select: CHAT_SELECT });
  if (!row) return notFound();
  const replies = await loadReplyMap(params.id, [row]);
  const pinned = await loadPinned(params.id, userId, m.m.role);
  return NextResponse.json({ message: toChatMessage(row, userId, m.m.role, replies), pinned });
}

export const POST = withGuard({ policy: "write", scope: "ts-chat-pin" }, (_req: NextRequest, ctx: Ctx) => handle("POST", ctx));
export const DELETE = withGuard({ policy: "write", scope: "ts-chat-pin" }, (_req: NextRequest, ctx: Ctx) => handle("DELETE", ctx));
