// کاتالوگ 100 نماد اصلی پلتفرم چارت حرفه‌ای. خالص و کلاینت‌سیف.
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
};
const COARSE_QUOTES = new Set(["JPY", "HUF", "INR", "THB"]);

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
];

// ── کریپتو ─────────────────────────────────────────────
// [پایه، فارسی، انگلیسی، ارقام، پیپ]
const CRYPTO: [string, string, string, number, number][] = [
  ["BTC", "بیت‌کوین", "Bitcoin", 2, 1], ["ETH", "اتریوم", "Ethereum", 2, 0.1], ["SOL", "سولانا", "Solana", 2, 0.01],
  ["XRP", "ریپل", "XRP", 4, 0.0001], ["BNB", "بایننس کوین", "BNB", 2, 0.1], ["ADA", "کاردانو", "Cardano", 4, 0.0001],
  ["DOGE", "دوج‌کوین", "Dogecoin", 5, 0.00001], ["TRX", "ترون", "TRON", 5, 0.00001], ["TON", "تون‌کوین", "Toncoin", 3, 0.001],
  ["AVAX", "آوالانچ", "Avalanche", 2, 0.01], ["DOT", "پولکادات", "Polkadot", 3, 0.001], ["LINK", "چین‌لینک", "Chainlink", 3, 0.001],
  ["LTC", "لایت‌کوین", "Litecoin", 2, 0.01], ["BCH", "بیت‌کوین کش", "Bitcoin Cash", 2, 0.1], ["POL", "پولیگان", "Polygon (POL)", 4, 0.0001],
  ["SHIB", "شیبا اینو", "Shiba Inu", 8, 0.00000001], ["XLM", "استلار", "Stellar", 5, 0.00001], ["ATOM", "کازماس", "Cosmos", 3, 0.001],
  ["UNI", "یونی‌سواپ", "Uniswap", 3, 0.001], ["NEAR", "نیر پروتکل", "NEAR Protocol", 3, 0.001],
];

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
];
const ENERGY: Row[] = [
  ["USOIL", "CL=F", "نفت خام WTI", "WTI crude oil", 2, 0.01],
  ["UKOIL", "BZ=F", "نفت خام برنت", "Brent crude oil", 2, 0.01],
  ["NGAS", "NG=F", "گاز طبیعی", "Natural gas", 3, 0.001],
];
const STOCKS: Row[] = [
  ["AAPL", "AAPL", "اپل", "Apple", 2, 0.01], ["MSFT", "MSFT", "مایکروسافت", "Microsoft", 2, 0.01],
  ["NVDA", "NVDA", "انویدیا", "NVIDIA", 2, 0.01], ["TSLA", "TSLA", "تسلا", "Tesla", 2, 0.01],
  ["AMZN", "AMZN", "آمازون", "Amazon", 2, 0.01], ["GOOGL", "GOOGL", "آلفابت (گوگل)", "Alphabet (Google)", 2, 0.01],
  ["META", "META", "متا", "Meta", 2, 0.01], ["NFLX", "NFLX", "نتفلیکس", "Netflix", 2, 0.01],
  ["AMD", "AMD", "ای‌ام‌دی", "AMD", 2, 0.01], ["JPM", "JPM", "جی‌پی‌مورگان", "JPMorgan Chase", 2, 0.01],
];

function rows(list: Row[], cat: MarketCategory): MarketSymbol[] {
  return list.map(([code, y, fa, en, d, p]) => sym(code, cat, fa, en, y, d, p));
}

export const MARKET_SYMBOLS: readonly MarketSymbol[] = [
  ...FOREX_PAIRS.map(fx),
  ...rows(METALS, "metals"),
  ...CRYPTO.map(([b, fa, en, d, p]) => sym(`${b}USD`, "crypto", `${fa} / دلار`, `${en} / USD`, `${b}-USD`, d, p)),
  ...rows(INDICES, "indices"),
  ...rows(ENERGY, "energy"),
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
