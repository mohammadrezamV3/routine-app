import type { Metadata } from "next";
import { relatedArticlesFor } from "@/lib/landingArticles";
import { SeoToolPage, type ToolSection } from "@/components/SeoToolPage";
import { ToolProteinCalc } from "@/components/ToolProteinCalc";
import type { SeoFaq } from "@/components/SeoLanding";
import { BRAND_FA, brandName } from "@/lib/brand";
import { tr } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";
import { toolJsonLd } from "@/lib/toolSeo";

const PATH = "/protein-calculator";

export function generateMetadata(): Metadata {
  const brand = brandName();
  return pageMetadata({
    title: tr(
      `محاسبه پروتئین روزانه | چقدر پروتئین بخورم؟ | ${BRAND_FA}`,
      `Daily protein calculator | How much protein do I need? | ${brand}`,
    ),
    description: tr(
      "ماشین حساب رایگان پروتئین: با وزن و هدف (سلامت، حفظ، عضله‌سازی یا کاهش وزن) بازه‌ی پروتئین روزانه و پروتئین هر وعده را به گرم ببین.",
      "Free protein calculator: enter weight and goal (health, maintenance, muscle gain or fat loss) to see your daily protein range and protein per meal in grams.",
    ),
    path: PATH,
    keywords: tr(
      "محاسبه پروتئین روزانه|ماشین حساب پروتئین|چقدر پروتئین بخورم|پروتئین مورد نیاز روزانه|پروتئین برای عضله سازی|پروتئین برای حجم|پروتئین برای کاهش وزن|محاسبه پروتئین بدنسازی|نیاز پروتئین بر اساس وزن|پروتئین به ازای هر کیلو وزن|روزانه چقدر پروتئین نیاز داریم|مقدار پروتئین مورد نیاز بدنسازان|پروتئین هر وعده|محاسبه پروتئین رایگان|میزان پروتئین مصرفی روزانه|پروتئین برای ورزشکاران|protein calculator",
      "protein calculator|daily protein intake calculator|how much protein do I need|protein for muscle gain|protein per kg of body weight|protein for weight loss|protein per meal|free protein calculator",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr("محاسبه پروتئین روزانه", "Daily protein calculator"),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("روزانه چقدر پروتئین بخورم؟", "How much protein should I eat a day?"),
      a: tr(
        "حداقل توصیه‌شده برای بزرگسال سالم کم‌تحرک حدود 0.8 گرم به‌ازای هر کیلوگرم وزن است. برای کسی که ورزش مقاومتی می‌کند، بازه‌ی رایج 1.6 تا 2.2 گرم به‌ازای هر کیلو است. مثلا برای 75 کیلوگرم، 120 تا 165 گرم.",
        "The usual minimum for a healthy sedentary adult is about 0.8 g per kg of body weight. For someone doing resistance training the common range is 1.6 to 2.2 g per kg. For 75 kg, that is 120 to 165 g.",
      ),
    },
    {
      q: tr("پروتئین برای عضله‌سازی چقدر باشد؟", "How much protein for building muscle?"),
      a: tr(
        "مرورهای علمی نشان داده‌اند که حدود 1.6 گرم به‌ازای هر کیلو برای بیشتر افراد به بیشترین اثر نزدیک است و بالاتر از 2.2 معمولا فایده‌ی اضافه‌ای ندارد. تمرین مقاومتی منظم و کالری کافی به اندازه‌ی خود پروتئین مهم‌اند.",
        "Scientific reviews show that about 1.6 g per kg gets most people close to the maximum benefit, and going above 2.2 usually adds little. Regular resistance training and enough calories matter as much as protein itself.",
      ),
    },
    {
      q: tr("پروتئین برای کاهش وزن چقدر باشد؟", "How much protein for weight loss?"),
      a: tr(
        "در کسری کالری، پروتئین بالاتر (حدود 1.6 تا 2.4 گرم به‌ازای هر کیلو) کمک می‌کند عضله حفظ شود و گرسنگی کمتر باشد. اگر اضافه وزن زیادی داری، می‌توانی محاسبه را بر اساس وزن هدف یا وزن نزدیک به آن انجام دهی تا عدد بیش از حد بالا نشود.",
        "In a calorie deficit, higher protein (about 1.6 to 2.4 g per kg) helps keep muscle and reduce hunger. If you carry a lot of excess weight, you can calculate from a goal or near-goal weight so the number does not get too high.",
      ),
    },
    {
      q: tr("در هر وعده چقدر پروتئین بخورم؟", "How much protein per meal?"),
      a: tr(
        "پخش کردن پروتئین در سه تا پنج وعده معمولا بهتر از خوردن همه در یک وعده است. حدود 0.25 تا 0.4 گرم به‌ازای هر کیلو در هر وعده، یعنی برای 75 کیلوگرم حدود 20 تا 30 گرم، برای بیشتر افراد کافی است.",
        "Spreading protein over three to five meals is usually better than eating it all at once. About 0.25 to 0.4 g per kg per meal, roughly 20 to 30 g for 75 kg, is enough for most people.",
      ),
    },
    {
      q: tr("پروتئین زیاد به کلیه آسیب می‌زند؟", "Does a lot of protein damage the kidneys?"),
      a: tr(
        "در افراد سالم، شواهد فعلی نشان نمی‌دهد مصرف پروتئین در بازه‌های رایج ورزشی به کلیه آسیب بزند. ولی اگر بیماری کلیه، کبد یا مشکل متابولیک داری، حتما قبل از بالا بردن پروتئین با پزشک مشورت کن.",
        "In healthy people current evidence does not show that protein within common sports ranges harms the kidneys. But if you have kidney, liver or metabolic disease, talk to a doctor before raising protein.",
      ),
    },
    {
      q: tr("پروتئین گیاهی هم کافی است؟", "Is plant protein enough?"),
      a: tr(
        "بله، اگر از منابع متنوع (حبوبات، غلات کامل، سویا، مغزها) استفاده کنی و مقدار کل را کمی بالاتر بگیری، چون هضم و ترکیب آمینواسیدی پروتئین گیاهی معمولا کمی ضعیف‌تر است.",
        "Yes, if you use varied sources (legumes, whole grains, soy, nuts) and aim slightly higher in total, because digestibility and amino acid mix of plant protein is usually a bit lower.",
      ),
    },
    {
      q: tr("آیا بدون مکمل هم می‌شود پروتئین را تامین کرد؟", "Can I reach my protein target without supplements?"),
      a: tr(
        "بیشتر افراد با غذای معمولی می‌توانند: مرغ، ماهی، تخم‌مرغ، لبنیات، گوشت و حبوبات. مکمل فقط یک راه راحت برای رسیدن به عدد است و ضروری نیست.",
        "Most people can with ordinary food: chicken, fish, eggs, dairy, meat and legumes. A supplement is just a convenient way to hit the number and is not essential.",
      ),
    },
    {
      q: tr("در بارداری یا سن بالا هم همین عددها درست است؟", "Do the same numbers apply in pregnancy or older age?"),
      a: tr(
        "نه لزوما. نیاز در بارداری، شیردهی، سالمندی و بیماری‌ها متفاوت است و باید با پزشک یا متخصص تغذیه تنظیم شود. این ماشین حساب برای بزرگسالان سالم است.",
        "Not necessarily. Needs differ in pregnancy, breastfeeding, older age and illness and should be set with a doctor or dietitian. This calculator is for healthy adults.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("محاسبه پروتئین", "Protein calculator"), path: PATH },
  ];
  const sections: ToolSection[] = [
    {
      title: tr("پروتئین چرا مهم است؟", "Why does protein matter?"),
      paragraphs: [
        tr(
          "پروتئین از آمینواسیدها ساخته شده و بدن برای ترمیم و ساخت عضله، آنزیم‌ها، هورمون‌ها و سیستم ایمنی به آن نیاز دارد. بعد از تمرین با وزنه، بدن بافت عضلانی آسیب‌دیده را بازسازی می‌کند و پروتئین کافی مواد اولیه‌ی این کار را فراهم می‌کند.",
          "Protein is built from amino acids, and the body needs it to repair and build muscle, enzymes, hormones and the immune system. After resistance training the body rebuilds damaged muscle tissue and enough protein supplies the raw material.",
        ),
        tr(
          "پروتئین سیرکننده‌ترین ماکروست؛ برای همین در رژیم کاهش وزن کمک می‌کند کمتر گرسنه شوی.",
          "Protein is the most filling macro, which is why it helps you feel less hungry on a fat-loss diet.",
        ),
      ],
    },
    {
      title: tr("پروتئین مورد نیاز بر اساس وزن", "Protein need by body weight"),
      paragraphs: [
        tr(
          "نیاز پروتئین را معمولا بر حسب گرم به‌ازای هر کیلوگرم وزن بدن می‌گویند. ماشین حساب بالا چهار بازه دارد:",
          "Protein need is usually given in grams per kilogram of body weight. The calculator above has four ranges:",
        ),
      ],
      bullets: [
        { title: tr("سلامت، بدون ورزش منظم: 0.8 تا 1.2", "General health, no regular training: 0.8 to 1.2"), body: tr("حداقل توصیه‌شده برای بزرگسال سالم و کمی بالاتر از آن.", "The recommended minimum for a healthy adult and a bit above it.") },
        { title: tr("حفظ وزن با ورزش: 1.2 تا 1.8", "Maintenance with training: 1.2 to 1.8"), body: tr("برای کسی که ورزش می‌کند و وزنش را ثابت نگه می‌دارد.", "For someone who trains and holds their weight steady.") },
        { title: tr("عضله‌سازی: 1.6 تا 2.2", "Muscle gain: 1.6 to 2.2"), body: tr("همراه تمرین مقاومتی و کالری کافی.", "Together with resistance training and enough calories.") },
        { title: tr("کاهش وزن: 1.6 تا 2.4", "Fat loss: 1.6 to 2.4"), body: tr("در کسری کالری برای حفظ عضله.", "In a calorie deficit to protect muscle.") },
      ],
      formula: "protein (g) = body weight (kg) x g per kg",
    },
    {
      title: tr("مثال محاسبه", "Worked example"),
      paragraphs: [
        tr(
          "فردی با وزن 75 کیلوگرم که برای عضله‌سازی تمرین می‌کند: هدف حدود 1.8 گرم به‌ازای هر کیلو، یعنی 75 x 1.8 = 135 گرم در روز، با بازه‌ی 120 تا 165 گرم. اگر چهار وعده بخورد، هر وعده حدود 34 گرم می‌شود.",
          "A 75 kg person training for muscle: the target is about 1.8 g per kg, so 75 x 1.8 = 135 g a day, within a 120 to 165 g range. Over four meals that is about 34 g per meal.",
        ),
      ],
    },
    {
      title: tr("منابع پروتئین و مقدار تقریبی", "Protein sources and approximate amounts"),
      bullets: [
        { title: tr("سینه‌ی مرغ (100 گرم پخته)", "Chicken breast (100 g cooked)"), body: tr("حدود 30 گرم پروتئین.", "About 30 g of protein.") },
        { title: tr("تخم‌مرغ (یک عدد بزرگ)", "Egg (one large)"), body: tr("حدود 6 تا 7 گرم پروتئین.", "About 6 to 7 g of protein.") },
        { title: tr("ماست یونانی یا چکیده (200 گرم)", "Greek or strained yoghurt (200 g)"), body: tr("حدود 15 تا 20 گرم، بسته به نوع.", "About 15 to 20 g depending on type.") },
        { title: tr("عدس پخته (یک پیمانه)", "Cooked lentils (one cup)"), body: tr("حدود 18 گرم پروتئین.", "About 18 g of protein.") },
        { title: tr("ماهی تن در آب (یک قوطی)", "Canned tuna in water (one can)"), body: tr("حدود 20 تا 25 گرم.", "About 20 to 25 g.") },
      ],
    },
    {
      title: tr("زمان‌بندی پروتئین در طول روز", "Timing protein through the day"),
      paragraphs: [
        tr(
          "مهم‌ترین چیز مقدار کل روزانه است، نه ساعت دقیق خوردن. با این حال پخش کردن پروتئین در چند وعده کار را ساده‌تر می‌کند: صبحانه را بدون پروتئین نگذار، در هر وعده‌ی اصلی یک منبع پروتئین بگذار و یک میان‌وعده‌ی پروتئینی مثل ماست یا تخم‌مرغ اضافه کن. خوردن پروتئین چند ساعت قبل یا بعد از تمرین هم خوب است، ولی لازم نیست دقیقا در همان نیم ساعت باشد.",
          "The most important thing is the daily total, not the exact hour you eat. Still, spreading protein over several meals makes it easier: do not skip protein at breakfast, put a protein source in each main meal and add a protein snack such as yoghurt or eggs. Eating protein within a few hours before or after training is good, but it does not need to be within that exact half hour.",
        ),
      ],
    },
    {
      title: tr("نکات و احتیاط‌ها", "Tips and cautions"),
      bullets: [
        { title: tr("اول کالری، بعد پروتئین", "Calories first, then protein"), body: tr("اگر کالری کافی نخوری، پروتئین بالا هم عضله نمی‌سازد. ماکروها را هم‌زمان با ماشین حساب ماکرو ببین.", "If you do not eat enough calories, high protein will not build muscle. Look at all macros together with the macro calculator.") },
        { title: tr("بیماری و شرایط خاص", "Illness and special conditions"), body: tr("بیماری کلیه یا کبد، بارداری، شیردهی و سن بالا: پیش از تغییر با پزشک مشورت کن. این صفحه نتیجه‌ی خاصی را تضمین نمی‌کند.", "Kidney or liver disease, pregnancy, breastfeeding and older age: see a doctor before changing. This page guarantees no specific result.") },
        { title: tr("آب کافی بنوش", "Drink enough water"), body: tr("با بالا رفتن پروتئین، مصرف آب کافی کمک می‌کند هضم راحت‌تر باشد.", "As protein goes up, enough water helps digestion stay comfortable.") },
      ],
    },
  ];
  return { faqs, breadcrumb, sections, brand };
}

export default function ProteinCalculatorPage() {
  const { faqs, breadcrumb, sections, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            toolJsonLd({
              path: PATH,
              name: tr("محاسبه پروتئین روزانه", "Daily protein calculator"),
              description: tr("ماشین حساب رایگان پروتئین روزانه بر اساس وزن و هدف با پروتئین هر وعده", "Free daily protein calculator by weight and goal, with protein per meal"),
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
        h1={tr("محاسبه پروتئین روزانه", "Daily protein calculator")}
        lead={tr(
          "وزن و هدفت را وارد کن تا ببینی روزانه چقدر پروتئین بخوری و در هر وعده چند گرم. رایگان و بدون ثبت نام.",
          "Enter your weight and goal to see how much protein to eat a day and how many grams per meal. Free, no sign-up.",
        )}
        toolTitle={tr("ماشین حساب پروتئین", "Protein calculator")}
        tool={<ToolProteinCalc />}
        sections={sections}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره پروتئین روزانه", "Frequently asked questions about daily protein")}
        related={[
          { href: "/blog/how-much-protein-per-day", label: tr("چقدر پروتئین در روز لازم داریم؟", "How much protein do we need a day?"), note: tr("مقاله‌ی کامل درباره‌ی نیاز پروتئین و منابع آن.", "A full article on protein needs and sources.") },
          { href: "/macro-calculator", label: tr("محاسبه ماکرو", "Macro calculator"), note: tr("پروتئین، کربوهیدرات و چربی را با کالری هدف ببین.", "See protein, carbs and fat with your calorie target.") },
          { href: "/calorie-calculator", label: tr("محاسبه کالری روزانه", "Daily calorie calculator"), note: tr("کالری مناسب هدفت را حساب کن.", "Work out the right calories for your goal.") },
          { href: "/calorie-counter", label: tr("کالری‌شمار فارسی", "Calorie counter"), note: tr("پروتئین غذاهای روزانه‌ات را ثبت و جمع بزن.", "Log and total the protein in your daily food.") },
        ]}
        ctaText={tr(
          `با ${brand} تغذیه و تمرینت را یک‌جا دنبال کن.`,
          `Track your nutrition and training in one place with ${brand}.`,
        )}
      />
    </>
  );
}
