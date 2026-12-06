// کلاینت API اندیکاتورهای سفارشی چارت. خطای اسکریپت (scriptErrors) جدا برمی‌گرده.
import type { CustomIndicatorDto } from "@/lib/marketData/indicatorDto";
import type { ScriptError } from "@/lib/indicatorScript";
import { tr } from "@/lib/i18n";

const BASE = "/api/market/indicators";
const rid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export class IndApiError extends Error {
  constructor(message: string, public scriptErrors?: ScriptError[]) { super(message); }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["x-arion-request-id"] = rid();
  let res: Response;
  try { res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" }); }
  catch { throw new IndApiError(tr("اتصال برقرار نشد", "Connection failed")); }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data && typeof data.error === "string" ? data.error : "";
    const msg = e && /[^\x00-\x7F]|\s/.test(e) ? e : tr("خطایی پیش اومد", "Something went wrong");
    throw new IndApiError(msg, data && Array.isArray(data.scriptErrors) ? data.scriptErrors : undefined);
  }
  return data as T;
}

export type PublicPage = { items: CustomIndicatorDto[]; nextCursor: string | null };

export const indApi = {
  mine: () => call<{ indicators: CustomIndicatorDto[]; max: number }>("GET", BASE),
  create: (b: { name?: string; description?: string; source: string }) => call<{ indicator: CustomIndicatorDto }>("POST", BASE, b),
  get: (id: string) => call<{ indicator: CustomIndicatorDto }>("GET", `${BASE}/${id}`),
  patch: (id: string, b: { name?: string; description?: string | null; source?: string }) => call<{ indicator: CustomIndicatorDto }>("PATCH", `${BASE}/${id}`, b),
  remove: (id: string) => call<{ ok: boolean }>("DELETE", `${BASE}/${id}`),
  publish: (id: string, isPublic: boolean) => call<{ indicator: CustomIndicatorDto }>("POST", `${BASE}/${id}/publish`, { isPublic }),
  like: (id: string) => call<{ liked: boolean; likesCount: number }>("POST", `${BASE}/${id}/like`, {}),
  use: (id: string) => call<{ ok?: boolean }>("POST", `${BASE}/${id}/use`, {}),
  report: (id: string, reason: string) => call<{ ok: boolean }>("POST", `${BASE}/${id}/report`, { reason }),
  publicUrl: (q: string, sort: "popular" | "new", cursor?: string | null) => {
    const p = new URLSearchParams({ sort });
    if (q.trim()) p.set("q", q.trim());
    if (cursor) p.set("cursor", cursor);
    return `${BASE}/public?${p.toString()}`;
  },
  publicPage: (q: string, sort: "popular" | "new", cursor: string) => call<PublicPage>("GET", indApi.publicUrl(q, sort, cursor)),
};
