import { tr } from "@/lib/i18n";
import { NextRequest, NextResponse } from "next/server";
import { getSessionFast } from "@/lib/serverSession";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/validate";
import { isUserSettingKey, MAX_SETTING_VALUE_BYTES, validateSettingValue } from "@/lib/userSettingKeys";
import { withLiveSync } from "@/lib/realtime";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { validateSettingNumbers } from "@/lib/settingValueLimits";

// کلیدهایی که خود «روتین من»ن — نوشتنشون بعد از 7 روز آزمایشی پلن می‌خواد.
const ROUTINE_KEYS = new Set(["customOccurrences", "removedOccurrences", "wakeSleepTimes"]);

// این روت یک فروشگاه کلید/مقدار عمومی نیست — فقط کلیدهای شناخته‌شده‌ی
// تنظیمات کاربر (lib/userSettingKeys.ts) از این‌جا رد می‌شن. دلیلش اون‌جا
// کامل توضیح داده شده.
function rejectUnknownKey(key: string) {
  return NextResponse.json({ error: tr("کلید تنظیمات نامعتبر است", "Invalid settings key") }, { status: 400 });
}

// GET /api/settings/theme  →  { value: ... }  (یا null اگه ذخیره نشده)
export async function GET(req: NextRequest, props: { params: Promise<{ key: string }> }) {
  const params = await props.params;
  const session = await getSessionFast();
  const userId = (session?.user as any)?.id;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isUserSettingKey(params.key)) return rejectUnknownKey(params.key);

  const row = await prisma.userSetting.findUnique({
    where: { userId_key: { userId, key: params.key } },
  });
  return NextResponse.json({ value: row?.value ?? null, updatedAt: row?.updatedAt ?? null });
}

// POST /api/settings/theme  { value }
async function handlePOST(req: NextRequest, props: { params: Promise<{ key: string }> }) {
  const params = await props.params;
  const session = await getSessionFast();
  const userId = (session?.user as any)?.id;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isUserSettingKey(params.key)) return rejectUnknownKey(params.key);
  if (ROUTINE_KEYS.has(params.key)) {
    const guard = await requireModule(ModuleKey.ROUTINE);
    if (!guard.ok) return guard.response;
    const off = await featureBlocked("routine", userId);
    if (off) return off;
  }
  if (params.key === "sleepGoal" || params.key === "sleepLatency") {
    const guard = await requireModule(ModuleKey.SLEEP);
    if (!guard.ok) return guard.response;
  }

  const parsed = await readJsonBody<{ value?: unknown }>(req, MAX_SETTING_VALUE_BYTES);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });

  const rawValue = parsed.body?.value ?? null;
  // عددهای داخل مقدار (قد/وزن، طول دوره‌ی دارو، تعداد آیتم‌ها …) با جدول مشترک سنجیده می‌شن
  const numChecked = validateSettingNumbers(params.key, rawValue);
  if (!numChecked.ok) return NextResponse.json({ error: numChecked.error }, { status: 400 });
  const value = numChecked.value ?? null;
  // حتی بعد از سقف بدنه، خود مقدار هم جدا سنجیده می‌شه — بدنه ممکنه فیلدهای
  // دیگه هم داشته باشه و فقط همینه که ذخیره می‌شه.
  if (new TextEncoder().encode(JSON.stringify(value ?? null)).length > MAX_SETTING_VALUE_BYTES) {
    return NextResponse.json({ error: tr("حجم مقدار بیش از حد مجاز است", "The value is too large") }, { status: 413 });
  }

  // کلیدهای با فرمت ثابت (پالت رنگی) سمت سرور هم سنجیده و نرمال می‌شن
  const checked = validateSettingValue(params.key, value);
  if (!checked.ok) {
    return NextResponse.json({ error: tr("مقدار تنظیمات نامعتبر است", "Invalid settings value") }, { status: 400 });
  }

  await prisma.userSetting.upsert({
    where: { userId_key: { userId, key: params.key } },
    create: { userId, key: params.key, value: checked.value as any },
    update: { value: checked.value as any },
  });

  return NextResponse.json({ ok: true });
}

// بعد از هر نوشتن موفق، بقیه‌ی دستگاه‌ها/تب‌های همین کاربر با WebSocket خبردار می‌شن (lib/realtime.ts)
export const POST = withLiveSync(async (_req, { params }) => [(await params).key], handlePOST);
