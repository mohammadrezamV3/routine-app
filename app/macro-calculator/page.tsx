import type { Metadata } from "next";
import { relatedArticlesFor } from "@/lib/landingArticles";
import { SeoToolPage, type ToolSection } from "@/components/SeoToolPage";
import { ToolMacroCalc } from "@/components/ToolMacroCalc";
import type { SeoFaq } from "@/components/SeoLanding";
import { BRAND_FA, brandName } from "@/lib/brand";
import { tr } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";
import { toolJsonLd } from "@/lib/toolSeo";

const PATH = "/macro-calculator";

export function generateMetadata(): Metadata {
  const brand = brandName();
  return pageMetadata({
    title: tr(
      `محاسبه ماکرو (پروتئین، کربوهیدرات و چربی) | ${BRAND_FA}`,
      `Free macro calculator (protein, carbs and fat) | ${brand}`,
    ),
    description: tr(
      "ماشین حساب رایگان ماکرو: با قد، وزن، سن و هدف، کالری روزانه و گرم پروتئین، کربوهیدرات و چربی را برای کاهش وزن، حفظ یا حجم ببین.",
      "Free macro calculator: enter height, weight, age and goal to get daily calories and grams of protein, carbs and fat for fat loss, maintenance or muscle gain.",
    ),
    path: PATH,
    keywords: tr(
      "محاسبه ماکرو|ماشین حساب ماکرو|محاسبه ماکرو غذایی|محاسبه پروتئین کربوهیدرات چربی|محاسبه ماکرو برای کاهش وزن|محاسبه ماکرو برای حجم|ماکرو برای چربی سوزی|ماکرو برای عضله سازی|ماکروها چیست|محاسبه ماکروی روزانه|نسبت ماکرو|درصد ماکرو|محاسبه ماکرو بدنسازی|محاسبه ماکرو رایگان|ماکرو نوترینت چیست|محاسبه کالری و ماکرو|ماکرو کات|ماکرو بالک|macro calculator",
      "macro calculator|macros calculator|protein carbs fat calculator|macros for weight loss|macros for muscle gain|daily macro calculator|macro split|how to calculate macros|free macro calculator",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr("محاسبه ماکرو (پروتئین، کربوهیدرات و چربی)", "Macro calculator (protein, carbs and fat)"),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("ماکرو چیست و چطور حساب می‌شود؟", "What are macros and how are they calculated?"),
      a: tr(
        "ماکرو یعنی درشت‌مغذی‌ها: پروتئین، کربوهیدرات و چربی. اول کالری روزانه را از سوخت‌وساز پایه، میزان فعالیت و هدف حساب می‌کنیم، بعد پروتئین را بر اساس وزن بدن، چربی را حدود 25 تا 30 درصد کالری و باقی را کربوهیدرات می‌گذاریم.",
        "Macros are the macronutrients: protein, carbohydrate and fat. First we work out daily calories from your basal metabolism, activity and goal, then set protein by body weight, fat at roughly 25 to 30 percent of calories and fill the rest with carbohydrate.",
      ),
    },
    {
      q: tr("ماکرو برای کاهش وزن چطور باشد؟", "What should my macros be for weight loss?"),
      a: tr(
        "کالری را حدود 20 درصد زیر نگهداری بگیر، پروتئین را بالاتر ببر (حدود 1.6 تا 2.4 گرم به‌ازای هر کیلو وزن) تا عضله حفظ شود و سیری بیشتر باشد، چربی را حدود 25 تا 30 درصد نگه دار و بقیه را کربوهیدرات کن. ماشین حساب بالا همین را برایت حساب می‌کند.",
        "Eat about 20 percent below maintenance, raise protein (about 1.6 to 2.4 g per kg of body weight) to protect muscle and keep you full, keep fat at about 25 to 30 percent and make the rest carbohydrate. The calculator above does exactly this for you.",
      ),
    },
    {
      q: tr("ماکرو برای حجم و عضله‌سازی چقدر است؟", "What are the macros for bulking and muscle gain?"),
      a: tr(
        "مازاد کوچک کالری (حدود 10 تا 15 درصد بالای نگهداری)، پروتئین حدود 1.6 تا 2.2 گرم به‌ازای هر کیلو و بقیه‌ی کالری عمدتا از کربوهیدرات که سوخت تمرین است. مازاد زیاد فقط چربی بیشتری اضافه می‌کند.",
        "A small calorie surplus (about 10 to 15 percent above maintenance), protein around 1.6 to 2.2 g per kg and most of the remaining calories from carbohydrate, which fuels training. A large surplus mostly adds extra fat.",
      ),
    },
    {
      q: tr("نسبت ماکرو ایده‌آل چیست؟", "What is the ideal macro ratio?"),
      a: tr(
        "یک نسبت جادویی برای همه وجود ندارد. بازه‌های پذیرفته‌شده برای بزرگسالان تقریبا 45 تا 65 درصد کربوهیدرات، 20 تا 35 درصد چربی و 10 تا 35 درصد پروتئین است، ولی کسی که ورزش می‌کند معمولا پروتئین را بالاتر و کربوهیدرات را متناسب با تمرین تنظیم می‌کند.",
        "There is no single magic ratio. Accepted adult ranges are roughly 45 to 65 percent carbohydrate, 20 to 35 percent fat and 10 to 35 percent protein, but people who train usually push protein higher and set carbohydrate to match training.",
      ),
    },
    {
      q: tr("آیا باید ماکرو را هر روز دقیقا رعایت کنم؟", "Do I have to hit my macros exactly every day?"),
      a: tr(
        "نه. اگر کالری و پروتئین را در بیشتر روزها نزدیک هدف نگه داری، چند گرم کم و زیاد در کربوهیدرات و چربی اهمیت چندانی ندارد. به میانگین هفته نگاه کن، نه یک روز.",
        "No. If calories and protein land near target on most days, a few grams more or less of carbohydrate and fat matter little. Look at the weekly average, not a single day.",
      ),
    },
    {
      q: tr("بعد از محاسبه، ماکروها را چطور پیگیری کنم؟", "How do I track macros after calculating them?"),
      a: tr(
        `با یک کالری‌شمار که پروتئین، کربوهیدرات و چربی هر غذا را نشان بدهد. در ${BRAND_FA} می‌توانی غذاهای فارسی را جست‌وجو و ثبت کنی و جمع روزانه را با هدفت مقایسه کنی.`,
        `With a calorie counter that shows protein, carbohydrate and fat for each food. In ${brand} you can search and log Persian foods and compare the daily total with your target.`,
      ),
    },
    {
      q: tr("آیا شمردن ماکرو برای همه مناسب است؟", "Is counting macros right for everyone?"),
      a: tr(
        "برای بیشتر بزرگسالان سالم ایمن است، ولی اگر سابقه‌ی اختلال خوردن داری، باردار یا شیرده‌ای، بیماری کلیه، دیابت یا بیماری دیگری داری، قبل از شروع با پزشک یا متخصص تغذیه مشورت کن. برای زیر 18 سال این ماشین حساب مناسب نیست.",
        "It is safe for most healthy adults, but if you have a history of disordered eating, are pregnant or breastfeeding, or have kidney disease, diabetes or another condition, talk to a doctor or dietitian first. This calculator is not meant for people under 18.",
      ),
    },
    {
      q: tr("چرا مجموع کالری ماکروها با کالری هدف کمی فرق دارد؟", "Why do the macro calories differ slightly from the target?"),
      a: tr(
        "چون گرم هر ماکرو به عدد صحیح گرد می‌شود. این اختلاف چند کیلوکالری است و بی‌اهمیت.",
        "Because the grams of each macro are rounded to whole numbers. The difference is a few kilocalories and does not matter.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("محاسبه ماکرو", "Macro calculator"), path: PATH },
  ];
  const sections: ToolSection[] = [
    {
      title: tr("ماکرو (درشت‌مغذی) چیست؟", "What are macros (macronutrients)?"),
      paragraphs: [
        tr(
          "ماکروها سه گروه اصلی مواد مغذی‌اند که بدن برای انرژی و ساخت‌وساز لازم دارد: پروتئین، کربوهیدرات و چربی. هر گرم پروتئین و کربوهیدرات 4 کیلوکالری و هر گرم چربی 9 کیلوکالری انرژی دارد. پس دو رژیم با کالری یکسان می‌توانند ترکیب ماکروی بسیار متفاوتی داشته باشند.",
          "Macros are the three main nutrient groups the body needs for energy and building: protein, carbohydrate and fat. Each gram of protein and carbohydrate has 4 kcal and each gram of fat has 9 kcal. So two diets with the same calories can have very different macro mixes.",
        ),
        tr(
          "کالری تعیین می‌کند وزنت بالا یا پایین می‌رود؛ ماکرو تعیین می‌کند این تغییر بیشتر از عضله است یا چربی، سیر می‌مانی یا نه و انرژی تمرین داری یا نه. به همین دلیل کسانی که باشگاه می‌روند فقط به کالری بسنده نمی‌کنند.",
          "Calories decide whether your weight goes up or down; macros decide whether that change is mostly muscle or fat, whether you feel full and whether you have energy to train. That is why people who lift do not stop at calories alone.",
        ),
      ],
    },
    {
      title: tr("ماکرو چطور محاسبه می‌شود؟", "How are macros calculated?"),
      paragraphs: [
        tr(
          "مرحله‌ی اول کالری روزانه است: سوخت‌وساز پایه (BMR) با فرمول معتبر میفلین سنت ژئور حساب می‌شود، در ضریب فعالیت ضرب می‌شود و بر اساس هدف تنظیم می‌شود (حدود 20 درصد کمتر برای کاهش وزن و 15 درصد بیشتر برای افزایش). هدف هیچ‌وقت زیر BMR یا زیر حداقل ایمن رایج، یعنی 1200 برای زن و 1500 برای مرد، نمی‌رود.",
          "Step one is daily calories: basal metabolism (BMR) uses the well-validated Mifflin-St Jeor formula, is multiplied by an activity factor and adjusted for your goal (about 20 percent lower for fat loss and 15 percent higher for gain). The target never goes below your BMR or the common safe minimum, 1200 for women and 1500 for men.",
        ),
        tr(
          "مرحله‌ی دوم تقسیم ماکروهاست: ابتدا پروتئین بر اساس وزن بدن، بعد چربی حدود 27.5 درصد کالری (با کف 0.6 گرم به‌ازای هر کیلو) و آنچه می‌ماند کربوهیدرات.",
          "Step two is the split: protein first, by body weight, then fat at about 27.5 percent of calories (with a floor of 0.6 g per kg), and whatever remains is carbohydrate.",
        ),
      ],
      formula: "protein (g) = weight (kg) x (1.5 to 2.0)\nfat (g) = calories x 0.275 / 9\ncarbs (g) = (calories - protein x 4 - fat x 9) / 4",
    },
    {
      title: tr("ماکرو برای کاهش وزن، حفظ وزن و حجم", "Macros for fat loss, maintenance and gain"),
      bullets: [
        { title: tr("کاهش وزن (کات)", "Fat loss (cut)"), body: tr("کسری کالری ملایم، پروتئین بالا (حدود 2 گرم به‌ازای هر کیلو) برای حفظ عضله و سیری، چربی میانه و کربوهیدرات کافی برای تمرین.", "A mild deficit, high protein (about 2 g per kg) to protect muscle and fullness, moderate fat and enough carbohydrate to train.") },
        { title: tr("حفظ وزن", "Maintenance"), body: tr("کالری نگهداری، پروتئین حدود 1.5 گرم به‌ازای هر کیلو و بقیه بر اساس سلیقه و میزان فعالیت بین چربی و کربوهیدرات تقسیم می‌شود.", "Maintenance calories, protein around 1.5 g per kg and the rest split between fat and carbohydrate by preference and activity.") },
        { title: tr("حجم (بالک)", "Muscle gain (bulk)"), body: tr("مازاد کوچک و کنترل‌شده، پروتئین حدود 1.8 گرم به‌ازای هر کیلو و کربوهیدرات بیشتر چون سوخت اصلی تمرین سنگین است.", "A small, controlled surplus, protein around 1.8 g per kg and more carbohydrate, the main fuel for heavy training.") },
      ],
    },
    {
      title: tr("مثال محاسبه", "Worked example"),
      paragraphs: [
        tr(
          "مردی 30 ساله با قد 180 و وزن 80 کیلوگرم که 4 روز در هفته تمرین می‌کند: BMR حدود 1780 و کالری نگهداری حدود 2760 است. برای کاهش وزن هدف حدود 2210 کیلوکالری می‌شود با 160 گرم پروتئین، 240 گرم کربوهیدرات و 68 گرم چربی. برای حجم هدف حدود 3170 کیلوکالری با 144 گرم پروتئین، 430 گرم کربوهیدرات و 97 گرم چربی می‌شود.",
          "A 30-year-old man, 180 cm and 80 kg, training 4 days a week: BMR is about 1780 and maintenance about 2760 kcal. For fat loss the target is about 2210 kcal with 160 g protein, 240 g carbohydrate and 68 g fat. For gain it is about 3170 kcal with 144 g protein, 430 g carbohydrate and 97 g fat.",
        ),
      ],
    },
    {
      title: tr("منابع غذایی هر ماکرو", "Food sources for each macro"),
      bullets: [
        { title: tr("پروتئین", "Protein"), body: tr("مرغ، ماهی، تخم‌مرغ، ماست و پنیر کم‌چرب، گوشت قرمز بدون چربی، عدس، لوبیا و نخود.", "Chicken, fish, eggs, low-fat yoghurt and cheese, lean red meat, lentils, beans and chickpeas.") },
        { title: tr("کربوهیدرات", "Carbohydrate"), body: tr("برنج، نان سبوس‌دار، جو دوسر، سیب‌زمینی، میوه و حبوبات.", "Rice, whole-grain bread, oats, potatoes, fruit and legumes.") },
        { title: tr("چربی", "Fat"), body: tr("روغن زیتون، مغزها، آووکادو، ماهی چرب و زرده‌ی تخم‌مرغ.", "Olive oil, nuts, avocado, oily fish and egg yolk.") },
      ],
    },
    {
      title: tr("اشتباه‌های رایج و نکات ایمنی", "Common mistakes and safety notes"),
      bullets: [
        { title: tr("حذف کامل کربوهیدرات یا چربی", "Cutting out carbs or fat completely"), body: tr("کف چربی برای هورمون‌ها لازم است و کربوهیدرات بسیار کم عملکرد تمرین را پایین می‌آورد.", "A fat floor is needed for hormones and very low carbohydrate lowers training performance.") },
        { title: tr("دنبال عدد دقیق بودن", "Chasing exact numbers"), body: tr("اعداد تخمین‌اند. بعد از دو تا سه هفته روند وزن را ببین و بر اساس آن تنظیم کن.", "The numbers are estimates. After two or three weeks look at your weight trend and adjust.") },
        { title: tr("شرایط خاص پزشکی", "Special medical conditions"), body: tr("بیماری کلیه، دیابت، بارداری، شیردهی یا سابقه‌ی اختلال خوردن: پیش از هر تغییر جدی با پزشک یا متخصص تغذیه مشورت کن. این صفحه جایگزین توصیه‌ی پزشکی نیست و نتیجه‌ای را تضمین نمی‌کند.", "Kidney disease, diabetes, pregnancy, breastfeeding or a history of disordered eating: talk to a doctor or dietitian before any major change. This page is not a substitute for medical advice and guarantees no result.") },
      ],
    },
  ];
  return { faqs, breadcrumb, sections, brand };
}

export default function MacroCalculatorPage() {
  const { faqs, breadcrumb, sections, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            toolJsonLd({
              path: PATH,
              name: tr("محاسبه ماکرو (پروتئین، کربوهیدرات و چربی)", "Macro calculator (protein, carbs and fat)"),
              description: tr("ماشین حساب رایگان ماکرو با کالری روزانه و گرم پروتئین، کربوهیدرات و چربی بر اساس هدف", "Free macro calculator with daily calories and grams of protein, carbs and fat by goal"),
              category: "HealthApplication",
              breadcrumb,
              faqs,
            }),
          ),
        }}
      />
      <SeoToolPage
        articles={relatedArticlesFor(PATH)}
        breadcrumb={breadcrumb}
        h1={tr("محاسبه ماکرو (پروتئین، کربوهیدرات و چربی)", "Macro calculator (protein, carbs and fat)")}
        lead={tr(
          "قد، وزن، سن، میزان فعالیت و هدفت را وارد کن تا کالری روزانه و گرم پروتئین، کربوهیدرات و چربی را برای کاهش وزن، حفظ یا حجم ببینی. رایگان و بدون ثبت نام.",
          "Enter your height, weight, age, activity and goal to see daily calories and grams of protein, carbohydrate and fat for fat loss, maintenance or muscle gain. Free, no sign-up.",
        )}
        toolTitle={tr("ماشین حساب ماکرو", "Macro calculator")}
        tool={<ToolMacroCalc />}
        sections={sections}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره محاسبه ماکرو", "Frequently asked questions about macros")}
        related={[
          { href: "/protein-calculator", label: tr("محاسبه پروتئین روزانه", "Daily protein calculator"), note: tr("فقط پروتئین مورد نیازت را با بازه‌ی کم و زیاد ببین.", "See just your protein need with a low and high range.") },
          { href: "/calorie-calculator", label: tr("محاسبه کالری روزانه", "Daily calorie calculator"), note: tr("BMR، کالری نگهداری و هدف کالری.", "BMR, maintenance and target calories.") },
          { href: "/calorie-counter", label: tr("کالری‌شمار فارسی", "Calorie counter"), note: tr("ثبت روزانه‌ی غذا و پیگیری ماکروها.", "Log food daily and track your macros.") },
          { href: "/blog/how-much-protein-per-day", label: tr("چقدر پروتئین در روز لازم داریم؟", "How much protein do we need a day?"), note: tr("توضیح کامل‌تر درباره‌ی نیاز پروتئین.", "A fuller look at protein needs.") },
        ]}
        ctaText={tr(
          `با ${brand} غذا، تمرین و خوابت را یک‌جا دنبال کن.`,
          `Track your food, training and sleep in one place with ${brand}.`,
        )}
      />
    </>
  );
}
