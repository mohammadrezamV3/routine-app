import { describe, expect, it } from "vitest";
import { isChatPath } from "@/lib/chatScreen";

describe("isChatPath", () => {
  it("matches conversation screens", () => {
    expect(isChatPath("/timesheet/groups/abc/chat")).toBe(true);
    expect(isChatPath("/mentorship/abc")).toBe(true);
    expect(isChatPath("/mentor/students/u1")).toBe(true);
    expect(isChatPath("/mentorship/abc/")).toBe(true);
  });
  it("ignores everything else", () => {
    expect(isChatPath("/timesheet/groups/abc")).toBe(false);
    expect(isChatPath("/mentorship")).toBe(false);
    expect(isChatPath("/mentorship/abc/week")).toBe(false);
    expect(isChatPath("/mentor/students")).toBe(false);
    expect(isChatPath(null)).toBe(false);
  });
});
