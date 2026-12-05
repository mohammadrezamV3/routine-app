import { tr, iso } from "@/lib/i18n";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { FA_WEEKDAY } from "@/lib/jalali";
import { ExerciseDay } from "@/lib/exercisePlans";
import { withLiveSync } from "@/lib/realtime";
import { sessionFeatureBlocked } from "@/lib/featureFlagsServer";
import { validateExerciseItem, MAX_EXERCISE_ITEMS_PER_DAY } from "@/lib/exerciseItemLimits";
import { readJsonBody } from "@/lib/validate";

// POST /api/exercise/plan/manual — برنامه‌ای که خود کاربر دستی وارد کرده
// (بدون هوش مصنوعی/قالب آماده)، جایگزین /api/exercise/plan (که فقط
// AI-یا-fallback می‌سازه) برای وقتی کاربر برنامه‌ی شخصی خودشو داره.
async function handlePOST(req: NextRequest) {
  { const off = await sessionFeatureBlocked("exercise"); if (off) return off; }
  const guard = await requireModule(ModuleKey.EXERCISE);
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const parsedBody = await readJsonBody(req);
  if (!parsedBody.ok) return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  const body = parsedBody.body;
  const { planData, rulesAccepted } = body as { planData: ExerciseDay[]; rulesAccepted: boolean };

  if (!rulesAccepted) {
    return NextResponse.json({ error: tr("قبول‌کردن قوانین الزامی است", "Accepting the rules is required") }, { status: 400 });
  }
  if (!Array.isArray(planData) || planData.length === 0 || planData.length > 7) {
    return NextResponse.json({ error: tr("حداقل یک روز تمرینی لازم است", "At least one training day is required") }, { status: 400 });
  }

  const cleanDays: ExerciseDay[] = [];
  const seenDays = new Set<string>();
  for (const d of planData) {
    if (!d || typeof d.day !== "string" || !FA_WEEKDAY.includes(d.day)) {
      return NextResponse.json({ error: tr("روز نامعتبر در برنامه", "Invalid day in the plan") }, { status: 400 });
    }
    if (seenDays.has(d.day)) {
      return NextResponse.json({ error: tr(`روز «${d.day}» بیش از یک بار انتخاب شده`, `Day "${iso(d.day)}" was selected more than once`) }, { status: 400 });
    }
    seenDays.add(d.day);

    const items = Array.isArray(d.items) ? d.items.map((i) => String(i).trim()).filter(Boolean) : [];
    if (items.length === 0) {
      return NextResponse.json({ error: tr(`برای روز «${d.day}» حداقل یک حرکت لازم است`, `Day "${iso(d.day)}" needs at least one exercise`) }, { status: 400 });
    }
    if (items.length > MAX_EXERCISE_ITEMS_PER_DAY) {
      return NextResponse.json({ error: tr(`هر روز حداکثر ${MAX_EXERCISE_ITEMS_PER_DAY} حرکت می‌تواند داشته باشد`, `Each day can have at most ${MAX_EXERCISE_ITEMS_PER_DAY} exercises`) }, { status: 400 });
    }
    // ست/تکرار/مدت داخل متن هر حرکت («حرکت 3×10» یا «حرکت 30 ثانیه») هم سنجیده می‌شه
    for (const item of items) {
      const bad = validateExerciseItem(item);
      if (bad) return NextResponse.json({ error: bad }, { status: 400 });
    }
    cleanDays.push({ day: d.day, focus: String(d.focus || "").trim() || "برنامه‌ی شخصی", items });
  }

  const gymDays = cleanDays.map((d) => d.day);

  await prisma.exercisePlan.updateMany({ where: { userId, isActive: true }, data: { isActive: false } });

  const plan = await prisma.exercisePlan.create({
    data: {
      userId,
      level: "custom",
      goal: null,
      hasPhysicalLimitation: false,
      disclaimerAcceptedAt: new Date(),
      gymDays: gymDays as any,
      trainingPhase: "none",
      generatedByAi: false,
      planData: cleanDays as any,
    },
  });

  return NextResponse.json({ ok: true, plan });
}

// بعد از هر نوشتن موفق، بقیه‌ی دستگاه‌ها/تب‌های همین کاربر با WebSocket خبردار می‌شن (lib/realtime.ts)
export const POST = withLiveSync(["exercise"], handlePOST);
