import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoachProfileView } from "@/components/CoachProfileView";
import { loadPublicCoach, publicCoachPagesOn } from "@/lib/coachProfileSsr";
import { pageMetadata } from "@/lib/seo";
import { tr } from "@/lib/i18n";
import { BRAND_FA, brandName } from "@/lib/brand";
import { MENTOR_CATEGORY_META, isMentorCategory } from "@/lib/mentorCategories";

// صفحه‌ی عمومی مربی با لینک کوتاه (docs/coach-v3.md): SSR با متادیتا؛ فقط مربی منتشرشده و غیرمعلق
export async function generateMetadata(props: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const params = await props.params;
  const coach = await loadPublicCoach(params.username);
  if (!coach) return { title: tr("مربی پیدا نشد", "Mentor not found"), robots: { index: false, follow: false } };
  // بخش مربی‌ها برای مهمان خاموشه: صفحه فقط پیام «موقتا غیرفعال» داره، پس ایندکس نشه
  const open = await publicCoachPagesOn();
  const m = coach.data.mentor;
  // عنوان با حوزه‌ی مربی («مربی بدنسازی و تغذیه») تا برای جست‌وجوی «مربی بدنسازی آنلاین» و اسم مربی پیدا بشه
  const cats = m.categories.filter(isMentorCategory).map((c) => MENTOR_CATEGORY_META[c].short);
  const field = cats.length ? tr(`مربی ${cats.join(" و ")}`, `${cats.join(" and ")} mentor`) : tr("مربی", "Mentor");
  const meta = pageMetadata({
    title: tr(`${m.name} | ${field} آنلاین | ${BRAND_FA}`, `${m.name} | Online ${field} | ${brandName()}`),
    description: m.headline || tr(`${m.name}، ${field} آنلاین در ${BRAND_FA}: برنامه، گزارش هفته و گفت‌وگوی خصوصی.`, `${m.name}, online ${field} on ${brandName()}: plans, weekly reports and private chat.`),
    path: `/c/${coach.username}`,
    keywords: [m.name, field, tr(`${field} آنلاین`, `online ${field}`), ...cats.map((c) => tr(`مربی ${c} آنلاین`, `online ${c} coach`))],
  });
  return open ? meta : { ...meta, robots: { index: false, follow: true } };
}

export default async function CoachShortLinkPage(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const coach = await loadPublicCoach(params.username);
  if (!coach) notFound();
  return <CoachProfileView mentorId={coach.data.mentor.userId} initial={coach.data} username={coach.username} path={`/c/${coach.username}`} />;
}
