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
//   کریپتو بدون تغییر. قیمت لحظه‌ای (quotes) هم‌چنان بدون پرپچوال.
// MARKET_DATA_PROVIDER=yahoo|twelvedata|oanda|binance|swissquote|okx|hyperliquid|gate|dukascopy|kraken منبع اول رو اجبار می‌کنه (یاهو همیشه ته زنجیره‌ست).
import type { MarketCategory } from "./types";
import type { ProviderId } from "./providers/types";

export type RoutingEnv = { oanda: boolean; twelvedata: boolean; forced?: string };

/** کندل‌ها (Swissquote کندل نداره و هیچ‌وقت در زنجیره‌ی کندل نیست) یا قیمت لحظه‌ای */
export type RoutePurpose = "candles" | "quotes";

export function providerOrder(category: MarketCategory, env: RoutingEnv, purpose: RoutePurpose = "candles"): ProviderId[] {
  const avail = (id: ProviderId) => id === "yahoo" || id === "binance" || id === "okx" || id === "hyperliquid" || id === "gate" || id === "kraken" || (id === "dukascopy" && purpose === "candles") || (id === "swissquote" && purpose === "quotes") || (id === "oanda" && env.oanda) || (id === "twelvedata" && env.twelvedata);
  const forced = (env.forced ?? "").toLowerCase();
  let order: ProviderId[];
  if (forced === "yahoo" || forced === "twelvedata" || forced === "oanda" || forced === "binance" || forced === "swissquote" || forced === "okx" || forced === "hyperliquid" || forced === "gate" || forced === "dukascopy" || forced === "kraken") {
    order = [forced, "yahoo"];
  } else if (category === "crypto") {
    order = ["binance", "yahoo"];
  } else if (purpose === "quotes" && (category === "forex" || category === "metals")) {
    order = ["oanda", "swissquote", "twelvedata", "yahoo"];
  } else if (purpose === "candles" && (category === "metals" || category === "energy" || category === "commodities")) {
    order = ["oanda", "dukascopy", "twelvedata", "okx", "hyperliquid", "gate", "yahoo"];
  } else if (purpose === "candles" && category === "indices") {
    order = ["oanda", "dukascopy", "twelvedata", "hyperliquid", "okx", "gate", "yahoo"];
  } else if (purpose === "candles" && category === "stocks") {
    order = ["twelvedata", "hyperliquid", "okx", "gate", "yahoo"];
  } else if (purpose === "candles" && category === "forex") {
    order = ["oanda", "dukascopy", "twelvedata", "kraken", "yahoo"];
  } else {
    order = ["oanda", "twelvedata", "yahoo"];
  }
  const seen = new Set<ProviderId>();
  return order.filter((id) => avail(id) && !seen.has(id) && !!seen.add(id));
}
