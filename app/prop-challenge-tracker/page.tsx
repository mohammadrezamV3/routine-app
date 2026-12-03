import type { Metadata } from "next";
import { relatedArticlesFor } from "@/lib/landingArticles";
import { SeoLanding, type SeoFaq } from "@/components/SeoLanding";
import { BRAND_FA, brandName } from "@/lib/brand";
import { tr } from "@/lib/i18n";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";

const PATH = "/prop-challenge-tracker";

export function generateMetadata(): Metadata {
  const brand = brandName();
  return pageMetadata({
    title: tr(
      `ردیاب چالش پراپ ترید و قوانین دراودان | ${BRAND_FA}`,
      `Prop firm challenge tracker and drawdown rules | ${brand}`,
    ),
    description: tr(
      "چالش پراپ را با ژورنال دنبال کن: هدف سود، حد ضرر روزانه و کلی، فازها و مرحله‌ی فاند. پاس یا رد شدن هر فاز خودکار از معاملات بسته تشخیص داده می‌شود.",
      "Track your prop firm challenge in a journal: profit target, daily and overall loss limits, phases and the funded stage. Pass or fail is detected automatically from closed trades.",
    ),
    path: PATH,
    keywords: tr(
      "چالش پراپ|پراپ ترید|پراپ فرم|پراپ فیرم|پاس کردن چالش پراپ|چالش پراپ فرم|فاند شدن|حساب فاند|ردیابی قوانین پراپ|دراودان روزانه|دراودان کلی|حد ضرر روزانه پراپ|حداکثر ضرر روزانه|هدف سود چالش|فاز یک و فاز دو|پراپ فرم ایرانی|ژورنال پراپ|ژورنال چالش پراپ|ردیاب پراپ|ترک کردن چالش|حساب پراپ|prop firm|prop trading",
      "prop firm challenge tracker|prop firm journal|prop challenge rules|daily drawdown tracker|max drawdown tracker|trailing drawdown|pass prop firm challenge|funded account tracker|prop trading journal|phase 1 phase 2 challenge",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr(`ردیاب چالش پراپ ترید ${BRAND_FA}`, `Prop challenge tracker in ${brand}`),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("چالش پراپ چیست و چطور کار می‌کند؟", "What is a prop firm challenge and how does it work?"),
      a: tr(
        "شرکت پراپ از تو می‌خواهد روی یک حساب آزمایشی ثابت کنی می‌توانی با رعایت قوانین ریسک سود بسازی. معمولا یک هدف سود، یک سقف ضرر روزانه، یک سقف ضرر کلی و گاهی حداقل روز معامله و مهلت زمانی وجود دارد. اگر همه‌ی شرط‌ها را رعایت کنی به فاز بعد یا حساب فاند می‌رسی.",
        "A prop firm asks you to prove on a test account that you can make a profit while respecting its risk rules. Usually there is a profit target, a daily loss cap, an overall loss cap and sometimes a minimum number of trading days and a time limit. If you respect everything you move to the next phase or to a funded account.",
      ),
    },
    {
      q: tr("چطور چالش پراپ را پاس کنم؟", "How do I pass a prop firm challenge?"),
      a: tr(
        "اول قوانین را بنویس و بعد حجم هر معامله را طوری بگیر که حتی چند ضرر پشت هم به سقف روزانه نرسد. رسیدن به هدف سود با عجله کار را خراب می‌کند. ردیاب چالش در آریون هر لحظه نشان می‌دهد چقدر از سقف ضرر روزانه و کلی مصرف شده و چقدر تا هدف مانده است.",
        "First write the rules down, then size each trade so that even a few losses in a row do not reach the daily cap. Rushing for the target ruins the attempt. The challenge tracker in Arion shows at any moment how much of the daily and overall loss cap is used and how far you are from the target.",
      ),
    },
    {
      q: tr("دراودان روزانه و دراودان کلی چه فرقی دارند؟", "What is the difference between daily and overall drawdown?"),
      a: tr(
        "دراودان روزانه سقف ضرر در یک روز است و دراودان کلی سقف افت کل حساب. در آریون سقف روزانه از جمع سود و زیان همان روز (به وقت UTC) و سقف کلی از بالانس پایه‌ی فاز حساب می‌شود. سقف کلی را می‌توان ثابت یا تریلینگ گذاشت.",
        "Daily drawdown is the loss cap within one day and overall drawdown is the cap on the whole account decline. In Arion the daily cap uses that day's net result (by UTC time) and the overall cap uses the phase's base balance. The overall cap can be fixed or trailing.",
      ),
    },
    {
      q: tr("دراودان تریلینگ یعنی چه؟", "What does trailing drawdown mean?"),
      a: tr(
        "در حالت تریلینگ سقف افت از بالاترین اکوئیتی که در آن فاز دیده‌ای اندازه‌گیری می‌شود، نه از بالانس شروع. یعنی هر بار حساب بالاتر برود، خط خطر هم بالاتر می‌آید. در آریون این گزینه را برای هر فاز جدا روشن می‌کنی.",
        "In trailing mode the drop is measured from the highest equity reached in that phase, not from the starting balance. Every time the account climbs, the danger line climbs too. In Arion you switch this on per phase.",
      ),
    },
    {
      q: tr("اگر چالش را رد کنم آریون چه می‌کند؟", "What happens in Arion if I fail the challenge?"),
      a: tr(
        "اگر وسط فاز سقف روزانه یا کلی شکسته شود یا مهلت تمام شود، همان فاز رد شده ثبت می‌شود و حتی با برگشت قیمت بعدا تغییر نمی‌کند. می‌توانی فاز را از نو شروع کنی؛ معاملات قبلی پاک نمی‌شوند و فقط از آمار فاز تازه بیرون می‌روند. تاریخچه‌ی فازها هیچ‌وقت پاک نمی‌شود.",
        "If the daily or overall cap is broken mid-phase, or the time limit runs out, that phase is recorded as failed and does not change even if price later recovers. You can restart the phase; earlier trades are not deleted and are simply left out of the new phase's stats. The phase history is never erased.",
      ),
    },
    {
      q: tr("آیا قوانین همه‌ی شرکت‌های پراپ را پشتیبانی می‌کند؟", "Does it support the rules of every prop firm?"),
      a: tr(
        "آریون به هیچ شرکت پراپ وصل نیست و قوانین را خودت وارد می‌کنی: از صفر تا سه فاز، هدف سود، سقف روزانه و کلی، حداقل روز معامله و مهلت. چند پیش‌تنظیم آماده هم هست، اما همیشه آن را با قوانین شرکتت مقایسه کن چون هر شرکت تعریف خودش را دارد.",
        "Arion is not connected to any prop firm, so you enter the rules yourself: zero to three phases, profit target, daily and overall caps, minimum trading days and a time limit. A few presets exist, but always compare them with your firm's rules because each firm has its own definitions.",
      ),
    },
    {
      q: tr("روز معاملاتی بر اساس چه ساعتی حساب می‌شود؟", "Which clock defines the trading day?"),
      a: tr(
        "در آریون روز بر اساس UTC حساب می‌شود، مثل بقیه‌ی آمار ترید. بعضی شرکت‌ها روز را از نیمه‌شب وقت سرور یا ساعت دیگری می‌برند، پس نزدیک مرز روز با ردیاب خودشان هم چک کن.",
        "Arion counts the day by UTC, like the rest of the trading stats. Some firms cut the day at server midnight or another time, so near the day boundary also check against your firm's own tracker.",
      ),
    },
    {
      q: tr("می‌شود چالش را بدون پراپ و فقط برای حساب شخصی استفاده کرد؟", "Can I use it for a personal account without a prop firm?"),
      a: tr(
        "بله. همین قوانین را به‌عنوان قواعد ریسک شخصی روی حساب خودت بگذار، مثلا سقف ضرر روزانه و سقف افت کل، و ببین چند بار به آن‌ها نزدیک شدی. این کار حتی برای تمرین قبل از خرید چالش واقعی مفید است.",
        "Yes. Put the same rules on your own account as personal risk rules, for example a daily loss cap and a total drawdown cap, and see how often you came close. It is also useful as practice before buying a real challenge.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("ژورنال معاملاتی", "Trading journal"), path: "/trading-journal" },
    { name: tr("ردیاب چالش پراپ", "Prop challenge tracker"), path: PATH },
  ];
  return { faqs, breadcrumb, brand };
}

export default function PropChallengeTrackerPage() {
  const { faqs, breadcrumb: BREADCRUMB, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbJsonLd(BREADCRUMB), faqJsonLd(faqs)]) }}
      />
      <SeoLanding
        articles={relatedArticlesFor(PATH)}
        breadcrumb={BREADCRUMB}
        h1={tr(
          `ردیاب چالش پراپ ترید: هدف سود، دراودان و فازها در ${BRAND_FA}`,
          `Prop firm challenge tracker in ${brand}: profit target, drawdown and phases`,
        )}
        lead={tr(
          `بیشتر تریدرها چالش پراپ را نه به خاطر تحلیل بد، بلکه به خاطر یک روز بد و شکستن سقف ضرر از دست می‌دهند. ` +
            `ردیاب چالش ${BRAND_FA} قوانین پراپ را روی حساب ژورنالت می‌گذارد و از روی معاملات بسته نشان می‌دهد ` +
            `چقدر به هدف مانده و چقدر از سقف ضرر روزانه و کلی خرج شده. این صفحه توضیح می‌دهد چطور کار می‌کند.`,
          `Most traders lose a prop challenge not through bad analysis but through one bad day that breaks a loss cap. The ${brand} challenge tracker puts the prop rules on your journal account and, from closed trades, shows how far the target is and how much of the daily and overall loss caps is spent. This page explains how it works.`,
        )}
        sections={[
          {
            title: tr("چالش پراپ دقیقا چیست؟", "What exactly is a prop challenge?"),
            paragraphs: [
              tr(
                "پراپ ترید یعنی معامله با سرمایه‌ی یک شرکت. شرکت پیش از دادن سرمایه از تو یک ارزیابی می‌خواهد که اسمش چالش است: روی یک حساب آزمایشی باید به یک هدف سود برسی، بدون اینکه از سقف‌های ضرر عبور کنی. بسته به شرکت، چالش یک فاز، دو فاز یا سه فاز دارد و بعد از آخرین فاز به مرحله‌ی فاند می‌رسی.",
                "Prop trading means trading a firm's capital. Before handing it over, the firm asks for an evaluation called a challenge: on a test account you must reach a profit target without crossing the loss caps. Depending on the firm the challenge has one, two or three phases, and after the last one you reach the funded stage.",
              ),
              tr(
                "قانون‌ها ساده‌اند، اما اجرایشان سخت است چون همزمان باید سود بسازی و ضرر را کنترل کنی. اغلب شکست‌ها از چند معامله‌ی عصبی در یک روز می‌آید، نه از یک استراتژی اشتباه.",
                "The rules are simple but hard to live with, because you must build profit and control loss at the same time. Most failures come from a few emotional trades in one day, not from a wrong strategy.",
              ),
            ],
          },
          {
            title: tr("قوانینی که باید دنبال کنی", "The rules you need to track"),
            bullets: [
              {
                title: tr("هدف سود", "Profit target"),
                body: tr("درصدی از بالانس پایه‌ی فاز که باید به آن برسی. فاز فاند هدف سود ندارد و فقط سقف‌های ضرر برقرارند.", "A percentage of the phase's base balance you must reach. The funded stage has no profit target and only the loss caps apply."),
              },
              {
                title: tr("سقف ضرر روزانه", "Daily loss cap"),
                body: tr("بیشترین ضرری که در یک روز مجاز است. ضرر یک روز با جمع سود و زیان همان روز حساب می‌شود.", "The most you may lose in one day, measured by that day's combined profit and loss."),
              },
              {
                title: tr("سقف ضرر کلی", "Overall loss cap"),
                body: tr("بیشترین افت مجاز حساب. می‌تواند ثابت باشد (از بالانس شروع) یا تریلینگ (از بالاترین اکوئیتی).", "The most the account may fall. It can be fixed (from the starting balance) or trailing (from the highest equity)."),
              },
              {
                title: tr("حداقل روز معامله", "Minimum trading days"),
                body: tr("حتی اگر زود به هدف برسی، فاز تا رسیدن به این تعداد روز معاملاتی پاس نمی‌شود.", "Even if you reach the target early, the phase does not pass until you have this many trading days."),
              },
              {
                title: tr("مهلت زمانی", "Time limit"),
                body: tr("تعداد روزهای مجاز برای فاز. صفر یعنی بدون مهلت. تمام شدن مهلت قبل از رسیدن به هدف یعنی رد شدن.", "The days allowed for the phase. Zero means no limit. Running out before the target means failure."),
              },
            ],
          },
          {
            title: tr(`ردیاب چالش در ${BRAND_FA} چطور کار می‌کند؟`, `How does the challenge tracker work in ${brand}?`),
            paragraphs: [
              tr(
                `برای هر حساب ژورنال می‌توانی یک چالش تعریف کنی: از صفر تا سه فاز به‌علاوه‌ی مرحله‌ی فاند. هر فاز هدف سود، سقف روزانه، سقف کلی، تریلینگ، حداقل روز معامله و مهلت خودش را دارد. چند پیش‌تنظیم آماده هم هست (یک‌فازی، دوفازی، سه‌فازی و فاند فوری) که بعد از انتخاب می‌توانی هر عددش را با قوانین شرکتت عوض کنی.`,
                `For each journal account you can define a challenge: zero to three phases plus the funded stage. Each phase has its own profit target, daily cap, overall cap, trailing option, minimum days and time limit. A few presets are ready (one-phase, two-phase, three-phase and instant funding), and after choosing one you can change every number to match your firm's rules.`,
              ),
              tr(
                "هیچ عددی دستی ذخیره نمی‌شود. پیشرفت هر بار از معاملات بسته‌ی همان حساب دوباره حساب می‌شود، پس اگر معامله‌ای را ویرایش یا اضافه کنی، ردیاب همان لحظه درست می‌شود. فقط فاز فعلی و وضعیتش نگه داشته می‌شود.",
                "No figure is stored by hand. Progress is recomputed from the account's closed trades each time, so if you edit or add a trade the tracker is correct immediately. Only the current phase and its status are kept.",
              ),
            ],
          },
          {
            title: tr("پاس یا رد شدن چطور تشخیص داده می‌شود؟", "How are pass and fail detected?"),
            paragraphs: [
              tr(
                "تشخیص قبولی و شکست سمت سرور و به ترتیب معاملات انجام می‌شود. اگر وسط فاز سقف روزانه یا کلی شکسته شود، همان فاز رد شده می‌ماند، حتی اگر قیمت بعدا برگردد و حساب دوباره بالا بیاید. رسیدن به هدف سود وقتی پاس حساب می‌شود که حداقل روزهای معاملاتی هم کامل شده باشد.",
                "Pass and fail are detected on the server, trade by trade in order. If the daily or overall cap is broken mid-phase, that phase stays failed even if price later recovers and the account climbs back. Reaching the profit target counts as a pass only once the minimum trading days are also complete.",
              ),
              tr(
                "سه دلیل رد شدن ثبت می‌شود: سقف روزانه، سقف کلی و مهلت. بعد از پاس شدن یک فاز، دکمه‌ی رفتن به فاز بعد فعال می‌شود و آخرین فاز تو را به مرحله‌ی فاند می‌برد. بعد از رد شدن هم می‌توانی همان فاز را از نو شروع کنی.",
                "Three failure reasons are recorded: the daily cap, the overall cap and the time limit. After a phase passes you can move on to the next one, and the last phase takes you to the funded stage. After a failure you can restart the same phase.",
              ),
            ],
          },
          {
            title: tr("چه چیزهایی در پنل می‌بینی؟", "What do you see in the panel?"),
            bullets: [
              { title: tr("نوار هدف سود", "Profit target bar"), body: tr("چند درصد از هدف را رفته‌ای و چقدر مانده.", "How much of the target you have covered and how much remains.") },
              { title: tr("مصرف سقف روزانه", "Daily cap used"), body: tr("ضرر امروز در برابر سقف مجاز و مبلغ باقی‌مانده تا خط قرمز.", "Today's loss against the allowed cap and the amount left before the red line.") },
              { title: tr("افت فعلی و بیشترین افت", "Current and maximum drawdown"), body: tr("فاصله از بالانس پایه یا از اوج اکوئیتی در حالت تریلینگ.", "Distance from the base balance, or from the equity peak in trailing mode.") },
              { title: tr("روزهای معاملاتی و روزهای باقی‌مانده", "Trading days and days left"), body: tr("برای فازهایی که حداقل روز یا مهلت دارند.", "For phases that have minimum days or a time limit.") },
              { title: tr("نشان فاز روی حساب", "Phase badge on the account"), body: tr("وضعیت فاز بدون باز کردن صفحه‌ی حساب، در فهرست حساب‌ها.", "The phase status in the account list, without opening the account page.") },
            ],
          },
          {
            title: tr("چرا ژورنال و ردیاب چالش باید کنار هم باشند؟", "Why should a journal and a challenge tracker go together?"),
            paragraphs: [
              tr(
                "ردیاب فقط می‌گوید کجا ایستاده‌ای؛ ژورنال می‌گوید چرا آنجا ایستاده‌ای. وقتی هر معامله با دلیل ورود، چک لیست، احساس و عکس ثبت شده باشد، بعد از یک روز بد می‌بینی کدام معامله‌ها از برنامه بیرون بودند. همین مرور است که شانس پاس کردن چالش بعدی را بالا می‌برد.",
                "A tracker only says where you stand; a journal says why. When every trade is logged with its reason, checklist, feelings and screenshots, after a bad day you can see which trades were outside the plan. That review is what raises the odds on the next challenge.",
              ),
              tr(
                "برای اینکه حجم هر معامله با سقف روزانه جور باشد، از ماشین حساب ریسک استفاده کن و اگر معاملاتت از متاتریدر می‌آیند، با اتصال خودکار دستی چیزی وارد نکن.",
                "To keep each trade's size within the daily cap, use the risk calculator, and if your trades come from MetaTrader, use the automatic connection so you do not enter anything by hand.",
              ),
            ],
          },
          {
            title: tr("یادآوری مهم درباره ریسک", "An important note on risk"),
            paragraphs: [
              tr(
                `این صفحه و ابزار ${BRAND_FA} آموزشی و مدیریتی است و توصیه‌ی مالی یا سرمایه‌گذاری نیست. معامله در بازار فارکس و دارایی‌های مشابه ریسک زیان دارد و پاس شدن چالش تضمین نمی‌شود. آریون به شرکت پراپ وصل نیست، پس قوانین رسمی همیشه همان است که شرکت اعلام می‌کند و ردیاب فقط کمک می‌کند آن‌ها را بهتر دنبال کنی.`,
                `This page and the ${brand} tool are educational and for management only, not financial or investment advice. Trading forex and similar assets carries a risk of loss and passing a challenge is never guaranteed. Arion is not connected to any prop firm, so the official rules are always what the firm publishes, and the tracker only helps you follow them better.`,
              ),
            ],
          },
        ]}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره چالش پراپ", "Frequently asked questions about prop challenges")}
        related={[
          { href: "/trading-journal", label: tr("ژورنال معاملاتی", "Trading journal"), note: tr("ثبت معاملات، آمار و نمودار رشد حساب.", "Log trades, stats and the account growth chart.") },
          { href: "/risk-calculator", label: tr("ماشین حساب ریسک", "Risk calculator"), note: tr("حجم هر معامله را با سقف روزانه هماهنگ کن.", "Fit each trade's size to the daily cap.") },
          { href: "/lot-size-calculator", label: tr("محاسبه حجم لات", "Lot size calculator"), note: tr("لات مناسب برای هر نماد و حد ضرر.", "The right lot for each symbol and stop loss.") },
          { href: "/metatrader-journal", label: tr("ژورنال متاتریدر", "MetaTrader journal"), note: tr("معاملات حساب چالش را خودکار از متاتریدر بگیر.", "Pull the challenge account's trades from MetaTrader automatically.") },
          { href: "/trading-checklist", label: tr("چک لیست ترید", "Trading checklist"), note: tr("پیش از هر ورود شرط‌هایت را چک کن.", "Check your conditions before every entry.") },
        ]}
      />
    </>
  );
}
