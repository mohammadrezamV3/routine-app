// Admin-only market data health probe: one small real request per provider plus what the real chain picks now.
// Server only. No user data; symbols are fixed catalog codes.
import { findSymbol } from "./catalog";
import { diagnoseProvider, failureSummaryFor, isBreakerNoise, lastRealFailure, type BreakerView, type LastRealFailure, type ProviderDiagnosis, type RealFailure } from "./healthSummary";
import { recentFailures, type ProviderFailure } from "./failureLog";
import { getBreaker } from "../guard/registry";
import { fullyFlatFraction, flatFraction, isStairStep, rangeFraction } from "./quality";
import { candlesVia, canServe } from "./tfFetch";
import { chainFor, getCandles, registeredProviders } from "./server";
import { swissquoteProvider } from "./providers/swissquote";
import { liveFeedCodes, warmMtFeed } from "./providers/mtFeed";
import { ProviderError, type MarketProvider } from "./providers/types";
import type { Candle, MarketSymbol, Timeframe } from "./types";

export const PROBE_TIMEOUT_MS = 12_000;
const PROBE_BARS = 60;

export type ProbeQuality = { bars: number; rangeFraction: number; flatFraction: number; fullyFlatFraction: number; stairStep: boolean };
export type ProbeResult = {
  provider: string;
  name: string;
  kind: "candles" | "quote";
  symbol: string;
  tf: Timeframe | null;
  ok: boolean;
  status: number | null;
  error: string | null;
  latencyMs: number;
  bars: number;
  sample: Candle | null;
  quote: { bid: number; ask: number } | null;
  quality: ProbeQuality | null;
  /** مدار و خطای واقعی زیر آن (بعد از اجرای کامل پروب‌ها پر می‌شه) */
  diagnosis: ProviderDiagnosis | null;
};
export type ChainResult = {
  symbol: string;
  tf: Timeframe;
  ok: boolean;
  source: string | null;
  error: string | null;
  latencyMs: number;
  bars: number;
  sample: Candle | null;
  quality: ProbeQuality | null;
  /** providers that would be tried, in order */
  order: string[];
};
export type MarketHealthReport = {
  at: number;
  env: { oanda: boolean; twelvedata: boolean; forced: string | null };
  providers: ProbeResult[];
  chain: ChainResult[];
  failures: ProviderFailure[];
  summary: string[];
};

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new ProviderError(`timeout after ${ms} ms`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

const errInfo = (e: unknown): { status: number | null; error: string } => ({
  status: e instanceof ProviderError && e.status !== undefined ? e.status : null,
  error: (e instanceof Error ? e.message : String(e)).slice(0, 200),
});

export function qualityOf(candles: Candle[], symbol: MarketSymbol, tf: Timeframe): ProbeQuality {
  return {
    bars: candles.length,
    rangeFraction: rangeFraction(candles),
    flatFraction: flatFraction(candles),
    fullyFlatFraction: fullyFlatFraction(candles),
    stairStep: isStairStep(candles, symbol.category, tf),
  };
}

/** A fixed catalog symbol this provider can serve. */
function probeSymbol(p: MarketProvider): MarketSymbol | null {
  const extra = p.id === "mtfeed" ? liveFeedCodes() : [];
  for (const code of ["EURUSD", "XAUUSD", "BTCUSD", ...extra]) {
    const s = findSymbol(code);
    if (s && p.supports(s)) return s;
  }
  return null;
}

async function probeCandles(p: MarketProvider): Promise<ProbeResult> {
  const symbol = probeSymbol(p);
  const base = { provider: p.id, name: p.name, kind: "candles" as const, tf: "1m" as Timeframe | null, ok: false, status: null as number | null, error: null as string | null, latencyMs: 0, bars: 0, sample: null as Candle | null, quote: null, quality: null as ProbeQuality | null, diagnosis: null as ProbeResult["diagnosis"] };
  if (!symbol) return { ...base, symbol: "-", error: "no probe symbol", tf: null };
  const t0 = Date.now();
  try {
    const r = await withTimeout(candlesVia(p, { symbol, tf: "1m", limit: PROBE_BARS }), PROBE_TIMEOUT_MS);
    const latencyMs = Date.now() - t0;
    if (!r.candles.length) return { ...base, symbol: symbol.code, latencyMs, status: 204, error: "empty response" };
    return { ...base, symbol: symbol.code, ok: true, latencyMs, bars: r.candles.length, sample: r.candles[r.candles.length - 1], quality: qualityOf(r.candles, symbol, "1m") };
  } catch (e) {
    return { ...base, symbol: symbol.code, latencyMs: Date.now() - t0, ...errInfo(e) };
  }
}

async function probeSwissquote(): Promise<ProbeResult> {
  const symbol = findSymbol("XAUUSD")!;
  const base = { provider: "swissquote", name: "Swissquote", kind: "quote" as const, symbol: symbol.code, tf: null, ok: false, status: null as number | null, error: null as string | null, latencyMs: 0, bars: 0, sample: null, quote: null as ProbeResult["quote"], quality: null, diagnosis: null as ProbeResult["diagnosis"] };
  const t0 = Date.now();
  try {
    swissquoteProvider.clear(); // a cached spot would hide a blocked feed
    const spot = await withTimeout(swissquoteProvider.spot(symbol), PROBE_TIMEOUT_MS);
    const latencyMs = Date.now() - t0;
    if (!spot) return { ...base, latencyMs, error: "no quote (blocked, unreachable or bad response)" };
    return { ...base, ok: true, latencyMs, quote: { bid: spot.bid, ask: spot.ask } };
  } catch (e) {
    return { ...base, latencyMs: Date.now() - t0, ...errInfo(e) };
  }
}

async function probeChain(code: string, tf: Timeframe): Promise<ChainResult> {
  const symbol = findSymbol(code)!;
  const order = chainFor(symbol).filter((p) => canServe(p, tf)).map((p) => p.id);
  const t0 = Date.now();
  try {
    const r = await withTimeout(getCandles(code, tf), PROBE_TIMEOUT_MS * 2);
    return { symbol: code, tf, ok: true, source: r.source, error: null, latencyMs: Date.now() - t0, bars: r.candles.length, sample: r.candles[r.candles.length - 1] ?? null, quality: qualityOf(r.candles, symbol, tf), order };
  } catch (e) {
    return { symbol: code, tf, ok: false, source: null, error: errInfo(e).error, latencyMs: Date.now() - t0, bars: 0, sample: null, quality: null, order };
  }
}

/** آخرین خطای واقعی که خود پروب دیده (بین اجراها نگه داشته می‌شه تا وقتی مدار باز شد هم دلیل معلوم باشه) */
const probeLast = new Map<string, RealFailure>();

function breakerView(name: string): BreakerView {
  const b = getBreaker(name);
  const state = b.state;
  return { state, reopensInSec: state === "open" ? b.retryAfterSec() : null };
}

/** خطای واقعی هر منبع: جدیدترین بین ثبت‌های سرور (failureLog) و پروب‌های قبلی؛ خطای مدار/صف حساب نمی‌شه */
function finalizeDiagnoses(all: ProbeResult[]) {
  const records: RealFailure[] = [...recentFailures(), ...probeLast.values()];
  const now = Date.now();
  for (const p of all) {
    const lastReal: LastRealFailure | null = lastRealFailure(records, p.provider);
    p.diagnosis = diagnoseProvider({ ok: p.ok, status: p.status, error: p.error, at: now, breaker: breakerView(p.provider), lastReal });
    if (!p.ok && p.error && !isBreakerNoise(p.error)) probeLast.set(p.provider, { provider: p.provider, status: p.status, reason: p.error, at: now });
  }
}

let running: Promise<MarketHealthReport> | null = null;

/** One probe at a time per worker (concurrent admin clicks share the same run). */
export function runMarketHealth(env: NodeJS.ProcessEnv = process.env): Promise<MarketHealthReport> {
  if (running) return running;
  running = (async () => {
    const map = registeredProviders(env);
    await warmMtFeed();
    // فید متاتریدر وقتی هیچ نماد زنده‌ای نداره (اکسپرت وصل نیست) در پروب نمیاد تا خرابی کاذب نشون نده
    const feedIdle = liveFeedCodes().length === 0;
    const candleProviders = Array.from(map.values()).filter((p) => p.id !== "swissquote" && !(p.id === "mtfeed" && feedIdle));
    const [providers, quote, chain] = await Promise.all([
      Promise.all(candleProviders.map(probeCandles)),
      probeSwissquote(),
      Promise.all([probeChain("EURUSD", "1m"), probeChain("EURUSD", "5m"), probeChain("XAUUSD", "1m")]),
    ]);
    const all = [...providers, quote];
    finalizeDiagnoses(all);
    const failures = recentFailures();
    return {
      at: Date.now(),
      env: { oanda: map.has("oanda"), twelvedata: map.has("twelvedata"), forced: env.MARKET_DATA_PROVIDER || null },
      providers: all,
      chain,
      failures,
      summary: failureSummaryFor(all, chain),
    };
  })().finally(() => { running = null; });
  return running;
}
