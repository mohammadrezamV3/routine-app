"use client";

// فچ تایپ‌دار روت‌های تایم‌شیت (قرارداد: lib/timesheet/types.ts). خطای سرور با پیام خودش پرتاب می‌شه.
import { tr } from "@/lib/i18n";
import type {
  TsEntry, TsEntryCreateBody, TsEntryPatchBody, TsExportFormat, TsGoalBody, TsGoogleTarget, TsGroupBody, TsGroupDetail,
  TsGroupSummary, TsProject, TsProjectBody, TsReport, TsReportScope, TsTimerStartBody, TsToday,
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
  if (!res.ok) throw new TsApiError((data && (data.error as string)) || tr("خطایی پیش اومد", "Something went wrong"), res.status, data?.code);
  return data as T;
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
  setMemberRole: async (groupId: string, userId: string, role: "ADMIN" | "MEMBER"): Promise<void> => { await call("PATCH", `/groups/${enc(groupId)}/members/${enc(userId)}`, { role }); },
  removeMember: async (groupId: string, userId: string): Promise<void> => { await call("DELETE", `/groups/${enc(groupId)}/members/${enc(userId)}`); },
  setGoal: (minutes: number | null) => call<{ goalMinutes: number | null }>("PUT", "/goal", { minutes } satisfies TsGoalBody),
  report: (x: RangeQ) => call<TsReport>("GET", `/report${q(rq(x))}`),
  exportUrl: (x: RangeQ & { format: TsExportFormat }) => `/api/timesheet/export${q({ ...rq(x), format: x.format })}`,
  googleUrl: (x: RangeQ & { target: TsGoogleTarget }) => `/api/timesheet/google/start${q({ ...rq(x), target: x.target })}`,
};
