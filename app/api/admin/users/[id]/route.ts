import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { getUserDetail } from "@/lib/adminAnalytics";
import { getUserProfileExtras } from "@/lib/adminUserProfile";
import { adminErrorResponse, hardDelete, restoreUser, setBlocked, softDelete, updateProfile } from "@/lib/adminUsers";
import { tr } from "@/lib/i18n";

export async function GET(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const guard = await requireAdmin("users.view");
  if (!guard.ok) return guard.response;

  const detail = await getUserDetail(params.id);
  if (!detail) return NextResponse.json({ error: tr("کاربر پیدا نشد", "User not found") }, { status: 404 });
  const extras = await getUserProfileExtras(params.id, detail.user.createdAt);
  return NextResponse.json({ ...detail, extras });
}

// PATCH { blocked?: boolean, profile?: {...}, restore?: true }
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: tr("ورودی نامعتبر است", "Invalid input") }, { status: 400 });

  const guard = await requireAdmin(body.restore === true ? "users.delete" : "users.edit");
  if (!guard.ok) return guard.response;

  try {
    if (body.restore === true) {
      await restoreUser(guard, params.id);
      return NextResponse.json({ ok: true });
    }
    let user: any = {};
    if (body.profile && typeof body.profile === "object") user = { ...user, ...(await updateProfile(guard, params.id, body.profile)) };
    if (typeof body.blocked === "boolean") user = { ...user, ...(await setBlocked(guard, params.id, body.blocked)) };
    if (!Object.keys(user).length) return NextResponse.json({ error: tr("ورودی نامعتبر است", "Invalid input") }, { status: 400 });
    return NextResponse.json({ ok: true, user });
  } catch (e) {
    return adminErrorResponse(e);
  }
}

// DELETE ?mode=soft|hard — پیش‌فرض soft
export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const guard = await requireAdmin("users.delete");
  if (!guard.ok) return guard.response;
  try {
    if (req.nextUrl.searchParams.get("mode") === "hard") await hardDelete(guard, params.id);
    else await softDelete(guard, params.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return adminErrorResponse(e);
  }
}
