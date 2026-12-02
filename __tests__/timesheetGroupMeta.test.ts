import { describe, expect, it } from "vitest";
import { checkPhotoSize, normalizePhotoMime, parseBio, parseIcon, sniffPhoto } from "@/lib/timesheet/groupMeta";
import { parseGroupBody } from "@/lib/timesheet/input";
import { TS_GROUP_BIO_MAX, TS_GROUP_ICONS, TS_GROUP_PHOTO_MAX_BYTES } from "@/lib/timesheet/types";

describe("group bio", () => {
  it("trims and nulls empty", () => {
    expect(parseBio("  hello  ")).toEqual({ ok: true, value: "hello" });
    expect(parseBio("   ")).toEqual({ ok: true, value: null });
    expect(parseBio(null)).toEqual({ ok: true, value: null });
  });
  it("rejects too long and non-string", () => {
    expect(parseBio("x".repeat(TS_GROUP_BIO_MAX)).ok).toBe(true);
    expect(parseBio("x".repeat(TS_GROUP_BIO_MAX + 1)).ok).toBe(false);
    expect(parseBio(5).ok).toBe(false);
  });
  it("strips control characters", () => {
    expect(parseBio("a\u0000b\u0007c")).toEqual({ ok: true, value: "abc" });
  });
});

describe("group icon", () => {
  it("accepts the fixed list and null", () => {
    for (const k of TS_GROUP_ICONS) expect(parseIcon(k)).toEqual({ ok: true, value: k });
    expect(parseIcon(null)).toEqual({ ok: true, value: null });
  });
  it("rejects anything else", () => {
    expect(parseIcon("skull").ok).toBe(false);
    expect(parseIcon(3).ok).toBe(false);
  });
});

describe("group photo", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56]);
  it("matches magic bytes to the declared mime", () => {
    expect(sniffPhoto(png, "image/png")).toBe(true);
    expect(sniffPhoto(jpg, "image/jpeg")).toBe(true);
    expect(sniffPhoto(webp, "image/webp")).toBe(true);
    expect(sniffPhoto(png, "image/jpeg")).toBe(false);
    expect(sniffPhoto(new TextEncoder().encode("<svg onload=alert(1)>"), "image/png")).toBe(false);
  });
  it("allowlists mimes", () => {
    expect(normalizePhotoMime("image/WEBP; charset=x")).toBe("image/webp");
    expect(normalizePhotoMime("image/jpg")).toBe("image/jpeg");
    expect(normalizePhotoMime("image/svg+xml")).toBeNull();
    expect(normalizePhotoMime("")).toBeNull();
  });
  it("limits size", () => {
    expect(checkPhotoSize(1000)).toBeNull();
    expect(checkPhotoSize(0)).not.toBeNull();
    expect(checkPhotoSize(TS_GROUP_PHOTO_MAX_BYTES + 1)).not.toBeNull();
  });
});

describe("parseGroupBody bio/icon", () => {
  it("passes bio and icon through on partial updates", () => {
    const r = parseGroupBody({ bio: " hi ", icon: "rocket" }, true);
    expect(r).toEqual({ ok: true, data: { bio: "hi", icon: "rocket" } });
  });
  it("rejects a bad icon or long bio", () => {
    expect(parseGroupBody({ icon: "nope" }, true).ok).toBe(false);
    expect(parseGroupBody({ bio: "x".repeat(TS_GROUP_BIO_MAX + 1) }, true).ok).toBe(false);
  });
});
