import { describe, expect, it } from "vitest";
import { IDLE_MS_COARSE, IDLE_MS_FINE, idleLimitMs } from "@/lib/ambient";

describe("ambient", () => {
  it("لمسی بی‌ورودی رو دیرتر از دسکتاپ متوقف می‌کنه", () => {
    expect(idleLimitMs(false)).toBe(IDLE_MS_FINE);
    expect(idleLimitMs(true)).toBe(IDLE_MS_COARSE);
    expect(IDLE_MS_FINE).toBe(20_000);
    expect(IDLE_MS_COARSE).toBeGreaterThan(IDLE_MS_FINE);
  });
});
