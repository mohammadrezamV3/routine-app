import { describe, expect, it } from "vitest";
import { fmtDur, fmtHours } from "@/lib/timesheet/format";

describe("timesheet format", () => {
  it("fmtDur is h:mm", () => {
    expect(fmtDur(0)).toBe("0:00");
    expect(fmtDur(45)).toBe("0:45");
    expect(fmtDur(131)).toBe("2:11");
    expect(fmtDur(199.6)).toBe("3:20");
    expect(fmtDur(-3)).toBe("0:00");
    expect(fmtDur(NaN)).toBe("0:00");
    expect(fmtDur(1500)).toBe("25:00");
  });
  it("fmtHours is one decimal without unit", () => {
    expect(fmtHours(0)).toBe("0.0");
    expect(fmtHours(367)).toBe("6.1");
    expect(fmtHours(199)).toBe("3.3");
    expect(fmtHours(-10)).toBe("0.0");
  });
});
