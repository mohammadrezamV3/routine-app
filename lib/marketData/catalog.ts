// کاتالوگ 250 نماد پلتفرم چارت حرفه‌ای. خالص و کلاینت‌سیف.
// providerSymbol = نماد یاهو؛ label با getter تا زبان موقع خوندن اعمال بشه (نه موقع import).
import { tr } from "../i18n";
import type { MarketCategory, MarketSymbol } from "./types";

const NAMES = new Map<string, [string, string]>();

function sym(code: string, category: MarketCategory, fa: string, en: string, providerSymbol: string, digits: number, pip: number): MarketSymbol {
  NAMES.set(code, [fa, en]);
  return { code, category, digits, pip, providerSymbol, get label() { return tr(fa, en); } };
}

// ── فارکس ──────────────────────────────────────────────
const CCY: Record<string, [string, string]> = {
  USD: ["دلار", "USD"], EUR: ["یورو", "EUR"], GBP: ["پوند", "GBP"], JPY: ["ین", "JPY"], CHF: ["فرانک", "CHF"],
  CAD: ["دلار کانادا", "CAD"], AUD: ["دلار استرالیا", "AUD"], NZD: ["دلار نیوزیلند", "NZD"],
  TRY: ["لیر ترکیه", "TRY"], ZAR: ["رند آفریقای جنوبی", "ZAR"], MXN: ["پزو مکزیک", "MXN"], SGD: ["دلار سنگاپور", "SGD"],
  HKD: ["دلار هنگ‌کنگ", "HKD"], SEK: ["کرون سوئد", "SEK"], NOK: ["کرون نروژ", "NOK"], PLN: ["زلوتی لهستان", "PLN"],
  CNH: ["یوان چین", "CNH"], DKK: ["کرون دانمارک", "DKK"], HUF: ["فورینت مجارستان", "HUF"], CZK: ["کرون چک", "CZK"],
  INR: ["روپیه هند", "INR"], BRL: ["رئال برزیل", "BRL"], THB: ["بات تایلند", "THB"],
  KRW: ["وون کره جنوبی", "KRW"], IDR: ["روپیه اندونزی", "IDR"], PHP: ["پزو فیلیپین", "PHP"], TWD: ["دلار تایوان", "TWD"],
  CLP: ["پزو شیلی", "CLP"], COP: ["پزو کلمبیا", "COP"], AED: ["درهم امارات", "AED"], SAR: ["ریال عربستان", "SAR"],
  ILS: ["شیکل اسرائیل", "ILS"], EGP: ["پوند مصر", "EGP"], MYR: ["رینگیت مالزی", "MYR"], VND: ["دونگ ویتنام", "VND"],
};
const COARSE_QUOTES = new Set(["JPY", "HUF", "INR", "THB", "KRW", "IDR", "PHP", "TWD", "CLP", "COP", "EGP", "VND"]);

function fx(pair: string): MarketSymbol {
  const base = pair.slice(0, 3);
  const quote = pair.slice(3);
  const coarse = COARSE_QUOTES.has(quote);
  const ySym = quote === "CNH" ? "CNY=X" : `${pair}=X`;
  return sym(pair, "forex", `${CCY[base][0]} / ${CCY[quote][0]}`, `${CCY[base][1]} / ${CCY[quote][1]}`, ySym, coarse ? 3 : 5, coarse ? 0.01 : 0.0001);
}

const FOREX_PAIRS = [
  // میجرها
  "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD",
  // کراس‌ها
  "EURGBP", "EURJPY", "EURCHF", "EURAUD", "EURCAD", "EURNZD", "GBPJPY", "GBPCHF", "GBPAUD", "GBPCAD", "GBPNZD",
  "AUDJPY", "AUDNZD", "AUDCAD", "AUDCHF", "CADJPY", "CADCHF", "CHFJPY", "NZDJPY", "NZDCAD", "NZDCHF",
  // اگزاتیک
  "USDTRY", "USDZAR", "USDMXN", "USDSGD", "USDHKD", "USDSEK", "USDNOK", "USDPLN", "USDCNH", "USDDKK",
  "USDHUF", "USDCZK", "USDINR", "USDBRL", "USDTHB", "EURTRY", "EURPLN", "EURSEK", "EURNOK", "EURHUF",
  "SGDJPY", "ZARJPY",
  // اگزاتیک و کراس‌های بیشتر
  "USDKRW", "USDIDR", "USDPHP", "USDTWD", "USDCLP", "USDCOP", "USDAED", "USDSAR", "USDILS", "USDEGP",
  "USDMYR", "USDVND", "EURCZK", "EURDKK", "EURINR", "EURZAR", "GBPTRY", "GBPSEK", "GBPINR", "GBPNOK",
];

// ── کریپتو ─────────────────────────────────────────────
// [پایه، فارسی، انگلیسی، ارقام، پیپ]
const CRYPTO: [string, string, string, number, number][] = [
  ["BTC", "بیت‌کوین", "Bitcoin", 2, 1], ["ETH", "اتریوم", "Ethereum", 2, 0.1], ["SOL", "سولانا", "Solana", 2, 0.01],
  ["XRP", "ریپل", "XRP", 4, 0.0001], ["BNB", "بایننس کوین", "BNB", 2, 0.1], ["ADA", "کاردانو", "Cardano", 4, 0.0001],
  ["DOGE", "دوج‌کوین", "Dogecoin", 5, 0.00001], ["TRX", "ترون", "TRON", 5, 0.00001], ["TON", "تون‌کوین", "Toncoin", 4, 0.001],
  ["AVAX", "آوالانچ", "Avalanche", 3, 0.01], ["DOT", "پولکادات", "Polkadot", 4, 0.001], ["LINK", "چین‌لینک", "Chainlink", 3, 0.001],
  ["LTC", "لایت‌کوین", "Litecoin", 2, 0.01], ["BCH", "بیت‌کوین کش", "Bitcoin Cash", 2, 0.1], ["POL", "پولیگان", "Polygon (POL)", 5, 0.0001],
  ["SHIB", "شیبا اینو", "Shiba Inu", 8, 0.00000001], ["XLM", "استلار", "Stellar", 5, 0.00001], ["ATOM", "کازماس", "Cosmos", 3, 0.001],
  ["UNI", "یونی‌سواپ", "Uniswap", 3, 0.001], ["NEAR", "نیر پروتکل", "NEAR Protocol", 3, 0.001],
  ["ETC", "اتریوم کلاسیک", "Ethereum Classic", 3, 0.001], ["FIL", "فایل‌کوین", "Filecoin", 4, 0.001],
  ["ICP", "اینترنت کامپیوتر", "Internet Computer", 3, 0.001], ["HBAR", "هدرا", "Hedera", 4, 0.0001],
  ["VET", "وی‌چین", "VeChain", 6, 0.00001], ["ALGO", "الگورند", "Algorand", 4, 0.0001],
  ["XMR", "مونرو", "Monero", 2, 0.01], ["AAVE", "آوه", "Aave", 2, 0.01],
  ["MKR", "میکر", "Maker", 2, 0.1], ["GRT", "گراف", "The Graph", 5, 0.0001],
];

// نماد یاهو برای ارزهایی که BASE-USD ساده‌شون روی یاهو نیست یا به توکن دیگه‌ای اشاره می‌کنه
// (مثلا TON-USD یک توکن بی‌ربط با قیمت 0.001 بود؛ POL/UNI/GRT اصلا 404 می‌دادن)
const CRYPTO_YAHOO: Record<string, string> = {
  TON: "TON11419-USD", UNI: "UNI7083-USD", POL: "POL28321-USD", GRT: "GRT6719-USD",
};

// ── شاخص‌ها، انرژی، فلزات، سهام ───────────────────────
// [کد، یاهو، فارسی، انگلیسی، ارقام، پیپ]
type Row = [string, string, string, string, number, number];
const METALS: Row[] = [
  ["XAUUSD", "GC=F", "طلا / دلار", "Gold / USD", 2, 0.1],
  ["XAGUSD", "SI=F", "نقره / دلار", "Silver / USD", 3, 0.01],
  ["XPTUSD", "PL=F", "پلاتین / دلار", "Platinum / USD", 2, 0.1],
  ["XPDUSD", "PA=F", "پالادیوم / دلار", "Palladium / USD", 2, 0.1],
  ["COPPER", "HG=F", "مس", "Copper", 4, 0.0001],
];
const INDICES: Row[] = [
  ["US30", "^DJI", "شاخص داوجونز", "Dow Jones (US30)", 2, 1],
  ["US500", "^GSPC", "شاخص اس‌اند‌پی 500", "S&P 500", 2, 1],
  ["NAS100", "^NDX", "شاخص نزدک 100", "Nasdaq 100", 2, 1],
  ["US2000", "^RUT", "شاخص راسل 2000", "Russell 2000", 2, 0.1],
  ["GER40", "^GDAXI", "شاخص دکس آلمان", "DAX (Germany)", 2, 1],
  ["UK100", "^FTSE", "شاخص فوتسی انگلیس", "FTSE 100 (UK)", 2, 1],
  ["FRA40", "^FCHI", "شاخص کاک فرانسه", "CAC 40 (France)", 2, 1],
  ["JPN225", "^N225", "شاخص نیک‌کی ژاپن", "Nikkei 225 (Japan)", 2, 1],
  ["HK50", "^HSI", "شاخص هنگ‌سنگ", "Hang Seng (HK50)", 2, 1],
  ["AUS200", "^AXJO", "شاخص ASX 200 استرالیا", "ASX 200 (Australia)", 2, 1],
  ["EU50", "^STOXX50E", "شاخص یورو استاکس 50", "Euro Stoxx 50", 2, 1],
  ["DXY", "DX-Y.NYB", "شاخص دلار آمریکا", "US Dollar Index", 3, 0.01],
  ["SPAIN35", "^IBEX", "شاخص ایبکس اسپانیا", "IBEX 35 (Spain)", 2, 1],
  ["SWI20", "^SSMI", "شاخص سوئیس 20", "SMI (Switzerland)", 2, 1],
  ["KOSPI", "^KS11", "شاخص کوسپی کره", "KOSPI (South Korea)", 2, 0.1],
  ["SENSEX", "^BSESN", "شاخص سنسکس هند", "BSE Sensex (India)", 2, 1],
  ["NIFTY50", "^NSEI", "شاخص نیفتی 50 هند", "Nifty 50 (India)", 2, 1],
  ["SSEC", "000001.SS", "شاخص کامپوزیت شانگهای", "Shanghai Composite", 2, 1],
  ["BVSP", "^BVSP", "شاخص بووسپا برزیل", "Bovespa (Brazil)", 2, 1],
  ["TSX", "^GSPTSE", "شاخص تی‌اس‌ایکس کانادا", "S&P/TSX Composite (Canada)", 2, 1],
  ["MXX", "^MXX", "شاخص ایپیسی مکزیک", "IPC (Mexico)", 2, 1],
  ["AEX", "^AEX", "شاخص ای‌ای‌ایکس هلند", "AEX (Netherlands)", 2, 0.1],
];
const ENERGY: Row[] = [
  ["USOIL", "CL=F", "نفت خام WTI", "WTI crude oil", 2, 0.01],
  ["UKOIL", "BZ=F", "نفت خام برنت", "Brent crude oil", 2, 0.01],
  ["NGAS", "NG=F", "گاز طبیعی", "Natural gas", 3, 0.001],
  ["HEATOIL", "HO=F", "نفت گرمایش", "Heating oil", 4, 0.0001],
  ["GASOLINE", "RB=F", "بنزین", "Gasoline (RBOB)", 4, 0.0001],
];
const COMMODITIES: Row[] = [
  ["WHEAT", "ZW=F", "گندم", "Wheat", 2, 0.25],
  ["CORN", "ZC=F", "ذرت", "Corn", 2, 0.25],
  ["SOYBEAN", "ZS=F", "سویا", "Soybeans", 2, 0.25],
  ["COFFEE", "KC=F", "قهوه", "Coffee", 2, 0.05],
  ["SUGAR", "SB=F", "شکر", "Sugar", 2, 0.01],
  ["COCOA", "CC=F", "کاکائو", "Cocoa", 0, 1],
  ["COTTON", "CT=F", "پنبه", "Cotton", 2, 0.01],
  ["ALUMINUM", "ALI=F", "آلومینیوم", "Aluminum", 2, 0.25],
];
const STOCKS: Row[] = [
  ["AAPL", "AAPL", "اپل", "Apple", 2, 0.01], ["MSFT", "MSFT", "مایکروسافت", "Microsoft", 2, 0.01],
  ["NVDA", "NVDA", "انویدیا", "NVIDIA", 2, 0.01], ["TSLA", "TSLA", "تسلا", "Tesla", 2, 0.01],
  ["AMZN", "AMZN", "آمازون", "Amazon", 2, 0.01], ["GOOGL", "GOOGL", "آلفابت (گوگل)", "Alphabet (Google)", 2, 0.01],
  ["META", "META", "متا", "Meta", 2, 0.01], ["NFLX", "NFLX", "نتفلیکس", "Netflix", 2, 0.01],
  ["AMD", "AMD", "ای‌ام‌دی", "AMD", 2, 0.01], ["JPM", "JPM", "جی‌پی‌مورگان", "JPMorgan Chase", 2, 0.01],
  ["BRKB", "BRK-B", "برکشایر هاتاوی", "Berkshire Hathaway B", 2, 0.01],
  ["JNJ", "JNJ", "جانسون اند جانسون", "Johnson & Johnson", 2, 0.01],
  ["V", "V", "ویزا", "Visa", 2, 0.01],
  ["MA", "MA", "مسترکارت", "Mastercard", 2, 0.01],
  ["WMT", "WMT", "والمارت", "Walmart", 2, 0.01],
  ["PG", "PG", "پراکتر اند گمبل", "Procter & Gamble", 2, 0.01],
  ["XOM", "XOM", "اکسون موبیل", "Exxon Mobil", 2, 0.01],
  ["CVX", "CVX", "شورون", "Chevron", 2, 0.01],
  ["KO", "KO", "کوکاکولا", "Coca-Cola", 2, 0.01],
  ["PEP", "PEP", "پپسی‌کو", "PepsiCo", 2, 0.01],
  ["DIS", "DIS", "دیزنی", "Disney", 2, 0.01],
  ["INTC", "INTC", "اینتل", "Intel", 2, 0.01],
  ["ORCL", "ORCL", "اوراکل", "Oracle", 2, 0.01],
  ["CRM", "CRM", "سیلزفورس", "Salesforce", 2, 0.01],
  ["ADBE", "ADBE", "ادوبی", "Adobe", 2, 0.01],
  ["CSCO", "CSCO", "سیسکو", "Cisco", 2, 0.01],
  ["IBM", "IBM", "آی‌بی‌ام", "IBM", 2, 0.01],
  ["QCOM", "QCOM", "کوالکام", "Qualcomm", 2, 0.01],
  ["AVGO", "AVGO", "برودکام", "Broadcom", 2, 0.01],
  ["TXN", "TXN", "تگزاس اینسترومنتز", "Texas Instruments", 2, 0.01],
  ["PYPL", "PYPL", "پی‌پال", "PayPal", 2, 0.01],
  ["UBER", "UBER", "اوبر", "Uber", 2, 0.01],
  ["ABNB", "ABNB", "ایربی‌ان‌بی", "Airbnb", 2, 0.01],
  ["SHOP", "SHOP", "شاپیفای", "Shopify", 2, 0.01],
  ["COIN", "COIN", "کوین‌بیس", "Coinbase", 2, 0.01],
  ["PLTR", "PLTR", "پالانتیر", "Palantir", 2, 0.01],
  ["BA", "BA", "بوئینگ", "Boeing", 2, 0.01],
  ["CAT", "CAT", "کاترپیلار", "Caterpillar", 2, 0.01],
  ["GE", "GE", "جنرال الکتریک", "General Electric", 2, 0.01],
  ["F", "F", "فورد", "Ford", 2, 0.01],
  ["GM", "GM", "جنرال موتورز", "General Motors", 2, 0.01],
  ["NKE", "NKE", "نایکی", "Nike", 2, 0.01],
  ["MCD", "MCD", "مک‌دونالد", "McDonald's", 2, 0.01],
  ["SBUX", "SBUX", "استارباکس", "Starbucks", 2, 0.01],
  ["BAC", "BAC", "بانک آو آمریکا", "Bank of America", 2, 0.01],
  ["WFC", "WFC", "ولز فارگو", "Wells Fargo", 2, 0.01],
  ["GS", "GS", "گلدمن ساکس", "Goldman Sachs", 2, 0.01],
  ["MS", "MS", "مورگان استنلی", "Morgan Stanley", 2, 0.01],
  ["C", "C", "سیتی‌گروپ", "Citigroup", 2, 0.01],
  ["PFE", "PFE", "فایزر", "Pfizer", 2, 0.01],
  ["MRK", "MRK", "مرک", "Merck", 2, 0.01],
  ["ABBV", "ABBV", "ابوی", "AbbVie", 2, 0.01],
  ["LLY", "LLY", "الی‌لیلی", "Eli Lilly", 2, 0.01],
  ["UNH", "UNH", "یونایتد هلث", "UnitedHealth", 2, 0.01],
  ["T", "T", "ای‌تی‌اند‌تی", "AT&T", 2, 0.01],
  ["VZ", "VZ", "ورایزون", "Verizon", 2, 0.01],
  ["HD", "HD", "هوم دیپو", "Home Depot", 2, 0.01],
  ["COST", "COST", "کاستکو", "Costco", 2, 0.01],
  ["LOW", "LOW", "لوز", "Lowe's", 2, 0.01],
  ["TGT", "TGT", "تارگت", "Target", 2, 0.01],
  ["TMO", "TMO", "ترمو فیشر", "Thermo Fisher", 2, 0.01],
  ["ABT", "ABT", "ابوت", "Abbott", 2, 0.01],
  ["MRNA", "MRNA", "مدرنا", "Moderna", 2, 0.01],
  ["AMGN", "AMGN", "امجن", "Amgen", 2, 0.01],
  ["GILD", "GILD", "گیلیاد", "Gilead Sciences", 2, 0.01],
  ["BMY", "BMY", "بریستول مایرز", "Bristol Myers Squibb", 2, 0.01],
  ["CVS", "CVS", "سی‌وی‌اس", "CVS Health", 2, 0.01],
  ["HON", "HON", "هانیول", "Honeywell", 2, 0.01],
  ["UPS", "UPS", "یو‌پی‌اس", "UPS", 2, 0.01],
  ["FDX", "FDX", "فدکس", "FedEx", 2, 0.01],
  ["LMT", "LMT", "لاکهید مارتین", "Lockheed Martin", 2, 0.01],
  ["RTX", "RTX", "آر‌تی‌ایکس", "RTX", 2, 0.01],
  ["DE", "DE", "دیر اند کمپانی", "Deere & Company", 2, 0.01],
  ["MMM", "MMM", "تری‌ام", "3M", 2, 0.01],
  ["AXP", "AXP", "امریکن اکسپرس", "American Express", 2, 0.01],
  ["BLK", "BLK", "بلک‌راک", "BlackRock", 2, 0.01],
  ["SCHW", "SCHW", "چارلز شواب", "Charles Schwab", 2, 0.01],
  ["USB", "USB", "یو‌اس بانکورپ", "U.S. Bancorp", 2, 0.01],
  ["SPGI", "SPGI", "اس‌اند‌پی گلوبال", "S&P Global", 2, 0.01],
  ["NOW", "NOW", "سرویس‌نا", "ServiceNow", 2, 0.01],
  ["INTU", "INTU", "اینتویت", "Intuit", 2, 0.01],
  ["MU", "MU", "میکرون", "Micron", 2, 0.01],
  ["AMAT", "AMAT", "اپلاید متریالز", "Applied Materials", 2, 0.01],
  ["LRCX", "LRCX", "لم ریسرچ", "Lam Research", 2, 0.01],
  ["ZM", "ZM", "زوم", "Zoom", 2, 0.01],
  ["SNOW", "SNOW", "اسنوفلیک", "Snowflake", 2, 0.01],
  ["ROKU", "ROKU", "روکو", "Roku", 2, 0.01],
  ["DASH", "DASH", "دوردش", "DoorDash", 2, 0.01],
  ["LYFT", "LYFT", "لیفت", "Lyft", 2, 0.01],
  ["SNAP", "SNAP", "اسنپ‌چت", "Snap", 2, 0.01],
  ["PINS", "PINS", "پینترست", "Pinterest", 2, 0.01],
  ["SPOT", "SPOT", "اسپاتیفای", "Spotify", 2, 0.01],
  ["TSM", "TSM", "تایوان سمیکانداکتور", "TSMC", 2, 0.01],
  ["BABA", "BABA", "علی‌بابا", "Alibaba", 2, 0.01],
  ["BIDU", "BIDU", "بایدو", "Baidu", 2, 0.01],
  ["JD", "JD", "جی‌دی‌دات‌کام", "JD.com", 2, 0.01],
  ["NIO", "NIO", "نیو", "NIO", 2, 0.01],
  ["SONY", "SONY", "سونی", "Sony", 2, 0.01],
  ["TM", "TM", "تویوتا", "Toyota", 2, 0.01],
  ["ASML", "ASML", "ای‌اس‌ام‌ال", "ASML", 2, 0.01],
  ["SAP", "SAP", "اس‌ای‌پی", "SAP", 2, 0.01],
  ["NVO", "NVO", "نوو نوردیسک", "Novo Nordisk", 2, 0.01],
  ["SHEL", "SHEL", "شل", "Shell", 2, 0.01],
  ["BP", "BP", "بی‌پی", "BP", 2, 0.01],
  ["HSBC", "HSBC", "اچ‌اس‌بی‌سی", "HSBC", 2, 0.01],
  ["UL", "UL", "یونیلور", "Unilever", 2, 0.01],
  ["PDD", "PDD", "پین‌دودو", "PDD Holdings", 2, 0.01],
  ["AZN", "AZN", "آسترازنکا", "AstraZeneca", 2, 0.01],
  ["RIO", "RIO", "ریو تینتو", "Rio Tinto", 2, 0.01],
  ["TTE", "TTE", "توتال انرژی", "TotalEnergies", 2, 0.01],
];

function rows(list: Row[], cat: MarketCategory): MarketSymbol[] {
  return list.map(([code, y, fa, en, d, p]) => sym(code, cat, fa, en, y, d, p));
}

export const MARKET_SYMBOLS: readonly MarketSymbol[] = [
  ...FOREX_PAIRS.map(fx),
  ...rows(METALS, "metals"),
  ...CRYPTO.map(([b, fa, en, d, p]) => sym(`${b}USD`, "crypto", `${fa} / دلار`, `${en} / USD`, CRYPTO_YAHOO[b] ?? `${b}-USD`, d, p)),
  ...rows(INDICES, "indices"),
  ...rows(ENERGY, "energy"),
  ...rows(COMMODITIES, "commodities"),
  ...rows(STOCKS, "stocks"),
];

const BY_CODE = new Map(MARKET_SYMBOLS.map((s) => [s.code, s] as const));

export const SYMBOL_CODES: readonly string[] = MARKET_SYMBOLS.map((s) => s.code);

/** حروف بزرگ + حذف فاصله/اسلش/خط تیره: "eur/usd" و "EUR-USD" هر دو EURUSD */
function normCode(s: string): string {
  return s.toUpperCase().replace(/[\s/\-_=.]/g, "");
}

function normText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[‌‏\s]+/g, " ")
    .trim();
}

export function findSymbol(code: string | null | undefined): MarketSymbol | undefined {
  if (!code) return undefined;
  return BY_CODE.get(code) ?? BY_CODE.get(normCode(code));
}

/** جست‌وجو روی کد و برچسب فارسی/انگلیسی؛ تطبیق از ابتدای کد اول میاد. خروجی حداکثر `limit`. */
export function searchSymbols(query: string, limit = 50): MarketSymbol[] {
  const q = normText(query ?? "");
  if (!q) return MARKET_SYMBOLS.slice(0, limit);
  const qc = normCode(q);
  const scored: { s: MarketSymbol; score: number }[] = [];
  for (const s of MARKET_SYMBOLS) {
    const [faName, enName] = NAMES.get(s.code) ?? ["", ""];
    const fa = normText(faName);
    const en = normText(enName);
    let score = 0;
    if (s.code === qc) score = 100;
    else if (qc && s.code.startsWith(qc)) score = 80;
    else if (qc && s.code.includes(qc)) score = 60;
    else if (fa.includes(q) || en.includes(q)) score = 40;
    if (score) scored.push({ s, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.s);
}
