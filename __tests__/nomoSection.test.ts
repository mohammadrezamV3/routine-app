import { describe, it, expect } from "vitest";
import { nomoAvailableIn } from "@/lib/nomoSection";

describe("nomoAvailableIn", () => {
  it("فقط در بخش روتین باز است", () => {
    expect(nomoAvailableIn("routine")).toBe(true);
    expect(nomoAvailableIn("workout")).toBe(false);
    expect(nomoAvailableIn("trade")).toBe(false);
  });

  it("بدون بخش مشخص باز نیست", () => {
    expect(nomoAvailableIn(null)).toBe(false);
    expect(nomoAvailableIn(undefined)).toBe(false);
  });
});
