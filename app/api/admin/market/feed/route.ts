import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { withGuard } from "@/lib/requestGuard";
import { feedStatus } from "@/lib/marketData/feedServer";

export const dynamic = "force-dynamic";

// GET /api/admin/market/feed -> وضعیت فیدر متاتریدر (بدون توکن)
async function handleGET() {
  const guard = await requireAdmin("system");
  if (!guard.ok) return guard.response;
  const status = await feedStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "private, no-store" } });
}

export const GET = withGuard({ policy: "read", scope: "adminMarketFeed" }, handleGET);
