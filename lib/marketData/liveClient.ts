// حلقه‌ی زنده‌ی مشترک سمت کلاینت: یک درخواست GET /api/market/live هر 3 ثانیه برای کل صفحه
// (دم چارت + قیمت واچ‌لیست)، نه یک حلقه برای هر کامپوننت.
//  - هر مشترک (چارت، واچ‌لیست) فقط چیزی رو می‌خواد که الان دیده می‌شه (wants() هر دور خونده می‌شه)؛
//    بازپخش/بارگیری = بدون دم، واچ‌لیست بسته = بدون قیمت، هیچ‌چیز خواسته نشده = بدون درخواست.
//  - تب مخفی = حلقه می‌ایسته؛ برگشتن = فوری.
//  - ETag/If-None-Match: 304 یعنی چیزی عوض نشده (هیچ پردازشی).
//  - شکست: پس‌رفت نمایی + Retry-After (429/503) + کمی لرزش تا کلاینت‌ها هم‌زمان نکوبن.
import { LIVE_POLL_MS, nextLivePollDelay } from "../proChart/state";
import type { LiveResponse, Timeframe } from "./types";

export type LiveWants = { chart?: { symbol: string; tf: Timeframe } | null; quotes?: string[] | null };
export type LiveSubscriber = {
  wants(): LiveWants;
  onData(res: LiveResponse): void;
  /** هر دور قبل از ساخت درخواست (مثلا برای تلاش مجدد بارگیری اول) */
  onTick?(): void;
  /** نتیجه‌ی هر دور: true = موفق یا 304، false = شکست */
  onStatus?(ok: boolean): void;
};

export const LIVE_MAX_QUOTE_SYMBOLS = 100;

/** مشترک‌ها رو یکی می‌کنه: یک چارت (اولی)، اجتماع قیمت‌ها */
export function mergeWants(list: LiveWants[]): { chart: { symbol: string; tf: Timeframe } | null; quotes: string[] } {
  let chart: { symbol: string; tf: Timeframe } | null = null;
  const quotes: string[] = [];
  const seen = new Set<string>();
  for (const w of list) {
    if (!chart && w.chart) chart = w.chart;
    for (const q of w.quotes ?? []) if (!seen.has(q) && seen.size < LIVE_MAX_QUOTE_SYMBOLS) { seen.add(q); quotes.push(q); }
  }
  return { chart, quotes };
}

/** null = چیزی خواسته نشده (درخواستی نباید رفت) */
export function buildLiveUrl(w: { chart: { symbol: string; tf: Timeframe } | null; quotes: string[] }): string | null {
  if (!w.chart && !w.quotes.length) return null;
  const qs = new URLSearchParams();
  if (w.chart) qs.set("c", `${w.chart.symbol}:${w.chart.tf}`);
  if (w.quotes.length) qs.set("q", w.quotes.join(","));
  return `/api/market/live?${qs.toString()}`;
}

/** ±10% لرزش (rand در [0,1)) */
export function jitterMs(ms: number, rand: number): number {
  return Math.round(ms * (0.9 + 0.2 * rand));
}

type Deps = {
  fetch: typeof fetch;
  isHidden: () => boolean;
  rand: () => number;
};

export class LiveLoop {
  private subs = new Set<LiveSubscriber>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private ac: AbortController | null = null;
  private busy = false;
  private delay = LIVE_POLL_MS;
  private lastUrl: string | null = null;
  private lastEtag: string | null = null;
  private running = false;
  /** شمارنده‌ی درخواست‌های واقعی (برای تست/دیباگ) */
  requests = 0;

  constructor(private readonly deps: Deps) {}

  get size(): number { return this.subs.size; }

  subscribe(sub: LiveSubscriber): () => void {
    this.subs.add(sub);
    if (!this.running) this.start();
    return () => {
      this.subs.delete(sub);
      if (!this.subs.size) this.stop();
    };
  }

  /** دور بعدی رو الان بزن (مثلا بعد از برگشتن تب) */
  poke(): void {
    if (!this.running || this.busy) return;
    this.schedule(0);
  }

  private start() {
    this.running = true;
    this.delay = LIVE_POLL_MS;
    this.schedule(LIVE_POLL_MS);
  }

  private stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.ac?.abort();
    this.ac = null;
    this.lastUrl = null;
    this.lastEtag = null;
  }

  private schedule(ms: number) {
    if (!this.running) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.cycle(); }, ms);
  }

  private async cycle() {
    if (!this.running || this.busy) return;
    if (this.deps.isHidden()) { this.schedule(this.delay); return; }
    const subs = Array.from(this.subs);
    for (const s of subs) { try { s.onTick?.(); } catch { /* */ } }
    const url = buildLiveUrl(mergeWants(subs.map((s) => { try { return s.wants(); } catch { return {}; } })));
    if (!url) { this.schedule(LIVE_POLL_MS); return; }
    this.busy = true;
    this.requests++;
    this.ac = new AbortController();
    let failure: { status?: number; retryAfterSec?: number } | null = null;
    try {
      const headers: Record<string, string> = {};
      if (this.lastUrl === url && this.lastEtag) headers["If-None-Match"] = this.lastEtag;
      // no-store: مرورگر خودش شرطی‌سازی نکنه تا 304 واقعی به ما برسه
      const r = await this.deps.fetch(url, { signal: this.ac.signal, cache: "no-store", headers });
      if (r.status === 304) {
        for (const s of subs) s.onStatus?.(true);
      } else if (!r.ok) {
        failure = { status: r.status, retryAfterSec: Number(r.headers.get("Retry-After")) || 0 };
      } else {
        const data = (await r.json()) as LiveResponse;
        this.lastUrl = url;
        this.lastEtag = r.headers.get("ETag");
        for (const s of this.subs) { try { s.onData(data); } catch { /* یک مشترک خراب بقیه رو نمی‌شکنه */ } }
        for (const s of this.subs) s.onStatus?.(true);
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") { this.busy = false; return; }
      failure = {};
    } finally {
      this.busy = false;
    }
    if (!this.running) return;
    if (failure) for (const s of this.subs) s.onStatus?.(false);
    this.delay = nextLivePollDelay(this.delay, failure);
    this.schedule(jitterMs(this.delay, this.deps.rand()));
  }
}

let shared: LiveLoop | null = null;
function loop(): LiveLoop {
  return (shared ??= new LiveLoop({
    fetch: (...a) => fetch(...a),
    isHidden: () => typeof document !== "undefined" && document.hidden,
    rand: Math.random,
  }));
}

/** مشترک شدن در حلقه‌ی زنده‌ی مشترک؛ برمی‌گردونه تابع لغو اشتراک */
export function subscribeLive(sub: LiveSubscriber): () => void {
  return loop().subscribe(sub);
}
export function pokeLive(): void { shared?.poke(); }

if (typeof document !== "undefined") {
  // برگشتن تب: فوری یک دور
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pokeLive(); });
}
