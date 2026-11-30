// خروجی مستقیم به Google Docs / Sheets: OAuth با اسکوپ drive.file و آپلود تبدیلی Drive.
// توکن هیچ‌وقت ذخیره نمی‌شه؛ state با HMAC (NEXTAUTH_SECRET) امضا می‌شه؛ همه‌ی فراخوانی‌ها با guardedFetch.
import { createHmac, timingSafeEqual } from "crypto";
import { guardedFetch } from "@/lib/guard/fetchGuard";
import type { TsGoogleTarget, TsReportScope } from "./types";

export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const STATE_TTL_MS = 10 * 60_000;

export function googleConfigured(): boolean {
  return !!process.env.GOOGLE_DRIVE_CLIENT_ID && !!process.env.GOOGLE_DRIVE_CLIENT_SECRET && !!process.env.NEXTAUTH_SECRET;
}

export type GoogleState = { uid: string; target: TsGoogleTarget; scope: TsReportScope; groupId: string | null; from: string; to: string; exp: number };

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest();

export function signState(s: Omit<GoogleState, "exp">, now = Date.now(), secret = process.env.NEXTAUTH_SECRET ?? ""): string {
  const payload = b64u(JSON.stringify({ ...s, exp: now + STATE_TTL_MS }));
  return `${payload}.${b64u(sign(payload, secret))}`;
}

export function verifyState(token: string | null | undefined, now = Date.now(), secret = process.env.NEXTAUTH_SECRET ?? ""): GoogleState | null {
  if (!token || !secret) return null;
  const i = token.indexOf(".");
  if (i < 1) return null;
  const payload = token.slice(0, i);
  let given: Buffer;
  try { given = Buffer.from(token.slice(i + 1), "base64url"); } catch { return null; }
  const expect = sign(payload, secret);
  if (given.length !== expect.length || !timingSafeEqual(given, expect)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as GoogleState;
    if (typeof s.exp !== "number" || s.exp < now) return null;
    if (typeof s.uid !== "string" || (s.target !== "doc" && s.target !== "sheet") || (s.scope !== "me" && s.scope !== "group")) return null;
    return s;
  } catch { return null; }
}

export function redirectUri(origin: string): string {
  return `${origin.replace(/\/+$/, "")}/api/timesheet/google/callback`;
}

export function authUrl(origin: string, state: string): string {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_DRIVE_CLIENT_ID ?? "",
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: GOOGLE_SCOPE,
    access_type: "online",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`;
}

export async function exchangeCode(code: string, origin: string): Promise<string | null> {
  const res = await guardedFetch("google-oauth", "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, grant_type: "authorization_code", redirect_uri: redirectUri(origin),
      client_id: process.env.GOOGLE_DRIVE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? "",
    }).toString(),
    timeoutMs: 10_000,
  });
  if (!res.ok) return null;
  const j = (await res.json().catch(() => null)) as { access_token?: string } | null;
  return j?.access_token ?? null;
}

/** multipart/related با متادیتای تبدیل (Doc/Sheet) + محتوای HTML یا CSV؛ webViewLink یا null */
export async function uploadConverted(accessToken: string, target: TsGoogleTarget, name: string, content: string): Promise<string | null> {
  const boundary = `arion${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const meta = { name, mimeType: target === "doc" ? "application/vnd.google-apps.document" : "application/vnd.google-apps.spreadsheet" };
  const mediaType = target === "doc" ? "text/html; charset=UTF-8" : "text/csv; charset=UTF-8";
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: ${mediaType}\r\n\r\n${content}\r\n--${boundary}--`;
  const res = await guardedFetch("google-drive", "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
    timeoutMs: 20_000,
  });
  if (!res.ok) return null;
  const j = (await res.json().catch(() => null)) as { webViewLink?: string } | null;
  return j?.webViewLink ?? null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type HtmlDocInput = { title: string; summary: string[]; tables: { name: string; columns: string[]; rows: (string | number | null)[][] }[]; rtl: boolean };

/** سند HTML ساده برای تبدیل به Google Doc */
export function buildHtmlDoc(d: HtmlDocInput): string {
  const dir = d.rtl ? "rtl" : "ltr";
  const tables = d.tables.map((t) =>
    `<h2>${esc(t.name)}</h2><table border="1" cellpadding="4" cellspacing="0" dir="${dir}"><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>` +
    t.rows.map((r) => `<tr>${t.columns.map((_, i) => `<td>${esc(String(r[i] ?? ""))}</td>`).join("")}</tr>`).join("") + "</table>").join("");
  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8"><title>${esc(d.title)}</title></head><body dir="${dir}"><h1>${esc(d.title)}</h1>${d.summary.map((s) => `<p>${esc(s)}</p>`).join("")}${tables}</body></html>`;
}
