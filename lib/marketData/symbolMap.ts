// نگاشت کد کاتالوگ ما → نماد هر ارائه‌دهنده. خالص و بدون وابستگی سروری.
// کد نمادهای کاتالوگ هیچ‌وقت عوض نمی‌شه؛ فقط اینجا به نام منبع ترجمه می‌شن.
import type { MarketSymbol } from "./types";

/** جفت‌ارزهایی که روی OANDA هستن (بقیه‌ی فارکس کاتالوگ از زنجیره‌ی بعدی می‌گیرن) */
const OANDA_FOREX = new Set([
  "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD",
  "EURGBP", "EURJPY", "EURCHF", "EURAUD", "EURCAD", "EURNZD", "GBPJPY", "GBPCHF", "GBPAUD", "GBPCAD", "GBPNZD",
  "AUDJPY", "AUDNZD", "AUDCAD", "AUDCHF", "CADJPY", "CADCHF", "CHFJPY", "NZDJPY", "NZDCAD", "NZDCHF",
  "USDTRY", "USDZAR", "USDMXN", "USDSGD", "USDHKD", "USDSEK", "USDNOK", "USDPLN", "USDCNH", "USDDKK",
  "USDHUF", "USDCZK", "USDINR", "USDTHB", "EURTRY", "EURPLN", "EURSEK", "EURNOK", "EURHUF", "EURCZK",
  "EURDKK", "EURZAR", "GBPPLN", "GBPZAR", "SGDJPY", "ZARJPY", "USDSAR",
]);

/** فلزات، شاخص‌های CFD، انرژی و چند کالا → نام ابزار OANDA */
const OANDA_CFD: Record<string, string> = {
  XAUUSD: "XAU_USD", XAGUSD: "XAG_USD", XPTUSD: "XPT_USD", XPDUSD: "XPD_USD", COPPER: "XCU_USD",
  US30: "US30_USD", US500: "SPX500_USD", NAS100: "NAS100_USD", US2000: "US2000_USD",
  GER40: "DE30_EUR", UK100: "UK100_GBP", FRA40: "FR40_EUR", JPN225: "JP225_USD", HK50: "HK33_HKD",
  AUS200: "AU200_AUD", EU50: "EU50_EUR", SPAIN35: "ESPIX_EUR", SWI20: "CH20_CHF",
  USOIL: "WTICO_USD", UKOIL: "BCO_USD", NGAS: "NATGAS_USD",
  WHEAT: "WHEAT_USD", CORN: "CORN_USD", SOYBEAN: "SOYBN_USD", SUGAR: "SUGAR_USD",
};

/** نام ابزار OANDA (EUR_USD، XAU_USD، ...) یا null اگه OANDA نداره */
export function oandaInstrument(s: Pick<MarketSymbol, "code" | "category">): string | null {
  if (s.category === "forex") {
    if (!OANDA_FOREX.has(s.code) || s.code.length !== 6) return null;
    return `${s.code.slice(0, 3)}_${s.code.slice(3)}`;
  }
  return OANDA_CFD[s.code] ?? null;
}

/** کریپتوهایی که روی بایننس اسپات با USDT معامله می‌شن (TON/XMR/MKR الان BREAK ان؛ اگه برگشتن اینجا اضافه کن) */
const BINANCE_BASES = new Set([
  "BTC", "ETH", "SOL", "XRP", "BNB", "ADA", "DOGE", "TRX", "AVAX", "DOT", "LINK", "LTC", "BCH", "POL", "SHIB", "XLM",
  "ATOM", "UNI", "NEAR", "ETC", "FIL", "ICP", "HBAR", "VET", "ALGO", "AAVE", "GRT",
]);

/** BTCUSD → BTCUSDT (قیمت USDT ≈ USD) یا null */
export function binanceSymbol(s: Pick<MarketSymbol, "code" | "category">): string | null {
  if (s.category !== "crypto" || !s.code.endsWith("USD")) return null;
  const base = s.code.slice(0, -3);
  return BINANCE_BASES.has(base) ? `${base}USDT` : null;
}

/** جفت‌ارزهایی که فید عمومی Swissquote نداره (آزموده‌شده؛ پاسخ خالی []) — از مجموعه‌ی OANDA حذف می‌شن */
const SWISSQUOTE_FOREX_MISSING = new Set(["USDINR", "USDTHB", "GBPZAR", "USDSAR"]);
/** جفت‌های کاتالوگ که روی Swissquote هستن ولی در مجموعه‌ی OANDA نیستن */
const SWISSQUOTE_FOREX_EXTRA = new Set(["GBPTRY", "GBPSEK", "GBPNOK", "USDILS"]);
const SWISSQUOTE_METALS = new Set(["XAUUSD", "XAGUSD", "XPTUSD", "XPDUSD"]);

/** "XAU/USD" (پایه/مقابل) برای فید Swissquote یا null؛ اسپات واقعی فارکس و چهار فلز گران‌بها (شاخص/انرژی/کالا نه) */
export function swissquotePair(s: Pick<MarketSymbol, "code" | "category">): string | null {
  if (s.code.length !== 6) return null;
  if (s.category === "forex") {
    const ok = (OANDA_FOREX.has(s.code) && !SWISSQUOTE_FOREX_MISSING.has(s.code)) || SWISSQUOTE_FOREX_EXTRA.has(s.code);
    return ok ? `${s.code.slice(0, 3)}/${s.code.slice(3)}` : null;
  }
  if (s.category === "metals" && SWISSQUOTE_METALS.has(s.code)) return `${s.code.slice(0, 3)}/${s.code.slice(3)}`;
  return null;
}
