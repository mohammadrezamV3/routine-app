// قرارداد داخلی ارائه‌دهنده‌ی داده (فقط سمت سرور).
import type { Candle, MarketQuote, MarketSymbol, Timeframe } from "../types";

export type CandleRequest = {
  symbol: MarketSymbol;
  tf: Timeframe;
  /** ثانیه‌ی یونیکس: آخرین کندل باید قبل از این باشه (undefined = تا الان) */
  to?: number;
  limit: number;
  /** فقط چند کندل آخر برای به‌روزرسانی زنده (بدون تلاش‌های اضافه برای پر کردن تاریخچه) */
  tail?: boolean;
};
export type CandleResult = { candles: Candle[]; hasMore: boolean; /** پایان جلسه‌ی عادی امروز (ثانیه) اگه منبع بدونه */ sessionEnd?: number };

export interface MarketProvider {
  readonly name: string;
  supports(symbol: MarketSymbol): boolean;
  candles(req: CandleRequest): Promise<CandleResult>;
}

export interface QuoteProvider {
  quotes(symbols: MarketSymbol[]): Promise<MarketQuote[]>;
}

export class ProviderError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}
