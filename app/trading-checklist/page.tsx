import type { Metadata } from "next";
import { relatedArticlesFor } from "@/lib/landingArticles";
import { SeoLanding, type SeoFaq } from "@/components/SeoLanding";
import { BRAND_FA, brandName } from "@/lib/brand";
import { tr } from "@/lib/i18n";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";

const PATH = "/trading-checklist";

export function generateMetadata(): Metadata {
  const brand = brandName();
  return pageMetadata({
    title: tr(
      `چک لیست ترید و ورود به معامله فارکس | ${BRAND_FA}`,
      `Trading checklist for forex trade entries | ${brand}`,
    ),
    description: tr(
      "چک لیست ترید خودت را بساز: شرط‌های ورود به معامله را تیک بزن و وضعیتش را روی هر معامله ثبت کن تا ببینی رعایت چک لیست چقدر روی نتیجه اثر دارد.",
      "Build your own trading checklist: tick your entry conditions and save its state on every trade so you can see how much following the checklist affects your results.",
    ),
    path: PATH,
    keywords: tr(
      "چک لیست ترید|چک لیست معاملاتی|چک لیست ورود به معامله|چک لیست فارکس|چک لیست قبل از ورود|چک لیست تریدر|چک لیست معامله گر|چک لیست پرایس اکشن|چک لیست سشن لندن|قوانین ورود به معامله|شرایط ورود به معامله|چک لیست ژورنال|چک لیست ژورنال ترید|نمونه چک لیست ترید|چک لیست طلا|چک لیست رعایت استراتژی|پلن معاملاتی|ترید پلن|ورود بدون برنامه|checklist ترید",
      "trading checklist|forex trading checklist|trade entry checklist|pre-trade checklist|trading plan checklist|trader checklist template|journal checklist|checklist before entering a trade|trading rules checklist|price action checklist",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr(`چک لیست ترید ${BRAND_FA}`, `Trading checklist in ${brand}`),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("چک لیست ترید چیست و چه کاربردی دارد؟", "What is a trading checklist and what is it for?"),
      a: tr(
        "فهرستی از شرط‌هایی که پیش از ورود به معامله باید رعایت شده باشند، مثل جهت روند، سطح مهم، تایید کندلی، ریسک به ریوارد و نبودن خبر مهم. کارش این است که تصمیم را از حس لحظه به قاعده‌ی از پیش نوشته‌شده ببرد.",
        "A list of conditions that must be met before entering a trade, such as trend direction, key level, candle confirmation, risk to reward and no major news. Its job is to move the decision from the feeling of the moment to a rule written in advance.",
      ),
    },
    {
      q: tr("چک لیست ورود به معامله فارکس باید چه موردهایی داشته باشد؟", "What should a forex trade entry checklist contain?"),
      a: tr(
        "به استراتژی خودت بستگی دارد، اما معمولا: جهت تایم‌فریم بالاتر، نزدیکی به حمایت یا مقاومت، سیگنال ورود، حد ضرر منطقی، ریسک به ریوارد حداقل 1:2، حجم بر اساس درصد ریسک و چک کردن تقویم اقتصادی. موردهای کم و مشخص بهتر از فهرست بلند است.",
        "It depends on your strategy, but usually: higher timeframe direction, proximity to support or resistance, an entry signal, a sensible stop loss, at least 1:2 risk to reward, size based on risk percent and a check of the economic calendar. A few clear items beat a long list.",
      ),
    },
    {
      q: tr("چطور در آریون چک لیست بسازم؟", "How do I create a checklist in Arion?"),
      a: tr(
        "از بخش چک لیست‌های ترید یک چک لیست جدید بساز، اسم و رنگ بده و موردها را بنویس (حداقل دو مورد). می‌توانی نکته هم اضافه کنی، مثلا «فقط در سشن لندن». چک لیست را کپی و ویرایش هم می‌کنی تا برای هر استراتژی یک نسخه داشته باشی.",
        "From the trade checklists section create a new checklist, give it a name and colour and write its items (at least two). You can add notes, for example “London session only”. You can also duplicate and edit a checklist so each strategy has its own version.",
      ),
    },
    {
      q: tr("آیا ناقص بودن چک لیست جلوی ثبت معامله را می‌گیرد؟", "Does an incomplete checklist block logging a trade?"),
      a: tr(
        "نه. حتی اگر چک لیست را الزامی کنی، ناقص ماندنش فقط هشدار می‌دهد و هیچ‌وقت ثبت معامله را نمی‌بندد. دلیلش ساده است: ژورنالی که فقط معامله‌های منظم را بپذیرد، آمار واقعی نشان نمی‌دهد.",
        "No. Even if you mark a checklist as required, leaving it incomplete only shows a warning and never blocks logging. The reason is simple: a journal that accepts only tidy trades does not show real stats.",
      ),
    },
    {
      q: tr("وضعیت چک لیست روی هر معامله چطور ذخیره می‌شود؟", "How is the checklist state saved on each trade?"),
      a: tr(
        "در لحظه‌ی ثبت معامله، متن موردها و تیک‌ها به‌صورت یک عکس لحظه‌ای روی خود معامله ذخیره می‌شود، نه ارجاع زنده. پس اگر بعدا چک لیست را عوض کنی یا حذف کنی، معامله‌های قدیمی همان چیزی را نشان می‌دهند که روز ثبت داشتند.",
        "At the moment you log a trade, the items' text and ticks are saved on the trade itself as a snapshot, not a live reference. So if you later change or delete the checklist, old trades still show what they had on the day they were logged.",
      ),
    },
    {
      q: tr("می‌توانم چند چک لیست برای استراتژی‌های مختلف داشته باشم؟", "Can I have several checklists for different strategies?"),
      a: tr(
        "بله، هر تعداد چک لیست می‌سازی و موقع ثبت هر معامله یکی را انتخاب می‌کنی. بعدا می‌توانی معاملات هر چک لیست را جدا فیلتر کنی و ببینی کدام استراتژی بهتر جواب داده.",
        "Yes, you can create any number of checklists and choose one when logging each trade. Later you can filter the trades of each checklist and see which strategy worked better.",
      ),
    },
    {
      q: tr("چک لیست چطور به کنترل احساسات کمک می‌کند؟", "How does a checklist help control emotions?"),
      a: tr(
        "وقتی موقع وسوسه‌ی ورود مجبوری چند شرط را یکی‌یکی تیک بزنی، چند ثانیه مکث ایجاد می‌شود و همین مکث جلوی بخش بزرگی از معاملات انتقامی و عجولانه را می‌گیرد. بعدا هم در ژورنال می‌بینی معامله‌هایی که چک لیست‌شان ناقص بود چه نتیجه‌ای داشتند.",
        "When you must tick several conditions one by one at the moment of temptation, a few seconds of pause appear, and that pause stops a good share of revenge and hasty trades. Later the journal shows how trades with an incomplete checklist turned out.",
      ),
    },
    {
      q: tr("آیا نمونه چک لیست آماده هم هست؟", "Is there a ready-made checklist sample?"),
      a: tr(
        "در همین صفحه یک نمونه‌ی ساده آمده که می‌توانی از آن شروع کنی. چک لیست خوب شخصی است و باید با استراتژی خودت جور باشد، پس نمونه را بعد از چند معامله ویرایش کن.",
        "A simple sample is on this page for you to start from. A good checklist is personal and must fit your own strategy, so edit the sample after a few trades.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("ژورنال معاملاتی", "Trading journal"), path: "/trading-journal" },
    { name: tr("چک لیست ترید", "Trading checklist"), path: PATH },
  ];
  return { faqs, breadcrumb, brand };
}

export default function TradingChecklistPage() {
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
          `چک لیست ترید و ورود به معامله فارکس در ${BRAND_FA}`,
          `Trading checklist for forex trade entries in ${brand}`,
        )}
        lead={tr(
          `خلبان‌ها هر پرواز را با چک لیست شروع می‌کنند، نه چون بلد نیستند، بلکه چون خسته و عجول بودن در آسمان گران تمام می‌شود. ` +
            `بازار هم همین‌طور است. در ${BRAND_FA} چک لیست ورود خودت را می‌سازی، پیش از ثبت هر معامله تیک می‌زنی و وضعیتش ` +
            `روی همان معامله می‌ماند تا بعدا ببینی رعایت قاعده‌ها چه فرقی در نتیجه‌ات ساخته.`,
          `Pilots start every flight with a checklist, not because they do not know how to fly but because being tired and hasty is costly in the air. The market is the same. In ${brand} you build your own entry checklist, tick it before logging each trade, and its state stays on that trade so you can later see what following the rules did to your results.`,
        )}
        sections={[
          {
            title: tr("چرا تریدر به چک لیست نیاز دارد؟", "Why does a trader need a checklist?"),
            paragraphs: [
              tr(
                "بیشتر ضررهای بزرگ از ندانستن نمی‌آیند؛ از انجام ندادن چیزی می‌آیند که می‌دانی. می‌دانی باید جهت روند بزرگ‌تر را ببینی، می‌دانی باید حد ضرر بگذاری و حجم را حساب کنی، اما بعد از چند ضرر یا وسط هیجان یک بازار پرنوسان، همین کارهای ساده جا می‌افتند.",
                "Most big losses come not from not knowing but from not doing what you know. You know you should check the bigger trend, set a stop and compute size, but after a few losses or amid the excitement of a volatile market these simple steps slip away.",
              ),
              tr(
                "چک لیست حافظه‌ی بیرونی توست. وقتی مغز در حالت هیجان است، یک فهرست مکتوب تصمیم را از حس به قاعده برمی‌گرداند.",
                "A checklist is your external memory. When the brain is in an excited state, a written list brings the decision back from feeling to rule.",
              ),
            ],
          },
          {
            title: tr("نمونه‌ی چک لیست ورود به معامله", "A sample trade entry checklist"),
            bullets: [
              { title: tr("1. روند تایم‌فریم بالاتر", "1. Higher timeframe trend"), body: tr("آیا جهت معامله با روند تایم‌فریم بالاتر هماهنگ است یا دلیل روشنی برای خلاف آن دارم؟", "Does the trade direction agree with the higher timeframe trend, or do I have a clear reason to go against it?") },
              { title: tr("2. سطح مهم", "2. A key level"), body: tr("آیا قیمت به یک حمایت، مقاومت یا ناحیه‌ی مشخص رسیده، نه وسط هیچ‌جا؟", "Has price reached a defined support, resistance or zone, rather than the middle of nowhere?") },
              { title: tr("3. سیگنال ورود", "3. Entry signal"), body: tr("آیا الگوی ورود من کامل شده و کندل بسته شده است؟", "Has my entry pattern completed and the candle closed?") },
              { title: tr("4. حد ضرر و حجم", "4. Stop loss and size"), body: tr("حد ضرر در جای منطقی است و حجم را با درصد ریسک حساب کرده‌ام؟", "Is the stop in a logical place and have I sized with my risk percent?") },
              { title: tr("5. ریسک به ریوارد", "5. Risk to reward"), body: tr("نسبت ریسک به سود حداقل 1:2 است؟", "Is the risk to reward at least 1:2?") },
              { title: tr("6. خبر و جلسه", "6. News and session"), body: tr("خبر مهمی در نیم ساعت آینده نیست و در جلسه‌ی معاملاتی مناسب هستم؟", "Is there no major news in the next half hour, and am I in a suitable trading session?") },
            ],
          },
          {
            title: tr(`چک لیست ترید در ${BRAND_FA} چطور کار می‌کند؟`, `How do trading checklists work in ${brand}?`),
            bullets: [
              { title: tr("ساخت و ویرایش", "Create and edit"), body: tr("اسم، رنگ، موردها و نکته‌ها را خودت می‌نویسی. هر چک لیست حداقل دو مورد دارد.", "You write the name, colour, items and notes yourself. Each checklist has at least two items.") },
              { title: tr("کپی برای هر استراتژی", "Duplicate for each strategy"), body: tr("یک چک لیست را کپی کن و فقط تفاوت‌ها را عوض کن، مثلا یک نسخه برای لندن و یک نسخه برای نیویورک.", "Duplicate a checklist and change only the differences, for example one version for London and one for New York.") },
              { title: tr("الزامی یعنی هشدار", "Required means a warning"), body: tr("می‌توانی چک لیستی را الزامی علامت بزنی؛ ناقص ماندنش فقط هشدار می‌دهد و جلوی ثبت معامله را نمی‌گیرد.", "You can mark a checklist as required; leaving it incomplete only shows a warning and does not block logging.") },
              { title: tr("انتخاب هنگام ثبت معامله", "Choose it while logging a trade"), body: tr("در فرم ثبت معامله بخش چک لیست هست؛ موردها را تیک می‌زنی و معامله را ثبت می‌کنی.", "The trade form has a checklist section; you tick the items and log the trade.") },
            ],
          },
          {
            title: tr("عکس لحظه‌ای از وضعیت چک لیست", "A snapshot of the checklist state"),
            paragraphs: [
              tr(
                "وقتی معامله ثبت می‌شود، متن موردها و تیک‌های همان لحظه روی خود معامله ذخیره می‌شود، همراه با تعداد موردهای انجام‌شده از کل. این یعنی ارجاع زنده نیست. اگر ماه بعد چک لیست را بازنویسی کنی، معامله‌های قدیمی همان چیزی را نشان می‌دهند که در روز ثبت رعایت کرده بودی و آمار گذشته دروغ نمی‌شود.",
                "When a trade is logged, the items' text and ticks at that moment are saved on the trade itself, along with the count of items done out of the total. It is not a live reference. If you rewrite the checklist next month, old trades still show what you actually followed on the day, and past stats do not become false.",
              ),
              tr(
                "از طرف دیگر می‌توانی معاملات هر چک لیست را جدا ببینی و مقایسه کنی که معامله‌های با چک لیست کامل بهتر بودند یا کم‌ترین تفاوتی نداشتند. این مقایسه همان چیزی است که چک لیست را از یک تشریفات به ابزار بهبود تبدیل می‌کند.",
                "You can also view each checklist's trades separately and compare whether complete-checklist trades did better or made no difference. That comparison turns a checklist from a formality into an improvement tool.",
              ),
            ],
          },
          {
            title: tr("نکته‌هایی برای نوشتن چک لیست خوب", "Tips for writing a good checklist"),
            bullets: [
              { title: tr("کوتاه نگه دار", "Keep it short"), body: tr("بین پنج تا هفت مورد. فهرست طولانی را وسط بازار کسی تا آخر نمی‌خواند.", "Five to seven items. Nobody reads a long list to the end in the middle of the market.") },
              { title: tr("بله یا خیر بنویس", "Write yes or no items"), body: tr("هر مورد باید جوابی روشن داشته باشد، نه «احساس خوبی دارم».", "Each item should have a clear answer, not “I feel good about it”.") },
              { title: tr("بعد از هر هفته مرور کن", "Review after each week"), body: tr("موردی که هیچ‌وقت چیزی را رد نمی‌کند حذف کن و موردی را که علت ضررهایت بود اضافه کن.", "Remove an item that never rejects anything and add one that caused your losses.") },
              { title: tr("با ریسک گره بزن", "Tie it to risk"), body: tr("یکی از موردها همیشه باید محاسبه‌ی حجم با درصد ریسک باشد.", "One item should always be sizing the position by risk percent.") },
            ],
          },
          {
            title: tr("یک یادآوری صادقانه", "An honest reminder"),
            paragraphs: [
              tr(
                "چک لیست سود را تضمین نمی‌کند. فقط کمک می‌کند طبق برنامه‌ای که خودت نوشته‌ای رفتار کنی. این صفحه آموزشی است و توصیه‌ی مالی نیست، و معامله در بازارهای مالی همیشه ریسک زیان دارد.",
                "A checklist does not guarantee profit. It only helps you act on the plan you wrote yourself. This page is educational and not financial advice, and trading financial markets always carries a risk of loss.",
              ),
            ],
          },
        ]}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره چک لیست ترید", "Frequently asked questions about trading checklists")}
        related={[
          { href: "/trading-journal", label: tr("ژورنال معاملاتی", "Trading journal"), note: tr("چک لیست بخشی از فرم ثبت معامله است.", "The checklist is part of the trade logging form.") },
          { href: "/risk-calculator", label: tr("ماشین حساب ریسک", "Risk calculator"), note: tr("مورد حجم و ریسک به ریوارد را همین‌جا حساب کن.", "Work out the size and risk to reward item here.") },
          { href: "/economic-calendar", label: tr("تقویم اقتصادی", "Economic calendar"), note: tr("مورد «خبر مهم نیست» را با تقویم چک کن.", "Check the “no major news” item with the calendar.") },
          { href: "/forex-sessions", label: tr("ساعت بازار فارکس", "Forex market hours"), note: tr("جلسه‌ی مناسب معامله را بشناس.", "Know the right session to trade.") },
          { href: "/metatrader-journal", label: tr("ژورنال متاتریدر", "MetaTrader journal"), note: tr("معاملات را خودکار بگیر و فقط چک لیست را پر کن.", "Get trades automatically and just fill the checklist.") },
        ]}
      />
    </>
  );
}
