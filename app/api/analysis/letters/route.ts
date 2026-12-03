import { tr } from "@/lib/i18n";
import { NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { checkRateLimit } from "@/lib/rateLimit";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { ensureLetterForUser } from "@/lib/weeklyLetter/dispatch";
import { rowToSummary } from "@/lib/weeklyLetter/summary";
import type { LetterSummary } from "@/lib/weeklyAnalysis/types";
import { getSection } from "@/lib/sectionServer";

// GET /api/analysis/letters → { letters: LetterSummary[], unread: number } (تازه‌ترین اول)
// قبل از لیست‌کردن، شماره‌ی «هفته‌ی گذشته»ی همین کاربر اگه سر وقت ساخته نشده
// (مثلا زمان‌بند خاموش بوده) همین‌جا ساخته می‌شه — بدون فراخوانی AI تا کاربر
// منتظر نمونه. ساخت ضدتکراره، پس بازکردن پشت‌سرهم آرشیو چیزی دوبار نمی‌سازه.
const LAZY_TIMEOUT_MS = 20_000;
const MAX_LETTERS = 120;

export const maxDuration = 30;

export async function GET() {
  try {
    const guard = await requireModule(ModuleKey.AI_INSIGHT);
    if (!guard.ok) return guard.response;
    { const off = await featureBlocked("weeklyAnalysis", guard.userId); if (off) return off; }
    const { userId, isSuperAdmin } = guard;
    if (!isSuperAdmin && !(await checkRateLimit(`weekly-letters:${userId}`, 60, 10 * 60 * 1000))) {
      return NextResponse.json({ error: tr("تعداد درخواست بیش از حد مجاز — کمی صبر کن", "Too many requests — wait a moment") }, { status: 429 });
    }

    await Promise.race([
      ensureLetterForUser(userId).catch(() => null),
      new Promise((r) => setTimeout(r, LAZY_TIMEOUT_MS)),
    ]);

    const [rows, unread] = await Promise.all([
      prisma.weeklyLetter.findMany({
        where: { userId, status: "READY" },
        orderBy: { weekStart: "desc" },
        take: MAX_LETTERS,
        select: { weekStart: true, issueNo: true, summary: true, readAt: true, createdAt: true },
      }),
      prisma.weeklyLetter.count({ where: { userId, status: "READY", readAt: null } }),
    ]);
    // امتیاز و تیتر ذخیره‌شده‌ی هر شماره از همه‌ی دامنه‌هاست؛ روی زیردامنه با امتیاز همون بخش
    // (که خواننده نشون می‌ده) نمی‌خونه، پس فقط هفته و وضعیت خوانده‌شدن می‌مونه
    const section = getSection();
    const letters = rows
      .map((r) => rowToSummary(r))
      .filter((x): x is LetterSummary => !!x)
      .map((l) => (section ? { ...l, score: null, grade: null, headline: "", archetype: null } : l));
    return NextResponse.json({ letters, unread });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || tr("خطای غیرمنتظره", "Unexpected error") }, { status: 500 });
  }
}
