// مسیریابی منبع داده: برای هر دسته‌ی نماد، ترتیب ارائه‌دهنده‌ها (اولی بهترین، بقیه پشتیبان). خالص و تست‌دار.
//   کندل فارکس / فلزات / انرژی / شاخص CFD / کالا : OANDA (اگه توکن باشه) → Dukascopy (بدون کلید، اسپات/CFD واقعی BID؛ فقط نماد نگاشت‌شده) → Twelve Data (اگه کلید باشه) → Yahoo
//   قیمت لحظه‌ای (quotes) فارکس و فلزات      : OANDA → Swissquote (اسپات واقعی بدون کلید؛ فقط قیمت، کندل نداره) → Twelve Data → Yahoo
//   کریپتو                                 : Binance → Yahoo
//   سهام / ETF / شاخص‌های بورسی (بی‌CFD)    : Twelve Data (اگه کلید باشه) → Yahoo
//   پرپچوال‌های بدون کلید (فقط نمادی که روش نگاشت دارن، symbolMap.ts؛ بقیه رد می‌شن):
//     فلزات / انرژی / شاخص    : OANDA → Dukascopy → Twelve Data → OKX → Hyperliquid → Gate → Yahoo (شاخص: Hyperliquid → OKX → Gate)
//     سهام                    : Twelve Data → Hyperliquid → OKX → Gate → Yahoo (Dukascopy نه)
//   Dukascopy فقط برای کندل (quotes نه) و فقط نمادهای نگاشت‌شده در symbolMap.ts؛ بقیه بدون تغییر به زنجیره‌ی قبلی می‌افتن.
//   فارکس (کندل): OANDA → Dukascopy → Twelve Data → Kraken (فقط EURUSD و GBPUSD و تایم‌فریم بومی 1m تا 4h؛ بقیه تجمیع؛ کندل واقعی بدون کندل تخت، با basis به bid اسپات) → Yahoo (با basis)
//   فارکس (کندل) بعد از Kraken و قبل از یاهوی اسپات: yahoofx = کندل فیوچرز CME یاهو (6E=F ...) با basis به اسپات؛ فقط 7 مجر و USDMXN، فقط زیر روزانه.
//   یاهوی =X فقط تیک نمونه‌برداری‌شده می‌ده (تقریبا همه‌ی کندل‌ها تخت)، فیوچرز OHLC واقعی داره.
//   MARKET_DATA_DISABLE=id1,id2 منبع‌های نام‌برده رو از همه‌ی زنجیره‌ها حذف می‌کنه (شبیه‌سازی سرور پروداکشن که فقط به یاهو و بعضی منبع‌ها می‌رسه؛ پیش‌فرض خالی؛ یاهو حذف نمی‌شه).
//   کریپتو بدون تغییر. قیمت لحظه‌ای (quotes) هم‌چنان بدون پرپچوال.
// فید متاتریدر (mtfeed، اکسپرت Arion Feeder، lib/marketData/providers/mtFeed.ts): *اول* هر زنجیره‌ی غیرکریپتو، هم کندل هم قیمت؛ خودش با supports() فقط نمادهای زنده‌ی فید رو می‌گیره و بقیه رد می‌شن.
// MARKET_DATA_PROVIDER=mtfeed|yahoo|twelvedata|oanda|binance|swissquote|okx|hyperliquid|gate|dukascopy|kraken منبع اول رو اجبار می‌کنه (یاهو همیشه ته زنجیره‌ست).
import type { MarketCategory } from "./types";
import type { ProviderId } from "./providers/types";

export type RoutingEnv = { oanda: boolean; twelvedata: boolean; forced?: string };

/** کندل‌ها (Swissquote کندل نداره و هیچ‌وقت در زنجیره‌ی کندل نیست) یا قیمت لحظه‌ای */
export type RoutePurpose = "candles" | "quotes";

export function providerOrder(category: MarketCategory, env: RoutingEnv, purpose: RoutePurpose = "candles"): ProviderId[] {
  const avail = (id: ProviderId) => id === "yahoo" || id === "binance" || id === "okx" || id === "hyperliquid" || id === "gate" || id === "kraken" || id === "mtfeed" || (id === "yahoofx" && purpose === "candles") || (id === "dukascopy" && purpose === "candles") || (id === "swissquote" && purpose === "quotes") || (id === "oanda" && env.oanda) || (id === "twelvedata" && env.twelvedata);
  const forced = (env.forced ?? "").toLowerCase();
  let order: ProviderId[];
  if (forced === "yahoo" || forced === "twelvedata" || forced === "oanda" || forced === "binance" || forced === "swissquote" || forced === "okx" || forced === "hyperliquid" || forced === "gate" || forced === "dukascopy" || forced === "kraken" || forced === "yahoofx" || forced === "mtfeed") {
    order = [forced, "yahoo"];
  } else if (category === "crypto") {
    order = ["binance", "yahoo"];
  } else {
    order = ["mtfeed", ...nonCryptoOrder(category, purpose)];
  }
  const seen = new Set<ProviderId>();
  return order.filter((id) => avail(id) && !seen.has(id) && !!seen.add(id));
}

function nonCryptoOrder(category: MarketCategory, purpose: RoutePurpose): ProviderId[] {
  let order: ProviderId[];
  if (purpose === "quotes" && (category === "forex" || category === "metals")) {
    order = ["oanda", "swissquote", "twelvedata", "yahoo"];
  } else if (purpose === "candles" && (category === "metals" || category === "energy" || category === "commodities")) {
    order = ["oanda", "dukascopy", "twelvedata", "okx", "hyperliquid", "gate", "yahoo"];
  } else if (purpose === "candles" && category === "indices") {
    order = ["oanda", "dukascopy", "twelvedata", "hyperliquid", "okx", "gate", "yahoo"];
  } else if (purpose === "candles" && category === "stocks") {
    order = ["twelvedata", "hyperliquid", "okx", "gate", "yahoo"];
  } else if (purpose === "candles" && category === "forex") {
    order = ["oanda", "dukascopy", "twelvedata", "kraken", "yahoofx", "yahoo"];
  } else {
    order = ["oanda", "twelvedata", "yahoo"];
  }
  return order;
}

/** منبع‌های خاموش‌شده با MARKET_DATA_DISABLE (لیست جداشده با کاما؛ حروف کوچک). یاهو همیشه می‌مونه تا زنجیره خالی نشه. */
export function disabledProviders(env: Record<string, string | undefined> = process.env): Set<string> {
  const out = new Set<string>();
  for (const part of (env.MARKET_DATA_DISABLE ?? "").split(",")) {
    const id = part.trim().toLowerCase();
    if (id && id !== "yahoo") out.add(id);
  }
  return out;
}
