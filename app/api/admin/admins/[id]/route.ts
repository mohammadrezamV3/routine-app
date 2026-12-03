import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { adminErrorResponse, setAdminRole } from "@/lib/adminUsers";
import { tr } from "@/lib/i18n";

// PATCH { permissions?, superAdmin? } — ویرایش نقش
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const guard = await requireAdmin("admins.manage");
  if (!guard.ok) return guard.response;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: tr("ورودی نامعتبر است", "Invalid input") }, { status: 400 });
  try {
    const user = await setAdminRole(guard, params.id, { permissions: body.permissions, superAdmin: body.superAdmin });
    return NextResponse.json({ ok: true, user });
  } catch (e) {
    return adminErrorResponse(e);
  }
}

// DELETE — گرفتن کامل نقش ادمین
export async function DELETE(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const guard = await requireAdmin("admins.manage");
  if (!guard.ok) return guard.response;
  try {
    const user = await setAdminRole(guard, params.id, { permissions: [], superAdmin: false });
    return NextResponse.json({ ok: true, user });
  } catch (e) {
    return adminErrorResponse(e);
  }
}
