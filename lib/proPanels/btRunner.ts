// اجرای بک‌تست در Worker؛ اگه ساخته نشد یا خطا داد، با setTimeout روی نخ اصلی (رابط قفل نمی‌شه چون اول یک فریم رندر می‌ده).
import { runBacktest, type SymbolMeta } from "@/lib/backtest/engine";
import type { BtResult, BtStrategy, Candle } from "@/lib/marketData/types";
import type { BtJobResult } from "./btWorker";

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { ok: (r: BtResult) => void; fail: (e: Error) => void; job: [Candle[], BtStrategy, SymbolMeta] }>();

function fallback(candles: Candle[], strategy: BtStrategy, meta: SymbolMeta): Promise<BtResult> {
  return new Promise((ok, fail) => setTimeout(() => { try { ok(runBacktest(candles, strategy, meta)); } catch (e) { fail(e instanceof Error ? e : new Error("error")); } }, 30));
}

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === "undefined") return null;
  try {
    const w = new Worker(new URL("./btWorker.ts", import.meta.url));
    w.onmessage = (e: MessageEvent<BtJobResult>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.result) p.ok(e.data.result);
      else p.fail(new Error(e.data.error || "error"));
    };
    w.onerror = () => {
      // کارگر خراب شد: همه‌ی کارهای معلق روی نخ اصلی
      const list = [...pending.values()];
      pending.clear();
      worker = null;
      try { w.terminate(); } catch { /* */ }
      for (const p of list) fallback(...p.job).then(p.ok, p.fail);
    };
    worker = w;
    return w;
  } catch { return null; }
}

export function runBacktestAsync(candles: Candle[], strategy: BtStrategy, meta: SymbolMeta): Promise<BtResult> {
  const w = getWorker();
  if (!w) return fallback(candles, strategy, meta);
  const id = ++seq;
  return new Promise((ok, fail) => {
    pending.set(id, { ok, fail, job: [candles, strategy, meta] });
    try { w.postMessage({ id, candles, strategy, meta }); }
    catch { pending.delete(id); fallback(candles, strategy, meta).then(ok, fail); }
  });
}
