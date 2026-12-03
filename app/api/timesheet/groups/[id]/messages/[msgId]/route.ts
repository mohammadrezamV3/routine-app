import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canEditMessage, parseChatText } from "@/lib/timesheet/chat";
import { CHAT_SELECT, loadReplyMap, toChatMessage } from "@/lib/timesheet/chatServer";
import { withGuard } from "@/lib/requestGuard";
import { badRequest, forbidden, idParamOk, isManagerRole, jsonBody, notFound, requireMember, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; msgId: string }> };

// DELETE: حذف نرم (متن و صدا پاک می‌شن)، فقط فرستنده یا مدیر گروه
async function handleDELETE(_req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id) || !idParamOk(params.msgId)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const m = await requireMember(params.id, userId);
  if (!m.ok) return m.response;
  const msg = await prisma.tsGroupMessage.findFirst({ where: { id: params.msgId, groupId: params.id }, select: { userId: true, deletedAt: true } });
  if (!msg) return notFound();
  if (msg.userId !== userId && !isManagerRole(m.m.role)) return forbidden();
  if (!msg.deletedAt) {
    await prisma.tsGroupMessage.updateMany({
      where: { id: params.msgId, groupId: params.id, deletedAt: null },
      data: { deletedAt: new Date(), text: null, audio: null, audioMime: null, pinnedAt: null, pinnedById: null },
    });
  }
  return NextResponse.json({ ok: true });
}

// PATCH { text }: ویرایش متن، فقط فرستنده و فقط پیام متنی حذف‌نشده
async function handlePATCH(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id) || !idParamOk(params.msgId)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const m = await requireMember(params.id, userId);
  if (!m.ok) return m.response;
  const b = await jsonBody(req, 8 * 1024);
  if (!b.ok) return b.response;
  const p = parseChatText(b.body);
  if (!p.ok) return badRequest(p.error);
  const msg = await prisma.tsGroupMessage.findFirst({ where: { id: params.msgId, groupId: params.id }, select: { userId: true, kind: true, deletedAt: true, text: true } });
  if (!msg) return notFound();
  if (!canEditMessage(msg, userId)) return forbidden();
  if (msg.text !== p.value) {
    await prisma.tsGroupMessage.updateMany({
      where: { id: params.msgId, groupId: params.id, userId, kind: "TEXT", deletedAt: null },
      data: { text: p.value, editedAt: new Date() },
    });
  }
  const row = await prisma.tsGroupMessage.findFirst({ where: { id: params.msgId, groupId: params.id }, select: CHAT_SELECT });
  if (!row) return notFound();
  const replies = await loadReplyMap(params.id, [row]);
  return NextResponse.json({ message: toChatMessage(row, userId, m.m.role, replies) });
}

export const PATCH = withGuard({ policy: "write", scope: "ts-chat-edit" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "ts-chat-del" }, handleDELETE);
