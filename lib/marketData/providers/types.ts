// قرارداد داخلی ارائه‌دهنده‌ی داده (فقط سمت سرور).
import type { Candle, MarketQuote, MarketSymbol, SourceInfo, Timeframe } from "../types";
import type { UpstreamId } from "../upstream";

export type CandleRequest = {
  symbol: MarketSymbol;
  tf: Timeframe;
  /** ثانیه‌ی یونیکس: آخرین کندل باید قبل از این باشه (undefined = تا الان) */
  to?: number;
  limit: number;
  /** فقط چند کندل آخر برای به‌روزرسانی زنده (بدون تلاش‌های اضافه برای پر کردن تاریخچه) */
  tail?: boolean;
};
export type CandleResult = { candles: Candle[]; hasMore: boolean; /** پایان جلسه‌ی عادی امروز (ثانیه) اگه منبع بدونه */ sessionEnd?: number; /** منبع خودش کندل‌ها رو به اسپات تعدیل کرده (فیوچرز CME فارکس یاهو)؛ پاسخ adjusted می‌گیره بدون basis سروری */ adjusted?: "spot-basis"; /** برچسب منبع این پاسخ وقتی با describe ثابت منبع فرق داره (فیوچرز یاهو که سری اسپات یاهو رو برگردونده) */ describe?: SourceInfo & { source: string } };

export type ProviderId = UpstreamId;

export interface MarketProvider {
  readonly id: ProviderId;
  /** نام نمایشی منبع (OANDA، Binance، OKX، Hyperliquid، Gate.io، Yahoo Finance، Twelve Data) */
  readonly name: string;
  /** کندل‌های این منبع اسپات واقعی نیستن (فیوچرز/پرپچوال): وقتی اسپات Swissquote تازه هست با basis به اسپات منتقل می‌شن (spotBasis.ts). منبع جدید فقط همین رو true کنه */
  readonly spotBasis?: boolean;
  supports(symbol: MarketSymbol): boolean;
  /** تاریخچه‌ی منبع پنجره‌ی محدود داره (مثلا 720 کندل آخر): صفحه‌ی قدیمی‌تر از پنجره باید به منبع بعدی بره */
  readonly windowed?: boolean;
  candles(req: CandleRequest): Promise<CandleResult>;
  /** قیمت گروهی (اختیاری): همه‌ی نمادهای پشتیبانی‌شده رو تا حد امکان در کمترین درخواست می‌گیره */
  quotes?(symbols: MarketSymbol[]): Promise<MarketQuote[]>;
  /** برچسب صادقانه‌ی منبع برای این نماد */
  describe(symbol: MarketSymbol): SourceInfo & { source: string };
}

export interface QuoteProvider {
  quotes(symbols: MarketSymbol[]): Promise<MarketQuote[]>;
}

/** مقدار نگاشت تایم‌فریم منبع؛ تایم‌فریم غیربومی (نباید به منبع برسه، سرور قبلش تجمیع می‌کنه) = خطای 422 که منبع رو خراب علامت نمی‌زنه */
export function nativeInterval<T>(map: Partial<Record<Timeframe, T>>, tf: Timeframe): T {
  const v = map[tf];
  if (v === undefined) throw new ProviderError(`unsupported timeframe ${tf}`, 422);
  return v;
}

export class ProviderError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}
