import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/requireAdmin";
import { clampText } from "@/lib/validate";
import { adminErrorResponse, loadTarget } from "@/lib/adminUsers";
import { notifyUser } from "@/lib/inAppNotify";
import { tr } from "@/lib/i18n";

// POST /api/admin/mentors/:profileId/suspend  بدنه { suspend: bool, reason? }
// فقط «منتوری» رو تعلیق می‌کنه (از کشف حذف، پذیرش شاگرد/ساخت برنامه بسته)؛
// مسدودکردن کل حساب از /admin/users. قوانین «کی روی کی» از lib/adminUsers.
export async function POST(req: NextRequest, props: { params: Promise<{ profileId: string }> }) {
  const params = await props.params;
  const g = await requireAdmin("mentors");
  if (!g.ok) return g.response;

  const body = await req.json().catch(() => null);
  if (!body || typeof body.suspend !== "boolean") return NextResponse.json({ error: tr("ورودی نامعتبر است", "Invalid input") }, { status: 400 });
  const suspend: boolean = body.suspend;
  const reason = typeof body.reason === "string" ? clampText(body.reason.trim(), 500) : "";

  const profile = await prisma.mentorProfile.findUnique({
    where: { id: params.profileId },
    select: { id: true, userId: true, suspendedAt: true },
  });
  if (!profile) return NextResponse.json({ error: tr("مربی پیدا نشد", "Mentor not found") }, { status: 404 });

  try {
    // همیشه destructive: خود-تعلیق‌برداری یا اقدام روی Owner/ادمین دیگه نباید ممکن باشه
    await loadTarget(g, profile.userId, { destructive: true });
  } catch (e) {
    return adminErrorResponse(e);
  }

  // دلیل تعلیق به منتور نشون داده می‌شه — مثل «رد» در احراز، بدون دلیل پذیرفته نیست
  if (suspend && !reason) return NextResponse.json({ error: tr("برای تعلیق، نوشتن دلیل الزامیه", "A reason is required to suspend") }, { status: 400 });

  if (suspend === !!profile.suspendedAt) {
    return NextResponse.json({ error: suspend ? tr("این مربی از قبل تعلیقه", "This mentor is already suspended") : tr("این مربی تعلیق نیست", "This mentor is not suspended") }, { status: 409 });
  }

  await prisma.$transaction([
    prisma.mentorProfile.update({
      where: { id: profile.id },
      data: suspend ? { suspendedAt: new Date(), suspendedReason: reason || null } : { suspendedAt: null, suspendedReason: null },
    }),
    prisma.auditLog.create({
      data: {
        actorUserId: g.userId,
        action: suspend ? "mentor.suspend" : "mentor.unsuspend",
        targetType: "User",
        targetId: profile.userId,
        meta: { profileId: profile.id, ...(reason ? { reason } : {}) },
      },
    }),
  ]);

  await notifyUser(profile.userId, () => ({
    type: "mentor.suspension",
    title: suspend ? tr("مربی‌گری شما تعلیق شد", "Your mentoring was suspended") : tr("تعلیق مربی‌گری برداشته شد", "Your mentoring suspension was lifted"),
    body: suspend
      ? tr(`پروفایل مربی‌گری شما تا اطلاع ثانوی از فهرست مربی‌ها حذف شد.${reason ? ` دلیل: ${reason}` : ""}`, `Your mentor profile was removed from the mentor list until further notice.${reason ? ` Reason: ${reason}` : ""}`)
      : tr("پروفایل مربی‌گری‌ات دوباره فعاله.", "Your mentor profile is active again."),
    url: "/mentor/profile",
  }));

  return NextResponse.json({ ok: true });
}
