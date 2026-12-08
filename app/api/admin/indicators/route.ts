import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/requireAdmin";
import { AUTHOR_SELECT, authorOf } from "@/lib/marketData/indicatorDto";

export const dynamic = "force-dynamic";

// GET /api/admin/indicators → اندیکاتورهای عمومی/گزارش‌شده (بدون source) برای بررسی؛ دسترسی content
export async function GET() {
  const g = await requireAdmin("content");
  if (!g.ok) return g.response;
  const rows = await prisma.customIndicator.findMany({
    where: { OR: [{ isPublic: true }, { hiddenByAdmin: true }, { reports: { some: {} } }] },
    orderBy: [{ reports: { _count: "desc" } }, { updatedAt: "desc" }],
    take: 100,
    select: {
      id: true, name: true, description: true, isPublic: true, hiddenByAdmin: true, usesCount: true, likesCount: true, publishedAt: true,
      user: { select: AUTHOR_SELECT }, _count: { select: { reports: true } },
    },
  });
  return NextResponse.json({
    indicators: rows.map((r) => ({
      id: r.id, name: r.name, description: r.description, isPublic: r.isPublic, hiddenByAdmin: r.hiddenByAdmin,
      usesCount: r.usesCount, likesCount: r.likesCount, publishedAt: r.publishedAt?.toISOString() ?? null,
      reportsCount: r._count.reports, author: authorOf(r.user),
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
