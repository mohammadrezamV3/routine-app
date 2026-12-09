// مسیریابی منبع داده: برای هر دسته‌ی نماد، ترتیب ارائه‌دهنده‌ها (اولی بهترین، بقیه پشتیبان). خالص و تست‌دار.
//   فارکس / فلزات / انرژی / شاخص CFD / کالا : OANDA (اگه توکن باشه) → Twelve Data (اگه کلید باشه) → Yahoo
//   قیمت لحظه‌ای (quotes) فارکس و فلزات      : OANDA → Swissquote (اسپات واقعی بدون کلید؛ فقط قیمت، کندل نداره) → Twelve Data → Yahoo
//   کریپتو                                 : Binance → Yahoo
//   سهام / ETF / شاخص‌های بورسی (بی‌CFD)    : Twelve Data (اگه کلید باشه) → Yahoo
// MARKET_DATA_PROVIDER=yahoo|twelvedata|oanda|binance|swissquote منبع اول رو اجبار می‌کنه (یاهو همیشه ته زنجیره‌ست).
import type { MarketCategory } from "./types";
import type { ProviderId } from "./providers/types";

export type RoutingEnv = { oanda: boolean; twelvedata: boolean; forced?: string };

/** کندل‌ها (Swissquote کندل نداره و هیچ‌وقت در زنجیره‌ی کندل نیست) یا قیمت لحظه‌ای */
export type RoutePurpose = "candles" | "quotes";

export function providerOrder(category: MarketCategory, env: RoutingEnv, purpose: RoutePurpose = "candles"): ProviderId[] {
  const avail = (id: ProviderId) => id === "yahoo" || id === "binance" || (id === "swissquote" && purpose === "quotes") || (id === "oanda" && env.oanda) || (id === "twelvedata" && env.twelvedata);
  const forced = (env.forced ?? "").toLowerCase();
  let order: ProviderId[];
  if (forced === "yahoo" || forced === "twelvedata" || forced === "oanda" || forced === "binance" || forced === "swissquote") {
    order = [forced, "yahoo"];
  } else if (category === "crypto") {
    order = ["binance", "yahoo"];
  } else if (purpose === "quotes" && (category === "forex" || category === "metals")) {
    order = ["oanda", "swissquote", "twelvedata", "yahoo"];
  } else {
    order = ["oanda", "twelvedata", "yahoo"];
  }
  const seen = new Set<ProviderId>();
  return order.filter((id) => avail(id) && !seen.has(id) && !!seen.add(id));
}
