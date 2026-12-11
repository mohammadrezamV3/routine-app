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

// ── قراردادهای پرپچوال بدون کلید (OKX / Hyperliquid xyz / Gate.io) ───────────────
// فقط مواردی که با curl و مقایسه‌ی قیمت با یاهو تایید شدن (اختلاف کمتر از 8٪). نماد نامطمئن (مثلا SPX گیت = سکه‌ی SPX6900) نیست.
const OKX_SWAP: Record<string, string> = {
  XAUUSD: "XAU", XAGUSD: "XAG", XPTUSD: "XPT", XPDUSD: "XPD", COPPER: "XCU",
  USOIL: "CL", UKOIL: "BZ", NGAS: "NG",
  US500: "US500", NAS100: "US100", JPN225: "JP225",
};
const HYPERLIQUID_COIN: Record<string, string> = {
  XAUUSD: "GOLD", XAGUSD: "SILVER", XPTUSD: "PLATINUM", XPDUSD: "PALLADIUM", COPPER: "COPPER",
  USOIL: "CL", UKOIL: "BRENTOIL", NGAS: "NATGAS", HEATOIL: "HO",
  US500: "SP500", NAS100: "XYZ100", JPN225: "JP225",
};
const GATE_CONTRACT: Record<string, string> = {
  XAUUSD: "XAU", XAGUSD: "XAG", XPTUSD: "XPT", XPDUSD: "XPD", COPPER: "XCU",
  USOIL: "CL", UKOIL: "BZ", NGAS: "NG", NAS100: "NAS100",
};
const words = (s: string) => new Set(s.split(/\s+/).filter(Boolean));
const OKX_STOCKS = words("AAPL MSFT NVDA TSLA AMZN GOOGL META NFLX AMD JPM BRKB JNJ V WMT XOM KO PEP DIS INTC ORCL CRM ADBE CSCO IBM QCOM AVGO TXN PYPL SHOP COIN PLTR GE NKE MCD BAC GS PFE MRK ABBV LLY UNH COST MRNA AMGN GILD NOW MU AMAT LRCX ZM SNOW TSM BIDU JD SONY ASML NVO PDD");
const HYPERLIQUID_STOCKS = words("AAPL MSFT NVDA TSLA AMZN GOOGL META NFLX AMD CVX INTC ORCL IBM QCOM AVGO COIN PLTR LLY COST MRNA NOW MU AMAT LRCX ZM SNOW SNAP TSM BABA ASML");
const GATE_STOCKS = words("AAPL MSFT NVDA TSLA AMZN GOOGL META NFLX AMD JPM BRKB JNJ V WMT PG XOM KO PEP DIS INTC ORCL CRM ADBE CSCO IBM QCOM AVGO TXN PYPL UBER ABNB SHOP COIN PLTR BA CAT GE NKE MCD SBUX BAC WFC GS MS PFE MRK ABBV LLY UNH VZ HD COST TMO MRNA AMGN GILD CVS LMT RTX AXP SCHW NOW INTU MU AMAT LRCX ZM SNOW SPOT TSM BABA BIDU JD NIO SONY TM ASML NVO HSBC PDD RIO");

type CodeCat = Pick<MarketSymbol, "code" | "category">;

/** "XAU-USDT-SWAP" یا null */
export function okxSwap(s: CodeCat): string | null {
  const b = s.category === "stocks" ? (OKX_STOCKS.has(s.code) ? s.code : undefined) : OKX_SWAP[s.code];
  return b ? `${b}-USDT-SWAP` : null;
}
/** "xyz:GOLD" (دکس xyz هایپرلیکوئید) یا null */
export function hyperliquidCoin(s: CodeCat): string | null {
  const b = s.category === "stocks" ? (HYPERLIQUID_STOCKS.has(s.code) ? s.code : undefined) : HYPERLIQUID_COIN[s.code];
  return b ? `xyz:${b}` : null;
}
/** "XAU_USDT" یا null */
export function gateContract(s: CodeCat): string | null {
  const b = s.category === "stocks" ? (GATE_STOCKS.has(s.code) ? s.code : undefined) : GATE_CONTRACT[s.code];
  return b ? `${b}_USDT` : null;
}

/**
 * جفت‌ارزهایی که کراکن دفتر سفارش نقدشونه و کندل واقعی (بدون کندل تخت) می‌ده؛ بقیه‌ی جفت‌های فارکس کراکن بی‌نقدینگی‌ان و نگاشت نمی‌شن.
 * مقدار = نام جفت در درخواست OHLC (کلید پاسخ ZEURZUSD/ZGBPZUSD رو خود پارسر پیدا می‌کنه).
 */
const KRAKEN_PAIR: Record<string, string> = { EURUSD: "EURUSD", GBPUSD: "GBPUSD" };
export function krakenPair(s: CodeCat): string | null {
  return s.category === "forex" ? KRAKEN_PAIR[s.code] ?? null : null;
}

// ── Dukascopy (فید عمومی چارت، بدون کلید): اسپات/CFD واقعی بین‌بانکی، سمت BID ─────────────────
// فقط مواردی که با curl دیده شدن و قیمتشون با قیمت فعلی همون نماد ما (Swissquote/یاهو) زیر 1٪ فرق داره (به‌جز اختلاف ذاتی
// CFD شاخص با شاخص نقدی که حداکثر 0.7٪ بود). نمادهای بدون داده‌ی تازه یا واحد متفاوت عمدا نیستن:
// USDINR/KRW/IDR/PHP/TWD/CLP/COP/EGP/MYR/VND/BRL (خالی یا کهنه)، پلاتین/پالادیوم (خالی)، راسل 2000، آلومینیوم،
// گندم/ذرت/سویا/پنبه/قهوه (آخرین کندل سال‌ها پیش)، شکر و نفت گرمایش (واحد قیمت فرق داره).
const DUKASCOPY_NO_FOREX = new Set(["USDINR", "USDBRL", "USDKRW", "USDIDR", "USDPHP", "USDTWD", "USDCLP", "USDCOP", "USDEGP", "USDMYR", "USDVND", "EURINR", "GBPINR"]);
const DUKASCOPY_CFD: Record<string, string> = {
  XAUUSD: "XAU/USD", XAGUSD: "XAG/USD", COPPER: "COPPER.CMD/USD",
  US30: "USA30.IDX/USD", US500: "USA500.IDX/USD", NAS100: "USATECH.IDX/USD",
  GER40: "DEU.IDX/EUR", UK100: "GBR.IDX/GBP", FRA40: "FRA.IDX/EUR", JPN225: "JPN.IDX/JPY", HK50: "HKG.IDX/HKD",
  AUS200: "AUS.IDX/AUD", EU50: "EUS.IDX/EUR", SPAIN35: "ESP.IDX/EUR", SWI20: "CHE.IDX/CHF", AEX: "NLD.IDX/EUR", DXY: "DOLLAR.IDX/USD",
  USOIL: "LIGHT.CMD/USD", UKOIL: "BRENT.CMD/USD", NGAS: "GAS.CMD/USD", COCOA: "COCOA.CMD/USD",
};

/** نام ابزار Dukascopy ("EUR/USD"، "XAU/USD"، "USA500.IDX/USD"، ...) یا null اگه نداره (بقیه‌ی زنجیره‌ی قبلی) */
export function dukascopyInstrument(s: Pick<MarketSymbol, "code" | "category">): string | null {
  if (s.category === "forex") {
    if (s.code.length !== 6 || DUKASCOPY_NO_FOREX.has(s.code)) return null;
    return `${s.code.slice(0, 3)}/${s.code.slice(3)}`;
  }
  if (s.category === "crypto" || s.category === "stocks") return null;
  return DUKASCOPY_CFD[s.code] ?? null;
}

// ── فیوچرز CME فارکس در یاهو (کندل OHLC واقعی؛ یاهوی =X فقط تیک نمونه‌برداری‌شده می‌ده) ─────────────
// invert: قرارداد برحسب «دلار به ازای واحد ارز مقابل» نقل می‌شه (6J = دلار به ازای ین ≈ 0.0062)، پس جفت USDxxx = 1 / قیمت قرارداد.
// فقط جفت‌هایی که روی CME قرارداد دارن و یاهو برای 1m داده‌ی تازه می‌ده (با curl دیده شد). کراس‌ها (EURGBP = 6E/6B ...) عمدا نیستن: دو سری جدا و تراز نبودن کندل‌ها.
export type YahooFxFuture = { future: string; invert: boolean };
const YAHOO_FX_FUTURE: Record<string, YahooFxFuture> = {
  EURUSD: { future: "6E=F", invert: false },
  GBPUSD: { future: "6B=F", invert: false },
  AUDUSD: { future: "6A=F", invert: false },
  NZDUSD: { future: "6N=F", invert: false },
  USDJPY: { future: "6J=F", invert: true },
  USDCAD: { future: "6C=F", invert: true },
  USDCHF: { future: "6S=F", invert: true },
  USDMXN: { future: "6M=F", invert: true },
};
export function yahooFxFuture(s: CodeCat): YahooFxFuture | null {
  return s.category === "forex" ? YAHOO_FX_FUTURE[s.code] ?? null : null;
}
