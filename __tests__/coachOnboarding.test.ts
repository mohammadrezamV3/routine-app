import { describe, expect, it } from "vitest";
import { coachOnboarding, coachStepHref } from "@/lib/coachOnboarding";
import { MENTOR_TERMS_VERSION } from "@/lib/mentorTerms";

describe("coachOnboarding", () => {
  it("no profile: first step is next", () => {
    const o = coachOnboarding(null);
    expect(o.next).toBe("profile");
    expect(o.doneCount).toBe(0);
    expect(o.complete).toBe(false);
  });
  it("profile without terms: terms is next", () => {
    const o = coachOnboarding({ bio: "x", categories: ["ROUTINE"], mentorTermsVersion: null, published: false });
    expect(o.next).toBe("terms");
    expect(o.doneCount).toBe(1);
  });
  it("stale terms version does not count", () => {
    expect(coachOnboarding({ bio: "x", categories: ["A"], mentorTermsVersion: "old" }).next).toBe("terms");
  });
  it("all done except publish", () => {
    const o = coachOnboarding({ bio: "x", categories: ["A"], mentorTermsVersion: MENTOR_TERMS_VERSION, published: false });
    expect(o.next).toBe("publish");
    expect(o.ratio).toBeCloseTo(2 / 3);
  });
  it("complete", () => {
    const o = coachOnboarding({ bio: "x", categories: ["A"], mentorTermsVersion: MENTOR_TERMS_VERSION, published: true });
    expect(o.complete).toBe(true);
    expect(o.next).toBeNull();
  });
  it("blank bio is incomplete", () => {
    expect(coachOnboarding({ bio: "  ", categories: ["A"] }).steps[0].done).toBe(false);
  });
  it("hrefs", () => {
    expect(coachStepHref("publish")).toBe("/mentor/settings");
    expect(coachStepHref("terms")).toContain("open=profile");
  });
});
