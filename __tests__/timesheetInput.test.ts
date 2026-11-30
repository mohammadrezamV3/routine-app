import { describe, it, expect } from "vitest";
import { checkSpan, parseEntryCreate, parseEntryPatch, parseGroupBody, parseProjectBody, parseRole, parseTimerStart } from "@/lib/timesheet/input";
import { generateInviteCode, normalizeInviteCode } from "@/lib/timesheet/inviteCode";

const now = new Date("2026-11-30T12:00:00Z");

describe("input", () => {
  it("timer start", () => {
    expect(parseTimerStart({ title: "  Work  ", routineKey: "occ1", routineTitle: "Read" })).toMatchObject({ ok: true, data: { title: "Work", routineKey: "occ1" } });
    expect(parseTimerStart({ title: "" }).ok).toBe(false);
    expect(parseTimerStart({ title: "x".repeat(200) }).ok).toBe(false);
    expect(parseTimerStart({ title: "a", groupId: "bad id!" }).ok).toBe(false);
    expect(parseTimerStart(null).ok).toBe(false);
  });
  it("entry create span rules", () => {
    const ok = parseEntryCreate({ title: "a", startedAt: "2026-11-30T09:00:00Z", endedAt: "2026-11-30T10:00:00Z" }, now);
    expect(ok.ok).toBe(true);
    expect(parseEntryCreate({ title: "a", startedAt: "2026-11-30T10:00:00Z", endedAt: "2026-11-30T09:00:00Z" }, now).ok).toBe(false);
    expect(parseEntryCreate({ title: "a", startedAt: "2026-11-28T09:00:00Z", endedAt: "2026-11-30T09:00:00Z" }, now).ok).toBe(false);
    expect(parseEntryCreate({ title: "a", startedAt: "2026-11-30T13:00:00Z", endedAt: "2026-11-30T14:00:00Z" }, now).ok).toBe(false);
    expect(parseEntryCreate({ title: "a", startedAt: "yesterday", endedAt: "now" }, now).ok).toBe(false);
    expect(checkSpan(new Date("2026-11-30T11:00:00Z"), new Date("2026-11-30T12:03:00Z"), now)).toBeNull();
  });
  it("patch", () => {
    expect(parseEntryPatch({}).ok).toBe(false);
    expect(parseEntryPatch({ note: "n", projectId: null })).toMatchObject({ ok: true, data: { note: "n", projectId: null } });
    expect(parseEntryPatch({ note: "x".repeat(600) }).ok).toBe(false);
  });
  it("project and group bodies", () => {
    expect(parseProjectBody({ name: "P", color: "green" }).ok).toBe(true);
    expect(parseProjectBody({ name: "P", color: "magenta" }).ok).toBe(false);
    expect(parseProjectBody({ archived: true }, true).ok).toBe(true);
    expect(parseGroupBody({ name: "G", color: "blue" }).ok).toBe(true);
    expect(parseGroupBody({ name: "", color: "blue" }).ok).toBe(false);
    expect(parseGroupBody({ regenerateCode: true }, true).ok).toBe(true);
    expect(parseRole({ role: "ADMIN" }).ok).toBe(true);
    expect(parseRole({ role: "OWNER" }).ok).toBe(false);
  });
});

describe("inviteCode", () => {
  it("generates unambiguous 6-char codes", () => {
    for (let i = 0; i < 200; i++) expect(generateInviteCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });
  it("normalizes input", () => {
    expect(normalizeInviteCode("k7q-29m")).toBe("K7Q29M");
    expect(normalizeInviteCode(" k7q 29m ")).toBe("K7Q29M");
    expect(normalizeInviteCode("K7QB۲۹")).toBe("K7QB29");
    expect(normalizeInviteCode("K7Q2")).toBeNull();
    expect(normalizeInviteCode("K7Q20M")).toBeNull();
    expect(normalizeInviteCode(5)).toBeNull();
  });
});
