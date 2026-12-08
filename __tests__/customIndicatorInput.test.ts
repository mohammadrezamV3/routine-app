import { describe, expect, it } from "vitest";
import { parseIndicatorCreate, parseIndicatorPatch, parsePublicQuery, parsePublishBody, parseReportBody } from "@/lib/marketData/indicatorInput";
import { authorOf, indicatorToDto } from "@/lib/marketData/indicatorDto";

const SRC = 'indicator("Foo", overlay=true)\nplot(sma(close, 10))';

describe("custom indicator input", () => {
  it("create takes name from script and overlay from script", () => {
    const r = parseIndicatorCreate({ source: SRC });
    expect(r.ok && r.data).toMatchObject({ name: "Foo", overlay: true, description: null });
  });
  it("rejects bad source with script errors", () => {
    const r = parseIndicatorCreate({ source: "plot(nope)", name: "x" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.scriptErrors?.[0].line).toBe(1);
  });
  it("name and description limits, control chars stripped", () => {
    expect(parseIndicatorCreate({ source: SRC, name: "x".repeat(61) }).ok).toBe(false);
    expect(parseIndicatorCreate({ source: SRC, name: "  " }).ok).toBe(false);
    expect(parseIndicatorCreate({ source: SRC, name: "a", description: "d".repeat(501) }).ok).toBe(false);
    const r = parseIndicatorCreate({ source: SRC, name: "a‮b\u0000c" });
    expect(r.ok && r.data.name).toBe("a b c");
  });
  it("source over 20KB is rejected", () => {
    expect(parseIndicatorCreate({ source: "x = 1\n".repeat(4000), name: "a" }).ok).toBe(false);
  });
  it("non-object bodies", () => {
    for (const b of [null, undefined, 5, "x", []]) expect(parseIndicatorCreate(b).ok).toBe(false);
  });
  it("patch", () => {
    expect(parseIndicatorPatch({}).ok).toBe(false);
    const p = parseIndicatorPatch({ source: "plot(close)" });
    expect(p.ok && p.data.overlay).toBe(false);
    expect(parseIndicatorPatch({ name: "" }).ok).toBe(false);
  });
  it("publish / report / query", () => {
    expect(parsePublishBody({ isPublic: "yes" }).ok).toBe(false);
    expect(parsePublishBody({ isPublic: true }).ok).toBe(true);
    expect(parseReportBody({ reason: "ab" }).ok).toBe(false);
    expect(parseReportBody({ reason: "spam content" }).ok).toBe(true);
    expect("error" in parsePublicQuery(new URLSearchParams("cursor=../etc"))).toBe(true);
    expect(parsePublicQuery(new URLSearchParams("sort=new&cursor=cabcdefghijk1234"))).toMatchObject({ sort: "new" });
  });
});

describe("author on dto", () => {
  const row = {
    id: "i1", userId: "u1", name: "n", description: null, source: SRC, overlay: true, isPublic: true, publishedAt: new Date(), usesCount: 1, likesCount: 2,
    hiddenByAdmin: true, createdAt: new Date(), updatedAt: new Date(),
    user: { name: "Ali", lastName: "R", username: "ali", avatarUrl: "data:image/png;base64,AAAA", email: "a@b.c", phone: "0912" } as never,
  };
  it("always has a safe author and never leaks contact data", () => {
    const d = indicatorToDto(row, "other", { withSource: true });
    expect(d.author).toEqual({ name: "Ali R", username: "ali", avatar: "data:image/png;base64,AAAA" });
    expect(JSON.stringify(d)).not.toMatch(/a@b\.c|0912/);
    expect(d.hiddenByAdmin).toBeUndefined();
    expect(d.mine).toBe(false);
    expect(indicatorToDto(row, "u1").hiddenByAdmin).toBe(true);
  });
  it("drops unsafe avatars and falls back on name", () => {
    expect(authorOf({ name: null, lastName: null, username: "z", avatarUrl: "javascript:1" }).avatar).toBeUndefined();
    expect(authorOf(null).name.length).toBeGreaterThan(0);
  });
});
