import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import { optionalMentorsUser } from "@/lib/mentorGuard";
import { withGuard } from "@/lib/requestGuard";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { DISCOVERABLE_PROFILE_WHERE, blockedUserIds } from "@/lib/mentorServer";
import { loadNewcomerCards, loadPopularMentorCards } from "@/lib/mentorRankingStats";
import { tr } from "@/lib/i18n";
import { getSection } from "@/lib/sectionServer";
import { SECTION_META } from "@/lib/sections";

const TOP_N = 12;
const NEWCOMERS_N = 6;

// GET /api/mentors/popular → دو ویترین جدا:
//   mentors   «منتورهای محبوب»: فقط منتورهایی که حداقل نمونه، احراز هویت و
//             سلامت کافی دارن، به ترتیب امتیاز شایستگی (lib/mentorRanking.ts)
//   newcomers «منتورهای تازه»: منتور تاییدشده با پروفایل کامل که هنوز نمونه‌ی
//             کافی نداره — جایگاه جدا و برچسب‌دار، قاطی رتبه‌بندی نمی‌شه
// هر دو فقط کسانی که همین الان درخواست می‌پذیرن (پذیرش باز، ظرفیت خالی، در دسترس).
async function handleGET(req: NextRequest) {
  const g = await optionalMentorsUser();
  if (!g.ok) return g.response;
  if (!(await checkRateLimit(`mentors:popular:${g.userId ?? getClientIp(req.headers)}`, 60, 60_000))) {
    return NextResponse.json({ error: tr("درخواست‌ها زیاده؛ کمی بعد دوباره امتحان کن", "Too many requests; try again shortly") }, { status: 429 });
  }

  const blocked = g.userId ? await blockedUserIds(g.userId) : [];
  // روی زیردامنه‌ی یک بخش فقط منتورهای حوزه‌های همون بخش
  const section = getSection();
  const allowed = section ? SECTION_META[section].mentorCategories : null;
  const where = {
    ...DISCOVERABLE_PROFILE_WHERE,
    acceptingStudents: true,
    ...(blocked.length ? { userId: { notIn: blocked } } : {}),
    ...(allowed ? { categories: { hasSome: [...allowed] } } : {}),
  };
  const mentors = await loadPopularMentorCards(where, TOP_N);
  const newcomers = await loadNewcomerCards(where, [], NEWCOMERS_N);
  // یک منتور هم‌زمان در هر دو ویترین نمیاد
  const shown = new Set(mentors.map((m) => m.userId));
  return NextResponse.json({ mentors, newcomers: newcomers.filter((m) => !shown.has(m.userId)) });
}

export const GET = withGuard({ policy: "read", scope: "mentors-popular" }, handleGET);
