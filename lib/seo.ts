import type { Metadata } from "next";
import {
  BRAND_ALT_NAMES, BRAND_BOTH, BRAND_CATEGORY_FA, BRAND_DESC, BRAND_EN, BRAND_FA,
  BRAND_SAME_AS, OG_BASE, SUPPORT_EMAIL,
} from "./brand";
import { isSectionHostingEnabled, sectionOrigin, sectionsOwningPath, seoLandingOwner, type SectionKey } from "./sections";

/**
 * تنها منبع آدرس سایت. هرجا آدرس مطلق لازم است (canonical، JSON-LD،
 * sitemap، robots) باید از این‌جا بیاید — نه هاردکد. قبلا همین یک رشته در
 * چهار فایل جدا تکرار شده بود؛ یک بار عوض‌شدن دامنه یعنی چهار جای فراموش‌شدنی.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://arionapp.ir").replace(/\/$/, "");

/**
 * بخشی که این مسیر کانونیکالش روی زیردامنه‌ی اونه: صاحب صفحه‌ی فرود سئو، یا مسیری که دقیقا مال یک
 * بخشه. فقط وقتی زیردامنه‌ها روشنن؛ وگرنه null و همه‌چیز مثل قبل روی دامنه‌ی اصلی می‌مونه.
 */
function canonicalSectionFor(cleanPath: string): SectionKey | null {
  if (!isSectionHostingEnabled()) return null;
  const landing = seoLandingOwner(cleanPath);
  if (landing) return landing;
  const owners = sectionsOwningPath(cleanPath);
  return owners.length === 1 ? owners[0] : null;
}

/** آدرس مطلق کانونیکال از یک مسیر نسبی. همیشه بدون اسلش انتهایی (به‌جز ریشه). */
export function absoluteUrl(path: string): string {
  if (!path || path === "/") return SITE_URL;
  const clean = `/${path.replace(/^\/+/, "").replace(/\/+$/, "")}`;
  // با زیردامنه‌ها: کانونیکال صفحه‌ی مال یک بخش به زیردامنه‌ی همون بخش اشاره می‌کنه
  // (پروتکل و پورت از SITE_URL حفظ می‌شه)
  const owner = canonicalSectionFor(clean);
  const origin = owner ? sectionOrigin(owner, SITE_URL) : null;
  return origin ? `${origin}${clean}` : `${SITE_URL}${clean}`;
}

/** کانونیکال صفحه‌ی اصلی (فرود) یک بخش: https://trade.arionapp.ir ؛ بدون زیردامنه‌ها = دامنه‌ی اصلی */
export function sectionHomeUrl(section: SectionKey): string {
  return sectionOrigin(section, SITE_URL) ?? SITE_URL;
}

/** مقدار canonical متادیتا: مسیر نسبی (با metadataBase) یا آدرس مطلق زیردامنه برای مسیرهای مال یک بخش */
function canonicalFor(path: string): string {
  // آدرس مطلق از قبل کانونیکاله. قبلا pageMetadata خروجی مطلق رو دوباره به pageAlternates می‌داد و
  // این‌جا مسیر حسابش می‌کرد؛ نتیجه canonical خرابی مثل https://arionapp.ir/https:/routine.arionapp.ir/x بود.
  if (/^https?:\/\//i.test(path)) return path;
  const rel = path === "/" ? "/" : `/${path.replace(/^\/+/, "").replace(/\/+$/, "")}`;
  return rel !== "/" && canonicalSectionFor(rel) ? absoluteUrl(rel) : rel;
}

/**
 * OG_BASE بدون کلید images. نکست تصویر فایل opengraph-image.tsx رو فقط وقتی تزریق می‌کنه که
 * openGraph اصلا کلید images نداشته باشه (hasOwnProperty)؛ `images: undefined` هم حساب می‌شه و
 * صفحه بی og:image می‌موند.
 */
export function withoutImages<T extends { images?: unknown }>(og: T): Omit<T, "images"> {
  const { images: _drop, ...rest } = og;
  return rest;
}

/**
 * متادیتای یک صفحه‌ی عمومی قابل‌ایندکس.
 *
 * سه اشتباه تکرارشونده را یک‌جا حل می‌کند:
 *  ۱) `title.absolute` تا قالب «%s | Arion آریون» دوباره نام برند را به
 *     عنوانی که خودش برند دارد نچسباند (عنوان بلند در نتیجه بریده می‌شود).
 *  ۲) spread کردن `OG_BASE` — نکست `openGraph` را بین layout و page ادغام
 *     نمی‌کند، جایگزین می‌کند؛ بدون این، صفحه og:image خودش را از دست می‌دهد.
 *  ۳) `twitter` که اگر تعریف نشود، کارت لینک در شبکه‌های اجتماعی بی‌تصویر می‌ماند.
 */
export function pageMetadata({
  title,
  description,
  path,
  ogTitle,
  ownOgImage,
  keywords,
}: {
  title: string;
  description: string;
  path: string;
  /** اگر عنوان کارت اشتراک‌گذاری باید کوتاه‌تر از عنوان تب مرورگر باشد */
  ogTitle?: string;
  /**
   * true وقتی این مسیر خودش یک `opengraph-image.tsx` کنارش داره. نکست
   * خودش og:image رو از اون فایل تزریق می‌کنه، ولی *فقط* اگه
   * `openGraph.images` این‌جا صریح ست نشده باشه — وگرنه همیشه `/og.png`ی
   * که پایین می‌ذاریم رو می‌بینه، نه تصویر اختصاصی صفحه. پس این‌جا فیلد
   * images رو کلا حذف می‌کنیم تا نکست بتونه خودش تزریق کنه.
   */
  ownOgImage?: boolean;
  /** کلمه‌های کلیدی صفحه (docs/seo-keywords.md)؛ بدون تکرار و فقط عبارت‌های واقعی جست‌وجو */
  keywords?: string[];
}): Metadata {
  const canonical = canonicalFor(path);
  const openGraph = ownOgImage
    ? { ...withoutImages(OG_BASE), url: canonical, title: ogTitle || title, description }
    : { ...OG_BASE, url: canonical, title: ogTitle || title, description };
  return {
    title: { absolute: title },
    description,
    ...(keywords && keywords.length ? { keywords } : {}),
    alternates: pageAlternates(canonical),
    openGraph,
    twitter: {
      card: "summary_large_image",
      title: ogTitle || title,
      description,
      ...(ownOgImage ? {} : { images: ["/og.png"] }),
    },
  };
}

/**
 * `alternates` کامل یک صفحه‌ی عمومی: canonical + hreflang (fa-IR و
 * x-default — سایت تک‌زبانه است، پس هر دو به همان آدرس اشاره می‌کنند) +
 * فید RSS. چرا فید RSS هم این‌جاست: نکست `alternates` را بین layout و
 * page ادغام نمی‌کند، جایگزین می‌کند؛ یعنی هر صفحه‌ای که canonical خودش را
 * می‌داد، <link rel="alternate" type="application/rss+xml"> root layout را
 * بی‌صدا از دست می‌داد.
 */
export function pageAlternates(path: string): NonNullable<Metadata["alternates"]> {
  const canonical = canonicalFor(path);
  return {
    canonical,
    languages: { "fa-IR": canonical, "x-default": canonical },
    types: { "application/rss+xml": `${SITE_URL}/blog/feed.xml` },
  };
}

type JsonLd = Record<string, unknown>;

// شناسه‌های `@id` — تنها راهی که JSON-LD چند بلوکی (Organization/WebSite/
// SoftwareApplication) رو به «یک موجودیت» به‌جای سه موجودیت بی‌ربط تبدیل
// می‌کنه. بدون این‌ها، هر بلوک برای گوگل یک entity جدا حساب می‌شه و
// نتیجه‌ی نهایی (Knowledge Panel/entity واحد) شکل نمی‌گیره.
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const SOFTWARE_ID = `${SITE_URL}/#software`;

/**
 * Organization — تنها یک بار در root layout رندر می‌شود. name عمدا
 * انگلیسی «Arion» است (شکل رسمی نام برند در schema.org) و «آریون»
 * توی alternateName می‌آید؛ دقیقا همون قراردادی که BRAND_ALT_NAMES/
 * BRAND_SAME_AS برای گوگل تعریف می‌کنن.
 */
export function organizationJsonLd(): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: BRAND_EN,
    alternateName: BRAND_ALT_NAMES,
    url: SITE_URL,
    logo: `${SITE_URL}/icon.png`,
    description: BRAND_DESC,
    contactPoint: {
      "@type": "ContactPoint",
      email: SUPPORT_EMAIL,
      contactType: "customer support",
      availableLanguage: ["fa", "en"],
    },
    sameAs: BRAND_SAME_AS,
  };
}

/** WebSite — با `publisher` به همون Organization بالا وصل می‌شه (نه یک کپی جدا). */
export function websiteJsonLd(): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: BRAND_FA,
    alternateName: [BRAND_EN, BRAND_BOTH],
    url: SITE_URL,
    inLanguage: "fa-IR",
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/**
 * BreadcrumbList — به گوگل می‌گوید این صفحه کجای ساختار سایت است و در
 * نتیجه‌ی جست‌وجو به‌جای URL خام، مسیر خوانا نشان داده می‌شود.
 * `items` باید دقیقا همان مسیری باشد که در خود صفحه هم دیده می‌شود.
 */
export function breadcrumbJsonLd(items: { name: string; path: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: absoluteUrl(it.path),
    })),
  };
}

/**
 * SiteNavigationElement — فهرست صفحه‌های اصلی عمومی با نام فارسی.
 * این دقیقا سیگنالی است که گوگل برای ساختن «sitelinks» زیر نتیجه‌ی
 * برند استفاده می‌کند؛ بدونش گوگل خودش حدس می‌زند کدام لینک‌ها مهم‌ترند
 * (و معمولا حدسش با همین لیست واقعی منوی سایت یکی نیست).
 * ورودی‌اش عمدا از بیرون می‌آید (نه import مستقیم `PUBLIC_PAGES` این‌جا)
 * چون `lib/llmsContent.ts` خودش از این فایل import می‌کند — وارد کردن
 * مستقیم آن این‌جا یک import دایره‌ای می‌ساخت.
 */
export function siteNavigationJsonLd(pages: { path: string; label: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "SiteNavigationElement",
    name: pages.map((p) => p.label),
    url: pages.map((p) => absoluteUrl(p.path)),
  };
}

/**
 * FAQPage — فقط وقتی مجاز است که *دقیقا* همین پرسش/پاسخ‌ها در خود صفحه
 * دیده شوند. برای همین این تابع همان آرایه‌ای را می‌گیرد که کامپوننت
 * نمایش‌دهنده هم می‌گیرد؛ هیچ راهی نمی‌ماند که این دو از هم واگرا شوند.
 */
export function faqJsonLd(faqs: { q: string; a: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

// فهرست واقعی بخش‌های آریون — دقیقا منطبق با چیزی که کد الان انجام
// می‌دهد (چک‌شده روی app/ و components/). رودمپ یادگیری و تحلیل هفتگی
// AI عمدا اینجا با «به‌زودی برای عموم» می‌آیند: هردو پشت گیت هستند
// (رودمپ کاملا مخصوص سوپریوزر، تحلیل هفتگی هنوز از منوی اصلی مخفی است)
// و ادعای «همین الان برای همه در دسترس است» درست نیست.
export const FEATURE_LIST_FA = [
  "برنامه‌ی هفتگی و روتین روزانه با تقویم شمسی",
  "پیگیری عادت‌ها و استریک روزانه",
  "مدیریت کارهای روزمره و یادآوری",
  "ثبت و پیگیری خواب",
  "برنامه‌ی تمرینی بدنسازی با کمک هوش‌مصنوعی",
  "کالری‌شمار فارسی با فهرست غذاهای ایرانی",
  "ژورنال معاملات ترید: چند حساب، آمار کامل، چک‌لیست ورود",
  "همگام‌سازی خودکار معاملات با متاتریدر",
  "تقویم اقتصادی و ساعت جلسه‌های بازار فارکس",
  "رودمپ یادگیری با هوش مصنوعی (به‌زودی برای عموم)",
  "تحلیل هفتگی هوشمند AI Insight (به‌زودی برای عموم)",
];

/**
 * SoftwareApplication — توصیف خود محصول.
 *
 * عمدا بدون `aggregateRating`/`review`/تعداد دانلود: آریون هنوز هیچ‌کدام
 * از این داده‌ها را واقعی ندارد و ساختنشان هم نقض راهنمای گوگل است هم
 * ریسک جریمه‌ی دستی. `offers` فقط دوره‌ی آزمایشی حساب تازه را توصیف می‌کند (قیمت 0 یعنی ورود بدون پرداخت در دوره‌ی آزمایشی، نه پلن رایگان دائمی) —
 * قیمت پلن‌های پولی (lib/planPricing.ts) به تومان/دوره‌ست، نه یک عدد
 * ثابت قابل‌بیان با schema.org Offer، پس ادعای نادرست بهتر از سکوت نیست.
 */
export function softwareApplicationJsonLd(): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": ["SoftwareApplication", "WebApplication"],
    "@id": SOFTWARE_ID,
    name: BRAND_FA,
    alternateName: BRAND_ALT_NAMES,
    url: SITE_URL,
    // دسته‌ی درست schema.org برای اپ برنامه‌ریزی/بهره‌وری. قبلا
    // LifestyleApplication بود که برای یک روتین اپ دقیق نیست.
    applicationCategory: "ProductivityApplication",
    operatingSystem: "Web, Android, iOS (PWA)",
    browserRequirements: "نیاز به مرورگر مدرن با پشتیبانی JavaScript",
    inLanguage: "fa-IR",
    description: BRAND_DESC,
    softwareHelp: absoluteUrl("/faq"),
    featureList: FEATURE_LIST_FA,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "IRR",
      description: "هر حساب تازه 7 روز دوره‌ی آزمایشی رایگان «روتین من» (روتین، کارهای روزانه و خواب) دارد و بعد از آن برای ادامه، پلن پولی لازم است. بدنسازی، کالری‌شمار و ژورنال ترید برای حساب تازه 7 روز رایگان‌اند و پس از آن اشتراکی هستند.",
    },
    publisher: { "@id": ORGANIZATION_ID },
    sameAs: BRAND_SAME_AS,
  };
}

/**
 * برای صفحه‌های محتوایی (مقاله‌های بلاگ). نوعش BlogPosting است (زیرمجموعه‌ی
 * دقیق‌تر Article برای پست‌های بلاگ)، و author/publisher به همون
 * Organization ریشه (`ORGANIZATION_ID` در root layout) با `@id` وصل می‌شن —
 * نه یک کپی جدا — تا گوگل این‌ها رو یک موجودیت واحد ببینه، نه چند تا.
 * image پیش‌فرض همون opengraph-image خود صفحه است (اگه صفحه یکی نداشته
 * باشه، مقدار دیگه‌ای پاس داده می‌شود).
 */
export function articleJsonLd({
  title,
  description,
  path,
  published,
  modified,
  image,
}: {
  title: string;
  description: string;
  path: string;
  published: string;
  modified?: string;
  image?: string;
}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: title,
    description,
    inLanguage: "fa-IR",
    mainEntityOfPage: { "@type": "WebPage", "@id": absoluteUrl(path) },
    image: image || absoluteUrl(`${path}/opengraph-image`),
    datePublished: published,
    dateModified: modified || published,
    author: { "@id": ORGANIZATION_ID },
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/** برچسب دسته که در چند صفحه تکرار می‌شود */
export const CATEGORY_LABEL = `${BRAND_CATEGORY_FA} ${BRAND_FA}`;
