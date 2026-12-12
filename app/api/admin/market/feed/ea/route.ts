import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { requireAdmin } from "@/lib/requireAdmin";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const NAME = "Arion-Feeder-MT5.mq5";

// GET /api/admin/market/feed/ea -> دانلود اکسپرت فیدر (ea-src + outputFileTracingIncludes)
export async function GET() {
  const guard = await requireAdmin("system");
  if (!guard.ok) return guard.response;
  try {
    const body = await fs.readFile(path.join(process.cwd(), "ea-src", NAME));
    return new NextResponse(new Uint8Array(body), {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${NAME}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: tr("فایل اکسپرت پیدا نشد", "Expert file not found") }, { status: 404 });
  }
}
