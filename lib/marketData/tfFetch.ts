// گرفتن کندل یک تایم‌فریم از یک منبع: بومی مستقیم، وگرنه از تایم‌فریم ریزتر بومی و تجمیع (planFetch در timeframes.ts).
// منبع‌ها فقط تایم‌فریم بومی خودشون رو می‌شناسن؛ این لایه بقیه رو می‌سازه. فقط سمت سرور.
import { aggregateCandles } from "./aggregate";
import { planFetch } from "./timeframes";
import { TF_SECONDS } from "./types";
import { ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./providers/types";

/** سقف کندل ریز در یک درخواست (هم‌اندازه‌ی سقف Dukascopy)؛ ثانیه‌ای‌های تجمیعی مثل 45s بر همین اساس کم‌تر کندل دارن */
export const MAX_FINE_CANDLES = 5000;

/**
 * کندل‌های جلسه‌ای (شاخص/سهام زیر روزانه، تجمیعی) از اولین کندل هر جلسه (بعد از وقفه‌ی 4 ساعته) شبکه‌بندی می‌شن؛ پنجره‌ی دم (چند کندل ریز) جلسه‌ی
 * جاری رو نمی‌بینه و شبکه از اولین کندل پنجره می‌افتاد (مثلا ساعت‌های زوج به‌جای فرد) و روی کندل‌های تاریخچه می‌نشست. پس برای دم 8 روز کندل ریز
 * می‌گیریم تا حتما یک وقفه‌ی آخر هفته/شبانه داخلش باشه و مبدا جلسه درست پیدا بشه.
 */
export const SESSION_TAIL_LOOKBACK_SEC = 8 * 86400;

/** آیا کندل این تایم‌فریم برای این نماد از شبکه‌ی جلسه ساخته می‌شه؟ (شاخص/سهام زیر روزانه) */
export const isSessionTf = (category: string, tf: CandleRequest["tf"]): boolean => (category === "stocks" || category === "indices") && TF_SECONDS[tf] < 86400;

/** آیا این منبع این تایم‌فریم رو (بومی یا تجمیعی) می‌تونه بده؟ */
export const canServe = (p: MarketProvider, tf: CandleRequest["tf"]): boolean => planFetch(p.id, tf) !== null;

export async function candlesVia(p: MarketProvider, req: CandleRequest): Promise<CandleResult> {
  const plan = planFetch(p.id, req.tf);
  if (!plan) throw new ProviderError(`unsupported timeframe ${req.tf}`, 422);
  if (plan.factor === 1) return p.candles(req);
  const session = isSessionTf(req.symbol.category, req.tf);
  let fineLimit = Math.min(MAX_FINE_CANDLES, req.limit * plan.factor + plan.factor);
  if (session && req.tail) fineLimit = Math.min(MAX_FINE_CANDLES, Math.max(fineLimit, Math.ceil(SESSION_TAIL_LOOKBACK_SEC / TF_SECONDS[plan.fetchTf])));
  const r = await p.candles({ ...req, tf: plan.fetchTf, limit: fineLimit });
  let candles = aggregateCandles(r.candles, TF_SECONDS[req.tf], { session });
  // پنجره‌ی پر = از وسط یک سطل شروع شده؛ اولین سطل ناقصه و صفحه‌ی بعدی (به‌ترتیب زمان) همون رو کامل می‌کنه
  if (r.hasMore && candles.length > 1) candles = candles.slice(1);
  const sliced = candles.length > req.limit;
  return { ...r, candles: sliced ? candles.slice(-req.limit) : candles, hasMore: r.hasMore || sliced };
}
