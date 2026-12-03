import type { Metadata } from "next";
import { relatedArticlesFor } from "@/lib/landingArticles";
import { SeoToolPage, type ToolSection } from "@/components/SeoToolPage";
import { ToolRiskCalc } from "@/components/ToolRiskCalc";
import type { SeoFaq } from "@/components/SeoLanding";
import { BRAND_FA, brandName } from "@/lib/brand";
import { tr } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";
import { toolJsonLd } from "@/lib/toolSeo";

const PATH = "/risk-calculator";

export function generateMetadata(): Metadata {
  const brand = brandName();
  return pageMetadata({
    title: tr(
      `ماشین حساب ریسک و ریوارد فارکس رایگان | ${BRAND_FA}`,
      `Free forex risk and reward calculator | ${brand}`,
    ),
    description: tr(
      "ماشین حساب رایگان ریسک: موجودی، درصد ریسک و حد ضرر را بده و لات، مبلغ ریسک و هدف سود با ریسک به ریوارد 1:1، 1:2 و 1:3 را ببین.",
      "Free risk calculator: enter balance, risk percent and stop loss to see the lot size, risk amount and profit targets at 1:1, 1:2 and 1:3 risk to reward.",
    ),
    path: PATH,
    keywords: tr(
      "ماشین حساب ریسک|محاسبه ریسک|ماشین حساب ریسک به ریوارد|محاسبه ریسک به ریوارد|ریسک به ریوارد|نسبت ریسک به سود|محاسبه حد ضرر|محاسبه حد سود|محاسبه حد ضرر و حد سود|ماشین حساب حد ضرر|ماشین حساب ریسک فارکس|ماشین حساب مدیریت سرمایه|مدیریت ریسک فارکس|محاسبه ریسک معامله|درصد ریسک در هر معامله|محاسبه لات با ریسک|risk reward calculator|حجم معامله با درصد ریسک|هدف سود 1 به 2|ماشین حساب ریوارد",
      "risk calculator|forex risk calculator|risk reward calculator|risk to reward ratio calculator|stop loss calculator|take profit calculator|position size calculator|risk percent calculator|1:2 risk reward|money management calculator",
    ).split("|"),
    ownOgImage: true,
    ogTitle: tr("ماشین حساب ریسک و ریوارد", "Risk and reward calculator"),
  });
}

function content() {
  const brand = brandName();
  const faqs: SeoFaq[] = [
    {
      q: tr("ریسک به ریوارد یعنی چه؟", "What does risk to reward mean?"),
      a: tr(
        "نسبت مبلغی که در یک معامله ریسک می‌کنی به مبلغی که امید داری ببری. اگر 50 دلار ریسک کنی و هدفت 100 دلار باشد، ریسک به ریوارد 1:2 است. هر چه این نسبت بالاتر باشد، با نرخ برد کمتر هم می‌شود سودده ماند.",
        "The ratio of the amount you risk on a trade to the amount you hope to win. If you risk 50 dollars and aim for 100, the risk to reward is 1:2. The higher the ratio, the lower the win rate you need to stay profitable.",
      ),
    },
    {
      q: tr("ریسک به ریوارد چطور محاسبه می‌شود؟", "How is risk to reward calculated?"),
      a: tr(
        "فاصله‌ی ورود تا هدف سود را بر فاصله‌ی ورود تا حد ضرر تقسیم می‌کنی. مثلا ورود 1.0850، حد ضرر 1.0830 (20 پیپ) و هدف 1.0890 (40 پیپ) یعنی 1:2. این ابزار هدف 1:1، 1:2 و 1:3 را از روی حد ضرر خودت نشان می‌دهد.",
        "Divide the distance from entry to take profit by the distance from entry to stop loss. For example entry 1.0850, stop 1.0830 (20 pips) and target 1.0890 (40 pips) is 1:2. This tool shows the 1:1, 1:2 and 1:3 targets from your own stop loss.",
      ),
    },
    {
      q: tr("چطور حد ضرر و حد سود را محاسبه کنم؟", "How do I calculate stop loss and take profit?"),
      a: tr(
        "حد ضرر را بر اساس ساختار بازار بگذار (پشت یک سطح یا سوینگ)، نه بر اساس مبلغی که دوست داری ببازی. بعد حجم را از حد ضرر و درصد ریسک حساب کن. حد سود را هم با ضرب فاصله‌ی حد ضرر در نسبت دلخواه به‌دست بیاور که ماشین حساب بالا همین کار را با قیمت دقیق می‌کند.",
        "Place the stop by market structure (behind a level or swing), not by the amount you like to lose. Then compute size from the stop and risk percent. Take profit comes from multiplying the stop distance by your chosen ratio, which the calculator above does with exact prices.",
      ),
    },
    {
      q: tr("درصد ریسک مناسب برای هر معامله چقدر است؟", "What risk percent per trade is reasonable?"),
      a: tr(
        "بیشتر تریدرها بین 0.5 تا 2 درصد موجودی را ریسک می‌کنند. تازه‌کارها بهتر است از 0.5 تا 1 درصد شروع کنند. ریسک بیشتر از 5 درصد در هر معامله خطرناک است و ماشین حساب هم در این حالت هشدار می‌دهد.",
        "Most traders risk 0.5 to 2 percent of the balance. Beginners should start at 0.5 to 1 percent. Risking more than 5 percent per trade is dangerous and the calculator warns you in that case.",
      ),
    },
    {
      q: tr("اگر حد ضرر را با قیمت وارد کنم چه فرقی دارد؟", "What is different if I enter the stop as a price?"),
      a: tr(
        "با قیمت ورود و قیمت حد ضرر، ماشین حساب خودش فاصله را به پیپ تبدیل می‌کند، جهت معامله را از موقعیت حد ضرر می‌فهمد و قیمت دقیق هدف‌های 1:1 تا 1:3 را هم نشان می‌دهد. با وارد کردن فقط فاصله به پیپ، قیمت هدف نشان داده نمی‌شود.",
        "With the entry and stop prices, the calculator converts the distance to pips itself, infers the direction from the stop position and also shows the exact prices of the 1:1 to 1:3 targets. If you enter only the pip distance, target prices are not shown.",
      ),
    },
    {
      q: tr("چرا لات گرد می‌شود و ریسک واقعی کمی کمتر است؟", "Why is the lot rounded and the real risk slightly lower?"),
      a: tr(
        "لات به پایین و تا دو رقم اعشار گرد می‌شود چون بروکرها کوچک‌ترین حجم را معمولا 0.01 می‌گذارند و گرد کردن به بالا ریسک را از هدف بیشتر می‌کرد. به همین دلیل ریسک واقعی نشان‌داده‌شده کمی کمتر یا برابر هدف است.",
        "The lot is rounded down to two decimals because brokers usually set the smallest size at 0.01, and rounding up would push risk above your target. That is why the displayed actual risk is slightly below or equal to the target.",
      ),
    },
    {
      q: tr("این ماشین حساب برای طلا و ارز دیجیتال هم درست است؟", "Does it work for gold and crypto?"),
      a: tr(
        "بله، نمادهایی مثل XAUUSD، شاخص‌ها و چند ارز دیجیتال هم در فهرست هستند و با اندازه‌ی قرارداد رایج حساب می‌شوند (برای طلا هر لات 100 اونس). چون مشخصات قرارداد بین بروکرها فرق می‌کند، پیش از معامله‌ی واقعی با مشخصات نماد در پلتفرمت مقایسه کن.",
        "Yes, symbols such as XAUUSD, indices and a few cryptocurrencies are in the list and use the common contract size (for gold one lot is 100 ounces). Because contract specs differ between brokers, compare with your platform's symbol specification before a live trade.",
      ),
    },
    {
      q: tr("فرق این ابزار با ماشین حساب لات چیست؟", "How is this different from the lot size calculator?"),
      a: tr(
        "هر دو یک منطق دارند. ماشین حساب لات روی حجم و ارزش پیپ تمرکز می‌کند، و این ابزار علاوه بر لات، هدف سود در ریسک به ریوارد 1:1 تا 1:3 و ورود با قیمت را هم نشان می‌دهد. همین ابزار در ژورنال آریون کنار ثبت معامله هم هست.",
        "They share the same logic. The lot size calculator focuses on size and pip value, while this tool also shows profit targets at 1:1 to 1:3 risk to reward and accepts prices. The same tool also sits next to trade logging in the Arion journal.",
      ),
    },
  ];
  const breadcrumb = [
    { name: brand, path: "/" },
    { name: tr("ماشین حساب ریسک", "Risk calculator"), path: PATH },
  ];
  const sections: ToolSection[] = [
    {
      title: tr("ریسک به ریوارد چرا مهم‌تر از نرخ برد است؟", "Why risk to reward matters more than win rate"),
      paragraphs: [
        tr(
          "خیلی از تریدرها دنبال استراتژی با نرخ برد بالا می‌گردند، در حالی که سودآوری از ترکیب دو عدد می‌آید: چند درصد معاملات را می‌بری و در هر برد چقدر بیشتر از هر باخت می‌گیری. با ریسک به ریوارد 1:2 فقط باید بیش از یک سوم معاملات را ببری تا سر به سر شوی. با 1:1 باید بیش از نیمی از معاملات را ببری.",
          "Many traders hunt for a strategy with a high win rate, but profitability comes from combining two numbers: how many trades you win and how much more each win earns than each loss. With 1:2 risk to reward you only need to win more than a third of trades to break even. With 1:1 you must win more than half.",
        ),
        tr(
          "پس قبل از ورود دو سوال بپرس: اگر حد ضرر بخورد چقدر از دست می‌دهم و اگر هدف بخورد چقدر می‌گیرم؟ جواب هر دو را ماشین حساب بالا با عدد دقیق می‌دهد.",
          "So ask two questions before entering: how much do I lose if the stop is hit and how much do I gain if the target is hit? The calculator above answers both with exact figures.",
        ),
      ],
    },
    {
      title: tr("فرمول‌ها", "The formulas"),
      formula: "risk amount = balance x risk % / 100\nlots = risk amount / (stop in pips x pip value per lot)\ntarget = stop distance x R",
      paragraphs: [
        tr(
          "ارزش پیپ برای یک لات از اندازه‌ی پیپ و اندازه‌ی قرارداد به‌دست می‌آید و در حساب دلاری برای نمادهایی که ارز دومشان دلار نیست تبدیل می‌شود. این ابزار همان تابع ماشین حساب ریسک ژورنال آریون را به کار می‌برد، پس نتیجه‌ی هر دو یکی است. اگر قیمت ورود را وارد نکنی و نماد مثل USDJPY باشد، ارزش پیپ تقریبی است و هشدار می‌گیری.",
          "The pip value per lot comes from the pip size and contract size, and in a dollar account is converted for symbols whose second currency is not the dollar. This tool uses the same function as the Arion journal's risk calculator, so both give the same result. If you do not enter an entry price and the symbol is like USDJPY, the pip value is approximate and you get a warning.",
        ),
      ],
    },
    {
      title: tr("مثال محاسبه", "Worked example"),
      paragraphs: [
        tr(
          "حساب 5000 دلاری، ریسک 1 درصد، معامله روی EURUSD با حد ضرر 25 پیپ: مبلغ ریسک 50 دلار و لات 0.2. هدف 1:1 برابر 25 پیپ و حدود 50 دلار، هدف 1:2 برابر 50 پیپ و حدود 100 دلار، و هدف 1:3 برابر 75 پیپ و حدود 150 دلار است.",
          "A 5000 dollar account, 1 percent risk, EURUSD trade with a 25 pip stop: the risk amount is 50 dollars and the lot is 0.2. The 1:1 target is 25 pips and about 50 dollars, the 1:2 target is 50 pips and about 100 dollars, and the 1:3 target is 75 pips and about 150 dollars.",
        ),
      ],
    },
    {
      title: tr("قاعده‌های کاربردی مدیریت ریسک", "Practical risk management rules"),
      bullets: [
        { title: tr("اول حد ضرر، بعد حجم", "Stop first, then size"), body: tr("حد ضرر را بر اساس بازار بگذار و حجم را با آن تنظیم کن، نه برعکس.", "Place the stop by the market and fit the size to it, not the other way round.") },
        { title: tr("سقف روزانه تعیین کن", "Set a daily cap"), body: tr("مثلا بعد از دو یا سه ضرر یا 3 درصد افت روزانه معامله را متوقف کن. این قاعده برای چالش پراپ هم حیاتی است.", "For example stop trading after two or three losses or a 3 percent daily drop. This rule is vital in a prop challenge too.") },
        { title: tr("ریسک ثابت داشته باش", "Keep risk constant"), body: tr("بعد از چند برد ریسک را بالا نبر و بعد از چند باخت برای جبران بیشترش نکن.", "Do not raise risk after a few wins or increase it to recover after losses.") },
        { title: tr("اسپرد و لغزش را حساب کن", "Allow for spread and slippage"), body: tr("نزدیک اخبار ضرر واقعی می‌تواند کمی بیشتر از عدد محاسبه‌شده شود.", "Near news the real loss can be slightly larger than the computed figure.") },
      ],
    },
  ];
  return { faqs, breadcrumb, sections, brand };
}

export default function RiskCalculatorPage() {
  const { faqs, breadcrumb, sections, brand } = content();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            toolJsonLd({
              path: PATH,
              name: tr("ماشین حساب ریسک و ریوارد", "Risk and reward calculator"),
              description: tr("ماشین حساب رایگان ریسک، لات و هدف سود با ریسک به ریوارد", "Free calculator for risk, lot size and profit targets by risk to reward"),
              category: "FinanceApplication",
              breadcrumb,
              faqs,
            }),
          ),
        }}
      />
      <SeoToolPage
        articles={relatedArticlesFor(PATH)}
        breadcrumb={breadcrumb}
        h1={tr("ماشین حساب ریسک و ریوارد فارکس", "Forex risk and reward calculator")}
        lead={tr(
          "موجودی، درصد ریسک و حد ضرر را وارد کن تا حجم لات، مبلغ ریسک و هدف‌های 1:1، 1:2 و 1:3 را ببینی. با فاصله به پیپ یا با قیمت ورود و حد ضرر کار می‌کند. رایگان و بدون ثبت نام.",
          "Enter your balance, risk percent and stop loss to see the lot size, risk amount and the 1:1, 1:2 and 1:3 targets. It works with a pip distance or with entry and stop prices. Free, no sign-up.",
        )}
        toolTitle={tr("ماشین حساب ریسک", "Risk calculator")}
        tool={<ToolRiskCalc />}
        sections={sections}
        faqs={faqs}
        faqTitle={tr("سوال‌های رایج درباره ریسک و ریوارد", "Frequently asked questions about risk and reward")}
        related={[
          { href: "/lot-size-calculator", label: tr("محاسبه حجم لات", "Lot size calculator"), note: tr("تمرکز روی لات و ارزش پیپ هر نماد.", "Focus on lot size and each symbol's pip value.") },
          { href: "/trading-journal", label: tr("ژورنال معاملاتی", "Trading journal"), note: tr("ثبت معامله با ماشین حساب ریسک کامل.", "Log trades with the full risk calculator.") },
          { href: "/prop-challenge-tracker", label: tr("ردیاب چالش پراپ", "Prop challenge tracker"), note: tr("سقف ضرر روزانه و کلی را دنبال کن.", "Track the daily and overall loss caps.") },
          { href: "/trading-checklist", label: tr("چک لیست ترید", "Trading checklist"), note: tr("حجم و ریسک به ریوارد را در چک لیست ورود بگذار.", "Put size and risk to reward in your entry checklist.") },
          { href: "/blog/risk-reward-ratio", label: tr("ریسک به ریوارد", "Risk to reward ratio"), note: tr("مقاله‌ی کامل درباره‌ی نسبت ریسک به سود.", "A full article on the risk to reward ratio.") },
        ]}
        ctaText={tr(
          `در ${brand} معاملاتت را ثبت کن و ریسک هر معامله را با ماشین حساب کامل ریسک دنبال کن.`,
          `Log your trades in ${brand} and track the risk of each one with the full risk calculator.`,
        )}
      />
    </>
  );
}
