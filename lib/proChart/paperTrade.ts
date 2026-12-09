// موتور خالص معامله‌ی تمرینی در بازپخش کندل: بدون React و بدون شبکه.
// قرارداد: همه‌ی مبالغ به دلار؛ قیمت ورود روی close کندل جاری؛ در یک کندل اگه هم حد ضرر و هم حد سود لمس بشه
// حد ضرر برنده‌ست (محافظه‌کارانه، هم‌قاعده با lib/backtest)؛ اگه کندل باز بشه بیرون از حد (گپ) با قیمت بازشدن بسته می‌شه.
import type { Candle, MarketCategory } from "@/lib/marketData/types";

export type PaperSide = "BUY" | "SELL";
export type PaperReason = "sl" | "tp" | "manual" | "end";

export type PaperSymbol = {
  code: string;
  category: MarketCategory;
  /** نرخ تبدیل ارز دوم جفت به دلار (فقط جفت‌های متقاطع مثل EURGBP لازمه؛ اینجا قیمت GBPUSD) */
  quoteToUsd?: number;
};

export type PaperPosition = {
  id: string;
  symbol: string;
  side: PaperSide;
  lots: number;
  entryPrice: number;
  entryTime: number;
  sl?: number;
  tp?: number;
  riskAmount: number | null;
};

export type PaperClosed = PaperPosition & { exitPrice: number; exitTime: number; pnl: number; reason: PaperReason };

export type PaperState = {
  startBalance: number;
  realized: number;
  positions: PaperPosition[];
  closed: PaperClosed[];
  seq: number;
};

/** اندازه‌ی قرارداد هر لات: فارکس 100000، طلا 100، نقره 5000، پلاتین/پالادیوم 100، نفت 1000، گاز 10000؛ بقیه (کریپتو، سهام، شاخص، کالا) 1 */
const SPECIAL: Record<string, number> = { XAUUSD: 100, XAGUSD: 5000, XPTUSD: 100, XPDUSD: 100, USOIL: 1000, UKOIL: 1000, NATGAS: 10000 };
export function paperContractSize(s: PaperSymbol): number {
  const c = s.code.toUpperCase();
  if (SPECIAL[c]) return SPECIAL[c];
  if (s.category === "forex") return 100000;
  if (s.category === "metals") return 100;
  if (s.category === "energy") return 1000;
  return 1;
}

/** ضریب تبدیل سود قیمتی (به ارز دوم جفت) به دلار در قیمت `price` */
export function quoteToUsdRate(s: PaperSymbol, price: number): number {
  const c = s.code.toUpperCase();
  if (s.category === "forex" || s.category === "metals") {
    const quote = c.slice(3, 6);
    const base = c.slice(0, 3);
    if (quote === "USD") return 1;
    if (base === "USD") return price > 0 ? 1 / price : 0;
    return s.quoteToUsd && s.quoteToUsd > 0 ? s.quoteToUsd : 1;
  }
  return 1;
}

export function pnlUsd(s: PaperSymbol, side: PaperSide, entry: number, exit: number, lots: number): number {
  const diff = side === "BUY" ? exit - entry : entry - exit;
  return diff * lots * paperContractSize(s) * quoteToUsdRate(s, exit);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function newPaperState(startBalance: number): PaperState {
  return { startBalance, realized: 0, positions: [], closed: [], seq: 0 };
}

export type OpenInput = { side: PaperSide; lots: number; price: number; time: number; sl?: number; tp?: number };

/** اعتبارسنجی بلیت: متن خطا یا null */
export function validateOrder(i: OpenInput): "lots" | "sl" | "tp" | "price" | null {
  if (!(i.price > 0)) return "price";
  if (!Number.isFinite(i.lots) || i.lots <= 0) return "lots";
  if (i.sl !== undefined && !(i.side === "BUY" ? i.sl < i.price : i.sl > i.price)) return "sl";
  if (i.tp !== undefined && !(i.side === "BUY" ? i.tp > i.price : i.tp < i.price)) return "tp";
  return null;
}

export function openPosition(st: PaperState, s: PaperSymbol, i: OpenInput): { state: PaperState; position: PaperPosition } | { error: "lots" | "sl" | "tp" | "price" } {
  const bad = validateOrder(i);
  if (bad) return { error: bad };
  const risk = i.sl !== undefined ? round2(Math.abs(pnlUsd(s, i.side, i.price, i.sl, i.lots))) : null;
  const position: PaperPosition = {
    id: `p${st.seq + 1}`, symbol: s.code, side: i.side, lots: i.lots, entryPrice: i.price, entryTime: i.time,
    sl: i.sl, tp: i.tp, riskAmount: risk && risk > 0 ? risk : null,
  };
  return { state: { ...st, seq: st.seq + 1, positions: [...st.positions, position] }, position };
}

function closeOne(st: PaperState, s: PaperSymbol, p: PaperPosition, price: number, time: number, reason: PaperReason): PaperState {
  const pnl = pnlUsd(s, p.side, p.entryPrice, price, p.lots);
  const c: PaperClosed = { ...p, exitPrice: price, exitTime: time, pnl, reason };
  return { ...st, realized: st.realized + pnl, positions: st.positions.filter((x) => x.id !== p.id), closed: [...st.closed, c] };
}

export function closePosition(st: PaperState, s: PaperSymbol, id: string, price: number, time: number, reason: PaperReason = "manual"): PaperState {
  const p = st.positions.find((x) => x.id === id);
  return p ? closeOne(st, s, p, price, time, reason) : st;
}

export function closeAll(st: PaperState, s: PaperSymbol, price: number, time: number, reason: PaperReason = "end"): PaperState {
  return st.positions.reduce((acc, p) => closeOne(acc, s, p, price, time, reason), st);
}

/** بررسی SL/TP همه‌ی پوزیشن‌ها با کندلی که تازه نمایان شد. فقط پوزیشن‌هایی که قبل از این کندل باز بودن (entryTime < candle.time). */
export function onCandle(st: PaperState, s: PaperSymbol, c: Candle): { state: PaperState; closed: PaperClosed[] } {
  let cur = st;
  const out: PaperClosed[] = [];
  for (const p of st.positions) {
    if (p.entryTime >= c.time) continue;
    const buy = p.side === "BUY";
    const slHit = p.sl !== undefined && (buy ? c.low <= p.sl : c.high >= p.sl);
    const tpHit = p.tp !== undefined && (buy ? c.high >= p.tp : c.low <= p.tp);
    if (!slHit && !tpHit) continue;
    let price: number; let reason: PaperReason;
    if (slHit) {
      reason = "sl";
      // گپ: بازشدن کندل بیرون از حد ضرر → با قیمت بازشدن (بدتر از حد)
      price = buy ? Math.min(p.sl as number, c.open) : Math.max(p.sl as number, c.open);
    } else {
      reason = "tp";
      // گپ سودده: با قیمت بازشدن (بهتر از حد)
      price = buy ? Math.max(p.tp as number, c.open) : Math.min(p.tp as number, c.open);
    }
    cur = closeOne(cur, s, p, price, c.time, reason);
    out.push(cur.closed[cur.closed.length - 1]);
  }
  return { state: cur, closed: out };
}

export function openPnl(st: PaperState, s: PaperSymbol, last: number): number {
  return st.positions.reduce((a, p) => a + pnlUsd(s, p.side, p.entryPrice, last, p.lots), 0);
}
export const balanceOf = (st: PaperState) => st.startBalance + st.realized;
export const equityOf = (st: PaperState, s: PaperSymbol, last: number) => balanceOf(st) + openPnl(st, s, last);

export function winRate(st: PaperState): number | null {
  if (!st.closed.length) return null;
  return (st.closed.filter((c) => round2(c.pnl) > 0).length / st.closed.length) * 100;
}

/** جلسه‌ی ژورنال: نتیجه از روی pnl گردشده */
export function resultOf(pnl: number): "PROFIT" | "LOSS" | "BREAKEVEN" {
  const r = round2(pnl);
  return r > 0 ? "PROFIT" : r < 0 ? "LOSS" : "BREAKEVEN";
}

/** نگاشت تایم‌فریم چارت به لیست ژورنال (1M در ژورنال نیست) */
export function journalTimeframe(tf: string): string | undefined {
  if (tf === "1M") return undefined;
  return tf === "1D" ? "1d" : tf === "1W" ? "1w" : tf;
}

/** بدنه‌ی POST /api/trade/entries برای یک معامله‌ی بسته‌شده */
export function toEntryBody(c: PaperClosed, accountId: string, tf: string, setup: string) {
  return {
    accountId, symbol: c.symbol, direction: c.side, timeframe: journalTimeframe(tf),
    openedAt: new Date(c.entryTime * 1000).toISOString(), closedAt: new Date(c.exitTime * 1000).toISOString(),
    volume: c.lots, volumeUnit: "LOT", result: resultOf(c.pnl), pnl: round2(c.pnl),
    entryPrice: c.entryPrice, exitPrice: c.exitPrice, stopLoss: c.sl, takeProfit: c.tp,
    riskAmount: c.riskAmount ?? undefined, status: "CLOSED", setup,
  };
}
