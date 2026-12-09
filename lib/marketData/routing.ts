// مسیریابی منبع داده: برای هر دسته‌ی نماد، ترتیب ارائه‌دهنده‌ها (اولی بهترین، بقیه پشتیبان). خالص و تست‌دار.
//   فارکس / فلزات / انرژی / شاخص CFD / کالا : OANDA (اگه توکن باشه) → Twelve Data (اگه کلید باشه) → Yahoo
//   کریپتو                                 : Binance → Yahoo
//   سهام / ETF / شاخص‌های بورسی (بی‌CFD)    : Twelve Data (اگه کلید باشه) → Yahoo
// MARKET_DATA_PROVIDER=yahoo|twelvedata|oanda|binance منبع اول رو اجبار می‌کنه (یاهو همیشه ته زنجیره‌ست).
import type { MarketCategory } from "./types";
import type { ProviderId } from "./providers/types";

export type RoutingEnv = { oanda: boolean; twelvedata: boolean; forced?: string };

export function providerOrder(category: MarketCategory, env: RoutingEnv): ProviderId[] {
  const avail = (id: ProviderId) => id === "yahoo" || id === "binance" || (id === "oanda" && env.oanda) || (id === "twelvedata" && env.twelvedata);
  const forced = (env.forced ?? "").toLowerCase();
  let order: ProviderId[];
  if (forced === "yahoo" || forced === "twelvedata" || forced === "oanda" || forced === "binance") {
    order = [forced, "yahoo"];
  } else if (category === "crypto") {
    order = ["binance", "yahoo"];
  } else {
    order = ["oanda", "twelvedata", "yahoo"];
  }
  const seen = new Set<ProviderId>();
  return order.filter((id) => avail(id) && !seen.has(id) && !!seen.add(id));
}
