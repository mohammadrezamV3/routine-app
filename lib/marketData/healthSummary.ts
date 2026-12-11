// Plain-language diagnosis codes from a health report (pure, tested). The admin page turns codes into text.
export type SummaryProbe = { provider: string; ok: boolean; quality: { stairStep: boolean } | null };
export type SummaryChain = { symbol: string; tf: string; ok: boolean; source: string | null; quality: { stairStep: boolean } | null };

/**
 * Codes:
 *  - "dukascopy_down:<source>"  Dukascopy failed; EURUSD 1m now comes from <source>
 *  - "swissquote_down"          spot feed unreachable (no live bid, no basis)
 *  - "chain_stair"              the chain still serves stair-step data for EURUSD 1m
 *  - "all_ok"
 */
export function failureSummaryFor(providers: SummaryProbe[], chain: SummaryChain[]): string[] {
  const out: string[] = [];
  const get = (id: string) => providers.find((p) => p.provider === id);
  const duka = get("dukascopy");
  const sq = get("swissquote");
  const eur = chain.find((c) => c.symbol === "EURUSD" && c.tf === "1m");
  if (duka && !duka.ok) out.push(`dukascopy_down:${eur?.source ?? "none"}`);
  if (sq && !sq.ok) out.push("swissquote_down");
  if (eur?.ok && eur.quality?.stairStep) out.push("chain_stair");
  if (!out.length) out.push("all_ok");
  return out;
}

// ── تشخیص هر منبع: خطای واقعی زیر مدار باز ─────────────────────────────
// وقتی مدار یک منبع باز است، پروب فقط "circuit open" می‌بیند. خطای واقعی (HTTP، تایم‌اوت، DNS) قبل از باز شدن
// مدار ثبت شده؛ این بخش خالص اونو انتخاب می‌کنه. هیچ درخواست اضافه‌ای نمی‌زنه.
export type BreakerState = "closed" | "open" | "half-open";
export type BreakerView = { state: BreakerState; reopensInSec: number | null };
export type RealFailure = { provider: string; status: number | null; reason: string; at: number };
export type LastRealFailure = { status: number | null; reason: string; at: number };

/** خطای خود مدار یا صف دروازه: خطای واقعی نیست و هیچ‌وقت به عنوان دلیل نشون داده نمی‌شه */
export function isBreakerNoise(reason: string | null | undefined): boolean {
  return !!reason && /circuit open|upstream busy/i.test(reason);
}

/** جدیدترین خطای واقعی یک منبع از فهرست رکوردها (ترتیب مهم نیست) */
export function lastRealFailure(records: RealFailure[], provider: string): LastRealFailure | null {
  let best: LastRealFailure | null = null;
  for (const r of records) {
    if (r.provider !== provider || isBreakerNoise(r.reason)) continue;
    if (!best || r.at > best.at) best = { status: r.status, reason: r.reason, at: r.at };
  }
  return best;
}

export type ProviderDiagnosis = {
  /** ok: پروب سالم؛ failed: خطای واقعی همین الان؛ circuit_open: مدار باز و دلیل از خطای ثبت‌شده‌ی قبلی */
  kind: "ok" | "failed" | "circuit_open";
  status: number | null;
  reason: string | null;
  /** زمان خطای واقعی (ms)؛ برای failed زمان همین پروب */
  lastRealAt: number | null;
  breaker: BreakerView | null;
};

export function diagnoseProvider(input: {
  ok: boolean;
  status: number | null;
  error: string | null;
  at: number;
  breaker: BreakerView | null;
  lastReal: LastRealFailure | null;
}): ProviderDiagnosis {
  if (input.ok) return { kind: "ok", status: null, reason: null, lastRealAt: null, breaker: input.breaker };
  if (isBreakerNoise(input.error)) {
    const real = input.lastReal;
    return {
      kind: "circuit_open",
      status: real?.status ?? null,
      reason: real?.reason ?? null,
      lastRealAt: real?.at ?? null,
      breaker: input.breaker,
    };
  }
  return { kind: "failed", status: input.status, reason: input.error, lastRealAt: input.at, breaker: input.breaker };
}
