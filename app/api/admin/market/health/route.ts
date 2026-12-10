import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { withGuard } from "@/lib/requestGuard";
import { runMarketHealth } from "@/lib/marketData/healthProbe";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/admin/market/health -> probes every market data provider from this server (one small real request each),
// shows which provider the real chain picks now and the latest provider failures (this worker). No user data.
async function handleGET() {
  const guard = await requireAdmin("system");
  if (!guard.ok) return guard.response;
  const report = await runMarketHealth();
  return NextResponse.json(report, { headers: { "Cache-Control": "private, no-store" } });
}

export const GET = withGuard({ policy: "write", scope: "adminMarketHealth" }, handleGET);
