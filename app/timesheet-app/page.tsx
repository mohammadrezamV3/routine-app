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
      `تایم شیت آنلاین و ثبت ساعت کاری با تایمر | ${BRAND_FA}`,
      `Online timesheet and work hours tracker with timer | ${brand}`,
    ),
    description: tr(
      `تایم شیت فارسی با تایمر، ثبت دستی، تایم شیت گروهی، گزارش هفته و ماه و خروجی اکسل و گوگل داکس برای ثبت ساعت کاری در ${BRAND_FA}.`,
      `A Persian timesheet with a timer, manual entries, team groups, weekly and monthly reports and Excel or Google Docs export, in ${brand}.`,
    ),
    path: "/timesheet-app",
    keywords: tr(
      "تایم شیت|تایم شیت آنلاین|تایمشیت|تایم شیت فارسی|اپ تایم شیت|ثبت ساعت کاری|ثبت ساعات کاری|ثبت ساعت کار|ثبت ساعات کار روزانه|تایمر کار|تایمر ثبت زمان|اپ ثبت زمان کار|تایم شیت گروهی|تایم شیت تیمی|تایم شیت کارمندان|تایم شیت فریلنسر|گزارش ساعت کاری|خروجی اکسل ساعت کاری|فرم تایم شیت اکسل|time sheet|timesheet",
      "timesheet app|online timesheet|work hours tracker|time tracking app|timer for work|team timesheet|group timesheet|timesheet Excel export|timesheet for freelancers|Persian timesheet",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr(`تایم شیت و ثبت ساعت کاری ${BRAND_FA}`, `Timesheet and work hours in ${brand}`),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("تایم شیت چیست و به چه دردی می‌خورد؟", "What is a timesheet and what is it for?"),
      a: tr(
        "تایم شیت جدولی است که نشان می‌دهد چه مقدار از زمانت را روی چه کاری گذاشته‌ای. فریلنسرها از آن برای صورت‌حساب گرفتن، تیم‌ها برای دیدن سهم هر نفر و آدم‌های معمولی برای فهمیدن این‌که وقتشان واقعا کجا می‌رود استفاده می‌کنند.",
        "A timesheet is a table showing how much of your time went to which task. Freelancers use it for invoicing, teams use it to see each person's share, and everyone else uses it to learn where their time really goes.",
      ),
    },
    {
      q: tr("بهترین اپ ثبت ساعت کاری فارسی کدام است؟", "What is the best Persian work hours tracker?"),
      a: tr(
        `اپی که ثبت زمان را بدون دردسر کند. در ${BRAND_FA} با یک دکمه تایمر را شروع می‌کنی، تاریخ‌ها شمسی‌اند و هفته از شنبه شروع می‌شود، و گزارش و خروجی اکسل هم کنارش است.`,
        `The one that makes logging effortless. In ${brand} you start a timer with one button, dates are Jalali, the week starts on Saturday, and reports plus Excel export are right there.`,
      ),
    },
    {
      q: tr("چطور ساعت کاری روزانه‌ام را ثبت کنم؟", "How do I log my daily work hours?"),
      a: tr(
        "دو راه داری. یا تایمر را وقتی شروع به کار می‌کنی روشن می‌کنی و آخر کار می‌بندی، یا اگر فراموش کردی، ساعت شروع و پایان یا مدت را دستی وارد می‌کنی. هر دو ثبت در همان فهرست روز می‌نشینند.",
        "There are two ways. Start the timer when you begin and stop it when you finish, or, if you forgot, enter the start and end or the duration by hand. Both end up in the same day list.",
      ),
    },
    {
      q: tr("تایم شیت گروهی چطور کار می‌کند؟", "How does a group timesheet work?"),
      a: tr(
        "یک گروه می‌سازی و با کد یا لینک دعوت دیگران را اضافه می‌کنی. هر عضو زمانش را داخل همان گروه ثبت می‌کند و مدیرها گزارش جمع‌شده‌ی گروه را می‌بینند. نقش‌ها مالک، مدیر و عضو هستند و پروژه‌های گروه را فقط مدیرها می‌سازند.",
        "You create a group and add people with an invite code or link. Each member logs time inside that group and managers see the group's combined report. The roles are owner, admin and member, and only admins create the group's projects.",
      ),
    },
    {
      q: tr("آیا اعضای گروه همه‌ی ثبت‌های شخصی من را می‌بینند؟", "Can group members see all my personal entries?"),
      a: tr(
        "نه. فقط ثبت‌هایی که داخل همان گروه انجام داده‌ای برای اعضای گروه دیده می‌شوند. ثبت‌های شخصی تو، حتی تایمر روشن شخصی، هیچ‌وقت به کسی نشان داده نمی‌شود.",
        "No. Only entries you made inside that group are visible to its members. Your personal entries, even a running personal timer, are never shown to anyone.",
      ),
    },
    {
      q: tr("خروجی اکسل ساعت کاری را از کجا بگیرم؟", "Where do I get the Excel export of my work hours?"),
      a: tr(
        "در صفحه‌ی گزارش بازه‌ی دلخواه را انتخاب می‌کنی و دکمه‌ی خروجی اکسل را می‌زنی تا فایل اکسل ساخته شود. اگر به حساب گوگل وصل شوی، همان گزارش را مستقیم به شکل گوگل شیت یا گوگل داکس هم می‌گیری.",
        "On the reports page pick any range and press the Excel export button to get an .xlsx file. If you connect a Google account, you can also get the same report straight as a Google Sheet or Google Doc.",
      ),
    },
    {
      q: tr("می‌شود هدف روزانه برای ساعت کاری گذاشت؟", "Can I set a daily target for work hours?"),
      a: tr(
        "بله. یک هدف روزانه برای خودت تعیین می‌کنی و بالای صفحه‌ی امروز یک حلقه نشان می‌دهد چقدر به آن رسیده‌ای.",
        "Yes. You set a personal daily goal and a ring at the top of the today page shows how close you are to it.",
      ),
    },
    {
      q: tr("آیا تایم شیت با برنامه‌ی روزانه‌ام ارتباط دارد؟", "Is the timesheet connected to my daily plan?"),
      a: tr(
        "بله. برنامه‌های امروز روتینت داخل صفحه‌ی تایم شیت هم دیده می‌شوند و با یک دکمه برای هر کدام تایمر می‌گیری. نام برنامه روی ثبت می‌ماند، ولی چیزی در خود روتین عوض نمی‌شود.",
        "Yes. Today's routine items also appear in the timesheet page and one button starts a timer for any of them. The program's name stays on the entry, but nothing changes in the routine itself.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("روتین روزانه", "Daily routine"), path: "/routine" },
    { name: tr("تایم شیت", "Timesheet"), path: "/timesheet-app" },
  ];
  return { faqs, breadcrumb, brand };
}

export default function TimesheetAppPage() {
  const { faqs, breadcrumb: BREADCRUMB, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbJsonLd(BREADCRUMB), faqJsonLd(faqs)]) }}
      />
      <SeoLanding
        articles={relatedArticlesFor("/timesheet-app")}
        breadcrumb={BREADCRUMB}
        h1={tr(
          `تایم شیت آنلاین فارسی: ثبت ساعت کاری، تایمر و گزارش در ${BRAND_FA}`,
          `Online timesheet in ${brand}: work hours, timer and reports`,
        )}
        lead={tr(
          `اگر می‌خواهی بدانی روزت واقعا کجا رفته، یا باید ساعت کاریت را برای کارفرما، مشتری یا تیم گزارش بدهی، یک تایم شیت خوب همه‌چیز را ساده می‌کند. تایم شیت ${BRAND_FA} تایمر، ثبت دستی، گروه، گفت‌وگوی تیم و خروجی اکسل دارد و با تقویم شمسی کار می‌کند. در این صفحه می‌بینی چه می‌تواند و چطور شروعش کنی.`,
          `If you want to know where your day really went, or you must report your hours to an employer, client or team, a good timesheet makes it simple. The ${brand} timesheet has a timer, manual entries, groups, team chat and Excel export, and works with the Jalali calendar. This page shows what it can do and how to start.`,
        )}
        sections={[
          {
            title: tr("چرا ثبت ساعت کاری ارزش دارد؟", "Why is logging work hours worth it?"),
            paragraphs: [
              tr(
                "بیشتر آدم‌ها زمانشان را بیشتر یا کمتر از واقعیت تخمین می‌زنند. کسی که فکر می‌کند هشت ساعت کار کرده، وقتی ثبت می‌کند اغلب می‌بیند پنج ساعتش کار عمیق بوده و بقیه پیام و جلسه و پرش بین کارها. این عدد اولین قدم برای اصلاح است.",
                "Most people over or underestimate their time. Someone who thinks they worked eight hours often finds that only five were deep work and the rest was messages, meetings and switching. That number is the first step to fixing it.",
              ),
              tr(
                "برای فریلنسرها و پیمانکارها ثبت ساعت یعنی صورت‌حساب دقیق و دعوای کمتر سر مدت کار. برای تیم‌ها یعنی دیدن این‌که پروژه‌ها واقعا چقدر زمان می‌برند و دفعه‌ی بعد برآورد بهتری بدهند.",
                "For freelancers and contractors, logging hours means precise invoices and fewer arguments about duration. For teams it shows how long projects really take so the next estimate is better.",
              ),
            ],
          },
          {
            title: tr(`ثبت زمان در ${BRAND_FA}: تایمر یا دستی`, `Logging time in ${brand}: timer or manual`),
            bullets: [
              {
                title: tr("تایمر با یک دکمه", "A timer with one button"),
                body: tr("وقتی کار را شروع می‌کنی تایمر را می‌زنی و ساعت زنده بالای صفحه می‌شمارد. هر کاربر فقط یک تایمر روشن دارد و اگر تایمر تازه‌ای شروع کنی، قبلی خودکار بسته و ثبت می‌شود.", "When you start working you press the timer and a live clock counts at the top. Each user has one running timer at a time, and starting a new one closes and saves the previous one."),
              },
              {
                title: tr("ثبت دستی برای وقتی که فراموش کردی", "Manual entries for when you forgot"),
                body: tr("اگر تایمر را نزدی، زمان کار را بعدا با تاریخ و مدت وارد می‌کنی. برای هر ثبت یک سقف منطقی هست تا اشتباه تایپی عدد را خراب نکند.", "If you skipped the timer, add the time later with a date and duration. Each entry has a sensible cap so a typo can't wreck the numbers."),
              },
              {
                title: tr("یادداشت و پروژه", "Notes and projects"),
                body: tr("هر ثبت یک توضیح کوتاه دارد و در گروه‌ها به پروژه وصل می‌شود، تا گزارش آخر هفته بگوید زمان کجا رفته.", "Each entry carries a short note and, in groups, links to a project, so the weekly report says where the time went."),
              },
              {
                title: tr("زمان درست به وقت خودت", "Correct time in your timezone"),
                body: tr("روز هر ثبت بر اساس منطقه‌ی زمانی خودت حساب می‌شود، پس کار نیمه‌شب به روز اشتباه نمی‌افتد.", "The day of each entry is computed in your own timezone, so work after midnight doesn't land on the wrong day."),
              },
            ],
          },
          {
            title: tr("تایم شیت گروهی برای تیم و دوستان", "Group timesheets for teams and friends"),
            paragraphs: [
              tr(
                "برای کار تیمی یک گروه می‌سازی و با کد دعوت یا لینک مخصوص گروه آدم‌ها را می‌آوری. هر عضو یکی از سه نقش مالک، مدیر یا عضو را دارد. پروژه‌های گروه را فقط مدیرها تعریف می‌کنند تا فهرست مرتب بماند.",
                "For teamwork you create a group and bring people in with an invite code or the group's link. Each member has one of three roles: owner, admin or member. Only admins define the group's projects so the list stays tidy.",
              ),
              tr(
                "حریم شخصی جدی گرفته شده است. اعضا فقط ثبت‌هایی را می‌بینند که داخل همان گروه انجام شده. ثبت شخصی تو هیچ‌وقت به گروه نمی‌رسد. اگر گروه را ببندند، آرشیو می‌شود و اگر خودت از گروه بروی، تاریخچه‌ی ثبت‌هایت نگه داشته می‌شود.",
                "Privacy is taken seriously. Members see only entries made inside that group. Your personal entries never reach the group. A deleted group is archived, and if you leave a group your entry history is kept.",
              ),
            ],
            bullets: [
              {
                title: tr("گفت‌وگوی تیم", "Team chat"),
                body: tr("هر گروه یک گفت‌وگوی داخلی دارد با پیام متنی و پیام صوتی کوتاه، فقط برای اعضای همان گروه. تعداد پیام‌های نخوانده کنار گروه نشان داده می‌شود.", "Each group has an internal chat with text and short voice messages, only for that group's members. The unread count shows next to the group."),
              },
              {
                title: tr("نمای هفته‌ی گروه", "The group's week"),
                body: tr("می‌بینی این هفته چند نفر فعال بوده‌اند و جمع زمان گروه چقدر شده است.", "You see how many members were active this week and the group's total time."),
              },
            ],
          },
          {
            title: tr("گزارش هفته، ماه و بازه‌ی دلخواه", "Weekly, monthly and custom-range reports"),
            bullets: [
              {
                title: tr("هفته از شنبه تا جمعه", "Week from Saturday to Friday"),
                body: tr("هفته‌ی کاری ایرانی را می‌بینی و بین هفته‌ها جابه‌جا می‌شوی.", "You see the Iranian work week and move between weeks."),
              },
              {
                title: tr("ماه شمسی", "Jalali month"),
                body: tr("جمع هر ماه جلالی، مثلا برای صورت‌حساب پایان ماه، یک‌جا حساب شده است.", "Each Jalali month's total is calculated in one place, handy for month-end invoices."),
              },
              {
                title: tr("بازه‌ی دلخواه", "Any date range"),
                body: tr("شروع و پایان را خودت می‌گذاری، مثلا یک پروژه‌ی سه‌هفته‌ای.", "You choose start and end yourself, for example a three-week project."),
              },
              {
                title: tr("شخصی یا گروهی", "Personal or group"),
                body: tr("همان گزارش را یا برای خودت می‌گیری یا برای کل گروه، با تفکیک روز، پروژه و عضو.", "You get the same report for yourself or for the whole group, split by day, project and member."),
              },
            ],
          },
          {
            title: tr("خروجی اکسل، گوگل شیت و گوگل داکس", "Excel, Google Sheets and Google Docs export"),
            paragraphs: [
              tr(
                "گزارش فقط برای نگاه کردن نیست. با یک دکمه فایل اکسل می‌گیری و برای کارفرما می‌فرستی. اگر ترجیح می‌دهی با گوگل کار کنی، حساب گوگلت را وصل می‌کنی و گزارش مستقیم در گوگل شیت یا گوگل داکس ساخته می‌شود. دسترسی گوگل فقط به فایلی است که خود برنامه می‌سازد و هیچ توکنی ذخیره نمی‌شود.",
                "A report isn't only for viewing. One button gives you an Excel file to send to your client. If you prefer Google, connect your Google account and the report is created directly as a Google Sheet or Google Doc. Google access is limited to the file the app creates and no token is stored.",
              ),
              tr(
                "اگر اتصال گوگل برایت فعال نباشد، همان دکمه‌ها یک فایل ورد یا اکسل ساده می‌دهند و کار نمی‌ماند.",
                "If the Google connection isn't active for you, the same buttons give a plain Word or Excel file so you're never stuck.",
              ),
            ],
          },
          {
            title: tr("هدف روزانه و اتصال به روتین", "Daily goal and the link to your routine"),
            paragraphs: [
              tr(
                "می‌توانی برای خودت هدف روزانه بگذاری، مثلا چهار ساعت کار عمیق، و حلقه‌ی صفحه‌ی امروز نشان می‌دهد چقدر مانده است. بدون هدف هم فقط جمع امروز دیده می‌شود.",
                "You can set a personal daily goal, say four hours of deep work, and the today page ring shows how much is left. Without a goal you simply see today's total.",
              ),
              tr(
                `برنامه‌های امروز روتینت در تایم شیت هم هستند. کافی است کنار هر برنامه تایمر را بزنی تا ساعتش ثبت شود. عدد ساعت ثبت‌شده‌ی هفته هم در آنالیز هفتگی ${BRAND_FA} می‌آید.`,
                `Today's routine programs also appear in the timesheet. Just press the timer next to one to log its hours. The week's logged hours also show in the ${brand} weekly analysis.`,
              ),
            ],
          },
          {
            title: tr("چند توصیه برای ثبت زمان بدون خسته شدن", "Tips for logging time without burning out"),
            bullets: [
              {
                title: tr("1. عادتش کن، نه پروژه", "1. Make it a habit, not a project"),
                body: tr("تایمر را همان لحظه‌ی نشستن پشت کار بزن. بعدا از حافظه نوشتن همیشه نادقیق است.", "Press the timer the moment you sit down to work. Writing from memory later is always inaccurate."),
              },
              {
                title: tr("2. اسم ثبت‌ها کوتاه و ثابت باشد", "2. Keep entry names short and consistent"),
                body: tr("اگر هر بار اسم متفاوتی بنویسی، گزارش آخر ماه خواناتر نمی‌شود.", "Writing a different name each time won't make the month-end report any clearer."),
              },
              {
                title: tr("3. آخر هفته گزارش را نگاه کن", "3. Look at the report at week's end"),
                body: tr("پنج دقیقه نگاه به گزارش نشان می‌دهد کدام کار بیشتر از انتظارت زمان خورده.", "Five minutes with the report shows which task took longer than you expected."),
              },
            ],
          },
        ]}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره تایم شیت و ثبت ساعت کاری", "Frequently asked questions about timesheets and work hours")}
        related={[
          {
            href: "/daily-planner",
            label: tr("برنامه‌ریزی روزانه", "Daily planner"),
            note: tr("کارهای امروز را با ساعت بچین.", "Arrange today's tasks with times."),
          },
          {
            href: "/weekly-planner",
            label: tr("برنامه‌ریزی هفتگی", "Weekly planner"),
            note: tr("جدول هفته‌ات را با تقویم شمسی ببین.", "See your week table with the Jalali calendar."),
          },
          {
            href: "/todo-list",
            label: tr("لیست کارهای روزانه", "Daily to-do list"),
            note: tr("چک لیست و کارهای تکرارشونده.", "Checklists and recurring tasks."),
          },
          {
            href: "/blog/pomodoro-technique",
            label: tr("تکنیک پومودورو", "The Pomodoro technique"),
            note: tr("کار را در بازه‌های متمرکز انجام بده.", "Work in focused intervals."),
          },
          {
            href: "/blog/time-management-techniques",
            label: tr("تکنیک‌های مدیریت زمان", "Time management techniques"),
            note: tr("روش‌هایی که واقعا جواب می‌دهند.", "Methods that actually work."),
          },
        ]}
      />
    </>
  );
}
