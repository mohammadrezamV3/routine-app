import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
import { getHostSection } from "@/lib/sectionServer";
import { isSectionHostingEnabled, SECTION_KEYS, sectionOrigin } from "@/lib/sections";

// فقط صفحات عمومی بازاریابی/محتوایی قابل کراله؛ همه‌چیز دیگه (داشبورد
// شخصی کاربر، پنل ادمین، فرم‌های auth، API) نباید crawl بشه — چون یا
// داده‌ی خصوصیه یا برای موتور جست‌وجو هیچ ارزشی نداره (و rate limit رو
// هدر می‌ده). این با X-Robots-Tag توی next.config.js هم تقویت می‌شه —
// اینجا جلوی کراول رو می‌گیریم، اونجا حتی اگه یه لینک بیرونی به یکی از
// این مسیرها اشاره کنه هم از ایندکس بیرون می‌مونه.
// خزنده‌های هوش‌مصنوعی که پاسخ‌های ChatGPT/Claude/Perplexity/Gemini/
// Copilot و امثالشون رو تغذیه می‌کنن. عمدا صریح allow می‌شن (نه فقط
// تکیه به قانون `*`) تا اگه فردا قانون `*` سخت‌گیرانه‌تر شد، این‌ها جدا
// بمونن — دیسالووشون دقیقا همون لیست پایینه، یعنی بخش‌های خصوصی برای
// این‌ها هم بسته می‌مونه.
const AI_CRAWLER_AGENTS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User",
  "ClaudeBot", "Claude-SearchBot", "Claude-User", "anthropic-ai",
  "PerplexityBot", "Perplexity-User",
  "Google-Extended", "Applebot-Extended", "Bingbot",
  "CCBot", "meta-externalagent", "cohere-ai", "YandexBot",
];

export default function robots(): MetadataRoute.Robots {
  const rules: MetadataRoute.Robots["rules"] = [
    {
      userAgent: "*",
      allow: "/",
      // هشدار واقعی که این‌جا خورده شد: در robots.txt تطابق **پیشوندی**
      // است، نه مسیر کامل. یعنی `Disallow: /trade` صفحه‌ی عمومی
      // `/trading-journal` را هم بلاک می‌کرد. برای مسیرهایی که یک صفحه‌ی
      // عمومی با همان پیشوند وجود دارد، باید `$` (پایان آدرس) گذاشت و
      // زیرمسیرها را جدا با `/` بست. next.config.js این مشکل را ندارد
      // چون آن‌جا `source` تطابق کامل مسیر است، نه پیشوندی.
      disallow: [
        "/api/",
        // /auth/ عمدا disallow نیست: صفحه‌ی ورود از همه‌جا لینک می‌خوره و با disallow گوگل نمی‌تونست
        // noindex (X-Robots-Tag در next.config.js) رو ببینه و آدرس بی‌محتوا رو ایندکس می‌کرد (سرچ‌کنسول:
        // arionapp.ir/auth/login برای «arion login»). حالا می‌خزه، noindex رو می‌بینه و حذفش می‌کنه.
        "/weekly$",
        "/weekly/",
        "/exercise$",
        "/exercise/",
        "/calorie$",
        "/calorie/",
        "/trade$",
        "/trade/",
        "/roadmaps$",
        "/roadmaps/",
        "/account$",
        "/account/",
        "/admin$",
        "/admin/",
        // خود /subscription پشت AuthGate ـه (کاربر مهمان فقط پیام «وارد
        // شو» می‌بینه، نه جدول پلن‌ها) — جدول واقعی پلن‌ها که عمومیه از
        // قبل توی صفحه‌ی اصلی (PlansSection mode="landing") هست، پس این
        // مسیر برای کراولر محتوای بی‌ارزش/تکراری‌ست.
        "/subscription$",
        "/subscription/",
        // صفحه‌ی fallback سرویس‌ورکر — محتوای واقعی نیست، فقط وقتی شبکه
        // نیست نشان داده می‌شود. `noindex` هم روی خودش هست.
        "/offline",
        // پنل/فهرست مربی‌ها، شاگردی و آنالیز هفتگی: همه پشت لاگین (هم‌راستا
        // با X-Robots-Tag next.config.js). `/terms/mentors` عمومی می‌مونه
        // چون با `/terms` شروع می‌شه، نه `/mentor`.
        "/mentor$",
        "/mentor/",
        "/mentors$",
        "/mentors/",
        "/mentorship$",
        "/mentorship/",
        "/mentor-programs/",
        "/analysis/",
        // /timesheet-app (لندینگ عمومی) با این‌ها بسته نمی‌شه: `$` و `/` پایانی
        // فقط خود صفحه و زیرمسیرهاش رو می‌گیره.
        "/timesheet$",
        "/timesheet/",
      ],
    },
  ];

  const disallow = rules[0].disallow as string[];
  for (const agent of AI_CRAWLER_AGENTS) {
    rules.push({ userAgent: agent, allow: "/", disallow });
  }

  // `Host:` عمدا دیگه نیست: دستور غیراستاندارد یاندکس بود (خودش هم
  // منسوخش کرده) و گزارش robots.txt سرچ‌کنسول اون رو «قانون ناشناخته»
  // علامت می‌زد. دامنه‌ی اصلی با 301 www→apex و canonical مشخص می‌شه.
  // با زیردامنه‌ها هر میزبان نقشه‌ی سایت خودش رو معرفی می‌کنه (app/sitemap.ts). بدون
  // NEXT_PUBLIC_SECTION_BASE_DOMAIN headers() صدا زده نمی‌شه و خروجی مثل قبل ایستاست.
  const hosting = isSectionHostingEnabled();
  const section = hosting ? getHostSection() : null;
  const origin = section ? sectionOrigin(section, SITE_URL) ?? SITE_URL : SITE_URL;
  // دامنه‌ی اصلی فقط چند صفحه‌ی مشترک داره و بیشتر صفحه‌ها روی زیردامنه‌ها کانونیکالن؛ سرچ‌کنسول
  // (پراپرتی دامنه) فقط نقشه‌ی دامنه‌ی اصلی رو داشت و بقیه رو پیدا نمی‌کرد. پس robots دامنه‌ی اصلی
  // نقشه‌ی هر سه زیردامنه رو هم معرفی می‌کنه.
  if (hosting && !section) {
    const subs = SECTION_KEYS.map((k) => sectionOrigin(k, SITE_URL)).filter((o): o is string => !!o);
    return { rules, sitemap: [`${SITE_URL}/sitemap.xml`, ...subs.map((o) => `${o}/sitemap.xml`)] };
  }
  return { rules, sitemap: `${origin}/sitemap.xml` };
}
