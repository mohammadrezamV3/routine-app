import { describe, it, expect } from "vitest";
import { checkVoiceSize, normalizeAudioMime, parseChatText, parseRange, parseVoiceDuration, sniffAudio, unreadBoundary } from "@/lib/timesheet/chat";
import { TS_CHAT_TEXT_MAX } from "@/lib/timesheet/types";

describe("parseChatText", () => {
  it("trims and accepts", () => {
    expect(parseChatText({ text: "  salam  " })).toEqual({ ok: true, value: "salam" });
  });
  it("rejects empty, non-string and too long", () => {
    expect(parseChatText({ text: "   " }).ok).toBe(false);
    expect(parseChatText({ text: 5 }).ok).toBe(false);
    expect(parseChatText(null).ok).toBe(false);
    expect(parseChatText({ text: "a".repeat(TS_CHAT_TEXT_MAX + 1) }).ok).toBe(false);
    expect(parseChatText({ text: "a".repeat(TS_CHAT_TEXT_MAX) }).ok).toBe(true);
  });
  it("strips control chars but keeps newlines", () => {
    expect(parseChatText({ text: "a\u0000b\nc" })).toEqual({ ok: true, value: "ab\nc" });
  });
});

describe("audio mime and signature", () => {
  it("allowlist", () => {
    expect(normalizeAudioMime("audio/webm;codecs=opus")).toBe("audio/webm;codecs=opus");
    expect(normalizeAudioMime("Audio/OGG; codecs=opus")).toBe("audio/ogg;codecs=opus");
    expect(normalizeAudioMime("audio/mp4")).toBe("audio/mp4");
    expect(normalizeAudioMime("audio/mpeg")).toBeNull();
    expect(normalizeAudioMime("text/html")).toBeNull();
    expect(normalizeAudioMime("audio/webm;codecs=<script>")).toBeNull();
    expect(normalizeAudioMime(undefined)).toBeNull();
  });
  it("sniff matches declared type", () => {
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]);
    const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0, 0, 0, 0]);
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]);
    expect(sniffAudio(webm, "audio/webm;codecs=opus")).toBe(true);
    expect(sniffAudio(ogg, "audio/ogg")).toBe(true);
    expect(sniffAudio(mp4, "audio/mp4")).toBe(true);
    expect(sniffAudio(ogg, "audio/webm")).toBe(false);
    expect(sniffAudio(new Uint8Array(4), "audio/webm")).toBe(false);
  });
});

describe("voice meta", () => {
  it("duration 1..60", () => {
    expect(parseVoiceDuration("12")).toEqual({ ok: true, value: 12 });
    expect(parseVoiceDuration(0.4)).toMatchObject({ ok: true, value: 1 });
    expect(parseVoiceDuration("60").ok).toBe(true);
    expect(parseVoiceDuration("61").ok).toBe(false);
    expect(parseVoiceDuration("0").ok).toBe(false);
    expect(parseVoiceDuration("abc").ok).toBe(false);
    expect(parseVoiceDuration(null).ok).toBe(false);
  });
  it("size", () => {
    expect(checkVoiceSize(0)).not.toBeNull();
    expect(checkVoiceSize(1024 * 1024 + 1)).not.toBeNull();
    expect(checkVoiceSize(5000)).toBeNull();
  });
});

describe("unread boundary and range", () => {
  it("uses the later of lastReadAt and joinedAt", () => {
    const j = new Date("2026-01-02"), r = new Date("2026-01-05");
    expect(unreadBoundary(null, j)).toBe(j);
    expect(unreadBoundary(r, j)).toBe(r);
    expect(unreadBoundary(new Date("2026-01-01"), j)).toBe(j);
  });
  it("range parsing", () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=50-", 100)).toEqual({ start: 50, end: 99 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=0-999", 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=100-", 100)).toBe("unsatisfiable");
    expect(parseRange("garbage", 100)).toBeNull();
  });
});
