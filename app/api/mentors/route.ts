import { NextRequest, NextResponse } from "next/server";
import { optionalMentorsUser } from "@/lib/mentorGuard";
import { isMentorCategory } from "@/lib/mentorCategories";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { DISCOVERABLE_PROFILE_WHERE, blockedUserIds } from "@/lib/mentorServer";
import { filtersFromParams } from "@/lib/mentorSearch";
import { searchMentors } from "@/lib/mentorSearchServer";
import { tr } from "@/lib/i18n";
import { normalizeQuery } from "@/lib/guard/queryNormalize";
import { getSection } from "@/lib/sectionServer";
import { SECTION_META } from "@/lib/sections";
import { withGuard } from "@/lib/requestGuard";

const PAGE_SIZE = 20;
const MAX_PAGE = 50;

// GET /api/mentors → فهرست «پیدا کردن منتور» (همان کلیدهای نشانی صفحه):
//   q        جستجوی هوشمند (غلط املایی، هم‌معنی، فینگلیش — lib/mentorSearch.ts)
//   cat      حوزه (ROUTINE | FITNESS | NUTRITION)؛ «category» هم پذیرفته می‌شه
//   sort     best «بهترین نتیجه» (پیش‌فرض، امتیاز شایستگی — lib/mentorRanking.ts)
//            rating «بالاترین امتیاز» (نظرهای تاییدشده، بیزی) · new «تازه‌ترین»
//   cert=1   فقط دارای مدرک تاییدشده · open=1 فقط پذیرش باز
//   rating   حداقل امتیاز (4 | 4.5) · resp حداکثر زمان پاسخ (12 | 24 | 48 ساعت)
//   accepting=1 همان open=1 · verified=1 بی‌اثر (فهرست فقط هویت تاییدشده دارد)
//   page
// با عبارت جستجو، فقط منتورهای مرتبط میان و شایستگی فقط ترتیب همون‌ها رو تنظیم
// می‌کنه. فقط منتورهای قابل کشف (منتشرشده، غیرمعلق، هویت تاییدشده).
async function handleGET(req: NextRequest) {
  const g = await optionalMentorsUser();
  if (!g.ok) return g.response;
  if (!(await checkRateLimit(`mentors:discover:${g.userId ?? getClientIp(req.headers)}`, 60, 60_000))) {
    return NextResponse.json({ error: tr("درخواست‌ها زیاد بوده؛ کمی بعد دوباره تلاش کن", "There were too many requests; try again shortly") }, { status: 429 });
  }

  const sp = req.nextUrl.searchParams;
  const filters = filtersFromParams(sp, isMentorCategory);
  if (filters.q) {
    const nq = normalizeQuery(filters.q, { min: 1, max: 80 });
    if (!nq.ok) return NextResponse.json({ mentors: [], hasMore: false });
    filters.q = nq.q;
  }
  // روی زیردامنه‌ی یک بخش فقط منتورهای حوزه‌های همون بخش (سمت سرور؛ کلاینت قابل دور زدنه)
  const section = getSection();
  const allowed = section ? SECTION_META[section].mentorCategories : null;
  if (allowed && filters.category && !allowed.includes(filters.category)) filters.category = "";
  const pageNum = Number(sp.get("page") || 1);
  const page = Number.isInteger(pageNum) && pageNum >= 1 ? Math.min(pageNum, MAX_PAGE) : 1;

  // کسی که با من (از بخش دوستان) رابطه‌ی بلاک داره در جستجو دیده نمی‌شه
  const blocked = g.userId ? await blockedUserIds(g.userId) : [];
  const base = { ...DISCOVERABLE_PROFILE_WHERE, ...(blocked.length ? { userId: { notIn: blocked } } : {}) };

  const { cards, hasMore } = await searchMentors(filters, base, page, PAGE_SIZE, allowed);
  return NextResponse.json({ mentors: cards, hasMore });
}

export const GET = withGuard({ policy: "search", scope: "mentors" }, handleGET);
