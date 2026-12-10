// قرارداد مشترک پلتفرم چارت حرفه‌ای (بخش ترید). داده، شاخص‌ها، بک‌تست، ترسیم و هشدار
// همه از همین فایل تایپ می‌گیرن؛ بدون هماهنگی همه‌ی بخش‌ها عوضش نکن.
// خالص و بدون import سروری (کلاینت و سرور هر دو ازش می‌خونن).

/** دسته‌ی نماد در کاتالوگ */
export type MarketCategory = "forex" | "metals" | "crypto" | "indices" | "energy" | "commodities" | "stocks";

/**
 * تایم‌فریم‌های پشتیبانی‌شده (ترتیب زمانی؛ ترتیب برای ProDrawContextBar و فیلتر رسم‌ها مهمه).
 * هر منبع بعضی‌ها رو بومی می‌ده و بقیه سمت سرور از تایم‌فریم ریزتر تجمیع می‌شن (lib/marketData/timeframes.ts).
 * ثانیه‌ای‌ها فقط برای منبعی که داده‌ی ثانیه‌ای داره (Dukascopy، Binance).
 */
export const TIMEFRAMES = [
  "1s", "5s", "10s", "15s", "30s", "45s",
  "1m", "2m", "3m", "5m", "10m", "15m", "30m", "45m",
  "1h", "2h", "3h", "4h",
  "1D", "1W", "1M",
] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

/** نه تایم‌فریم اولیه (کد آن‌ها هیچ‌وقت عوض نمی‌شه)؛ منبع‌هایی که فقط همین‌ها رو بومی دارن */
export const BASE_TIMEFRAMES = ["1m", "5m", "15m", "30m", "1h", "4h", "1D", "1W", "1M"] as const;
export type BaseTimeframe = (typeof BASE_TIMEFRAMES)[number];

/** طول هر کندل به ثانیه (1M تقریبی، فقط برای محاسبه‌ی بازه) */
export const TF_SECONDS: Record<Timeframe, number> = {
  "1s": 1, "5s": 5, "10s": 10, "15s": 15, "30s": 30, "45s": 45,
  "1m": 60, "2m": 120, "3m": 180, "5m": 300, "10m": 600, "15m": 900, "30m": 1800, "45m": 2700,
  "1h": 3600, "2h": 7200, "3h": 10800, "4h": 14400,
  "1D": 86400, "1W": 604800, "1M": 2592000,
};

/** یک نماد کاتالوگ. `code` شکل بروکری (EURUSD، XAUUSD، BTCUSD) و کلید همه‌جاست. */
export type MarketSymbol = {
  code: string;
  category: MarketCategory;
  /** ارقام اعشار نمایش قیمت */
  digits: number;
  /** اندازه‌ی پیپ/تیک برای اندازه‌گیری و بک‌تست */
  pip: number;
  /** نماد منبع داده (مثلا EURUSD=X برای یاهو) — فقط سمت سرور استفاده می‌شه ولی خالصه */
  providerSymbol: string;
  /** برچسب نمایش؛ با getter تا زبان موقع خوندن اعمال بشه */
  readonly label: string;
};

/** کندل: time = ثانیه‌ی یونیکس UTC شروع کندل */
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume?: number };

/** پاسخ GET /api/market/candles?symbol=&tf=&to= (to اختیاری، برای گرفتن تاریخچه‌ی قدیمی‌تر) */
export type CandlesResponse = {
  symbol: string;
  tf: Timeframe;
  candles: Candle[];
  /** آیا داده‌ی قدیمی‌تری هست (برای اسکرول به عقب) */
  hasMore: boolean;
  /** منبع داده برای نمایش کوچیک زیر چارت */
  source: string;
  /** زمان تولید پاسخ (ms) */
  at: number;
  /** پایان جلسه‌ی عادی امروز (ثانیه‌ی یونیکس) اگه منبع بدونه؛ برای شمارش معکوس بسته‌شدن کندل روزانه */
  sessionEnd?: number;
  /** bid/ask اسپات لحظه‌ای کنار دم زنده‌ی چارت (اگه منبع اسپات داشته باشه؛ ممکنه با کندل‌های فیوچرزی فرق کنه) */
  bid?: number; ask?: number;
  /** basis فیوچرز تا اسپات که روی کندل‌های این پاسخ اعمال شده (کلاینت با تغییرش کل سری رو جابه‌جا می‌کنه) */
  basis?: number;
} & SourceInfo;

/** برچسب صادقانه‌ی منبع: کدوم بورس/بروکر و کدوم نماد واقعی؛ وقتی جایگزین تقریبی (مثلا فیوچرز به‌جای اسپات) باشه isProxy */
export type SourceInfo = {
  /** نماد واقعی روی منبع، مثل "OANDA XAU_USD" یا "Yahoo · COMEX futures GC=F" */
  sourceSymbol?: string;
  /** جایگزین تقریبی: قیمت با اسپات/CFD مرجع (مثل OANDA/TradingView) فرق داره */
  isProxy?: boolean;
  /** توضیح کوتاه انگلیسی برای وضعیت/لجند، مثل "Futures proxy — differs from spot" */
  note?: string;
  /** کندل‌های فیوچرزی با basis اسپات (Swissquote) به اسپات منتقل شدن؛ isProxy همچنان true */
  adjusted?: "spot-basis";
};

/** قیمت لحظه‌ای برای واچ‌لیست — GET /api/market/quotes?symbols=A,B (حداکثر 100) */
export type MarketQuote = {
  code: string; price: number; change: number; changePct: number; at: number; source?: string;
  /** خرید/فروش لحظه‌ای (فقط منبع‌هایی که دارن؛ price = bid)، برای جعبه‌های SELL/BUY لجند */
  bid?: number; ask?: number;
} & SourceInfo;
export type QuotesResponse = { quotes: MarketQuote[] };

/** نوع نمایش سری اصلی */
export type ChartStyle = "candles" | "bars" | "hollow" | "heikin" | "line" | "area";

/** شاخص فعال روی چارت (params بسته به نوع) */
export type IndicatorKind =
  | "sma" | "ema" | "wma" | "bb" | "vwap" | "ichimoku" | "psar" | "supertrend"
  | "rsi" | "macd" | "stoch" | "atr" | "cci" | "adx" | "obv" | "mfi" | "williams" | "volume"
  // میانگین‌ها و قیمت‌ها
  | "hma" | "dema" | "tema" | "kama" | "vwma" | "smma" | "alma" | "lsma" | "mcginley" | "medianPrice" | "typicalPrice"
  // باندها و روند
  | "keltner" | "donchian" | "envelopes" | "stdChannel" | "aroon" | "aroonOsc" | "vortex" | "zigzag" | "pivots"
  | "fractals" | "alligator" | "linregSlope" | "trix" | "dpo"
  // مومنتوم
  | "stochRsi" | "roc" | "momentum" | "awesome" | "accelerator" | "cmo" | "ultimate" | "tsi" | "ppo" | "kst"
  | "coppock" | "rvi" | "fisher" | "stc" | "elderRay" | "connorsRsi" | "squeeze"
  // نوسان
  | "stddev" | "histVol" | "chaikinVol" | "natr" | "choppiness" | "ulcer"
  // حجم (بدون حجم واقعی همه null)
  | "cmf" | "adl" | "chaikinOsc" | "forceIndex" | "eom" | "nvi" | "pvi" | "pvt" | "volOsc" | "klinger";
export type IndicatorConfig = { id: string; kind: IndicatorKind; params: Record<string, number>; color?: string; hidden?: boolean };

/** ابزارهای ترسیم */
export type DrawingTool =
  | "trend" | "ray" | "extended" | "hline" | "vline" | "hray" | "channel" | "rect" | "ellipse" | "triangle"
  | "fib" | "fibExt" | "pitchfork" | "long" | "short" | "measure" | "text" | "arrow" | "brush" | "pricenote"
  | "infoline" | "crossline" | "trendangle" | "flattop" | "fibtime" | "fibcircles" | "abcd" | "xabcd"
  | "daterange" | "pricerange" | "datepricerange" | "highlighter" | "arrowup" | "arrowdown"
  | "circle" | "path" | "polyline" | "note" | "callout" | "pricelabel" | "flag"
  /** فقط حالت رابط کاربری (پاک‌کن)؛ هیچ‌وقت ذخیره نمی‌شه */
  | "eraser";
/** یک سطح فیبوناچی (مقدار، روشن/خاموش، رنگ اختیاری) */
export type DrawLevel = { v: number; on: boolean; c?: string };
export type DrawingStyle = {
  color?: string; width?: number; dash?: boolean; fill?: string; text?: string; fontSize?: number;
  /** خط ساده/خط‌چین/نقطه‌چین؛ نبودن = از dash */
  lineStyle?: "solid" | "dashed" | "dotted";
  /** پرکردن شکل (نبودن = روشن) */
  fillOn?: boolean;
  textColor?: string;
  bold?: boolean;
  /** امتداد به چپ/راست برای خط روند و نیم‌خط */
  extL?: boolean; extR?: boolean;
  /** نمایش برچسب قیمت روی خط افقی (نبودن = روشن) */
  showPrice?: boolean;
  /** سطح‌های فیبوناچی */
  levels?: DrawLevel[];
  /** فیبوناچی: خط روند (نبودن = روشن)، رنگ آن، ضخامت و سبک خط سطح‌ها، شفافیت پس‌زمینه، معکوس، قیمت‌ها، حالت سطح، سمت برچسب */
  fibTrend?: boolean; fibTrendColor?: string; lvlWidth?: number; lvlStyle?: "solid" | "dashed" | "dotted";
  bgAlpha?: number; reverse?: boolean; showPrices?: boolean; lvlMode?: "values" | "percents"; lblSide?: "left" | "right";
  /** سر خط‌ها (فلش) و نقطه‌ی میانی */
  leftEnd?: "normal" | "arrow"; rightEnd?: "normal" | "arrow"; midPoint?: boolean;
  italic?: boolean;
  /** برچسب آمار خطوط (خط روند و هم‌خانواده‌ها): پنهان / فشرده / مقدارها و گزینه‌های هر عدد */
  statsMode?: "hidden" | "compact" | "values";
  statsPrice?: boolean; statsPct?: boolean; statsBars?: boolean; statsTime?: boolean; statsDist?: boolean; statsAngle?: boolean;
};
/** یک نقطه‌ی لنگر ترسیم روی محور زمان/قیمت */
export type DrawPoint = { time: number; price: number };
export type Drawing = {
  id: string;
  tool: DrawingTool;
  points: DrawPoint[];
  style?: DrawingStyle;
  locked?: boolean;
  hidden?: boolean;
  /** فقط روی این تایم‌فریم‌ها دیده می‌شه؛ نبودن = همه */
  tfs?: Timeframe[];
};

/** چیدمان ذخیره‌شده‌ی چارت یک کاربر برای یک نماد — persistence از lib/storage.ts (مهمان localStorage، کاربر API) */
export type ChartLayout = {
  symbol: string;
  tf: Timeframe;
  style: ChartStyle;
  indicators: IndicatorConfig[];
  drawings: Drawing[];
  updatedAt: number;
};

/** هشدار قیمت (سمت سرور بررسی می‌شه، اعلان با notifyUser) */
export type AlertCondition = "crossUp" | "crossDown" | "cross" | "above" | "below";
export type PriceAlertDto = {
  id: string;
  symbol: string;
  condition: AlertCondition;
  price: number;
  note?: string | null;
  /** یک بار و تموم، یا هر بار (با فاصله‌ی حداقل) */
  once: boolean;
  active: boolean;
  triggeredAt?: string | null;
  createdAt: string;
};

// ── بک‌تست ─────────────────────────────────────────────
/** یک سمت شرط: مقدار ثابت، قیمت (close/open/high/low) یا خروجی یک شاخص */
export type BtOperand =
  | { type: "value"; value: number }
  | { type: "price"; field: "open" | "high" | "low" | "close" }
  | { type: "indicator"; kind: IndicatorKind; params: Record<string, number>; /** خروجی چندتایی مثل macd.signal یا bb.upper */ output?: string };
export type BtComparator = "crossAbove" | "crossBelow" | ">" | "<" | ">=" | "<=";
export type BtCondition = { left: BtOperand; op: BtComparator; right: BtOperand };
/** قوانین ساده بدون کد: همه‌ی شرط‌های هر گروه با هم (AND) */
export type BtStrategy = {
  name: string;
  direction: "long" | "short" | "both";
  longEntry: BtCondition[];
  shortEntry: BtCondition[];
  /** خروج با شرط (اختیاری) */
  longExit: BtCondition[];
  shortExit: BtCondition[];
  /** حد ضرر/سود: پیپ، درصد یا ضریب ATR */
  stopLoss?: { mode: "pips" | "percent" | "atr"; value: number } | null;
  takeProfit?: { mode: "pips" | "percent" | "atr" | "rr"; value: number } | null;
  /** اندازه‌ی پوزیشن: درصد ریسک از موجودی یا لات ثابت */
  sizing: { mode: "riskPercent" | "fixedLots"; value: number };
  initialBalance: number;
  /** کمیسیون هر لات رفت‌وبرگشت (دلار) و اسپرد (پیپ) */
  commissionPerLot: number;
  spreadPips: number;
};
export type BtTrade = {
  side: "long" | "short";
  entryTime: number; entryPrice: number;
  exitTime: number; exitPrice: number;
  lots: number; pnl: number; pips: number;
  reason: "sl" | "tp" | "exit" | "reverse" | "end";
};
export type BtResult = {
  trades: BtTrade[];
  /** منحنی موجودی (زمان، موجودی) بعد از هر معامله */
  equity: { time: number; value: number }[];
  stats: {
    netProfit: number; netProfitPct: number; trades: number; wins: number; losses: number; winRate: number;
    profitFactor: number | null; maxDrawdown: number; maxDrawdownPct: number; avgWin: number; avgLoss: number;
    expectancy: number; largestWin: number; largestLoss: number; sharpe: number | null;
  };
};

// ── خروجی شاخص‌ها ──────────────────────────────────────
/**
 * lib/indicators/index.ts → `computeIndicator(kind, candles, params): IndicatorOutput`
 * هر خط هم‌طول candles با null برای کندل‌های گرم‌شدن. `overlay` = روی چارت قیمت، وگرنه پنل جدا.
 * `levels` خطوط افقی ثابت پنل (مثلا 30/70 برای RSI). `histogram` = نمایش میله‌ای (مثل macd.hist، volume).
 */
export type IndicatorLine = {
  key: string; label: string; values: (number | null)[]; histogram?: boolean;
  /** فقط شاخص‌های اسکریپتی کاربر (lib/indicatorScript): رنگ هگز و سبک رسم */
  color?: string;
  style?: "line" | "histogram" | "area" | "dots";
};
/** علامت‌های روی/زیر کندل (plotshape) در شاخص‌های اسکریپتی؛ points هم‌طول candles */
export type IndicatorShape = { title: string; location: "above" | "below"; points: boolean[]; color?: string };
export type IndicatorOutput = { overlay: boolean; lines: IndicatorLine[]; levels?: number[]; shapes?: IndicatorShape[] };
/** پیش‌فرض پارامترها و برچسب هر شاخص: lib/indicators/meta.ts → `INDICATOR_META[kind]` = { label (getter), overlay, defaults, outputs } */

/** پاسخ GET /api/market/live: دم چارت + قیمت واچ‌لیست در یک پاسخ. هر بخش فقط اگه خواسته شده باشه میاد. */
export type LiveResponse = { candles?: CandlesResponse; quotes?: MarketQuote[]; at: number };
