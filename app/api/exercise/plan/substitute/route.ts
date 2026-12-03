import { tr } from "@/lib/i18n";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { ExerciseDay } from "@/lib/exercisePlans";
import { getCatalogSubstitutes } from "@/lib/exerciseCatalogUtils";
import { stripSetSuffix } from "@/lib/exerciseSets";
import { checkRateLimit } from "@/lib/rateLimit";
import { requireModule } from "@/lib/moduleAccess";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { withLiveSync } from "@/lib/realtime";
import { sessionFeatureBlocked } from "@/lib/featureFlagsServer";
import { withGuard } from "@/lib/requestGuard";

// PATCH /api/exercise/plan/substitute { planId, day, oldItem, newItem? }
// جایگزینی یک حرکت — چون تجهیزاتش توی باشگاه کاربر نیست. این «برنامه‌ی جدید»
// حساب نمی‌شه (سقف دوهفته‌ای رو دست نمی‌زنه)، فقط یک ابزار سبک با rate-limit جدا.
// دو حالت: بدون newItem → فقط سه‌تا پیشنهاد برمی‌گردونه (بدون نوشتن توی
// دیتابیس)؛ با newItem → همون گزینه‌ی انتخاب‌شده رو واقعا جایگزین می‌کنه.
async function handlePATCH(req: NextRequest) {
  { const off = await sessionFeatureBlocked("exercise"); if (off) return off; }
  const guard = await requireModule(ModuleKey.EXERCISE);
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const body = await req.json();
  const { planId, day, oldItem, newItem } = body as { planId: string; day: string; oldItem: string; newItem?: string };
  if (!planId || !day || !oldItem) {
    return NextResponse.json({ error: tr("اطلاعات ناقص است", "Incomplete information") }, { status: 400 });
  }

  if (!guard.isSuperAdmin && !(await checkRateLimit(`exercise-sub:${userId}`, 20, 60 * 60 * 1000))) {
    return NextResponse.json({ error: tr("سقف درخواست جایگزینی در این ساعت پر شده — بعدا امتحان کن", "The substitution request limit for this hour has been reached — try again later") }, { status: 429 });
  }

  const plan = await prisma.exercisePlan.findFirst({ where: { id: planId, userId } });
  if (!plan) return NextResponse.json({ error: tr("برنامه پیدا نشد", "Plan not found") }, { status: 404 });

  const days = plan.planData as unknown as ExerciseDay[];
  const dayEntry = Array.isArray(days) ? days.find((d) => d.day === day) : null;
  if (!dayEntry || !dayEntry.items.includes(oldItem)) {
    return NextResponse.json({ error: tr("این حرکت توی برنامه پیدا نشد", "This exercise was not found in the plan") }, { status: 404 });
  }

  if (!newItem) {
    const otherItemNames = dayEntry.items.filter((it) => it !== oldItem).map((it) => stripSetSuffix(it));
    const candidates = getCatalogSubstitutes(oldItem, 3, otherItemNames);
    if (candidates.length === 0) {
      return NextResponse.json({ error: tr("معادل مشخصی برای این حرکت پیدا نکردیم — با مربی باشگاه هماهنگ کن", "We couldn't find a suitable replacement for this exercise — check with your gym trainer") }, { status: 422 });
    }
    return NextResponse.json({ ok: true, candidates });
  }

  const nextDays = days.map((d) =>
    d.day === day ? { ...d, items: d.items.map((it) => (it === oldItem ? newItem : it)) } : d
  );

  const updated = await prisma.exercisePlan.update({
    where: { id: planId },
    data: { planData: nextDays as any },
  });

  return NextResponse.json({ ok: true, plan: updated });
}

// بعد از هر نوشتن موفق، بقیه‌ی دستگاه‌ها/تب‌های همین کاربر با WebSocket خبردار می‌شن (lib/realtime.ts)
export const PATCH = withLiveSync(["exercise"], withGuard({ policy: "ai", scope: "exerciseSub", gate: "ai" }, handlePATCH));
