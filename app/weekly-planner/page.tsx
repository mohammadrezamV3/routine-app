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
      `برنامه ریزی هفتگی آنلاین با تقویم شمسی | ${BRAND_FA}`,
      `Online weekly planner with a Jalali calendar | ${brand}`,
    ),
    description: tr(
      `جدول برنامه هفتگی آنلاین فارسی با تقویم شمسی در ${BRAND_FA}: برنامه‌های تکرارشونده، یک‌روزه و دوره‌ای، هشدار تداخل، اعلان و تحلیل هفته.`,
      `An online Persian weekly planner with a Jalali calendar in ${brand}: recurring, one-day and course programs, overlap warnings, notifications and weekly analysis.`,
    ),
    path: "/weekly-planner",
    keywords: tr(
      "برنامه ریزی هفتگی|برنامه ریزی هفتگی آنلاین|برنامه هفتگی|جدول برنامه هفتگی|جدول برنامه ریزی هفتگی|برنامه هفتگی آنلاین|برنامه هفتگی با تقویم شمسی|اپ برنامه ریزی هفتگی|برنامه ریزی هفتگی روزانه|برنامه ریزی هفتگی کارها|برنامه ریزی هفتگی دانشجو|جدول هفتگی|جدول هفتگی کارها|ساخت برنامه هفتگی|برنامه ساز هفتگی|برنامه هفتگی شنبه تا جمعه|اپ برنامه هفتگی|برنامه ریزی هفته|چک لیست هفتگی|پلنر هفتگی",
      "weekly planner|online weekly planner|weekly schedule|weekly timetable|Persian weekly planner|Jalali weekly planner|weekly planning app|weekly to-do list",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr(`برنامه‌ریزی هفتگی ${BRAND_FA}`, `Weekly planner in ${brand}`),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("بهترین راه برنامه ریزی هفتگی چیست؟", "What is the best way to plan a week?"),
      a: tr(
        "اول کارهای ثابت (کلاس، کار، ورزش، خواب) را بگذار، بعد کارهای مهم را در بازه‌های خالی بچین و برای ناگهانی‌ها جا باز بگذار. یک برنامه‌ی هفتگی خوب پر نیست، قابل‌اجراست.",
        "First place the fixed things (classes, work, exercise, sleep), then fit the important tasks into the free slots and leave room for surprises. A good weekly plan isn't full, it's doable.",
      ),
    },
    {
      q: tr("جدول برنامه هفتگی را چطور بسازم؟", "How do I make a weekly schedule table?"),
      a: tr(
        `در ${BRAND_FA} برای هر برنامه نام، ساعت و روزهای هفته را انتخاب می‌کنی و جدول هفته خودکار ساخته می‌شود. لازم نیست خانه‌ها را دستی رسم کنی.`,
        `In ${brand} you pick a name, time and weekdays for each program and the weekly table builds itself. You don't draw the cells by hand.`,
      ),
    },
    {
      q: tr("آیا هفته از شنبه شروع می‌شود و تاریخ‌ها شمسی‌اند؟", "Does the week start on Saturday with Jalali dates?"),
      a: tr(
        "بله. روزها از شنبه تا جمعه چیده شده‌اند و ماه‌ها و تاریخ‌ها شمسی‌اند، پس نیازی به تبدیل تاریخ میلادی در ذهن نیست.",
        "Yes. Days run from Saturday to Friday and months and dates are Jalali, so there is no mental conversion from Gregorian dates.",
      ),
    },
    {
      q: tr("فرق برنامه‌ی هفتگی، یک‌روزه و دوره‌ای چیست؟", "What's the difference between weekly, one-day and course programs?"),
      a: tr(
        "برنامه‌ی هفتگی در روزهای انتخابی هر هفته تکرار می‌شود. یک‌روزه فقط یک تاریخ دارد. دوره‌ای بین یک تاریخ شروع و پایان فعال است، مثلا یک ترم یا یک دوره‌ی تمرین.",
        "A weekly program repeats on chosen weekdays every week. A one-day program has a single date. A course program is active between a start and end date, such as a semester or a training block.",
      ),
    },
    {
      q: tr("اگر دو برنامه هم‌زمان شوند چه می‌شود؟", "What happens if two programs overlap?"),
      a: tr(
        "هنگام ساخت برنامه هشدار تداخل می‌بینی، ولی هشدار جلوی ذخیره را نمی‌گیرد. تصمیم با خودت است که تداخل را حل کنی یا نگه داری.",
        "You see an overlap warning while creating a program, but the warning never blocks saving. It's up to you whether to resolve or keep the clash.",
      ),
    },
    {
      q: tr("می‌شود برنامه بدون ساعت داشت؟", "Can a program have no time?"),
      a: tr(
        "بله، تیک «بدون ساعت» را می‌زنی. این برنامه‌ها جدا از کارهای ساعت‌دار نگه داشته می‌شوند و مناسب کارهایی‌اند که فقط باید همان روز انجام شوند.",
        "Yes, tick “no time”. Such programs are kept apart from timed ones, suiting tasks that merely need doing that day.",
      ),
    },
    {
      q: tr("آیا برای برنامه‌ها اعلان می‌فرستد؟", "Does it send notifications for programs?"),
      a: tr(
        "برای هر برنامه می‌توانی گزینه‌ی «اعلان بفرست» را روشن کنی تا در زمانش یادآوری بگیری.",
        "You can turn on “send notification” for each program so you get a reminder at its time.",
      ),
    },
    {
      q: tr("چطور بفهمم هفته‌ام چطور گذشت؟", "How do I know how my week went?"),
      a: tr(
        "در آنالیز هفتگی یک هفته‌نامه‌ی زنده برایت ساخته می‌شود که روز به روز، درصد انجام کارها، روندها و بینش‌ها را نشان می‌دهد و می‌توانی تا 52 هفته به عقب بروی. بخشی از آن به هوش مصنوعی و پلن مربوط وابسته است.",
        "The weekly analysis builds a live weekly letter showing day by day progress, completion rates, trends and insights, and you can go back up to 52 weeks. Parts of it depend on the AI feature and plan.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("روتین روزانه", "Daily routine"), path: "/routine" },
    { name: tr("برنامه‌ریزی هفتگی", "Weekly planner"), path: "/weekly-planner" },
  ];
  return { faqs, breadcrumb, brand };
}

export default function WeeklyPlannerPage() {
  const { faqs, breadcrumb: BREADCRUMB, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbJsonLd(BREADCRUMB), faqJsonLd(faqs)]) }}
      />
      <SeoLanding
        articles={relatedArticlesFor("/weekly-planner")}
        breadcrumb={BREADCRUMB}
        h1={tr(
          `برنامه ریزی هفتگی آنلاین با تقویم شمسی در ${BRAND_FA}`,
          `Online weekly planner with a Jalali calendar in ${brand}`,
        )}
        lead={tr(
          `برنامه ریزی هفتگی یعنی یک بار فکر کردن و هفت بار راحت‌تر زندگی کردن. در ${BRAND_FA} جدول برنامه هفتگی‌ات را آنلاین و با تقویم شمسی می‌سازی، هفته از شنبه شروع می‌شود، برنامه‌ها خودشان هر هفته تکرار می‌شوند و آخر هفته می‌بینی چقدر پیش رفته‌ای. این صفحه روش کار را توضیح می‌دهد.`,
          `Weekly planning means thinking once and living easier seven times. In ${brand} you build your weekly schedule online with a Jalali calendar, the week starts on Saturday, programs repeat by themselves each week and at the end you see how far you got. This page explains how it works.`,
        )}
        sections={[
          {
            title: tr("چرا برنامه ریزی هفتگی از روزانه موثرتر است؟", "Why is weekly planning stronger than daily planning?"),
            paragraphs: [
              tr(
                "برنامه‌ی روزانه فقط امروز را می‌بیند و اغلب با اولین اتفاق غیرمنتظره به هم می‌خورد. در برنامه‌ی هفتگی می‌بینی که اگر چهارشنبه شلوغ است، کار مهم را می‌توانی به پنجشنبه ببری. یک هفته آنقدر بلند است که انعطاف بدهد و آنقدر کوتاه که از دستت در نرود.",
                "A daily plan sees only today and often breaks at the first surprise. In a weekly plan you see that if Wednesday is packed, the important task can move to Thursday. A week is long enough to give flexibility and short enough not to slip away.",
              ),
              tr(
                "ترتیب درست این است: اول چیزهایی که ثابت‌اند، بعد کارهای مهم، و آخر انعطاف. اگر برعکس شروع کنی و اول لیست آرزوها را بنویسی، جدول هفته پر می‌شود و هیچ‌وقت اجرا نمی‌شود.",
                "The right order is: fixed things first, then important tasks, then flexibility last. If you start the other way and write a wish list, the week fills up and never gets done.",
              ),
            ],
          },
          {
            title: tr(`جدول برنامه هفتگی در ${BRAND_FA} چطور ساخته می‌شود؟`, `How is the weekly table built in ${brand}?`),
            bullets: [
              {
                title: tr("سه نوع برنامه", "Three kinds of program"),
                body: tr("هفتگی (تکرار در روزهای انتخابی)، یک‌روزه (فقط یک تاریخ) و دوره‌ای (بین دو تاریخ). انتخاب با یک سوییچ ساده انجام می‌شود.", "Weekly (repeats on chosen days), one-day (a single date) and course (between two dates). You choose with a simple switch."),
              },
              {
                title: tr("روزها از شنبه تا جمعه", "Days from Saturday to Friday"),
                body: tr("روزهای هفته را با چیپ‌های هم‌اندازه انتخاب می‌کنی و میان‌برهایی برای انتخاب چند روز با هم هست.", "You pick weekdays with equal-sized chips and there are shortcuts for choosing several days at once."),
              },
              {
                title: tr("ساعت یا بدون ساعت", "With or without a time"),
                body: tr("برنامه را با ساعت شروع و پایان بگذار یا تیک «بدون ساعت» را بزن.", "Give a program start and end times or tick “no time”."),
              },
              {
                title: tr("هشدار تداخل", "Overlap warning"),
                body: tr("اگر ساعت دو برنامه روی هم بیفتد همان لحظه هشدار می‌گیری، ولی هیچ‌وقت جلوی ذخیره گرفته نمی‌شود.", "If two programs overlap you are warned instantly, but saving is never blocked."),
              },
              {
                title: tr("برنامه‌ی لیستی", "List programs"),
                body: tr("یک برنامه می‌تواند چند آیتم با تیک جدا داشته باشد، مثلا «تمرین‌های مرور» با چند مورد.", "A program can hold several items with separate ticks, such as “review exercises” with a few entries."),
              },
              {
                title: tr("تگ و اعلان", "Tag and notification"),
                body: tr("برنامه‌ها را با تگ دسته‌بندی می‌کنی و برای مهم‌ها اعلان می‌گذاری.", "You categorise programs with tags and add notifications for the important ones."),
              },
            ],
          },
          {
            title: tr("از جدول هفته تا هر روز", "From the weekly table to each day"),
            paragraphs: [
              tr(
                "صفحه‌ی برنامه هفتگی همه‌ی هفته را یک‌جا نشان می‌دهد و با زدن هر روز، برنامه‌های همان روز را باز می‌کنی تا تیک بزنی یا تغییر بدهی. هر روز رکورد خودش را دارد، پس کاری که انجام نشد فقط تیک نمی‌خورد و هفته‌های بعدی را خراب نمی‌کند.",
                "The weekly planner page shows the whole week at once, and tapping a day opens that day's programs to tick or change. Each day has its own record, so an undone task simply stays unticked and doesn't spoil later weeks.",
              ),
              tr(
                "تیک‌ها همه‌جا هم‌گام‌اند: چیزی که در جدول هفته تیک می‌خورد، در داشبورد و صفحه‌ی امروز هم تیک‌خورده دیده می‌شود. تقویم، روز و ساعت همه شمسی و مطابق وقت خودت است.",
                "Ticks are in sync everywhere: what you tick in the weekly table shows ticked on the dashboard and today's page too. The calendar, day and time are all Jalali and follow your own clock.",
              ),
            ],
          },
          {
            title: tr("یک هفته‌ی نمونه برای دانشجو و شاغل", "A sample week for a student and a worker"),
            bullets: [
              {
                title: tr("دانشجو", "Student"),
                body: tr("کلاس‌ها را ثابت بگذار، برای هر درس دو بازه‌ی مرور در هفته بچین، یک روز را برای ورزش و یک روز را برای استراحت نگه دار. برنامه‌ی دوره‌ای برای طول ترم مناسب است.", "Fix the classes, add two review slots per subject each week, keep one day for exercise and one for rest. A course program fits the length of a semester."),
              },
              {
                title: tr("شاغل", "Worker"),
                body: tr("ساعت‌های کاری و رفت‌وآمد ثابت‌اند. کارهای شخصی را در عصرها و آخر هفته بچین و یک بازه برای کارهای بدون ساعت مثل خرید نگه دار.", "Work and commute hours are fixed. Place personal tasks in evenings and weekends and keep a slot for untimed tasks such as shopping."),
              },
              {
                title: tr("کارآفرین یا فریلنسر", "Entrepreneur or freelancer"),
                body: tr("روزها را به نوع کار تقسیم کن: یک روز جلسه، چند روز کار عمیق. برای ثبت دقیق ساعت‌ها هم تایم شیت کنارش هست.", "Split days by type of work: one day for meetings and several for deep work. A timesheet sits beside it to log hours precisely."),
              },
            ],
          },
          {
            title: tr("مرور آخر هفته و تحلیل هفتگی", "End-of-week review and weekly analysis"),
            paragraphs: [
              tr(
                `برنامه‌ریزی بدون مرور نصفه است. در آنالیز هفتگی ${BRAND_FA} یک هفته‌نامه برایت ساخته می‌شود: کارهای هر روز، درصد انجام، روندی که نسبت به هفته‌های قبل داری و بینش‌هایی مثل این‌که کدام روزها پربازده‌تری. می‌توانی تا 52 هفته به عقب بروی و هفته‌ات را مقایسه کنی.`,
                `Planning without review is half done. The ${brand} weekly analysis builds a weekly letter for you: each day's tasks, completion rate, your trend against previous weeks and insights such as which days you're most productive. You can go back up to 52 weeks and compare.`,
              ),
              tr(
                "برای مرور ساده هم کافی است جمعه‌شب پنج دقیقه نگاه کنی چه چیزهایی تیک نخوردند و آن‌ها را کوچک‌تر یا به روز دیگری منتقل کنی.",
                "For a simple review, five minutes on Friday night looking at what stayed unticked, then shrinking those tasks or moving them, is enough.",
              ),
            ],
          },
          {
            title: tr("نکته‌هایی که برنامه‌ی هفتگی را زنده نگه می‌دارد", "Tips that keep a weekly plan alive"),
            bullets: [
              {
                title: tr("1. فقط سه کار اصلی برای هر هفته", "1. Only three main goals per week"),
                body: tr("اگر هفته را با ده هدف شروع کنی، آخر هفته هیچ‌کدام کامل نیست.", "Start the week with ten goals and by the end none is complete."),
              },
              {
                title: tr("2. بین برنامه‌ها فاصله بگذار", "2. Leave gaps between programs"),
                body: tr("برنامه‌ی پشت‌سرهم بدون وقفه همیشه عقب می‌افتد.", "Back-to-back programs with no breaks always slip."),
              },
              {
                title: tr("3. برنامه‌ی ثابت را فقط یک بار بنویس", "3. Write a fixed program only once"),
                body: tr("تکرار هفتگی را روشن کن تا لازم نباشد هر هفته دوباره بنویسی.", "Turn on weekly repeat so you don't rewrite it every week."),
              },
              {
                title: tr("4. اگر هفته به هم ریخت، نتیجه نگیر که برنامه بد است", "4. If the week falls apart, don't conclude the plan is bad"),
                body: tr("بیشتر وقت‌ها ظرفیت را بیشتر از واقعیت تخمین زده‌ای. هفته‌ی بعد سبک‌ترش کن.", "Most of the time you over-estimated your capacity. Make next week lighter."),
              },
            ],
          },
        ]}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره برنامه ریزی هفتگی", "Frequently asked questions about weekly planning")}
        related={[
          {
            href: "/daily-planner",
            label: tr("برنامه‌ریزی روزانه", "Daily planner"),
            note: tr("هر روز هفته را با ساعت و اولویت بچین.", "Arrange each weekday with times and priorities."),
          },
          {
            href: "/todo-list",
            label: tr("لیست کارهای روزانه", "Daily to-do list"),
            note: tr("چک لیست و کارهای تکرارشونده.", "Checklists and recurring tasks."),
          },
          {
            href: "/timesheet-app",
            label: tr("تایم شیت و ثبت ساعت کاری", "Timesheet and work hours"),
            note: tr("ببین زمانت واقعا کجا می‌رود.", "See where your time really goes."),
          },
          {
            href: "/study-planner",
            label: tr("برنامه‌ریزی درسی", "Study planner"),
            note: tr("جدول مطالعه‌ی هفتگی برای دانش‌آموز و داوطلب کنکور.", "A weekly study table for students and exam candidates."),
          },
          {
            href: "/blog/weekly-planning-guide",
            label: tr("راهنمای برنامه‌ریزی هفتگی", "Weekly planning guide"),
            note: tr("مقاله‌ی کامل درباره‌ی چیدن یک هفته‌ی قابل‌اجرا.", "A full article on building a doable week."),
          },
        ]}
      />
    </>
  );
}
