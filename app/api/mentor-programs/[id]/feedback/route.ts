import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMentorsUser, isMentorSuspended, notFound, forbidden, conflict, badRequest, touchMentorActivity } from "@/lib/mentorGuard";
import { readJsonBody } from "@/lib/validate";
import { checkRateLimit } from "@/lib/rateLimit";
import { notifyUser, displayName } from "@/lib/inAppNotify";
import { PUBLIC_USER_SELECT, feedbackAad, toFeedbackRow } from "@/lib/mentorServer";
import { sealAtRest } from "@/lib/e2ee/server";
import { publishToUsers } from "@/lib/realtime";
import { tr, iso } from "@/lib/i18n";

type Ctx = { params: Promise<{ id: string }> };
const BODY_MAX = 2000;

function optId(v: unknown): string | null | "bad" {
  if (v === undefined || v === null || v === "") return null;
  return typeof v === "string" && v.length <= 64 ? v : "bad";
}

// POST /api/mentor-programs/:id/feedback { body, itemId?, logId? } → فقط منتور
// همین برنامه، برنامه‌ی غیر DRAFT. آیتم/لاگ باید مال همین برنامه باشن تا
// فیدبک به داده‌ی برنامه‌ی دیگه‌ای (یا منتور دیگه‌ای) وصل نشه.
export async function POST(req: Request, props: Ctx) {
  const params = await props.params;
  const g = await requireMentorsUser();
  if (!g.ok) return g.response;
  const me = g.userId;
  if (typeof params.id !== "string" || !params.id || params.id.length > 64) return notFound();

  const p = await prisma.mentorProgram.findFirst({
    where: { id: params.id, mentorId: me },
    select: { id: true, title: true, status: true, studentId: true, mentorship: { select: { status: true } } },
  });
  if (!p) return notFound();
  if (p.status === "DRAFT") return conflict(tr("برای پیش‌نویس نمی‌شه فیدبک فرستاد", "Feedback can't be sent for a draft"));
  // بعد از پایان/بلاک رابطه، منتور دیگه راهی برای رسیدن به شاگرد نداره
  if (p.mentorship.status !== "ACTIVE") return conflict(tr("رابطه با این شاگرد فعال نیست", "The relationship with this student is not active"));
  if (await isMentorSuspended(me)) return forbidden(tr("حساب مربی‌گری تو تعلیق شده", "Your mentor account is suspended"));

  if (!(await checkRateLimit(`mentor-feedback:${me}`, 60, 60 * 60 * 1000))) {
    return NextResponse.json({ error: tr("تعداد فیدبک‌ها زیاد بوده؛ کمی بعد دوباره تلاش کن", "Too many feedback messages; try again shortly") }, { status: 429 });
  }

  const parsed = await readJsonBody(req, 16 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const b = parsed.body || {};
  if (typeof b.body !== "string" || !b.body.trim()) return badRequest(tr("متن فیدبک لازمه", "Feedback text is required"));
  const body = b.body.trim().slice(0, BODY_MAX);

  let itemId = optId(b.itemId);
  const logId = optId(b.logId);
  if (itemId === "bad" || logId === "bad") return badRequest(tr("آیتم یا لاگ نامعتبره", "Invalid item or log"));

  if (logId) {
    const log = await prisma.mentorProgramLog.findFirst({ where: { id: logId, programId: p.id }, select: { itemId: true } });
    if (!log) return notFound();
    if (itemId && itemId !== log.itemId) return badRequest(tr("لاگ متعلق به این آیتم نیست", "This log does not belong to this item"));
    itemId = log.itemId;
  } else if (itemId) {
    const item = await prisma.mentorProgramItem.findFirst({ where: { id: itemId, programId: p.id }, select: { id: true } });
    if (!item) return notFound();
  }

  const fb = await prisma.mentorFeedback.create({
    // رمزشده در حال سکون (MENTOR_DATA_KEY)؛ toFeedbackRow بازش می‌کند
    data: { programId: p.id, itemId, logId, mentorId: me, studentId: p.studentId, body: sealAtRest(body, feedbackAad(p.id, me)) },
    include: { item: { select: { title: true } } },
  });
  touchMentorActivity(me);
  void publishToUsers([p.studentId, me], { type: "mentor.program", data: { id: p.id } });

  const mentor = await prisma.user.findUnique({ where: { id: me }, select: PUBLIC_USER_SELECT });
  await notifyUser(p.studentId, () => ({
    type: "program.feedback",
    title: tr("فیدبک جدید از مربی", "New feedback from your mentor"),
    // متن فیدبک در اعلان/پوش نمی‌آید (اعلان رمز نمی‌شود و پوش از سرویس بیرونی رد می‌شود)
    body: tr(`${displayName(mentor)} درباره‌ی «${p.title}» فیدبک تازه‌ای نوشت`, `${iso(displayName(mentor))} left new feedback on "${iso(p.title)}"`),
    url: `/mentor-programs/${p.id}`,
  }));

  return NextResponse.json({ feedback: toFeedbackRow(fb) });
}
