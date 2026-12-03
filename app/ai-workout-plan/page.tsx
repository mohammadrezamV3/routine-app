import type { Metadata } from "next";
import { relatedArticlesFor } from "@/lib/landingArticles";
import { SeoLanding, type SeoFaq } from "@/components/SeoLanding";
import { BRAND_FA, brandName } from "@/lib/brand";
import { tr } from "@/lib/i18n";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";

const PATH = "/ai-workout-plan";

export function generateMetadata(): Metadata {
  const brand = brandName();
  return pageMetadata({
    title: tr(
      `برنامه ورزشی با هوش مصنوعی | تمرین در خانه و باشگاه | ${BRAND_FA}`,
      `AI workout plan generator | Home and gym training | ${brand}`,
    ),
    description: tr(
      "برنامه تمرینی هوشمند برای خانه یا باشگاه: هدفت را با جمله‌ی خودت بنویس تا هوش مصنوعی برنامه هفتگی بسازد. 7 روز آزمایشی رایگان، با توضیح حدود و محدودیت‌ها.",
      "A smart training plan for home or gym: write your goal in your own words and AI builds a weekly plan. 7-day free trial, with its limits explained honestly.",
    ),
    path: PATH,
    keywords: tr(
      "برنامه ورزشی با هوش مصنوعی|برنامه بدنسازی با هوش مصنوعی|برنامه تمرینی هوشمند|برنامه ورزشی رایگان با هوش مصنوعی|برنامه تمرین در خانه|برنامه ورزشی در خانه|برنامه تمرینی خانگی|ساخت برنامه ورزشی|برنامه ورزشی شخصی|برنامه ساز ورزشی|برنامه ورزشی آنلاین|هوش مصنوعی برای ورزش|برنامه تمرینی هفتگی|برنامه ورزشی رایگان|برنامه تمرین بدون وسیله|برنامه ورزشی با وزن بدن|ورزش در خانه برای مبتدی|برنامه تمرینی اختصاصی|مربی هوش مصنوعی|workout plan AI",
      "AI workout plan|AI workout generator|smart training plan|free AI workout plan|home workout plan|personalised workout plan|workout planner app|bodyweight workout plan|AI personal trainer|weekly training plan",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr(`برنامه ورزشی با هوش مصنوعی | ${BRAND_FA}`, `AI workout plan | ${brand}`),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("برنامه ورزشی با هوش مصنوعی چطور ساخته می‌شود؟", "How is an AI workout plan built?"),
      a: tr(
        `قد و وزن، هدفی که با جمله‌ی خودت می‌نویسی، چندمین ماه تمرینت، محل تمرین (خانه یا باشگاه)، روزهای هفته و سطحت را وارد می‌کنی. ${BRAND_FA} این‌ها را به هوش مصنوعی می‌دهد و یک برنامه‌ی هفتگی روی همان روزها می‌چیند.`,
        `You enter height and weight, a goal in your own words, which month of training you are in, where you train (home or gym), your weekdays and your level. ${brand} passes these to the AI, which lays a weekly plan on exactly those days.`,
      ),
    },
    {
      q: tr("برنامه تمرین در خانه بدون وسیله هم می‌سازد؟", "Can it build a home plan with no equipment?"),
      a: tr(
        "محل تمرین را «خانه» بگذار تا برنامه از حرکاتی ساخته شود که به وسیله‌ی کمتری نیاز دارند. اگر وسیله‌ی خاصی داری یا فقط با وزن بدن کار می‌کنی، می‌توانی در توضیح اضافه بنویسی.",
        "Set the place to “home” so the plan uses exercises needing less equipment. If you have specific equipment or only train with bodyweight, say so in the extra notes.",
      ),
    },
    {
      q: tr("برنامه ورزشی رایگان با هوش مصنوعی واقعا رایگان است؟", "Is the free AI workout plan really free?"),
      a: tr(
        "هر حساب تازه 7 روز دسترسی آزمایشی به بخش بدنسازی دارد، با استفاده‌ی محدود از هوش مصنوعی. بعد از آن بخش بدنسازی اشتراکی است و جزئیات و قیمت در صفحه‌ی پلن‌ها آمده است. ماشین‌حساب‌های ماکرو و پروتئین همین سایت کاملا رایگان‌اند.",
        "Every new account gets a 7-day trial of the workout section with limited AI use. After that the workout section is subscription-based, with details and prices on the plans page. The macro and protein calculators on this site are fully free.",
      ),
    },
    {
      q: tr("آیا هوش مصنوعی جای مربی را می‌گیرد؟", "Does AI replace a coach?"),
      a: tr(
        "نه. هوش مصنوعی یک برنامه‌ی منطقی بر اساس اصول شناخته‌شده‌ی تمرین مقاومتی پیشنهاد می‌دهد، ولی فرم اجرای تو را نمی‌بیند و به‌جای معاینه‌ی پزشکی نیست. اگر اجرای حرکات برایت سخت است، از یک مربی حضوری کمک بگیر.",
        "No. The AI proposes a sensible plan based on well-known resistance training principles, but it cannot see your form and is not a medical examination. If you struggle with technique, get help from an in-person coach.",
      ),
    },
    {
      q: tr("اگر آسیب یا محدودیت جسمی داشته باشم چه؟", "What if I have an injury or physical limitation?"),
      a: tr(
        "می‌توانی محدودیتت را بنویسی تا حرکات پرفشار و پرضربه با نسخه‌ی ملایم‌تر جایگزین شوند. ولی این جای نظر پزشک یا فیزیوتراپ را نمی‌گیرد؛ با درد، بیماری قلبی، فشار خون یا آسیب جدی، قبل از شروع با پزشک مشورت کن.",
        "You can describe your limitation so high-stress and high-impact moves are swapped for gentler versions. This does not replace a doctor or physiotherapist; with pain, heart disease, high blood pressure or a serious injury, consult a doctor before starting.",
      ),
    },
    {
      q: tr("اگر هدفم غیرواقعی باشد چه می‌شود؟", "What happens if my goal is unrealistic?"),
      a: tr(
        "قبل از ساخت، هوش مصنوعی منطقی بودن خواسته را بررسی می‌کند. مثلا اگر چیزی بخواهی که در بازه‌ی زمانی ممکن نیست، به‌جای ساختن برنامه‌ی گمراه‌کننده توضیح می‌دهد و می‌توانی هدفت را اصلاح کنی. هیچ برنامه‌ای نتیجه‌ی مشخص را تضمین نمی‌کند.",
        "Before building, the AI checks whether the request is reasonable. If you ask for something not possible in the time frame, it explains instead of producing a misleading plan and you can revise your goal. No plan guarantees a specific result.",
      ),
    },
    {
      q: tr("می‌شود برنامه را بعد از ساخته شدن تغییر داد؟", "Can I change the plan after it is built?"),
      a: tr(
        "بله. برنامه را ویرایش می‌کنی و می‌توانی به‌جای هر حرکت یک جایگزین بگذاری. اگر برنامه‌ای را حذف کنی فقط غیرفعال می‌شود و تاریخچه‌ی تمرین‌هایت می‌ماند. اگر ترجیح می‌دهی، برنامه را دستی هم می‌توانی بسازی.",
        "Yes. You can edit the plan and swap any exercise for a substitute. Deleting a plan only deactivates it and your training history stays. If you prefer, you can also build a plan manually.",
      ),
    },
    {
      q: tr("فرقش با برنامه‌های آماده‌ی اینترنتی چیست؟", "How is it different from ready-made plans online?"),
      a: tr(
        "برنامه‌ی آماده برای همه یکی است، ولی اینجا سطح، هدف، محل تمرین و روزهای واقعی تو در نظر گرفته می‌شود. در عوض یک برنامه‌ی آماده و آزموده‌شده مثل مقاله‌های نمونه‌ی 3 یا 4 روزه هم انتخاب خوبی برای شروع است.",
        "A ready-made plan is the same for everyone, while here your level, goal, training place and real days are taken into account. Even so, a tried-and-tested sample plan such as the 3 or 4 day articles is a fine place to start.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("برنامه بدنسازی", "Workout plan"), path: "/bodybuilding-program" },
    { name: tr("برنامه ورزشی با هوش مصنوعی", "AI workout plan"), path: PATH },
  ];
  return { faqs, breadcrumb, brand };
}

export default function AiWorkoutPlanPage() {
  const { faqs, breadcrumb, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbJsonLd(breadcrumb), faqJsonLd(faqs)]) }}
      />
      <SeoLanding
        articles={relatedArticlesFor(PATH)}
        breadcrumb={breadcrumb}
        h1={tr(
          `برنامه ورزشی با هوش مصنوعی برای خانه و باشگاه در ${BRAND_FA}`,
          `AI workout plan for home and gym in ${brand}`,
        )}
        lead={tr(
          `نمی‌دانی از کجا شروع کنی یا برنامه‌های آماده به وقت و وسایل تو نمی‌خورند؟ در ${BRAND_FA} هدفت را با جمله‌ی خودت می‌نویسی و هوش مصنوعی یک برنامه‌ی هفتگی برای خانه یا باشگاه می‌چیند. این صفحه صادقانه می‌گوید این برنامه چطور ساخته می‌شود، چه کاری از آن برمی‌آید و چه کاری نه.`,
          `Not sure where to start, or ready-made plans do not fit your time and equipment? In ${brand} you write your goal in your own words and AI lays out a weekly plan for home or gym. This page tells honestly how the plan is built, what it can do and what it cannot.`,
        )}
        ctaNote={tr("7 روز آزمایشی رایگان", "7 days free trial")}
        sections={[
          {
            title: tr("برنامه ورزشی هوشمند یعنی چه؟", "What does a smart workout plan mean?"),
            paragraphs: [
              tr(
                "برنامه‌ی هوشمند یعنی برنامه‌ای که از روی ورودی‌های خودت ساخته شده، نه یک قالب یکسان برای همه. هوش مصنوعی در اینجا یک ابزار برنامه‌ریزی است: هدف و شرایطت را می‌خواند و بر اساس اصول شناخته‌شده‌ی تمرین مقاومتی، حرکات و روزها را می‌چیند.",
                "A smart plan is one built from your own inputs, not a template identical for everyone. Here AI is a planning tool: it reads your goal and situation and arranges exercises and days using well-known resistance training principles.",
              ),
              tr(
                "اگر دنبال توضیح کامل اصول یک برنامه‌ی بدنسازی و مسیرهای قدرت، حجم، کات و استقامت هستی، صفحه‌ی برنامه بدنسازی آریون آن را کامل توضیح داده است. این صفحه روی ساخت برنامه با هوش مصنوعی، تمرین در خانه و شروع رایگان تمرکز دارد.",
                "If you want a full explanation of the principles of a bodybuilding program and the strength, muscle gain, cutting and endurance paths, the Arion bodybuilding program page covers it. This page focuses on AI-built plans, home training and starting free.",
              ),
            ],
          },
          {
            title: tr("ساخت برنامه در چند قدم", "Building a plan in a few steps"),
            bullets: [
              { title: tr("1. قد و وزن", "1. Height and weight"), body: tr("برای تنظیم حجم و شدت متناسب با بدن تو.", "To fit volume and intensity to your body.") },
              { title: tr("2. هدف با متن آزاد", "2. Goal in free text"), body: tr("مثلا «می‌خواهم حجم بگیرم» یا «می‌خواهم فقط در خانه چربی کم کنم». لازم نیست از فهرست ثابت انتخاب کنی.", "For example “I want to build muscle” or “I want to lose fat training only at home”. You do not pick from a fixed list.") },
              { title: tr("3. ماه تمرین و سطح", "3. Training month and level"), body: tr("برنامه‌ی ماه اول با ماه دوازدهم فرق دارد؛ مبتدی، متوسط یا پیشرفته انتخاب می‌کنی.", "A plan for month one differs from month twelve; you choose beginner, intermediate or advanced.") },
              { title: tr("4. خانه یا باشگاه و روزها", "4. Home or gym, and days"), body: tr("محل تمرین و روزهایی که واقعا وقت داری. برنامه دقیقا روی همان روزها می‌نشیند.", "Where you train and the days you really have time. The plan sits exactly on those days.") },
              { title: tr("5. گزینه‌های اختیاری", "5. Optional settings"), body: tr("انتخاب عضله‌ی هر روز، توضیح اضافه و محدودیت جسمی. اگر تقسیم عضلات را خودت انتخاب کنی، پیش از ساخت بررسی می‌شود.", "Choosing the muscles for each day, extra notes and a physical limitation. If you choose your own muscle split, it is checked before building.") },
            ],
          },
          {
            title: tr("برنامه تمرین در خانه با آریون", "Home training plans in Arion"),
            paragraphs: [
              tr(
                "تمرین در خانه با وزن بدن، کش یا دمبل‌های سبک برای مبتدی‌ها شروع خوبی است. وقتی محل تمرین را «خانه» می‌گذاری، برنامه از حرکاتی ساخته می‌شود که به وسیله‌ی کمتری نیاز دارند. پیشرفت بدون وزنه با تکرار بیشتر، کنترل حرکت، مکث و استراحت کوتاه‌تر انجام می‌شود.",
                "Training at home with bodyweight, bands or light dumbbells is a good start for beginners. When you set the place to “home”, the plan is built from exercises needing less equipment. Without weights, you progress with more reps, controlled tempo, pauses and shorter rests.",
              ),
              tr(
                "اگر می‌خواهی قبل از ساخت برنامه یک نمونه‌ی آماده ببینی، مقاله‌ی برنامه بدنسازی در خانه بدون وسیله را بخوان.",
                "If you want to see a ready sample before building a plan, read the article on a home workout without equipment.",
              ),
            ],
          },
          {
            title: tr("هوش مصنوعی چه کاری می‌کند و چه کاری نه", "What the AI does and does not do"),
            bullets: [
              { title: tr("می‌کند: ساخت و چیدن برنامه", "Does: build and arrange the plan"), body: tr("حرکات، تقسیم عضلات و روزها را بر اساس ورودی‌هایت می‌چیند.", "Arranges exercises, muscle split and days from your inputs.") },
              { title: tr("می‌کند: بررسی منطقی بودن", "Does: sanity-check the request"), body: tr("خواسته‌ی غیرمنطقی را قبل از ساخت برنامه توضیح می‌دهد.", "Explains an unreasonable request before building a plan.") },
              { title: tr("نمی‌کند: دیدن فرم تو", "Does not: see your form"), body: tr("اجرای اشتباه را تشخیص نمی‌دهد؛ از آموزش هر حرکت در کاتالوگ استفاده کن و در صورت نیاز از مربی کمک بگیر.", "It cannot detect bad technique; use each exercise's tutorial in the catalogue and ask a coach if needed.") },
              { title: tr("نمی‌کند: تشخیص یا درمان", "Does not: diagnose or treat"), body: tr("جای پزشک و فیزیوتراپ نیست و نتیجه‌ی مشخصی را تضمین نمی‌کند.", "It is not a doctor or physiotherapist and guarantees no specific result.") },
            ],
          },
          {
            title: tr("بعد از ساخت برنامه چه کنیم؟", "After the plan is built"),
            bullets: [
              { title: tr("ثبت تمرین و اضافه‌بار", "Log and overload"), body: tr("وزنه و تکرار را ثبت کن و وقتی همه‌ی ست‌ها راحت شد، کم‌کم بار یا تکرار را بالا ببر.", "Log weight and reps and, once all sets feel easy, raise load or reps gradually.") },
              { title: tr("تغذیه همراه تمرین", "Nutrition alongside training"), body: tr("کالری و پروتئین را با ماشین‌حساب‌های رایگان ماکرو و پروتئین حساب کن.", "Work out calories and protein with the free macro and protein calculators.") },
              { title: tr("خواب و استراحت", "Sleep and rest"), body: tr("رشد در ریکاوری اتفاق می‌افتد؛ روز استراحت و خواب کافی را جدی بگیر.", "Growth happens during recovery; take rest days and enough sleep seriously.") },
              { title: tr("بازبینی ماهانه", "Monthly review"), body: tr("اگر چند هفته پیشرفتی ندیدی، برنامه یا تغذیه و خواب را بازبینی کن.", "If you see no progress for several weeks, review the plan, nutrition and sleep.") },
            ],
          },
        ]}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره برنامه ورزشی با هوش مصنوعی", "Frequently asked questions about AI workout plans")}
        related={[
          { href: "/bodybuilding-program", label: tr("برنامه بدنسازی آریون", "Arion bodybuilding program"), note: tr("اصول برنامه‌ی تمرینی و چهار مسیر قدرت، حجم، کات و استقامت.", "Training principles and the four paths: strength, muscle gain, cutting and endurance.") },
          { href: "/workout-tracker", label: tr("ثبت تمرین باشگاه", "Gym workout tracker"), note: tr("ست به ست ثبت کن و پیشرفتت را ببین.", "Log set by set and see your progress.") },
          { href: "/macro-calculator", label: tr("محاسبه ماکرو", "Macro calculator"), note: tr("پروتئین، کربوهیدرات و چربی هدفت را رایگان حساب کن.", "Calculate your protein, carbs and fat targets for free.") },
          { href: "/protein-calculator", label: tr("محاسبه پروتئین روزانه", "Daily protein calculator"), note: tr("بدان برای عضله‌سازی چقدر پروتئین لازم داری.", "Find out how much protein you need to build muscle.") },
          { href: "/blog/home-workout-no-equipment", label: tr("برنامه بدنسازی در خانه بدون وسیله", "Home workout without equipment"), note: tr("یک برنامه‌ی هفتگی نمونه برای تمرین در خانه.", "A sample weekly plan for training at home.") },
        ]}
      />
    </>
  );
}
