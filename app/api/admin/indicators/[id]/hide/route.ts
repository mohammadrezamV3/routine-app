import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/requireAdmin";
import { tr } from "@/lib/i18n";
import { clearPublicIndicatorCache } from "@/lib/marketData/indicatorServer";

export const dynamic = "force-dynamic";

// POST /api/admin/indicators/:id/hide { hidden: boolean } (دسترسی content). فقط شناسه در AuditLog، نه متن کاربر.
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const g = await requireAdmin("content");
  if (!g.ok) return g.response;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.hidden !== "boolean") return NextResponse.json({ error: tr("ورودی نامعتبر است", "Invalid input") }, { status: 400 });
  const hidden: boolean = body.hidden;
  const cur = await prisma.customIndicator.findUnique({ where: { id }, select: { id: true, userId: true, hiddenByAdmin: true } });
  if (!cur) return NextResponse.json({ error: tr("اندیکاتور پیدا نشد", "Indicator not found") }, { status: 404 });
  await prisma.$transaction([
    prisma.customIndicator.update({ where: { id }, data: { hiddenByAdmin: hidden } }),
    prisma.auditLog.create({
      data: { actorUserId: g.userId, action: hidden ? "indicator.hide" : "indicator.unhide", targetType: "CustomIndicator", targetId: id, meta: { ownerId: cur.userId, was: cur.hiddenByAdmin } },
    }),
  ]);
  clearPublicIndicatorCache();
  return NextResponse.json({ ok: true, hidden });
}
