import { tr, iso } from "@/lib/i18n";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendPushToUserLocalized } from "@/lib/webPush";
import { sessionFeatureBlocked } from "@/lib/featureFlagsServer";

// PATCH /api/friends/:id → قبول‌کردن یک درخواست دوستی در انتظار (فقط addressee)
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  { const off = await sessionFeatureBlocked("friends"); if (off) return off; }
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const friendship = await prisma.friendship.findUnique({ where: { id: params.id } });
  if (!friendship || friendship.addresseeId !== userId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (friendship.status !== "PENDING") {
    return NextResponse.json({ error: tr("این درخواست قبلا پاسخ داده شده", "This request has already been answered") }, { status: 409 });
  }

  await prisma.friendship.update({ where: { id: params.id }, data: { status: "ACCEPTED" } });

  // به کسی که اول درخواست داده بود اطلاع بده که قبول شد — حتی وقتی اپش
  // بسته‌ست (best-effort، هیچ‌وقت نباید خود قبول‌کردن رو fail کنه).
  const accepterRaw = session!.user!.name;
  sendPushToUserLocalized(friendship.requesterId, () => {
    const accepterName = accepterRaw || tr("یک کاربر", "A user");
    return {
      title: tr("درخواست دوستی قبول شد", "Friend request accepted"),
      body: tr(`${accepterName} درخواست دوستیت رو قبول کرد.`, `${iso(accepterName)} accepted your friend request.`),
    };
  }).catch(() => {});

  return NextResponse.json({ ok: true });
}

// DELETE /api/friends/:id → رد‌کردن درخواست، لغو درخواست ارسالی، یا حذف یک دوستی تاییدشده
export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  { const off = await sessionFeatureBlocked("friends"); if (off) return off; }
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const friendship = await prisma.friendship.findUnique({ where: { id: params.id } });
  if (!friendship || (friendship.requesterId !== userId && friendship.addresseeId !== userId)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  await prisma.friendship.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
