import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { withIdempotency } from "@/lib/idempotency";
import { badRequest, canWriteModule, idParamOk, jsonBody, notFound, readCtx, requireMember, writeCtx } from "@/lib/timesheet/server";
import { parseChatText, parseReplyToId } from "@/lib/timesheet/chat";
import { tr } from "@/lib/i18n";
import { CHAT_SELECT, loadChatPage, loadReplyMap, pruneOldVoice, toChatMessage } from "@/lib/timesheet/chatServer";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// GET ?after=<id> (پولینگ) | ?before=<id> (قدیمی‌تر) | بدون پارامتر = جدیدترین صفحه
async function handleGET(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await readCtx();
  if (!g.ok) return g.response;
  const { userId, isSuperAdmin } = g.ctx;
  const m = await requireMember(params.id, userId);
  if (!m.ok) return m.response;
  const sp = req.nextUrl.searchParams;
  const after = sp.get("after") || undefined, before = sp.get("before") || undefined;
  if ((after && !idParamOk(after)) || (before && !idParamOk(before)) || (after && before)) return badRequest("bad cursor");
  const page = await loadChatPage(params.id, userId, m.m.role, await canWriteModule(userId, isSuperAdmin), { after, before });
  if (!page) return notFound();
  // دیدن جدیدترین پیام‌ها = خوانده‌شدن (صفحه‌ی قدیمی‌تر و پولینگ بدون پیام جدید اثری ندارن)
  if (!before && (!after || page.messages.length > 0)) {
    await prisma.tsGroupMember.updateMany({ where: { groupId: params.id, userId }, data: { lastReadAt: new Date() } });
  }
  return NextResponse.json(page, { headers: { "Cache-Control": "no-store" } });
}

// POST { text }
async function handlePOST(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const m = await requireMember(params.id, userId);
  if (!m.ok) return m.response;
  return withIdempotency(req, userId, "ts-chat-text", async () => {
    const b = await jsonBody(req, 8 * 1024);
    if (!b.ok) return b.response;
    const p = parseChatText(b.body);
    if (!p.ok) return badRequest(p.error);
    const rp = parseReplyToId(b.body);
    if (!rp.ok) return badRequest(rp.error);
    if (rp.value) {
      // مرجع باید پیامی از همین گروه باشه (هر پیام، حتی حذف‌شده: پیش‌نمایش خالی می‌شه)
      const target = await prisma.tsGroupMessage.findFirst({ where: { id: rp.value, groupId: params.id }, select: { id: true } });
      if (!target) return badRequest(tr("پیام مرجع پیدا نشد", "Reply target not found"));
    }
    const row = await prisma.tsGroupMessage.create({
      data: { groupId: params.id, userId, kind: "TEXT", text: p.value, replyToId: rp.value },
      select: CHAT_SELECT,
    });
    pruneOldVoice(params.id);
    const replies = await loadReplyMap(params.id, [row]);
    return NextResponse.json({ message: toChatMessage(row, userId, m.m.role, replies) }, { status: 201 });
  });
}

export const GET = withGuard({ policy: "read", scope: "ts-chat" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "ts-chat-send" }, handlePOST);
