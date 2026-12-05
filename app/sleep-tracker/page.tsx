import type { Metadata } from "next";
import { relatedArticlesFor } from "@/lib/landingArticles";
import { SeoLanding, type SeoFaq } from "@/components/SeoLanding";
import { BRAND_FA, brandName } from "@/lib/brand";
import { tr } from "@/lib/i18n";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";

export function generateMetadata(): Metadata {
  const brand = brandName();
  return pageMetadata({
    title: tr(
      `ردیاب خواب، امتیاز خواب و صداهای خواب | ${BRAND_FA}`,
      `Sleep tracker, sleep score and sleep sounds | ${brand}`,
    ),
    description: tr(
      `اپ ثبت خواب فارسی با امتیاز خواب، چرخه‌های 90 دقیقه‌ای، هدف خواب، صداهای آرام‌بخش، تنفس و تایمر چرت. در ${BRAND_FA} ثبت کن و آمار ببین.`,
      `A Persian sleep tracker with a sleep score, 90-minute cycles, a sleep goal, calming sounds, breathing and a nap timer, in ${brand}.`,
    ),
    path: "/sleep-tracker",
    keywords: tr(
      "ردیاب خواب|اپ ردیاب خواب|اپ ثبت خواب|ثبت خواب|اپلیکیشن ثبت خواب|برنامه ثبت ساعت خواب|امتیاز خواب|نمره خواب|کیفیت خواب|چرخه خواب|اپ خواب|اپ بررسی خواب|اپ مانیتورینگ خواب|صداهای خواب|صدای آرام بخش برای خواب|صدای باران برای خواب|تایمر چرت|اپ چرت|ثبت ساعت خواب و بیداری|هدف خواب|بدهی خواب|اپ تنفس قبل از خواب",
      "sleep tracker app|sleep log|sleep score|sleep quality|sleep cycles|sleep sounds|white noise for sleep|nap timer|sleep goal|sleep debt|breathing before sleep",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr(`ردیاب خواب ${BRAND_FA}`, `Sleep tracker in ${brand}`),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("بهترین اپ ثبت خواب فارسی کدام است؟", "What is the best Persian sleep tracking app?"),
      a: tr(
        `${BRAND_FA} یک صفحه‌ی مخصوص خواب دارد: ساعت خواب و بیداری را ثبت می‌کنی، امتیاز شب را می‌گیری، هدف خواب می‌گذاری و هفت شب اخیرت را کنار هم می‌بینی. برای ثبت نیازی به دستبند یا ساعت هوشمند نیست.`,
        `${brand} has a dedicated sleep page: you log your bedtime and wake time, get a score for the night, set a goal and see your last seven nights together. No wristband or smartwatch is needed.`,
      ),
    },
    {
      q: tr("امتیاز خواب چطور حساب می‌شود؟", "How is the sleep score calculated?"),
      a: tr(
        "از صد امتیاز، سی‌وپنج برای مدت خواب است (هفت تا نه ساعت برای بزرگسالان)، بیست‌وپنج برای پیوستگی (زمان به خواب رفتن و بیدارشدن‌های شبانه)، بیست برای نظم ساعت خواب و بیست برای کیفیتی که خودت می‌دهی. بخش‌هایی که ثبت نکرده‌ای حذف می‌شوند و وزن بقیه تنظیم می‌شود. این امتیاز یک تقریب است و تشخیص پزشکی نیست.",
        "Out of one hundred, thirty-five points go to duration (seven to nine hours for adults), twenty-five to continuity (time to fall asleep and night wakings), twenty to bedtime regularity and twenty to the quality you rate yourself. Parts you didn't log are dropped and the rest are reweighted. The score is an approximation, not a medical diagnosis.",
      ),
    },
    {
      q: tr("چرخه‌ی خواب چیست و چه ساعتی بخوابم؟", "What is a sleep cycle and when should I sleep?"),
      a: tr(
        "هر چرخه حدود نود دقیقه است و بیدار شدن در پایان یک چرخه معمولا سبک‌تر حس می‌شود. اگر بگویی الان می‌خوابی، ساعت‌های پیشنهادی بیداری با چهار، پنج و شش چرخه و با احتساب زمان به خواب رفتن خودت نشان داده می‌شود. هر آدمی کمی فرق دارد و این فقط راهنماست.",
        "Each cycle is about ninety minutes and waking at the end of one usually feels lighter. If you say you are going to sleep now, suggested wake times are shown for four, five and six cycles, including your own time to fall asleep. People differ a bit, so it's only a guide.",
      ),
    },
    {
      q: tr("چند ساعت خواب کافی است؟", "How many hours of sleep is enough?"),
      a: tr(
        "برای بزرگسالان معمولا هفت تا نه ساعت توصیه می‌شود. در آریون هدف خودت را در همین بازه می‌گذاری و می‌بینی چند شب به آن رسیده‌ای و چقدر بدهی خواب داری.",
        "Adults are usually advised seven to nine hours. In Arion you set your own goal within that range and see how many nights you hit it and how much sleep debt you have.",
      ),
    },
    {
      q: tr("صداهای خواب چیست و آیا فایل صوتی دارد؟", "What are the sleep sounds and are they audio files?"),
      a: tr(
        "چهل‌وپنج صدا در دسته‌هایی مثل نویز، باران و آب، طبیعت، خانه و سفر و آرام. صداها در لحظه با وب‌ آدیو ساخته می‌شوند و فایل صوتی دانلودی ندارند. می‌توانی تا سه صدا را با بلندی جدا ترکیب کنی و تایمر بگذاری که آهسته محو شود.",
        "Forty-five sounds across categories such as noise, rain and water, nature, home and travel, and calm. They are generated live with Web Audio rather than played from downloaded files. You can mix up to three with separate volumes and set a timer that fades out slowly.",
      ),
    },
    {
      q: tr("تایمر چرت چطور کار می‌کند؟", "How does the nap timer work?"),
      a: tr(
        "مدت چرت را انتخاب می‌کنی و تایمر شروع می‌شود و در پایان زنگ می‌زند. زنگ تا وقتی صفحه باز است کار می‌کند، پس برای چرت کوتاه صفحه را باز نگه دار.",
        "You pick a nap length, the timer starts and rings at the end. The alarm works while the page is open, so keep it open for a short nap.",
      ),
    },
    {
      q: tr("آیا برای تمرین تنفس قبل از خواب چیزی دارد؟", "Is there anything for breathing exercises before bed?"),
      a: tr(
        "بله، یک ابزار تنفس آرام دارد که با انیمیشن دم و بازدم را راهنمایی می‌کند و برای کند کردن ذهن پیش از خواب مناسب است.",
        "Yes, there is a calm breathing tool that guides your inhale and exhale with an animation, useful for slowing your mind before bed.",
      ),
    },
    {
      q: tr("آیا داده‌های خوابم برای دیگران دیده می‌شود؟", "Is my sleep data visible to others?"),
      a: tr(
        "نه، مگر خودت در بخش مربی اجازه‌ی دیدن خواب را بدهی. به‌صورت پیش‌فرض خواب فقط برای خودت است.",
        "No, unless you allow sleep to be shown in the coach section yourself. By default your sleep is only for you.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("روتین روزانه", "Daily routine"), path: "/routine" },
    { name: tr("ردیاب خواب", "Sleep tracker"), path: "/sleep-tracker" },
  ];
  return { faqs, breadcrumb, brand };
}

export default function SleepTrackerPage() {
  const { faqs, breadcrumb: BREADCRUMB, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbJsonLd(BREADCRUMB), faqJsonLd(faqs)]) }}
      />
      <SeoLanding
        articles={relatedArticlesFor("/sleep-tracker")}
        breadcrumb={BREADCRUMB}
        h1={tr(
          `ردیاب خواب و امتیاز خواب فارسی در ${BRAND_FA}`,
          `Sleep tracker and sleep score in ${brand}: goal, cycles, sounds and nap timer`,
        )}
        lead={tr(
          `خواب را اگر اندازه نگیریم، فقط با حس صبح قضاوتش می‌کنیم و حس صبح گاهی فریب می‌دهد. صفحه‌ی خواب ${BRAND_FA} ساعت خواب و بیداری را ثبت می‌کند، به هر شب یک امتیاز می‌دهد، هدف خواب و چرخه‌ها را نشان می‌دهد و ابزارهایی مثل صداهای آرام، تنفس و تایمر چرت هم کنارش دارد. اگر فقط می‌خواهی ساعت خواب مناسب را حساب کنی، ماشین‌حساب خواب هم هست.`,
          `If we don't measure sleep we judge it only by how we feel in the morning, which can be misleading. The ${brand} sleep page logs your bedtime and wake time, gives each night a score, shows your goal and cycles, and adds tools such as calming sounds, breathing and a nap timer. If you only want to work out a good bedtime, there is also a sleep calculator.`,
        )}
        sections={[
          {
            title: tr("چرا ثبت خواب مفید است؟", "Why is logging sleep useful?"),
            paragraphs: [
              tr(
                "خیلی‌ها فکر می‌کنند هفت ساعت می‌خوابند، ولی وقتی ساعت خواب و بیداری را می‌نویسند می‌بینند بیشتر شب‌ها شش ساعت است و آخر هفته‌ها ده ساعت. این نوسان خودش خستگی می‌سازد.",
                "Many people think they sleep seven hours, but when they write down bedtime and wake time they see most nights are six and weekends are ten. That swing itself creates tiredness.",
              ),
              tr(
                "ثبت یک دقیقه‌ی صبح بیشتر وقت نمی‌گیرد، ولی بعد از یکی دو هفته الگویی می‌بینی که با حدس زدن به دست نمی‌آید: کدام روزها دیر می‌خوابی، بدهی خواب چقدر جمع شده و کیفیت خوابت با چه چیزهایی بالا و پایین می‌رود.",
                "Logging takes a minute each morning, yet after a week or two you see patterns guessing can't give: which days you sleep late, how much sleep debt has piled up and what lifts or drops your quality.",
              ),
            ],
          },
          {
            title: tr("امتیاز خواب هر شب از چه چیزهایی ساخته می‌شود؟", "What goes into each night's sleep score?"),
            bullets: [
              {
                title: tr("مدت خواب، 35 امتیاز", "Duration, 35 points"),
                body: tr("هفت تا نه ساعت برای بزرگسال امتیاز کامل دارد و کمتر یا بیشتر از آن به‌تدریج کم می‌شود.", "Seven to nine hours earns full marks for an adult, and less or more gradually lowers it."),
              },
              {
                title: tr("پیوستگی، 25 امتیاز", "Continuity, 25 points"),
                body: tr("به خواب رفتن تا سی دقیقه و حداکثر یک بار بیدار شدن وسط شب مطلوب حساب می‌شود.", "Falling asleep within thirty minutes and waking at most once in the night counts as good."),
              },
              {
                title: tr("نظم ساعت خواب، 20 امتیاز", "Bedtime regularity, 20 points"),
                body: tr("فاصله‌ی ساعت خوابیدنت از ساعت خواب هدف خودت. تا نیم ساعت اختلاف امتیاز کامل دارد.", "How far your bedtime is from your own target bedtime. Up to half an hour off still earns full marks."),
              },
              {
                title: tr("کیفیت از دید خودت، 20 امتیاز", "Your own quality rating, 20 points"),
                body: tr("یک نمره از یک تا پنج که صبح به خوابت می‌دهی.", "A rating from one to five that you give your sleep in the morning."),
              },
            ],
            paragraphs: [
              tr(
                "اگر بعضی بخش‌ها را ثبت نکرده باشی، از حساب کنار می‌روند و وزن بقیه دوباره تنظیم می‌شود. پس ثبت ساده با دو ساعت هم یک امتیاز منصفانه می‌دهد. توضیح کامل «چطور حساب می‌شود» کنار امتیاز هست. این امتیاز یک تقریب برای خودآگاهی است و جای پزشک را نمی‌گیرد.",
                "If some parts aren't logged they drop out and the rest are reweighted, so a simple entry with two clock times still earns a fair score. A full “how it's calculated” explanation sits next to the score. The score is an approximation for self-awareness and does not replace a doctor.",
              ),
            ],
          },
          {
            title: tr("ساعت خواب، چرخه‌ها و هدف", "The sleep clock, cycles and goal"),
            bullets: [
              {
                title: tr("ساعت 24 ساعته", "A 24-hour dial"),
                body: tr("هدف خواب، خواب دیشب و لحظه‌ی حال روی یک صفحه‌ی ساعت دیده می‌شوند و وسطش یک عدد مهم، مثل امتیاز دیشب.", "Your goal, last night's sleep and the current moment show on one dial, with one key number in the middle, such as last night's score."),
              },
              {
                title: tr("چرخه‌های 90 دقیقه‌ای", "90-minute cycles"),
                body: tr("اگر الان بخوابی، بهترین ساعت‌های بیداری را با چهار تا شش چرخه می‌بینی. زمان به خواب رفتن خودت (پنج تا سی دقیقه) هم در حساب می‌آید.", "If you sleep now, you see the best wake times with four to six cycles. Your own time to fall asleep (five to thirty minutes) is included."),
              },
              {
                title: tr("هدف خواب شخصی", "A personal sleep goal"),
                body: tr("ساعت بیداری و مدت خواب را انتخاب می‌کنی و ساعت خواب هدف خودکار حساب می‌شود. شمارش معکوس تا وقت خواب هم نشان داده می‌شود.", "You pick a wake time and duration and your target bedtime is calculated. A countdown to bedtime is shown too."),
              },
            ],
            paragraphs: [
              tr(
                "اگر فقط می‌خواهی بدانی کی بخوابی یا کی بیدار شوی، ماشین‌حساب خواب بدون ثبت‌نام هم همین چرخه‌ها را حساب می‌کند.",
                "If you only want to know when to sleep or wake, the sleep calculator works out the same cycles without signing up.",
              ),
            ],
          },
          {
            title: tr("صداهای خواب، تنفس و تایمر چرت", "Sleep sounds, breathing and the nap timer"),
            bullets: [
              {
                title: tr("45 صدای آرام‌بخش", "45 calming sounds"),
                body: tr("نویز سفید، باران، آب، طبیعت، صداهای خانه و سفر و صداهای آرام. همه با وب آدیو در لحظه ساخته می‌شوند و تا سه تا را می‌توانی ترکیب کنی. صدا حلقه‌ی کوتاه تکراری ندارد و تایمر آن را آهسته خاموش می‌کند.", "White noise, rain, water, nature, home and travel sounds and calm tones. All are generated live with Web Audio and you can mix up to three. There's no short repeating loop and a timer fades them out gently."),
              },
              {
                title: tr("تنفس آرام", "Calm breathing"),
                body: tr("یک تمرین راهنما با دم و بازدم برای شل کردن بدن و ذهن قبل از رفتن به رختخواب.", "A guided exercise of inhales and exhales to relax body and mind before bed."),
              },
              {
                title: tr("تایمر چرت", "Nap timer"),
                body: tr("برای چرت کوتاه بعدازظهر مدت را انتخاب می‌کنی و در پایان زنگ می‌خورد تا خوابت زیاد نشود و شب را خراب نکند.", "For a short afternoon nap you pick a length and it rings at the end so you don't oversleep and spoil the night."),
              },
            ],
          },
          {
            title: tr("آمار: هفت شب اخیر، ماه و روند", "Stats: last seven nights, the month and trends"),
            paragraphs: [
              tr(
                "زیر ساعت، هفت شب اخیر به‌صورت ستون نشان داده می‌شود و خط هدف روی آن است. میانگین خواب، بدهی خواب و تعداد شب‌های پشت‌سرهمی که به هدف رسیده‌ای هم در یک ردیف کنارش هست. زدن روی هر شب جزئیاتش را باز می‌کند.",
                "Below the dial, the last seven nights show as columns with your goal line across them. Average sleep, sleep debt and the streak of nights you hit your goal sit in one row. Tapping a night opens its details.",
              ),
              tr(
                "برای نگاه عمیق‌تر، بخش آمار تقویم ماهانه، نمودار روند و تحلیل‌ها را دارد، مثلا این‌که نوع ساعت زیستی‌ات شبیه کدام الگوست یا آخر هفته‌ها چقدر ساعت خوابت جابه‌جا می‌شود. خلاصه‌ی خواب در آنالیز هفتگی هم می‌آید.",
                "For a deeper look the stats area has a monthly calendar, a trend chart and insights, such as which pattern your body clock resembles or how much your bedtime shifts on weekends. A sleep summary also appears in the weekly analysis.",
              ),
            ],
          },
          {
            title: tr("چند عادت ساده برای خواب بهتر", "A few simple habits for better sleep"),
            bullets: [
              {
                title: tr("1. ساعت بیداری را ثابت کن", "1. Fix your wake time"),
                body: tr("ثابت بودن ساعت بیداری حتی از ثابت بودن ساعت خواب مهم‌تر است. بقیه خودبه‌خود جا می‌افتد.", "A fixed wake time matters even more than a fixed bedtime. The rest falls into place."),
              },
              {
                title: tr("2. شب قبل از خواب یک روتین کوتاه بساز", "2. Build a short pre-sleep routine"),
                body: tr("نور کم، موبایل کنار، چند نفس عمیق. بدن یاد می‌گیرد که این یعنی وقت خواب.", "Dim light, phone away, a few deep breaths. Your body learns that this means sleep time."),
              },
              {
                title: tr("3. چرت را کوتاه نگه دار", "3. Keep naps short"),
                body: tr("چرت بیست تا سی دقیقه‌ای معمولا مشکلی برای خواب شب نمی‌سازد.", "A twenty to thirty minute nap rarely troubles night sleep."),
              },
              {
                title: tr("4. دو هفته ثبت کن و بعد نگاه کن", "4. Log for two weeks, then look"),
                body: tr("قبل از هر تغییر، اول ببین الان چه الگویی داری.", "Before changing anything, first see what pattern you have now."),
              },
            ],
          },
        ]}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره ردیاب خواب و امتیاز خواب", "Frequently asked questions about sleep tracking and the sleep score")}
        related={[
          {
            href: "/sleep-calculator",
            label: tr("ماشین‌حساب خواب", "Sleep calculator"),
            note: tr("بهترین ساعت خوابیدن و بیدار شدن با چرخه‌ها.", "The best bedtime and wake time with cycles."),
          },
          {
            href: "/routine",
            label: tr("روتین روزانه", "Daily routine"),
            note: tr("خواب را در برنامه‌ی روزت بگنجان.", "Fit sleep into your daily plan."),
          },
          {
            href: "/habit-tracker",
            label: tr("پیگیری عادت‌ها", "Habit tracking"),
            note: tr("عادت‌های شبانه را با تیک و استریک بساز.", "Build night habits with ticks and streaks."),
          },
          {
            href: "/medication-reminder",
            label: tr("یادآور دارو", "Medication reminder"),
            note: tr("نوبت‌های دارو را هم کنار برنامه‌ات داشته باش.", "Keep dose times next to your plan."),
          },
          {
            href: "/blog/how-many-hours-of-sleep",
            label: tr("چند ساعت خواب لازم است؟", "How many hours of sleep do you need?"),
            note: tr("مقاله‌ی کامل درباره‌ی مدت خواب مناسب.", "A full article on the right amount of sleep."),
          },
        ]}
      />
    </>
  );
}
