"use client";

// فچ تایپ‌دار روت‌های تایم‌شیت (قرارداد: lib/timesheet/types.ts). خطای سرور با پیام خودش پرتاب می‌شه.
import { tr } from "@/lib/i18n";
import type {
  TsChatBackground, TsChatMessage, TsChatPage, TsEntry, TsEntryCreateBody, TsEntryPatchBody, TsExportFormat, TsGoalBody, TsGoogleTarget, TsGroupBody, TsGroupDetail,
  TsGroupSummary, TsMemberDetail, TsProject, TsProjectBody, TsReport, TsReportScope, TsTimerStartBody, TsToday,
} from "./types";

export class TsApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** پیام کاربرپسند برای خطای API (کد خام انگلیسی مثل unauthorized هیچ‌وقت نشون داده نمی‌شه) */
function apiMessage(res: Response, data: { error?: unknown } | null): string {
  if (res.status === 401) return tr("اول وارد حسابت شو.", "Sign in first.");
  if (res.status === 429 || res.status === 503) return tr("یه کم صبر کن و دوباره امتحان کن.", "Wait a bit and try again.");
  const e = data && typeof data.error === "string" ? data.error : "";
  return e && /[^\x00-\x7F]/.test(e) ? e : e && e.includes(" ") ? e : tr("خطایی پیش اومد", "Something went wrong");
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["x-arion-request-id"] = newId();
  let res: Response;
  try {
    res = await fetch(`/api/timesheet${url}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
  } catch {
    throw new TsApiError(tr("اتصال برقرار نشد", "Connection failed"), 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new TsApiError(apiMessage(res, data), res.status, data?.code);
  return data as T;
}

/** ارسال صدا: multipart (Content-Type رو مرورگر با boundary می‌ذاره) */
async function sendVoiceForm(groupId: string, blob: Blob, durationSec: number): Promise<{ message: TsChatMessage }> {
  const fd = new FormData();
  const ext = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
  fd.append("audio", blob, `voice.${ext}`);
  fd.append("durationSec", String(Math.max(1, Math.round(durationSec))));
  let res: Response;
  try {
    res = await fetch(`/api/timesheet/groups/${encodeURIComponent(groupId)}/messages/voice`, {
      method: "POST", headers: { "x-arion-request-id": newId() }, body: fd, cache: "no-store",
    });
  } catch {
    throw new TsApiError(tr("اتصال برقرار نشد", "Connection failed"), 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new TsApiError(apiMessage(res, data), res.status, data?.code);
  return data as { message: TsChatMessage };
}

const q = (o: Record<string, string | number | null | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

type RangeQ = { scope: TsReportScope; groupId?: string | null; from: string; to: string };
const rq = (x: RangeQ) => ({ scope: x.scope, groupId: x.scope === "group" ? x.groupId : null, from: x.from, to: x.to });
const enc = encodeURIComponent;

export const tsApi = {
  today: (day?: string) => call<TsToday>("GET", `/today${q({ day })}`),
  start: (body: TsTimerStartBody) => call<{ running: TsEntry }>("POST", "/timer/start", body),
  stop: () => call<{ entry: TsEntry | null }>("POST", "/timer/stop", {}),
  createEntry: (body: TsEntryCreateBody) => call<{ entry: TsEntry }>("POST", "/entries", body),
  updateEntry: (id: string, body: TsEntryPatchBody) => call<{ entry: TsEntry }>("PATCH", `/entries/${enc(id)}`, body),
  deleteEntry: async (id: string): Promise<void> => { await call("DELETE", `/entries/${enc(id)}`); },
  projects: () => call<{ projects: TsProject[] }>("GET", "/projects"),
  createProject: (body: TsProjectBody) => call<{ project: TsProject }>("POST", "/projects", body),
  updateProject: (id: string, body: Partial<TsProjectBody> & { archived?: boolean }) => call<{ project: TsProject }>("PATCH", `/projects/${enc(id)}`, body),
  deleteProject: async (id: string): Promise<void> => { await call("DELETE", `/projects/${enc(id)}`); },
  groups: () => call<{ groups: TsGroupSummary[] }>("GET", "/groups"),
  createGroup: (body: TsGroupBody) => call<{ group: TsGroupDetail }>("POST", "/groups", body),
  joinGroup: (code: string) => call<{ group: TsGroupSummary }>("POST", "/groups/join", { code }),
  group: (id: string) => call<{ group: TsGroupDetail }>("GET", `/groups/${enc(id)}`),
  updateGroup: (id: string, body: Partial<TsGroupBody> & { regenerateCode?: boolean }) => call<{ group: TsGroupDetail }>("PATCH", `/groups/${enc(id)}`, body),
  leaveOrDeleteGroup: async (id: string): Promise<void> => { await call("DELETE", `/groups/${enc(id)}`); },
  member: (groupId: string, userId: string) => call<{ member: TsMemberDetail }>("GET", `/groups/${enc(groupId)}/members/${enc(userId)}`),
  uploadGroupPhoto: async (groupId: string, blob: Blob): Promise<TsGroupDetail> => {
    const fd = new FormData();
    fd.append("photo", blob, "photo.webp");
    let res: Response;
    try { res = await fetch(`/api/timesheet/groups/${encodeURIComponent(groupId)}/photo`, { method: "POST", headers: { "x-arion-request-id": newId() }, body: fd, cache: "no-store" }); }
    catch { throw new TsApiError(tr("اتصال برقرار نشد", "Connection failed"), 0); }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new TsApiError(apiMessage(res, data), res.status, data?.code);
    return (data as { group: TsGroupDetail }).group;
  },
  removeGroupPhoto: (groupId: string) => call<{ group: TsGroupDetail }>("DELETE", `/groups/${enc(groupId)}/photo`),
  setMemberRole: async (groupId: string, userId: string, role: "ADMIN" | "MEMBER"): Promise<void> => { await call("PATCH", `/groups/${enc(groupId)}/members/${enc(userId)}`, { role }); },
  removeMember: async (groupId: string, userId: string): Promise<void> => { await call("DELETE", `/groups/${enc(groupId)}/members/${enc(userId)}`); },
  // گفت‌وگوی تیم (فقط آنلاین؛ هیچ‌کدوم وارد صف آفلاین نمی‌شن)
  messages: (groupId: string, query: { after?: string; before?: string } = {}) => call<TsChatPage>("GET", `/groups/${enc(groupId)}/messages${q(query)}`),
  sendMessage: (groupId: string, text: string, replyToId?: string | null) => call<{ message: TsChatMessage }>("POST", `/groups/${enc(groupId)}/messages`, replyToId ? { text, replyToId } : { text }),
  editMessage: (groupId: string, msgId: string, text: string) => call<{ message: TsChatMessage }>("PATCH", `/groups/${enc(groupId)}/messages/${enc(msgId)}`, { text }),
  pinMessage: (groupId: string, msgId: string, pin: boolean) => call<{ message: TsChatMessage; pinned: TsChatMessage[] }>(pin ? "POST" : "DELETE", `/groups/${enc(groupId)}/messages/${enc(msgId)}/pin`),
  setChatBackground: (groupId: string, background: TsChatBackground) => call<{ background: TsChatBackground }>("PUT", `/groups/${enc(groupId)}/chat-background`, { background }),
  sendVoice: (groupId: string, blob: Blob, durationSec: number) => sendVoiceForm(groupId, blob, durationSec),
  deleteMessage: async (groupId: string, msgId: string): Promise<void> => { await call("DELETE", `/groups/${enc(groupId)}/messages/${enc(msgId)}`); },
  setGoal: (minutes: number | null) => call<{ goalMinutes: number | null }>("PUT", "/goal", { minutes } satisfies TsGoalBody),
  report: (x: RangeQ) => call<TsReport>("GET", `/report${q(rq(x))}`),
  exportUrl: (x: RangeQ & { format: TsExportFormat }) => `/api/timesheet/export${q({ ...rq(x), format: x.format })}`,
  googleUrl: (x: RangeQ & { target: TsGoogleTarget }) => `/api/timesheet/google/start${q({ ...rq(x), target: x.target })}`,
};
