import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { normalizeQuery } from "@/lib/guard/queryNormalize";
import { PUBLIC_PAGE_SIZE, parsePublicQuery } from "@/lib/marketData/indicatorInput";
import { AUTHOR_SELECT, indicatorToDto } from "@/lib/marketData/indicatorDto";
import { NO_STORE, indicatorGate, jsonErr, publicListCache, type PublicPage } from "@/lib/marketData/indicatorServer";

export const dynamic = "force-dynamic";

// GET ?q=&sort=popular|new&cursor= → { items, nextCursor, builtinFirst: true }
// فقط عمومی و مخفی‌نشده؛ هر آیتم author دارد (نام نمایشی/یوزرنیم/آواتار، هیچ‌وقت ایمیل یا شماره) و بدون source.
// builtinFirst: اندیکاتورهای داخلی سایت در UI قبل از اینها نمایش داده می‌شن.
async function handleGET(req: NextRequest) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const pq = parsePublicQuery(req.nextUrl.searchParams);
  if ("error" in pq) return jsonErr(pq.error, 400);
  let q = "";
  if (pq.q !== null && pq.q.trim() !== "") {
    const n = normalizeQuery(pq.q, { min: 2, max: 60 });
    if (!n.ok) return jsonErr(tr("عبارت جستجو نامعتبره", "Invalid search text"), 400);
    q = n.q;
  }
  const key = `${pq.sort}|${q}|${pq.cursor ?? ""}`;
  let page: PublicPage | undefined = publicListCache.get(key);
  if (!page) {
    const rows = await prisma.customIndicator.findMany({
      where: {
        isPublic: true, hiddenByAdmin: false,
        ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } : {}),
      },
      orderBy: pq.sort === "new" ? [{ publishedAt: "desc" }, { id: "desc" }] : [{ likesCount: "desc" }, { usesCount: "desc" }, { id: "desc" }],
      take: PUBLIC_PAGE_SIZE + 1,
      ...(pq.cursor ? { cursor: { id: pq.cursor }, skip: 1 } : {}),
      include: { user: { select: AUTHOR_SELECT } },
    });
    const more = rows.length > PUBLIC_PAGE_SIZE;
    const slice = more ? rows.slice(0, PUBLIC_PAGE_SIZE) : rows;
    page = { items: slice.map((r) => indicatorToDto(r, "")), nextCursor: more ? slice[slice.length - 1].id : null };
    publicListCache.set(key, page);
  }
  // وضعیت لایک/مال من برای همین بیننده روی کپی کش
  const ids = page.items.map((i) => i.id);
  const likes = ids.length
    ? await prisma.customIndicatorLike.findMany({ where: { userId: g.userId, indicatorId: { in: ids } }, select: { indicatorId: true } })
    : [];
  const likedSet = new Set(likes.map((l) => l.indicatorId));
  const mineRows = ids.length ? await prisma.customIndicator.findMany({ where: { id: { in: ids }, userId: g.userId }, select: { id: true } }) : [];
  const mineSet = new Set(mineRows.map((m) => m.id));
  const items = page.items.map((i) => ({ ...i, liked: likedSet.has(i.id), mine: mineSet.has(i.id) }));
  return NextResponse.json({ items, nextCursor: page.nextCursor, builtinFirst: true }, { headers: NO_STORE });
}

export const GET = withGuard({ policy: "search", scope: "market-indicators-public" }, handleGET);
