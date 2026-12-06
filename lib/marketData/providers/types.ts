// قرارداد داخلی ارائه‌دهنده‌ی داده (فقط سمت سرور).
import type { Candle, MarketQuote, MarketSymbol, Timeframe } from "../types";

export type CandleRequest = {
  symbol: MarketSymbol;
  tf: Timeframe;
  /** ثانیه‌ی یونیکس: آخرین کندل باید قبل از این باشه (undefined = تا الان) */
  to?: number;
  limit: number;
};
export type CandleResult = { candles: Candle[]; hasMore: boolean };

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
