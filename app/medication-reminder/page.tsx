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
      `یادآور دارو و اپ یادآوری مصرف قرص | ${BRAND_FA}`,
      `Medication reminder app and pill tracker | ${brand}`,
    ),
    description: tr(
      `یادآور مصرف دارو و قرص در ${BRAND_FA}: ساعت اولین نوبت، چند بار در روز، دوره‌ی دلخواه یا ادامه‌دار، اعلان و تیک نوبت‌ها در برنامه‌ی امروز.`,
      `A medication and pill reminder in ${brand}: first dose time, times per day, a set course or ongoing, notifications and dose ticks in today's list.`,
    ),
    path: "/medication-reminder",
    keywords: tr(
      "یادآور دارو|یادآوری دارو|اپ یادآور دارو|اپلیکیشن یادآوری دارو|اپ یادآوری قرص|یادآور قرص|یادآوری مصرف قرص|یادآور مصرف دارو|برنامه مصرف دارو|جدول مصرف دارو|برنامه یادآوری دارو|یادآوری ساعت دارو|اپ مصرف به موقع دارو|اپ دارو|اپ یادآور قرص فارسی|تقویم دارو|برنامه ریزی مصرف دارو|یادآور دارو برای سالمندان|یادآور آنتی بیوتیک|یادآور ویتامین",
      "medication reminder app|pill reminder|medicine reminder|medication tracker|drug schedule app|Persian medication reminder|vitamin reminder|antibiotic reminder",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr(`یادآور دارو در ${BRAND_FA}`, `Medication reminder in ${brand}`),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("بهترین اپ یادآور دارو و قرص کدام است؟", "What is the best medication and pill reminder app?"),
      a: tr(
        `اپی که دارو را به بقیه‌ی برنامه‌ی روزت وصل کند، چون جدا از زندگی روزمره فراموش می‌شود. در ${BRAND_FA} نوبت‌های دارو داخل همان لیست «برنامه‌های امروز» می‌آیند و به‌علاوه اعلان هم می‌گیری.`,
        `One that ties medicine into the rest of your day, since anything separate from daily life gets forgotten. In ${brand} dose times appear in the same “today's programs” list and you also get notifications.`,
      ),
    },
    {
      q: tr("چطور یادآور مصرف دارو بسازم؟", "How do I create a medication reminder?"),
      a: tr(
        "اسم دارو را می‌نویسی، می‌گویی روزی چند بار مصرف می‌شود، ساعت اولین نوبت را می‌گذاری و تاریخ شروع را انتخاب می‌کنی. اگر دوره‌ی مشخص دارد تعداد روز را می‌نویسی، وگرنه خالی می‌گذاری تا ادامه‌دار باشد.",
        "Enter the medicine name, how many times a day, the first dose time and a start date. If it has a set course, enter the number of days; otherwise leave it blank to make it ongoing.",
      ),
    },
    {
      q: tr("وقتی می‌گویم روزی چهار بار، ساعت‌ها چطور تعیین می‌شود؟", "If I say four times a day, how are the times set?"),
      a: tr(
        "بازه‌ی بیست‌وچهار ساعته بین نوبت‌ها مساوی تقسیم می‌شود. چهار بار یعنی هر شش ساعت و از ساعت اولین نوبت شروع می‌شود، مثلا هشت صبح، دو بعدازظهر، هشت شب و دو بامداد.",
        "The twenty-four hour span is split evenly between doses. Four times means every six hours starting from the first dose, for example 8 am, 2 pm, 8 pm and 2 am.",
      ),
    },
    {
      q: tr("دارویی که دوره ندارد را هم می‌شود ثبت کرد؟", "Can I log a medicine with no set course?"),
      a: tr(
        "بله. برای قرص‌هایی که مدت مشخصی ندارند، مثل مکمل‌ها یا داروهایی که پزشکت ادامه‌دار تجویز کرده، فیلد تعداد روز را خالی بگذار. تا وقتی خودت دارو را متوقف یا حذف نکنی ادامه پیدا می‌کند.",
        "Yes. For pills with no fixed duration, such as supplements or medicines your doctor prescribed ongoing, leave the days field empty. It continues until you stop or delete it.",
      ),
    },
    {
      q: tr("آیا برای هر دارو اعلان می‌فرستد؟", "Does it send a notification for each medicine?"),
      a: tr(
        "اعلان هر دارو جدا قابل روشن و خاموش شدن است. اگر خاموشش کنی، دارو در فهرست می‌ماند ولی یادآوری نمی‌فرستد.",
        "Notifications can be switched on and off per medicine. If you turn one off, the medicine stays in the list but sends no reminder.",
      ),
    },
    {
      q: tr("نوبت‌های دارو را کجا تیک می‌زنم؟", "Where do I tick my doses?"),
      a: tr(
        "در «برنامه‌های امروز» داشبورد، میان بقیه‌ی برنامه‌ها به ترتیب ساعت. هر نوبت یک تیک و یک آیکون قرص دارد. تیک دارو روی درصد تکمیل روتین و استریکت اثر نمی‌گذارد.",
        "In the dashboard's “today's programs”, among your other programs and in time order. Each dose has a tick and a pill icon. Dose ticks don't affect your routine completion or streak.",
      ),
    },
    {
      q: tr("آیا اپ به من می‌گوید چه دارویی بخورم یا چقدر؟", "Does the app tell me what medicine to take or how much?"),
      a: tr(
        `نه. ${BRAND_FA} فقط یادآور است و توصیه‌ی پزشکی نمی‌دهد. نام دارو، تعداد دفعات و مدت را خودت مطابق نسخه‌ی پزشک یا داروساز وارد می‌کنی.`,
        `No. ${brand} is only a reminder and gives no medical advice. You enter the name, frequency and duration yourself according to your doctor's or pharmacist's instructions.`,
      ),
    },
    {
      q: tr("می‌توانم یادداشت مثل «بعد از غذا» اضافه کنم؟", "Can I add a note like “after meals”?"),
      a: tr(
        "بله، هر دارو یک یادداشت اختیاری دارد که می‌توانی توضیحاتی مثل «بعد از غذا» یا «با آب فراوان» را همان‌جا بنویسی.",
        "Yes, each medicine has an optional note where you can write things like “after meals” or “with plenty of water”.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("روتین روزانه", "Daily routine"), path: "/routine" },
    { name: tr("یادآور دارو", "Medication reminder"), path: "/medication-reminder" },
  ];
  return { faqs, breadcrumb, brand };
}

export default function MedicationReminderPage() {
  const { faqs, breadcrumb: BREADCRUMB, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbJsonLd(BREADCRUMB), faqJsonLd(faqs)]) }}
      />
      <SeoLanding
        articles={relatedArticlesFor("/medication-reminder")}
        breadcrumb={BREADCRUMB}
        h1={tr(
          `یادآور دارو و قرص در ${BRAND_FA}: برنامه‌ی مصرف دارو با اعلان`,
          `Medication and pill reminder in ${brand}: a dose schedule with notifications`,
        )}
        lead={tr(
          `فراموش کردن یک نوبت قرص خیلی راحت‌تر از آن است که فکر می‌کنیم، مخصوصا وقتی دارو چند بار در روز مصرف می‌شود یا دوره‌اش طولانی است. یادآور دارو در ${BRAND_FA} ساعت نوبت‌ها را خودکار حساب می‌کند، اعلان می‌فرستد و نوبت‌ها را میان برنامه‌های امروزت نشان می‌دهد. توجه: این ابزار فقط یادآور است و جای توصیه‌ی پزشک را نمی‌گیرد.`,
          `Forgetting a dose is far easier than we think, especially when a medicine is taken several times a day or for a long course. The medication reminder in ${brand} calculates dose times automatically, sends notifications and shows doses among today's programs. Note: this is only a reminder and does not replace your doctor's advice.`,
        )}
        sections={[
          {
            title: tr("چرا یادآور برای دارو مهم است؟", "Why does a medication reminder matter?"),
            paragraphs: [
              tr(
                "دارو معمولا با یک روتین مشخص گرفته می‌شود و هر نوبت جا بماند، برنامه به هم می‌خورد. دلیل فراموشی هم بی‌مسئولیتی نیست. ذهن ما با کارهای بی‌شمار دیگر پر است و مصرف قرص فقط یکی از آن‌هاست.",
                "Medicine is usually taken on a set routine, and every missed dose disrupts it. Forgetting isn't irresponsibility. Our minds are busy with countless other things and taking a pill is just one of them.",
              ),
              tr(
                "راه‌حل ساده این است که یادآوری را از حافظه‌ات بیرون بیاوری و به یک سیستم بسپاری، بعد هر بار که دارو را خوردی یک تیک بزنی تا مطمئن شوی دو بار نمی‌خوری یا جا نمی‌اندازی. تصمیم درباره‌ی نوع و مقدار دارو هم همیشه با پزشک یا داروساز است.",
                "The simple fix is to move reminding out of your memory into a system and tick each dose so you know you neither doubled up nor skipped. Decisions about the type and amount of medicine always belong to your doctor or pharmacist.",
              ),
            ],
          },
          {
            title: tr(`دارو را در ${BRAND_FA} چطور تعریف کنیم؟`, `How do I add a medicine in ${brand}?`),
            bullets: [
              {
                title: tr("نام و یادداشت", "Name and note"),
                body: tr("نام دارو را می‌نویسی و در صورت نیاز یک یادداشت کوتاه مثل «بعد از غذا» می‌گذاری.", "You type the medicine name and, if needed, a short note such as “after meals”."),
              },
              {
                title: tr("تعداد دفعات در روز", "Times per day"),
                body: tr("از یک تا دوازده بار در روز را می‌توانی انتخاب کنی. فاصله‌ی نوبت‌ها خودکار مساوی تقسیم می‌شود، مثلا سه بار یعنی هر هشت ساعت.", "You can choose from one to twelve times a day. The gaps are split evenly, so three times means every eight hours."),
              },
              {
                title: tr("ساعت اولین نوبت", "First dose time"),
                body: tr("فقط ساعت نوبت اول را می‌گویی و بقیه‌ی ساعت‌های روز از روی آن حساب می‌شوند.", "You give only the first dose time and the rest of the day's times are calculated from it."),
              },
              {
                title: tr("تاریخ شروع و مدت دوره", "Start date and course length"),
                body: tr("برای آنتی‌بیوتیک و داروهای دوره‌دار تعداد روز را می‌گذاری. برای مکمل‌ها و داروهای ادامه‌دار خالی بگذار تا بدون پایان بماند.", "For antibiotics and other courses, set the number of days. For supplements and ongoing medicines leave it empty so it has no end."),
              },
              {
                title: tr("روشن یا خاموش بودن اعلان", "Notifications on or off"),
                body: tr("اعلان هر دارو جداست و دارو بدون اعلان هم می‌تواند در فهرست بماند.", "Notifications are per medicine, and a medicine can stay in the list without one."),
              },
            ],
          },
          {
            title: tr("نوبت‌های دارو داخل برنامه‌ی امروز", "Doses inside today's plan"),
            paragraphs: [
              tr(
                "جدا بودن یادآور دارو از بقیه‌ی برنامه‌ات یعنی یک جای دیگر که باید یادت باشد نگاهش کنی. برای همین نوبت‌های امروز در لیست «برنامه‌های امروز» داشبورد میان کارها به ترتیب ساعت می‌آیند. هر کدام یک آیکون قرص و یک تیک دارند.",
                "A reminder separate from your plan is one more place you must remember to check. That is why today's doses sit in the dashboard's “today's programs” list among your tasks in time order. Each one has a pill icon and a tick.",
              ),
              tr(
                "تیک دارو جدا ذخیره می‌شود و روی درصد تکمیل روتین و استریک اثر ندارد، چون ممکن است روز بیماری‌ات کارهای دیگر را انجام نداده باشی ولی دارویت را سر وقت خورده باشی و این دو را قاطی نمی‌کنیم. اگر نمی‌خواهی دارو در لیستت دیده شود، از تنظیمات نمایش داشبورد خاموشش می‌کنی.",
                "Dose ticks are stored separately and don't affect routine completion or streak, because on a sick day you may skip other tasks but still take your medicine on time, and we don't mix the two. If you don't want medicines in your list, turn them off in the dashboard display settings.",
              ),
            ],
          },
          {
            title: tr("ویرایش، توقف و حذف دارو", "Editing, stopping and deleting a medicine"),
            bullets: [
              {
                title: tr("ویرایش", "Editing"),
                body: tr("اگر پزشک ساعت یا تعداد دفعات را عوض کرد، همان دارو را ویرایش می‌کنی و برنامه‌ی نوبت‌ها دوباره حساب می‌شود.", "If your doctor changes the time or frequency, you edit the same medicine and the dose schedule is recalculated."),
              },
              {
                title: tr("اتمام دوره", "End of a course"),
                body: tr("وقتی تعداد روز دوره تمام شود، نوبت‌ها از لیست امروز کنار می‌روند و لازم نیست چیزی را دستی پاک کنی.", "When the course days run out, doses leave today's list and you don't have to delete anything by hand."),
              },
              {
                title: tr("حذف", "Deleting"),
                body: tr("دارویی که دیگر لازم نداری را از بخش مدیریت داروها حذف می‌کنی.", "A medicine you no longer need can be removed from the medication management section."),
              },
            ],
          },
          {
            title: tr("برای چه کسانی مفید است؟", "Who is it useful for?"),
            bullets: [
              {
                title: tr("دوره‌ی کوتاه آنتی‌بیوتیک و درمان‌های چندروزه", "Short antibiotic courses and multi-day treatments"),
                body: tr("وقتی نوبت‌ها پشت سر هم‌اند و دقیق بودن مهم است.", "When doses are back to back and being on time matters."),
              },
              {
                title: tr("مکمل و ویتامین روزانه", "Daily supplements and vitamins"),
                body: tr("چیزهایی که مهم‌اند ولی راحت از یادمان می‌روند.", "Things that matter but are easy to forget."),
              },
              {
                title: tr("مراقبت از والدین", "Looking after parents"),
                body: tr("اگر خودت برنامه‌ی دارو را برای والدین می‌چینی، یک جدول مشخص داری. هر کس روی حساب خودش کار می‌کند.", "If you set up a medicine plan for your parents, you get a clear table. Each person works on their own account."),
              },
              {
                title: tr("کسی که روتین سالم می‌سازد", "Someone building a healthy routine"),
                body: tr("دارو، خواب و ورزش در یک برنامه کنار هم باشند.", "Medicine, sleep and exercise sitting together in one plan."),
              },
            ],
          },
          {
            title: tr("اطلاعات دارویی شما کجا می‌ماند؟", "Where does your medicine data stay?"),
            paragraphs: [
              tr(
                `فهرست داروها بخشی از حساب خودت است و دیگران آن را نمی‌بینند. ${BRAND_FA} هیچ‌وقت نمی‌گوید چه دارویی مصرف کنی و هیچ تشخیص یا دستور پزشکی نمی‌دهد. اگر عارضه‌ای داشتی یا شک کردی، با پزشک یا داروساز مشورت کن.`,
                `Your medicine list is part of your own account and others can't see it. ${brand} never tells you what to take and gives no diagnosis or medical orders. If you have a side effect or any doubt, consult your doctor or pharmacist.`,
              ),
            ],
          },
        ]}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره یادآور دارو و قرص", "Frequently asked questions about medication reminders")}
        related={[
          {
            href: "/routine",
            label: tr("روتین روزانه", "Daily routine"),
            note: tr("دارو را کنار بقیه‌ی برنامه‌هایت بچین.", "Place medicine alongside your other programs."),
          },
          {
            href: "/todo-list",
            label: tr("لیست کارهای روزانه", "Daily to-do list"),
            note: tr("چک لیست و کارهای تکرارشونده.", "Checklists and recurring tasks."),
          },
          {
            href: "/sleep-tracker",
            label: tr("ردیاب خواب", "Sleep tracker"),
            note: tr("خواب و دارو کنار هم در یک اپ.", "Sleep and medicine together in one app."),
          },
          {
            href: "/habit-tracker",
            label: tr("پیگیری عادت‌ها", "Habit tracking"),
            note: tr("تیک روزانه و استریک.", "Daily ticks and streaks."),
          },
          {
            href: "/blog/how-to-build-a-daily-routine",
            label: tr("ساخت روتین روزانه", "Building a daily routine"),
            note: tr("راهنمای قدم‌به‌قدم برای یک روتین پایدار.", "A step-by-step guide to a lasting routine."),
          },
        ]}
      />
    </>
  );
}
