// دروازه‌ی درخواست به منابع بیرونی داده: سقف هم‌زمانی + سطل توکن (درخواست در ثانیه) برای هر ارائه‌دهنده،
// تا اوج ترافیک کاربرا هیچ‌وقت منبع رو نکوبه. صف کوتاه دارد و اگه صبر طولانی شد خطای BUSY می‌ده
// (زنجیره‌ی ارائه‌دهنده می‌ره سراغ منبع بعدی). فقط سمت سرور.
import { guardedFetch } from "../guard/fetchGuard";

export class UpstreamBusyError extends Error {
  constructor(readonly gate: string) { super(`upstream busy: ${gate}`); this.name = "UpstreamBusyError"; }
}

/** سطل توکن: ظرفیت `burst`، پر شدن `ratePerSec` در ثانیه. زمان تزریق‌پذیره تا تست‌دار باشه. */
export class TokenBucket {
  private tokens: number;
  private last: number;
  constructor(readonly ratePerSec: number, readonly burst: number, private readonly now: () => number = Date.now) {
    this.tokens = burst;
    this.last = now();
  }
  private refill() {
    const t = this.now();
    this.tokens = Math.min(this.burst, this.tokens + ((t - this.last) / 1000) * this.ratePerSec);
    this.last = t;
  }
  /** اگه توکن بود برمی‌داره و 0 می‌ده؛ وگرنه میلی‌ثانیه‌ی انتظار تا آماده‌شدن یک توکن (بدون رزرو). */
  tryTake(): number {
    this.refill();
    if (this.tokens >= 1) { this.tokens -= 1; return 0; }
    return Math.ceil(((1 - this.tokens) / this.ratePerSec) * 1000);
  }
}

export type GateOptions = { ratePerSec: number; burst: number; concurrency: number; maxWaitMs?: number };

export class UpstreamGate {
  private active = 0;
  private waiters: (() => void)[] = [];
  private readonly bucket: TokenBucket;
  private readonly maxWaitMs: number;
  constructor(readonly name: string, readonly opts: GateOptions, now: () => number = Date.now) {
    this.bucket = new TokenBucket(opts.ratePerSec, opts.burst, now);
    this.maxWaitMs = opts.maxWaitMs ?? 2500;
  }
  get inFlight(): number { return this.active; }
  get queued(): number { return this.waiters.length; }

  private sleep(ms: number) { return new Promise<void>((r) => setTimeout(r, ms)); }

  private async takeToken(deadline: number): Promise<void> {
    for (;;) {
      const wait = this.bucket.tryTake();
      if (wait === 0) return;
      if (Date.now() + wait > deadline) throw new UpstreamBusyError(this.name);
      await this.sleep(wait);
    }
  }

  private async takeSlot(deadline: number): Promise<void> {
    if (this.active < this.opts.concurrency) { this.active++; return; }
    await new Promise<void>((resolve, reject) => {
      const waiter = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        const i = this.waiters.indexOf(waiter);
        if (i >= 0) this.waiters.splice(i, 1);
        reject(new UpstreamBusyError(this.name));
      }, Math.max(0, deadline - Date.now()));
      this.waiters.push(waiter);
    });
    // مجوز از آزادکننده منتقل شد (active بدون تغییر)
  }

  private release() {
    const next = this.waiters.shift();
    if (next) next(); // مجوز مستقیم به نفر بعد می‌رسه
    else this.active--;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    const deadline = Date.now() + this.maxWaitMs;
    await this.takeToken(deadline);
    await this.takeSlot(deadline);
    try { return await fn(); } finally { this.release(); }
  }
}

function num(env: string | undefined, def: number): number {
  const n = Number(env);
  return Number.isFinite(n) && n > 0 ? n : def;
}

export type UpstreamId = "oanda" | "swissquote" | "binance" | "okx" | "hyperliquid" | "gate" | "dukascopy" | "kraken" | "yahoofx" | "mtfeed" | "twelvedata" | "yahoo";

const gates = new Map<UpstreamId, UpstreamGate>();
const DEFAULTS: Record<UpstreamId, GateOptions> = {
  oanda: { ratePerSec: 20, burst: 40, concurrency: 8 },
  // فید عمومی بدون کلید: محتاطانه (هر نماد یک درخواست، کش 2 ثانیه‌ای مشترک بین همه‌ی کاربرا)
  swissquote: { ratePerSec: 5, burst: 15, concurrency: 4 },
  binance: { ratePerSec: 15, burst: 30, concurrency: 8 },
  // پرپچوال‌های بدون کلید: محتاطانه‌تر از سقف رسمی (هر کدوم کش و ادغام درخواست دارن)
  okx: { ratePerSec: 8, burst: 16, concurrency: 4 },
  hyperliquid: { ratePerSec: 4, burst: 8, concurrency: 3 },
  gate: { ratePerSec: 5, burst: 10, concurrency: 3 },
  // فید عمومی چارت Dukascopy (بدون کلید): هر صفحه/دم یک یا دو درخواست (+ یکی برای کندل در حال شکل‌گیری)؛ سقف صبر بیشتر تا در شلوغی به یاهو نیفته
  dukascopy: { ratePerSec: 10, burst: 20, concurrency: 6, maxWaitMs: 6000 },
  // کراکن (فقط EURUSD و GBPUSD): API عمومی با شمارنده‌ی سخت‌گیر؛ هر درخواست 720 کندل می‌ده و کش مشترک داره
  kraken: { ratePerSec: 1, burst: 5, concurrency: 2 },
  // نسخه‌ی رایگان Twelve Data حدود 8 درخواست در دقیقه؛ با TWELVEDATA_RPS قابل تنظیمه
  twelvedata: { ratePerSec: 0.5, burst: 4, concurrency: 2 },
  yahoo: { ratePerSec: 8, burst: 16, concurrency: 6 },
  // کندل فیوچرز CME فارکس از یاهو: درخواست‌ها از دروازه‌ی خود یاهو رد می‌شن (gateFor این رو به yahoo نگاشت می‌کنه)
  yahoofx: { ratePerSec: 8, burst: 16, concurrency: 6 },
  // فید متاتریدر: فقط خواندن دیتابیس (هیچ درخواست شبکه‌ای)؛ سقف سخاوتمندانه
  mtfeed: { ratePerSec: 200, burst: 400, concurrency: 32 },
};

export function gateFor(id: UpstreamId): UpstreamGate {
  if (id === "yahoofx") id = "yahoo"; // یک دروازه برای همه‌ی درخواست‌های یاهو
  let g = gates.get(id);
  if (!g) {
    const d = DEFAULTS[id];
    const rps = id === "twelvedata" ? num(process.env.TWELVEDATA_RPS, d.ratePerSec) : d.ratePerSec;
    g = new UpstreamGate(id, { ...d, ratePerSec: rps });
    gates.set(id, g);
  }
  return g;
}

/** guardedFetch پشت دروازه‌ی همان ارائه‌دهنده (هر درخواست HTTP یک توکن مصرف می‌کنه) */
export function upstreamFetch(id: UpstreamId, url: string, init: RequestInit & { timeoutMs: number }): Promise<Response> {
  return gateFor(id).run(() => guardedFetch(id, url, init));
}
