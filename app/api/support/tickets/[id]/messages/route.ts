import { tr } from "@/lib/i18n";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clampText } from "@/lib/validate";
import { checkRateLimit } from "@/lib/rateLimit";

// POST /api/support/tickets/:id/messages — پیام جدید کاربر روی تیکت خودش.
// اگه تیکت قبلا ANSWERED یا CLOSED شده بود، با این پیام دوباره OPEN می‌شه —
// یعنی گفت‌وگو ادامه‌دار می‌مونه، کاربر مجبور نیست تیکت تازه بسازه.
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (!(await checkRateLimit(`support-ticket-reply:${userId}`, 20, 60 * 60 * 1000))) {
    return NextResponse.json({ error: tr("تعداد پیام‌های ارسالی زیاد بوده — کمی بعد دوباره امتحان کن", "Too many messages were sent — try again shortly") }, { status: 429 });
  }

  const ticket = await prisma.supportTicket.findFirst({ where: { id: params.id, userId }, select: { id: true } });
  if (!ticket) return NextResponse.json({ error: tr("تیکت پیدا نشد", "Ticket not found") }, { status: 404 });

  const body = await req.json().catch(() => null);
  const message = clampText(String(body?.message || "").trim(), 4000);
  if (!message) return NextResponse.json({ error: tr("متن پیام الزامی است", "Message text is required") }, { status: 400 });

  const [created] = await prisma.$transaction([
    prisma.supportMessage.create({ data: { ticketId: ticket.id, body: message, fromAdmin: false } }),
    prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: "OPEN" } }),
  ]);
  return NextResponse.json({ ok: true, message: { ...created, createdAt: created.createdAt.toISOString() } });
}
