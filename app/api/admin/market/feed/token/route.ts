import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { withGuard } from "@/lib/requestGuard";
import { writeAuditLog } from "@/lib/adminAnalytics";
import { rotateFeedToken } from "@/lib/marketData/feedServer";

export const dynamic = "force-dynamic";

// POST /api/admin/market/feed/token -> توکن تازه (فقط همین یک بار نمایش داده می‌شه؛ در لاگ نمیاد)
async function handlePOST() {
  const guard = await requireAdmin("system");
  if (!guard.ok) return guard.response;
  const token = await rotateFeedToken();
  await writeAuditLog(guard.userId, "market_feed.rotate_token", "MarketFeed", "mt5", {});
  return NextResponse.json({ token }, { headers: { "Cache-Control": "private, no-store" } });
}

export const POST = withGuard({ policy: "write", scope: "adminMarketFeedToken" }, handlePOST);
