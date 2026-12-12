import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { parseEaJson } from "@/lib/mtScreenshots";
import { ingestFeed, verifyFeedToken } from "@/lib/marketData/feedServer";

// POST /api/market/feed — فید متاتریدر: اکسپرت Arion Feeder قیمت و کندل بروکر رو می‌فرسته.
//   Authorization: Bearer arf_...
//   { v:1, ea, broker, server, quotes:[{s,b,a,t}], bars:[{s,tf,t,o,h,l,c,v}] }
// فقط توکن (نه نشست)؛ توکن از پنل ادمین ساخته می‌شه و فقط هشش ذخیره می‌شه. مثل /api/mt/sync
// سقف نرخ با IP (کلاینت غیرمرورگری و بدون Origin؛ proxy.ts مسیر رو از چک CSRF معاف می‌کنه).
// withGuard عمدا نیست: سیاست‌های مهمان‌ش برای فرستنده‌ی هر چند ثانیه یک‌بار کم‌ان.

export const dynamic = "force-dynamic";
const MAX_BODY = 3 * 1024 * 1024;
const LIMIT_PER_IP = 600;
const WINDOW_MS = 60_000;
const unauthorized = () => NextResponse.json({ error: "unauthorized" }, { status: 401 });

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  if (!(await checkRateLimit(`market-feed:${ip}`, LIMIT_PER_IP, WINDOW_MS))) {
    return NextResponse.json({ error: "too many requests" }, { status: 429 });
  }
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "")?.trim();
  if (!token || !(await verifyFeedToken(token))) return unauthorized();

  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  const body = parseEaJson(raw);
  if (!body) return NextResponse.json({ error: "invalid json" }, { status: 400 });

  try {
    const r = await ingestFeed(body);
    return NextResponse.json({ ok: true, ...r }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.warn("[marketFeed] ingest failed:", e instanceof Error ? e.message.slice(0, 200) : "error");
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
}
