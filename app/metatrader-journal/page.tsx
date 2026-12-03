import type { Metadata } from "next";
import { relatedArticlesFor } from "@/lib/landingArticles";
import { SeoLanding, type SeoFaq } from "@/components/SeoLanding";
import { BRAND_FA, brandName } from "@/lib/brand";
import { tr } from "@/lib/i18n";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";

const PATH = "/metatrader-journal";

export function generateMetadata(): Metadata {
  const brand = brandName();
  return pageMetadata({
    title: tr(
      `ژورنال متاتریدر MT4 و MT5 با ثبت خودکار معاملات | ${BRAND_FA}`,
      `MetaTrader journal for MT4 and MT5 with auto trade logging | ${brand}`,
    ),
    description: tr(
      "متاتریدر 4 و 5 را با اکسپرت آریون به ژورنال وصل کن: ثبت خودکار معاملات، اسکرین ورود و خروج، بدون وارد کردن رمز حساب معاملاتی. نصب با یک کد اتصال.",
      "Connect MetaTrader 4 and 5 to your journal with the Arion EA: automatic trade logging, entry and exit screenshots, and no trading account password. Set up with one connection code.",
    ),
    path: PATH,
    keywords: tr(
      "ژورنال متاتریدر|اتصال متاتریدر به ژورنال|اکسپرت ژورنال|اکسپرت ژورنال MT4|اکسپرت ژورنال MT5|ثبت خودکار معاملات|ثبت خودکار معاملات متاتریدر|ژورنال خودکار فارکس|ژورنال ترید خودکار|همگام سازی متاتریدر|متاتریدر 4 ژورنال|متاتریدر 5 ژورنال|ذخیره اسکرین معامله|اسکرین شات خودکار معامله|ژورنال ترید MT5|ژورنال ترید MT4|اتصال MT5 به ژورنال|اکسپرت ژورنال نویس|ژورنال معاملاتی متاتریدر|تاریخچه معاملات متاتریدر",
      "MetaTrader journal|MT4 trading journal|MT5 trading journal|auto trade journal|MetaTrader journal EA|automatic trade logging|connect MetaTrader to journal|trade screenshot EA|forex trade sync|journal without password",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr(`ژورنال متاتریدر ${BRAND_FA}`, `MetaTrader journal in ${brand}`),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("چطور متاتریدر را به ژورنال وصل کنم؟", "How do I connect MetaTrader to a journal?"),
      a: tr(
        "در آریون برای حساب مورد نظر یک کد اتصال بساز، فایل اکسپرت MT4 یا MT5 را دانلود و در MetaTrader نصب کن، اکسپرت را روی یک چارت بیانداز و کد را در تنظیماتش بگذار. بعد از اولین همگام‌سازی معاملات خودکار در ژورنال می‌آیند.",
        "In Arion create a connection code for the account, download the MT4 or MT5 EA file and install it in MetaTrader, attach it to a chart and paste the code in its settings. After the first sync trades show up in the journal automatically.",
      ),
    },
    {
      q: tr("آیا باید رمز حساب معاملاتی را بدهم؟", "Do I have to give my trading account password?"),
      a: tr(
        "نه. آریون هیچ‌وقت رمز حساب معاملاتی را نمی‌خواهد و ذخیره نمی‌کند. ارتباط یک‌طرفه است: اکسپرت فقط داده می‌فرستد و هیچ دستوری از سایت برنمی‌گردد، پس نمی‌شود با آن معامله باز یا بسته کرد.",
        "No. Arion never asks for or stores your trading account password. The link is one-way: the EA only sends data and nothing comes back from the site, so it cannot open or close trades.",
      ),
    },
    {
      q: tr("اکسپرت ژورنال برای MT4 و MT5 هر دو هست؟", "Is there a journal EA for both MT4 and MT5?"),
      a: tr(
        "بله، برای هر دو نسخه یک فایل جدا وجود دارد. هنگام ساخت کد اتصال نسخه‌ی متاتریدرت را انتخاب می‌کنی و فایل مناسب را دانلود می‌کنی.",
        "Yes, there is a separate file for each version. When you create the connection code you pick your MetaTrader version and download the matching file.",
      ),
    },
    {
      q: tr("ثبت خودکار معاملات چه چیزهایی را می‌گیرد؟", "What does automatic trade logging capture?"),
      a: tr(
        "نماد، جهت، حجم، قیمت ورود و خروج، حد ضرر و حد سود، زمان‌ها و سود و زیان معامله را می‌گیرد. اطلاعات تکمیلی مثل بروکر، سرور و بالانس ترمینال هم در پنل اتصال دیده می‌شود.",
        "It captures symbol, direction, volume, entry and exit prices, stop loss and take profit, times and each trade's profit or loss. Extra details such as broker, server and terminal balance are shown in the connection panel.",
      ),
    },
    {
      q: tr("اسکرین شات خودکار ورود و خروج چطور کار می‌کند؟", "How do the automatic entry and exit screenshots work?"),
      a: tr(
        "اگر گزینه‌ی SendScreenshots روشن باشد، اکسپرت برای هر معامله‌ای که بعد از روشن شدنش باز یا بسته شود یک چارت موقت از همان نماد با تایم‌فریم دلخواهت باز می‌کند، ورود، خروج، حد ضرر و حد سود را علامت می‌زند، عکس می‌گیرد و می‌بندد. عکس به همان معامله در ژورنال وصل می‌شود.",
        "With the SendScreenshots option on, for every trade opened or closed after it is enabled the EA opens a temporary chart of that symbol on your chosen timeframe, marks entry, exit, stop loss and take profit, takes the picture and closes it. The image is attached to that trade in the journal.",
      ),
    },
    {
      q: tr("اگر معامله‌ای را دوباره بفرستد دوبار ثبت می‌شود؟", "If a trade is sent again, is it logged twice?"),
      a: tr(
        "نه. هر معامله با یک شناسه‌ی یکتا در همان حساب شناخته می‌شود و ارسال دوباره فقط همان را به‌روز می‌کند. فیلدهایی که خودت دستی پر کرده‌ای (مثل دلیل ورود یا احساس) در همگام‌سازی بعدی دست نمی‌خورد.",
        "No. Each trade is identified by a unique ID within that account, so sending it again only updates it. Fields you filled in by hand, such as the entry reason or feelings, are not touched by the next sync.",
      ),
    },
    {
      q: tr("برای همگام‌سازی باید متاتریدر همیشه روشن باشد؟", "Does MetaTrader have to stay on for syncing?"),
      a: tr(
        "بله، اکسپرت باید روی چارت فعال و ترمینال باز باشد و اینترنت وصل باشد تا داده‌ها فرستاده شوند. هر چند ثانیه یک‌بار همگام‌سازی انجام می‌شود (پیش‌فرض 60 ثانیه). اگر ترمینال بسته بوده، با باز شدن دوباره معاملات جامانده فرستاده می‌شوند.",
        "Yes, the EA must be active on a chart, the terminal open and the internet connected for data to be sent. A sync runs every few seconds (60 by default). If the terminal was closed, the missed trades are sent when it opens again.",
      ),
    },
    {
      q: tr("می‌شود چند حساب متاتریدر را وصل کرد؟", "Can I connect several MetaTrader accounts?"),
      a: tr(
        "بله. اتصال روی هر حساب جداگانه است نه روی کاربر، پس هر حساب معاملاتی ترمینال و کد اتصال خودش را دارد و معاملاتش زیر همان حساب ژورنال ثبت می‌شود.",
        "Yes. The connection belongs to each account, not to the user, so each trading account has its own terminal and connection code and its trades are logged under that journal account.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("ژورنال معاملاتی", "Trading journal"), path: "/trading-journal" },
    { name: tr("ژورنال متاتریدر", "MetaTrader journal"), path: PATH },
  ];
  return { faqs, breadcrumb, brand };
}

export default function MetatraderJournalPage() {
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
          `ژورنال متاتریدر MT4 و MT5: ثبت خودکار معاملات و اسکرین در ${BRAND_FA}`,
          `MetaTrader journal for MT4 and MT5: auto trade logging and screenshots in ${brand}`,
        )}
        lead={tr(
          `ژورنال نویسی دستی بعد از چند هفته رها می‌شود، چون هر معامله را باید دوباره وارد کنی. ` +
            `اکسپرت ${BRAND_FA} معاملات متاتریدر 4 و 5 را خودکار به ژورنالت می‌فرستد و حتی از لحظه‌ی ورود و خروج عکس می‌گیرد، ` +
            `بدون اینکه رمز حساب معاملاتی را بخواهد. این صفحه توضیح می‌دهد چطور نصب می‌شود و چه چیزی می‌فرستد.`,
          `Manual journaling gets abandoned after a few weeks because every trade must be typed again. The ${brand} EA sends your MetaTrader 4 and 5 trades to your journal automatically and even takes pictures at entry and exit, without asking for your trading account password. This page explains how to install it and what it sends.`,
        )}
        sections={[
          {
            title: tr("چرا ژورنال خودکار از دستی بهتر است؟", "Why is an automatic journal better than a manual one?"),
            paragraphs: [
              tr(
                "ژورنال فقط وقتی کار می‌کند که کامل باشد. اگر فقط معامله‌های خوب را ثبت کنی، آمار دروغ می‌گوید. وارد کردن دستی قیمت‌ها، حجم و زمان‌ها وقت می‌برد و کوچک‌ترین خطا آمار را خراب می‌کند. وقتی داده‌ی خشک معامله خودکار بیاید، تو فقط بخش ارزشمند را می‌نویسی: چرا وارد شدی و چه حسی داشتی.",
                "A journal only works when it is complete. If you log only the good trades, the stats lie. Typing prices, volume and times by hand is slow and the smallest error spoils the numbers. When the raw trade data arrives automatically, you only write the valuable part: why you entered and how you felt.",
              ),
            ],
          },
          {
            title: tr("اتصال متاتریدر به آریون چطور انجام می‌شود؟", "How does MetaTrader connect to Arion?"),
            bullets: [
              { title: tr("1. کد اتصال", "1. Connection code"), body: tr("برای حساب مورد نظر کد اتصال می‌سازی. کد یک‌بارمصرف است و 15 دقیقه اعتبار دارد.", "You create a connection code for the account. The code is single-use and valid for 15 minutes.") },
              { title: tr("2. دانلود اکسپرت", "2. Download the EA"), body: tr("نسخه‌ی MT4 یا MT5 را از همان پنل دانلود می‌کنی و در پوشه‌ی اکسپرت‌های متاتریدر می‌گذاری.", "You download the MT4 or MT5 version from the same panel and put it in MetaTrader's experts folder.") },
              { title: tr("3. نصب روی چارت", "3. Attach to a chart"), body: tr("اکسپرت را روی یک چارت می‌اندازی و کد اتصال را در ورودی PairingCode می‌گذاری. اکسپرت یک بار کد را می‌فرستد.", "You attach the EA to a chart and put the code in the PairingCode input. The EA sends the code once.") },
              { title: tr("4. توکن دائمی", "4. Permanent token"), body: tr("در عوض یک توکن دریافت می‌کند و از آن به بعد فقط توکن رد و بدل می‌شود. هر وقت خواستی از پنل ابطالش می‌کنی.", "In return it receives a token and from then on only the token is exchanged. You can revoke it from the panel whenever you like.") },
            ],
          },
          {
            title: tr("امنیت: رمز حساب و داده‌ها", "Security: your password and data"),
            paragraphs: [
              tr(
                "مهم‌ترین نکته این است که رمز حساب معاملاتی هیچ‌وقت خواسته و ذخیره نمی‌شود. اکسپرت فقط می‌فرستد و چیزی برنمی‌گرداند، پس نمی‌تواند معامله باز یا بسته کند. کد اتصال و توکن اکسپرت هم به شکل خام ذخیره نمی‌شوند و فقط هش SHA-256 آن‌ها نگه داشته می‌شود.",
                "The most important point is that your trading account password is never requested or stored. The EA only sends and returns nothing, so it cannot open or close trades. The connection code and the EA token are also not stored in raw form; only their SHA-256 hash is kept.",
              ),
              tr(
                "با این حال، اکسپرت را فقط از همان صفحه‌ی آریون دانلود کن و فایل‌های ناشناس را روی حساب واقعی اجرا نکن.",
                "Still, download the EA only from the Arion page and do not run unknown files on a live account.",
              ),
            ],
          },
          {
            title: tr("اسکرین ورود و خروج برای هر معامله", "Entry and exit screenshots for every trade"),
            paragraphs: [
              tr(
                "عکس چارت قدرتمندترین بخش ژورنال است چون چیزی را نشان می‌دهد که عدد نشان نمی‌دهد: ساختار بازار در لحظه‌ی تصمیم. با گزینه‌ی SendScreenshots اکسپرت برای معامله‌های تازه یک چارت موقت باز می‌کند، روی زمان معامله می‌برد، ورود، خروج، حد ضرر و حد سود را علامت می‌زند، عکس می‌گیرد و چارت را می‌بندد.",
                "A chart picture is the most powerful part of a journal because it shows what numbers cannot: market structure at the moment of decision. With the SendScreenshots option the EA opens a temporary chart for new trades, moves it to the trade time, marks entry, exit, stop loss and take profit, takes the picture and closes the chart.",
              ),
              tr(
                "تایم‌فریم (ShotTimeframe) و اندازه‌ی عکس را خودت تنظیم می‌کنی. هر معامله حداکثر دو تصویر دارد، دوباره‌فرستادن عکس خودکار را جایگزین می‌کند و تصویری که خودت دستی اضافه کرده‌ای هیچ‌وقت پاک یا عوض نمی‌شود. اگر آپلود به مشکل بخورد، صف بعد از ری‌استارت از فایل‌های روی دیسک برمی‌گردد.",
                "You set the timeframe (ShotTimeframe) and image size yourself. Each trade holds at most two images, resending replaces the automatic image, and an image you added by hand is never deleted or replaced. If an upload fails, the queue is restored after a restart from the files on disk.",
              ),
            ],
          },
          {
            title: tr("بعد از ورود معاملات چه کار می‌کنی؟", "What do you do once trades arrive?"),
            bullets: [
              { title: tr("دلیل و احساس", "Reason and feelings"), body: tr("برای هر معامله‌ی همگام‌شده دلیل ورود، برچسب و احساس بنویس. این فیلدها در همگام‌سازی بعدی بازنویسی نمی‌شوند.", "Write the entry reason, tags and feelings for each synced trade. These fields are not overwritten by the next sync.") },
              { title: tr("چک لیست", "Checklist"), body: tr("چک لیست ورود را برای معامله پر کن و بعدا ببین چه تفاوتی در نتیجه ایجاد کرده.", "Fill in the entry checklist for the trade and later see what difference it made to the result.") },
              { title: tr("آمار و نمودار", "Stats and charts"), body: tr("نرخ برد، سود خالص، رشد حساب و عملکرد به تفکیک جلسه‌ی معاملاتی خودکار حساب می‌شود.", "Win rate, net profit, account growth and performance by trading session are computed automatically.") },
              { title: tr("تطبیق موجودی", "Balance reconciliation"), body: tr("پنل اتصال موجودی متاتریدر را با موجودی ژورنال می‌سنجد و اگر فرقی باشد (مثل واریز یا هزینه‌ی غیرمعاملاتی) نشان می‌دهد.", "The connection panel compares the MetaTrader balance with the journal balance and shows any difference, such as deposits or non-trading charges.") },
            ],
          },
          {
            title: tr("محدودیت‌ها و عیب‌یابی", "Limits and troubleshooting"),
            paragraphs: [
              tr(
                "همگام‌سازی فقط وقتی انجام می‌شود که ترمینال باز، اکسپرت روی چارت فعال و اینترنت وصل باشد. در پنل اتصال وضعیت فعال یا غیرفعال، زمان آخرین همگام‌سازی، نسخه‌ی اکسپرت و زمان آخرین اسکرین را می‌بینی و اگر نسخه‌ی اکسپرت قدیمی باشد، همان‌جا می‌گوید فایل جدید را دانلود کنی.",
                "Syncing happens only when the terminal is open, the EA is active on a chart and the internet is connected. The connection panel shows the active or inactive state, the last sync time, the EA version and the last screenshot time, and if the EA version is old it tells you to download the new file.",
              ),
              tr(
                `اگر تازه شروع کرده‌ای، می‌توانی معاملات را دستی هم در ${BRAND_FA} ثبت کنی و بعد به اتصال خودکار بروی. اتصال خودکار بخشی از ماژول ترید است و بسته به پلنت ممکن است نیاز به اشتراک داشته باشد.`,
                `If you are just starting, you can also log trades by hand in ${brand} and move to the automatic connection later. The automatic connection is part of the trade module and, depending on your plan, may need a subscription.`,
              ),
            ],
          },
        ]}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره ژورنال متاتریدر", "Frequently asked questions about the MetaTrader journal")}
        related={[
          { href: "/trading-journal", label: tr("ژورنال معاملاتی", "Trading journal"), note: tr("همه‌ی امکانات ژورنال: آمار، برچسب، احساسات و عکس.", "All journal features: stats, tags, feelings and images.") },
          { href: "/prop-challenge-tracker", label: tr("ردیاب چالش پراپ", "Prop challenge tracker"), note: tr("قوانین پراپ را روی حساب متاتریدرت دنبال کن.", "Track prop rules on your MetaTrader account.") },
          { href: "/trading-checklist", label: tr("چک لیست ترید", "Trading checklist"), note: tr("هر معامله‌ی همگام‌شده را با چک لیست تکمیل کن.", "Complete each synced trade with a checklist.") },
          { href: "/risk-calculator", label: tr("ماشین حساب ریسک", "Risk calculator"), note: tr("قبل از ورود حجم و هدف را حساب کن.", "Work out size and targets before entering.") },
          { href: "/forex-sessions", label: tr("ساعت بازار فارکس", "Forex market hours"), note: tr("بهترین ساعت معامله به وقت ایران.", "Best trading hours in Iran time.") },
        ]}
      />
    </>
  );
}
