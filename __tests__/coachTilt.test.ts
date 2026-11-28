import { describe, expect, it } from "vitest";
import { tiltAngles, TILT_MAX_DEG } from "@/lib/coachTilt";

describe("tiltAngles", () => {
  it("center is flat", () => expect(tiltAngles(0.5, 0.5)).toEqual({ rx: 0, ry: 0 }));
  it("corners reach max", () => {
    expect(tiltAngles(1, 0)).toEqual({ rx: TILT_MAX_DEG, ry: TILT_MAX_DEG });
    expect(tiltAngles(0, 1)).toEqual({ rx: -TILT_MAX_DEG, ry: -TILT_MAX_DEG });
  });
  it("clamps outside the box", () => expect(tiltAngles(9, -9)).toEqual({ rx: TILT_MAX_DEG, ry: TILT_MAX_DEG }));
});
