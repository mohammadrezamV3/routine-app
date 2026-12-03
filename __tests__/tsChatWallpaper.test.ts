import { describe, expect, it } from "vitest";
import {
  TS_CHAT_BG_MAX, TS_CHAT_PATTERNS, WALLPAPER_SWATCHES, decodeWallpaper, encodeWallpaper, normalizeHex, patternMaskUrl, renderWallpaper, sanitizeChatBackground,
} from "@/lib/timesheet/chatWallpaper";
import { normalizeChatBackground, parseChatBackground } from "@/lib/timesheet/chat";

describe("chat wallpaper", () => {
  it("encode and decode round trip", () => {
    const v = encodeWallpaper({ a: "#AABBCC", b: "001122", pattern: "space" });
    expect(v).toBe("w1:aabbcc:001122:space");
    expect(decodeWallpaper(v)).toEqual({ a: "aabbcc", b: "001122", pattern: "space" });
  });
  it("rejects invalid colors, patterns and shapes", () => {
    expect(encodeWallpaper({ a: "xyz", b: "001122", pattern: "none" })).toBeNull();
    expect(encodeWallpaper({ a: "aabbcc", b: "001122", pattern: "zzz" as never })).toBeNull();
    for (const bad of ["w1:aabbcc:001122", "w2:aabbcc:001122:none", "w1:#aabbcc:001122:none", "w1:AABBCC:001122:none", "w1:aabbcc:001122:none:x", "w1:aabbcc:00112:none", "", "javascript:1"]) {
      expect(decodeWallpaper(bad)).toBeNull();
      expect(sanitizeChatBackground(bad)).toBeNull();
    }
    expect(sanitizeChatBackground("w1:aabbcc:001122:none" + "x".repeat(TS_CHAT_BG_MAX))).toBeNull();
    expect(sanitizeChatBackground(5)).toBeNull();
  });
  it("normalizeHex", () => {
    expect(normalizeHex("#A1b2C3")).toBe("a1b2c3");
    expect(normalizeHex("#abc")).toBeNull();
    expect(normalizeHex(null)).toBeNull();
  });
  it("keeps legacy presets", () => {
    for (const p of ["default", "dots", "waves", "aurora", "grid", "plain"]) expect(sanitizeChatBackground(p)).toBe(p);
    expect(renderWallpaper("dots")).toEqual({ kind: "preset", preset: "dots" });
    expect(renderWallpaper(null)).toEqual({ kind: "preset", preset: "default" });
    expect(renderWallpaper("garbage")).toEqual({ kind: "preset", preset: "default" });
  });
  it("parse and normalize through chat helpers", () => {
    expect(parseChatBackground({ background: "w1:4f46e5:0ea5e9:work" })).toEqual({ ok: true, value: "w1:4f46e5:0ea5e9:work" });
    expect(parseChatBackground({ background: "w1:4f46e5:0ea5e9:evil" }).ok).toBe(false);
    expect(normalizeChatBackground("w1:bad")).toBe("default");
    expect(normalizeChatBackground("w1:4f46e5:0ea5e9:food")).toBe("w1:4f46e5:0ea5e9:food");
  });
  it("patterns render tiles, none does not", () => {
    expect(patternMaskUrl("none")).toBeNull();
    for (const p of TS_CHAT_PATTERNS.filter((x) => x !== "none")) {
      const u = patternMaskUrl(p);
      expect(u).toMatch(/^url\("data:image\/svg\+xml,/);
      expect(u).not.toContain("undefined");
    }
    const r = renderWallpaper("w1:4f46e5:0ea5e9:none");
    expect(r.kind === "custom" && r.hasPattern).toBe(false);
  });
  it("swatches are valid", () => {
    for (const [a, b] of WALLPAPER_SWATCHES) expect(encodeWallpaper({ a, b, pattern: "none" })).not.toBeNull();
  });
});
