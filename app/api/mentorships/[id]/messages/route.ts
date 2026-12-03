import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMentorsUser, getMentorshipForUser, isMentorSuspended, notFound, forbidden, conflict, badRequest, touchMentorActivity } from "@/lib/mentorGuard";
import { readJsonBody } from "@/lib/validate";
import { checkRateLimit } from "@/lib/rateLimit";
import { isUniqueViolation } from "@/lib/mentorServer";
import { parseEncryptedMessage } from "@/lib/e2ee/server";
import { clearedBeforeFor } from "@/lib/mentorChatHistory";
import { MESSAGE_SELECT, checkSendKeys, encryptedMessageData, notifyNewMessage, purgeExpiredLegacyMessages, serializeMessage } from "@/lib/mentorChatServer";
import { publishToUsers } from "@/lib/realtime";
import { tr } from "@/lib/i18n";

type Ctx = { params: Promise<{ id: string }> };
const PAGE_SIZE = 50;

// گفت‌وگوی منتور با رمزگذاری سرتاسری (docs/mentor-e2ee.md): سرور فقط متن
// رمزشده، IV، نسخه‌ی کلیدها و تعهد فرانکینگ را نگه می‌دارد و برمی‌گرداند.

// GET /api/mentorships/:id/messages?before=<ISO> → ۵۰ پیام قبل از before (صعودی).
// رابطه‌ی ENDED فقط‌خواندنیه؛ PENDING/REJECTED/BLOCKED چتی ندارن.
export async function GET(req: NextRequest, props: Ctx) {
  const params = await props.params;
  const g = await requireMentorsUser();
  if (!g.ok) return g.response;
  const me = g.userId;

  const m = await getMentorshipForUser(params.id, me);
  if (!m) return notFound();
  if (m.status !== "ACTIVE" && m.status !== "ENDED") return forbidden(tr(tr("گفت‌وگو برای این رابطه در دسترس نیست", "The conversation is not available for this relationship"), "The conversation is not available for this relationship"));

  const beforeRaw = req.nextUrl.searchParams.get("before");
  let before: Date | null = null;
  if (beforeRaw) {
    before = new Date(beforeRaw);
    if (Number.isNaN(before.getTime())) return badRequest(tr(tr("پارامتر before نامعتبره", "The before parameter is invalid"), "The before parameter is invalid"));
  }

  await purgeExpiredLegacyMessages(m.id);

  // «پاک کردن سابقه» فقط برای همین کاربر (lib/mentorChatHistory.ts)
  const cleared = clearedBeforeFor(m, me);
  const createdAt = { ...(before ? { lt: before } : {}), ...(cleared ? { gt: cleared } : {}) };

  const rows = await prisma.mentorMessage.findMany({
    where: { mentorshipId: m.id, ...(before || cleared ? { createdAt } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
    select: MESSAGE_SELECT,
  });
  const hasMore = rows.length > PAGE_SIZE;
  const page = rows.slice(0, PAGE_SIZE).reverse();

  // پیام‌های طرف مقابل با باز شدن گفت‌وگو خوانده‌شده حساب می‌شن
  const marked = await prisma.mentorMessage.updateMany({ where: { mentorshipId: m.id, senderId: { not: me }, readAt: null }, data: { readAt: new Date() } });
  // رسید خوانده‌شدن: تیک دوتایی فرستنده همون لحظه عوض می‌شه
  if (marked.count > 0) {
    void publishToUsers([m.mentorId === me ? m.studentId : m.mentorId], { type: "mentor.message", data: { mentorshipId: m.id, read: true } });
  }

  // پیام خوش‌آمد از تنظیمات منتور — جزو گفت‌وگوی رمزشده نیست و جدا برچسب می‌خورد
  let welcome: { body: string; at: Date } | null = null;
  if (!before && m.startedAt && !cleared) {
    const p = await prisma.mentorProfile.findUnique({ where: { userId: m.mentorId }, select: { welcomeMessage: true } });
    const body = p?.welcomeMessage?.trim();
    if (body) welcome = { body, at: m.startedAt };
  }

  return NextResponse.json({
    messages: page.map((r) => serializeMessage(r, me)),
    hasMore,
    canSend: m.status === "ACTIVE",
    mentorId: m.mentorId,
    studentId: m.studentId,
    welcome,
    clearedAt: cleared,
  });
}

// POST /api/mentorships/:id/messages { clientId, ciphertext, iv, senderKeyVersion, recipientKeyVersion, commitment }
// فقط رابطه‌ی ACTIVE. متن ساده (body) رد می‌شود.
export async function POST(req: Request, props: Ctx) {
  const params = await props.params;
  const g = await requireMentorsUser();
  if (!g.ok) return g.response;
  const me = g.userId;

  const m = await getMentorshipForUser(params.id, me);
  if (!m) return notFound();
  if (m.status !== "ACTIVE") return conflict(tr(tr("این رابطه فعال نیست؛ امکان ارسال پیام نداری", "This relationship is not active; you can't send messages"), "This relationship is not active; you can't send messages"));
  if (await isMentorSuspended(m.mentorId)) return forbidden(tr(tr("فعالیت این مربی موقتا متوقف شده", "This mentor's activity is temporarily paused"), "This mentor's activity is temporarily paused"));

  if (!(await checkRateLimit(`mentor-msg:${me}`, 30, 60 * 1000))) {
    return NextResponse.json({ error: tr(tr("پیام‌ها خیلی پشت‌سرهم بود؛ چند لحظه صبر کن", "Messages were sent too quickly; wait a moment"), "Messages were sent too quickly; wait a moment") }, { status: 429 });
  }

  const parsed = await readJsonBody(req, 24 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const input = parseEncryptedMessage(parsed.body);
  if (!input.ok) return badRequest(input.error);

  const recipient = m.mentorId === me ? m.studentId : m.mentorId;
  const keyErr = await checkSendKeys(me, recipient, input.data);
  if (keyErr) return keyErr;

  let msg;
  try {
    msg = await prisma.mentorMessage.create({ data: encryptedMessageData(m, me, input.data, new Date()), select: MESSAGE_SELECT });
  } catch (e) {
    // clientId تکراری در همین گفت‌وگو: ارسال دوباره‌ی *همان* پیام (شبکه قطع شده
    // بود) بی‌اثر و موفق است؛ هر چیز دیگر (replay/دست‌کاری) رد می‌شود.
    if (!isUniqueViolation(e)) throw e;
    const prev = await prisma.mentorMessage.findUnique({
      where: { mentorshipId_clientId: { mentorshipId: m.id, clientId: input.data.clientId } },
      select: MESSAGE_SELECT,
    });
    if (prev && prev.senderId === me && prev.ciphertext === input.data.ciphertext) return NextResponse.json({ message: serializeMessage(prev, me) });
    return NextResponse.json({ error: tr(tr("این پیام قبلا ثبت شده", "This message was already saved"), "This message was already saved"), code: "DUPLICATE" }, { status: 409 });
  }
  if (m.mentorId === me) touchMentorActivity(me);
  await notifyNewMessage(m, me);

  return NextResponse.json({ message: serializeMessage(msg, me) });
}
