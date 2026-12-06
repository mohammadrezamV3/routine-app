import { NextResponse } from "next/server";
import { getSessionFast } from "@/lib/serverSession";
import { prisma } from "@/lib/prisma";
import { getSection } from "@/lib/sectionServer";
import type { ModuleGuardResult } from "@/lib/moduleAccess";
import { weeklyAnalysisModules } from "@/lib/weeklyLetter/accessModules";

/**
 * گیت سمت سرور آنالیز هفتگی: AI Insight یا ماژول خود بخش فعلی (روتین، ورزش
 * یا ترید)؛ سوپریوزر همیشه. همون شکل خروجی requireModule.
 */
export async function requireWeeklyAnalysis(): Promise<ModuleGuardResult> {
  const session = await getSessionFast();
  const userId = (session?.user as any)?.id as string | undefined;
  if (!userId) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  const isSuperAdmin = !!(session!.user as any).isSuperAdmin;
  const modules = weeklyAnalysisModules(getSection());
  const [u, rows] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { isBlocked: true } }),
    isSuperAdmin ? [] : prisma.moduleAccess.findMany({ where: { userId, module: { in: modules as any } }, select: { active: true, expiresAt: true } }),
  ]);
  if (u?.isBlocked) return { ok: false, response: NextResponse.json({ error: "حساب کاربری مسدود شده است" }, { status: 403 }) };
  if (isSuperAdmin) return { ok: true, userId, isSuperAdmin: true };
  const now = Date.now();
  if (!rows.some((r) => r.active && (!r.expiresAt || r.expiresAt.getTime() > now))) {
    return { ok: false, response: NextResponse.json({ error: "این بخش نیاز به اشتراک فعال دارد" }, { status: 403 }) };
  }
  return { ok: true, userId, isSuperAdmin: false };
}
