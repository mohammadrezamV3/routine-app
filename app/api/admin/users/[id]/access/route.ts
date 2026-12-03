import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { adminErrorResponse, setModuleAccess } from "@/lib/adminUsers";
import { tr } from "@/lib/i18n";

// PUT { modules: [{ module, active, expiresAt }] } — تعیین دستی دسترسی ماژول‌ها
export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const guard = await requireAdmin("users.access");
  if (!guard.ok) return guard.response;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.modules)) return NextResponse.json({ error: tr("ورودی نامعتبر است", "Invalid input") }, { status: 400 });
  try {
    const moduleAccess = await setModuleAccess(guard, params.id, body.modules);
    return NextResponse.json({ ok: true, moduleAccess });
  } catch (e) {
    return adminErrorResponse(e);
  }
}
