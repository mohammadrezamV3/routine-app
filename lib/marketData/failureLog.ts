// In-memory ring of the latest provider failures (this worker only) for the admin market-health page.
// Only provider, symbol code, timeframe, status and a short reason; no user data.
export type ProviderFailure = { provider: string; symbol: string; tf: string | null; status: number | null; reason: string; at: number };

const MAX = 50;
const ring: ProviderFailure[] = [];

export function recordFailure(f: Omit<ProviderFailure, "at"> & { at?: number }): void {
  ring.push({ ...f, reason: f.reason.slice(0, 200), at: f.at ?? Date.now() });
  while (ring.length > MAX) ring.shift();
}

/** Newest first. */
export function recentFailures(): ProviderFailure[] {
  return ring.slice().reverse();
}

export function clearFailures(): void { ring.length = 0; }
