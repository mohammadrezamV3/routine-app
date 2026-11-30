import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { forbidden, idParamOk, isManagerRole, notFound, requireMember, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type Ctx = { params: { id: string; msgId: string } };

// DELETE: حذف نرم (متن و صدا پاک می‌شن)، فقط فرستنده یا مدیر گروه
async function handleDELETE(_req: NextRequest, { params }: Ctx) {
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
      data: { deletedAt: new Date(), text: null, audio: null, audioMime: null },
    });
  }
  return NextResponse.json({ ok: true });
}

export const DELETE = withGuard({ policy: "write", scope: "ts-chat-del" }, handleDELETE);
