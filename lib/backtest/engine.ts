// موتور بک‌تست خالص (بدون React/سرور).
//
// قواعد:
//  - سیگنال روی کلوز کندل i ارزیابی می‌شه و ورود/خروج با open کندل i+1 (بدون نگاه به آینده).
//  - SL/TP داخل کندل با high/low چک می‌شه؛ اگه هر دو در یک کندل خوردن، SL اول (فرض محافظه‌کارانه).
//    گپ بازشدن پشت SL با قیمت open پر می‌شه (بدتر از SL)، TP همیشه روی خود سطح.
//  - اسپرد فقط روی ورود: خرید = open + اسپرد، فروش = open - اسپرد (خروج بدون اسپرد).
//  - کمیسیون = commissionPerLot * lots موقع بستن، از pnl کم می‌شه.
//  - سایزینگ riskPercent فقط با stopLoss ممکنه؛ بدون SL (یا ATR نامعلوم) به 1 لات ثابت برمی‌گرده.
//    ATR مورد نیاز SL/TP در گرم‌شدن نامعلومه: اون سیگنال رد می‌شه (ورود بدون حد ضرر نداریم).
//    لات گرد به پایین با گام 0.01 و حداقل 0.01.
//  - direction "both": سیگنال مخالف پوزیشن رو می‌بنده و برعکس باز می‌کنه (reason: reverse).
//  - ته داده پوزیشن باز با close آخرین کندل بسته می‌شه (reason: end).
//  - pnl به دلار حساب: pnl = تفاوت قیمت * contractSize * lots (تقریب؛ نماد غیر XXXUSD تبدیل ارز نمی‌شه).
//    مثلا EURUSD: pip 0.0001 * 100000 = 10 دلار به ازای هر پیپ برای 1 لات.
import type { BtComparator, BtCondition, BtOperand, BtResult, BtStrategy, BtTrade, Candle } from "@/lib/marketData/types";
import { computeIndicator } from "@/lib/indicators";

export type SymbolMeta = { pip: number; digits: number; contractSize?: number };

const LOT_STEP = 0.01;

/** اندازه‌ی قرارداد: اگه داده نشده از روی پیپ حدس زده می‌شه (فارکس 100000، طلا 100، بقیه 1) */
export function contractSizeFor(meta: SymbolMeta): number {
  if (meta.contractSize && meta.contractSize > 0) return meta.contractSize;
  if (meta.pip <= 0.01) return 100000;
  if (Math.abs(meta.pip - 0.1) < 1e-9) return 100;
  return 1;
}

/** ارزش هر پیپ برای 1 لات به دلار (تقریبی) */
export function pipValueFor(meta: SymbolMeta): number {
  return meta.pip * contractSizeFor(meta);
}

type Getter = (i: number) => number | null;

function resolveOperand(op: BtOperand, candles: Candle[], cache: Map<string, (number | null)[]>): Getter {
  if (op.type === "value") return () => op.value;
  if (op.type === "price") {
    const f = op.field;
    return (i) => candles[i][f];
  }
  const key = op.kind + "|" + JSON.stringify(Object.keys(op.params ?? {}).sort().map((k) => [k, op.params[k]]));
  const out = computeCache(cache, key, op, candles);
  const line = op.output ? out.find((l) => l.key === op.output) : out[0];
  const vals = line?.values;
  return (i) => (vals ? vals[i] ?? null : null);
}

const lineCache = new WeakMap<Map<string, (number | null)[]>, Map<string, { key: string; values: (number | null)[] }[]>>();
function computeCache(cache: Map<string, (number | null)[]>, key: string, op: Extract<BtOperand, { type: "indicator" }>, candles: Candle[]) {
  let m = lineCache.get(cache);
  if (!m) {
    m = new Map();
    lineCache.set(cache, m);
  }
  let r = m.get(key);
  if (!r) {
    r = computeIndicator(op.kind, candles, op.params).lines.map((l) => ({ key: l.key, values: l.values }));
    m.set(key, r);
  }
  return r;
}

function cmp(op: BtComparator, a: number, b: number): boolean {
  switch (op) {
    case ">": return a > b;
    case "<": return a < b;
    case ">=": return a >= b;
    case "<=": return a <= b;
    default: return false;
  }
}

type CompiledCond = (i: number) => boolean;
function compile(cond: BtCondition, candles: Candle[], cache: Map<string, (number | null)[]>): CompiledCond {
  const L = resolveOperand(cond.left, candles, cache);
  const R = resolveOperand(cond.right, candles, cache);
  const op = cond.op;
  return (i) => {
    const l = L(i);
    const r = R(i);
    if (l === null || r === null) return false;
    if (op === "crossAbove" || op === "crossBelow") {
      if (i < 1) return false;
      const pl = L(i - 1);
      const pr = R(i - 1);
      if (pl === null || pr === null) return false;
      return op === "crossAbove" ? pl <= pr && l > r : pl >= pr && l < r;
    }
    return cmp(op, l, r);
  };
}

function allOf(conds: BtCondition[], candles: Candle[], cache: Map<string, (number | null)[]>): CompiledCond | null {
  if (!conds || conds.length === 0) return null;
  const cs = conds.map((c) => compile(c, candles, cache));
  return (i) => cs.every((f) => f(i));
}

type Pos = { side: "long" | "short"; entryTime: number; entryPrice: number; lots: number; sl: number | null; tp: number | null };
type Pending = { exit?: "exit" | "reverse"; enter?: "long" | "short" };

export function emptyStats(initial: number): BtResult["stats"] {
  return {
    netProfit: 0, netProfitPct: 0, trades: 0, wins: 0, losses: 0, winRate: 0, profitFactor: null,
    maxDrawdown: 0, maxDrawdownPct: 0, avgWin: 0, avgLoss: 0, expectancy: 0, largestWin: 0, largestLoss: 0, sharpe: null,
  };
}

/** آمار از روی معاملات و منحنی موجودی. avgLoss/largestLoss منفی‌ان. winRate درصد 0..100. sharpe بدون سالانه‌سازی. */
export function computeStats(trades: BtTrade[], equity: { time: number; value: number }[], initial: number, returns: number[]): BtResult["stats"] {
  const st = emptyStats(initial);
  const n = trades.length;
  st.trades = n;
  if (n === 0) return st;
  let gw = 0;
  let gl = 0;
  for (const t of trades) {
    if (t.pnl > 0) {
      st.wins++;
      gw += t.pnl;
      st.largestWin = Math.max(st.largestWin, t.pnl);
    } else if (t.pnl < 0) {
      st.losses++;
      gl += t.pnl;
      st.largestLoss = Math.min(st.largestLoss, t.pnl);
    }
  }
  st.netProfit = gw + gl;
  st.netProfitPct = initial > 0 ? (st.netProfit / initial) * 100 : 0;
  st.winRate = (st.wins / n) * 100;
  st.profitFactor = st.losses > 0 ? gw / Math.abs(gl) : null;
  st.avgWin = st.wins ? gw / st.wins : 0;
  st.avgLoss = st.losses ? gl / st.losses : 0;
  st.expectancy = st.netProfit / n;
  let peak = equity.length ? equity[0].value : initial;
  for (const e of equity) {
    peak = Math.max(peak, e.value);
    const dd = peak - e.value;
    st.maxDrawdown = Math.max(st.maxDrawdown, dd);
    if (peak > 0) st.maxDrawdownPct = Math.max(st.maxDrawdownPct, (dd / peak) * 100);
  }
  if (returns.length >= 2) {
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const v = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1);
    const sd = Math.sqrt(v);
    st.sharpe = sd > 0 ? mean / sd : null;
  }
  return st;
}

export function runBacktest(candles: Candle[], strategy: BtStrategy, symbolMeta: SymbolMeta): BtResult {
  const initial = strategy.initialBalance;
  const n = candles.length;
  const equity: { time: number; value: number }[] = [{ time: n ? candles[0].time : 0, value: initial }];
  const trades: BtTrade[] = [];
  const returns: number[] = [];
  if (n < 2) return { trades, equity, stats: computeStats(trades, equity, initial, returns) };

  const cache = new Map<string, (number | null)[]>();
  const longEntry = allOf(strategy.longEntry, candles, cache);
  const shortEntry = allOf(strategy.shortEntry, candles, cache);
  const longExit = allOf(strategy.longExit, candles, cache);
  const shortExit = allOf(strategy.shortExit, candles, cache);
  const dir = strategy.direction;
  const canLong = dir === "long" || dir === "both";
  const canShort = dir === "short" || dir === "both";
  const needAtr = strategy.stopLoss?.mode === "atr" || strategy.takeProfit?.mode === "atr";
  const atr = needAtr ? computeIndicator("atr", candles, { period: 14 }).lines[0].values : null;

  const { pip } = symbolMeta;
  const cs = contractSizeFor(symbolMeta);
  const spread = strategy.spreadPips * pip;
  let balance = initial;
  let pos: Pos | null = null;
  let pending: Pending | null = null;

  const close = (price: number, time: number, reason: BtTrade["reason"]) => {
    const p = pos as Pos;
    const diff = p.side === "long" ? price - p.entryPrice : p.entryPrice - price;
    const pnl = diff * cs * p.lots - strategy.commissionPerLot * p.lots;
    if (balance > 0) returns.push(pnl / balance);
    balance += pnl;
    trades.push({ side: p.side, entryTime: p.entryTime, entryPrice: p.entryPrice, exitTime: time, exitPrice: price, lots: p.lots, pnl, pips: diff / pip, reason });
    equity.push({ time, value: balance });
    pos = null;
  };

  const slDistance = (entry: number, sigIdx: number): number | null => {
    const sl = strategy.stopLoss;
    if (!sl || !(sl.value > 0)) return null;
    if (sl.mode === "pips") return sl.value * pip;
    if (sl.mode === "percent") return (entry * sl.value) / 100;
    const a = atr ? atr[sigIdx] : null;
    return a !== null && a !== undefined ? a * sl.value : null;
  };
  const tpDistance = (entry: number, sigIdx: number, slDist: number | null): number | null => {
    const tp = strategy.takeProfit;
    if (!tp || !(tp.value > 0)) return null;
    if (tp.mode === "pips") return tp.value * pip;
    if (tp.mode === "percent") return (entry * tp.value) / 100;
    if (tp.mode === "rr") return slDist !== null ? slDist * tp.value : null;
    const a = atr ? atr[sigIdx] : null;
    return a !== null && a !== undefined ? a * tp.value : null;
  };

  const open = (side: "long" | "short", i: number) => {
    const c = candles[i];
    const entry = side === "long" ? c.open + spread : c.open - spread;
    const sigIdx = i - 1;
    const slDist = slDistance(entry, sigIdx);
    const tpDist = tpDistance(entry, sigIdx, slDist);
    // SL/TP مبتنی بر ATR در دوره‌ی گرم‌شدن ATR قابل‌محاسبه نیست: ورود رد می‌شه (بدون حد ضرر وارد نشو)
    if (strategy.stopLoss && strategy.stopLoss.value > 0 && slDist === null) return;
    if (strategy.takeProfit?.mode === "atr" && strategy.takeProfit.value > 0 && tpDist === null) return;
    let lots = strategy.sizing.value;
    if (strategy.sizing.mode === "riskPercent") {
      if (slDist !== null && slDist > 0) {
        const raw = (balance * strategy.sizing.value) / 100 / (slDist * cs);
        lots = Math.floor(raw / LOT_STEP + 1e-9) * LOT_STEP;
        lots = Math.max(LOT_STEP, Math.round(lots * 100) / 100);
      } else {
        lots = 1;
      }
    }
    if (!Number.isFinite(lots) || lots <= 0) return;
    const sgn = side === "long" ? 1 : -1;
    pos = {
      side, entryTime: c.time, entryPrice: entry, lots,
      sl: slDist !== null ? entry - sgn * slDist : null,
      tp: tpDist !== null ? entry + sgn * tpDist : null,
    };
  };

  for (let i = 0; i < n; i++) {
    const c = candles[i];
    // 1) اجرای دستور کندل قبل با open همین کندل
    if (pending) {
      if (pos && pending.exit) close(c.open, c.time, pending.exit);
      if (!pos && pending.enter && balance > 0) open(pending.enter, i);
      pending = null;
    }
    // 2) SL/TP داخل کندل (SL اول)
    if (pos) {
      const p: Pos = pos;
      if (p.side === "long") {
        if (p.sl !== null && c.low <= p.sl) close(Math.min(p.sl, c.open), c.time, "sl");
        else if (p.tp !== null && c.high >= p.tp) close(p.tp, c.time, "tp");
      } else {
        if (p.sl !== null && c.high >= p.sl) close(Math.max(p.sl, c.open), c.time, "sl");
        else if (p.tp !== null && c.low <= p.tp) close(p.tp, c.time, "tp");
      }
    }
    // 3) پایان داده
    if (i === n - 1) {
      if (pos) close(c.close, c.time, "end");
      break;
    }
    // 4) ارزیابی سیگنال روی کلوز
    const cur = pos as Pos | null;
    if (!cur) {
      if (canLong && longEntry?.(i)) pending = { enter: "long" };
      else if (canShort && shortEntry?.(i)) pending = { enter: "short" };
    } else if (cur.side === "long") {
      if (dir === "both" && shortEntry?.(i)) pending = { exit: "reverse", enter: "short" };
      else if (longExit?.(i)) pending = { exit: "exit" };
    } else {
      if (dir === "both" && longEntry?.(i)) pending = { exit: "reverse", enter: "long" };
      else if (shortExit?.(i)) pending = { exit: "exit" };
    }
  }

  return { trades, equity, stats: computeStats(trades, equity, initial, returns) };
}
