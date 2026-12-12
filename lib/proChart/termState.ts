// وضعیت چیدمان ترمینال چارت (ریل کناری و پنل پایین)؛ فقط localStorage همین دستگاه
export type TermState = { railOpen: boolean; railTab: string; railW: number; bottomOpen: boolean; bottomH: number };
export const TERM_KEY = "arion:proTerm";
export const TERM_LIMITS = { railMin: 240, railMax: 560, bottomMin: 110, bottomMax: 640 };

export function clamp(n: number, a: number, b: number) { return Math.max(a, Math.min(b, n)); }

export function normalizeTerm(raw: unknown, wide: boolean): TermState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<TermState>;
  return {
    railOpen: typeof r.railOpen === "boolean" ? r.railOpen : wide,
    railTab: typeof r.railTab === "string" && r.railTab ? r.railTab : "watch",
    railW: clamp(Number(r.railW) || 340, TERM_LIMITS.railMin, TERM_LIMITS.railMax),
    bottomOpen: typeof r.bottomOpen === "boolean" ? r.bottomOpen : false,
    bottomH: clamp(Number(r.bottomH) || 300, TERM_LIMITS.bottomMin, TERM_LIMITS.bottomMax),
  };
}

export function loadTermState(): TermState {
  const wide = typeof window !== "undefined" && window.innerWidth >= 1100;
  try {
    const s = localStorage.getItem(TERM_KEY);
    if (s) return normalizeTerm(JSON.parse(s), wide);
  } catch { /* */ }
  return normalizeTerm(null, wide);
}

export function saveTermState(t: TermState) {
  try { localStorage.setItem(TERM_KEY, JSON.stringify(t)); } catch { /* */ }
}
