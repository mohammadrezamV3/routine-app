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
