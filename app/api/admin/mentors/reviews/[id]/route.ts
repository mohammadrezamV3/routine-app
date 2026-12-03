import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/requireAdmin";
import { adminErrorResponse, loadTarget } from "@/lib/adminUsers";
import { clampText } from "@/lib/validate";
import { recomputeMentorRating } from "@/lib/mentorServer";
import { tr } from "@/lib/i18n";

// PATCH /api/admin/mentors/reviews/:id  بدنه { status: VISIBLE|HIDDEN, reason? }
// پنهان‌کردن دلیل لازم داره. بعد از هر تغییر خلاصه‌ی امتیاز منتور بازمحاسبه می‌شه.
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const g = await requireAdmin("mentors");
  if (!g.ok) return g.response;

  const body = await req.json().catch(() => null);
  const status = body?.status === "VISIBLE" || body?.status === "HIDDEN" ? (body.status as "VISIBLE" | "HIDDEN") : null;
  if (!status) return NextResponse.json({ error: tr("وضعیت نامعتبر است", "Invalid status") }, { status: 400 });
  const reason = typeof body.reason === "string" ? clampText(body.reason.trim(), 500) : "";
  if (status === "HIDDEN" && !reason) return NextResponse.json({ error: tr("برای پنهان‌کردن، نوشتن دلیل الزامیه", "A reason is required to hide") }, { status: 400 });

  const review = await prisma.mentorReview.findUnique({ where: { id: params.id }, select: { id: true, mentorId: true, status: true } });
  if (!review) return NextResponse.json({ error: tr("نظر پیدا نشد", "Review not found") }, { status: 404 });
  // قوانین «کی روی کی»: نه روی خودش (تضاد منافع)، نه روی Owner، روی ادمین دیگه فقط با admins.manage
  try {
    await loadTarget(g, review.mentorId, { destructive: true });
  } catch (e) {
    return adminErrorResponse(e);
  }
  if (review.status === status) return NextResponse.json({ error: tr("وضعیت فعلی همین است؛ تغییری ثبت نشد", "This is already the current status; no change was saved") }, { status: 409 });

  const changed = await prisma.$transaction(async (tx) => {
    const r = await tx.mentorReview.updateMany({
      where: { id: review.id, status: review.status },
      data: { status, hiddenReason: status === "HIDDEN" ? reason : null },
    });
    if (r.count === 0) return false;
    await tx.auditLog.create({
      data: {
        actorUserId: g.userId,
        action: status === "HIDDEN" ? "mentor.review_hide" : "mentor.review_restore",
        targetType: "MentorReview",
        targetId: review.id,
        meta: { mentorUserId: review.mentorId, ...(reason ? { reason } : {}) },
      },
    });
    return true;
  });
  if (!changed) return NextResponse.json({ error: tr("وضعیت در این فاصله تغییر کرده است؛ صفحه باید تازه شود", "The status changed in the meantime; the page needs to be refreshed") }, { status: 409 });

  await recomputeMentorRating(review.mentorId);
  return NextResponse.json({ ok: true });
}
