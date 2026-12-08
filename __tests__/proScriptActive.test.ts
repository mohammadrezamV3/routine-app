import { describe, expect, it } from "vitest";
import { activeReducer, candleSignature, MAX_ACTIVE, parseActive, serializeActive, type ActiveInd } from "@/lib/proScript/activeList";

const mk = (id: string, extra: Partial<ActiveInd> = {}): ActiveInd => ({ id, name: id, source: "plot(close)", overlay: true, inputs: {}, hidden: false, ...extra });

describe("activeReducer", () => {
  it("افزودن، حذف، ورودی، مخفی", () => {
    let s = activeReducer([], { type: "add", item: mk("a") });
    s = activeReducer(s, { type: "add", item: mk("b") });
    expect(s.map((x) => x.id)).toEqual(["a", "b"]);
    s = activeReducer(s, { type: "inputs", id: "a", inputs: { len: 5 } });
    expect(s[0].inputs).toEqual({ len: 5 });
    s = activeReducer(s, { type: "hidden", id: "b" });
    expect(s[1].hidden).toBe(true);
    s = activeReducer(s, { type: "remove", id: "a" });
    expect(s.map((x) => x.id)).toEqual(["b"]);
  });
  it("همون اندیکاتور سرور دوبار اضافه نمی‌شه و پنهانش آشکار می‌شه", () => {
    let s = activeReducer([], { type: "add", item: mk("a", { indId: "S1", hidden: true }) });
    s = activeReducer(s, { type: "add", item: mk("b", { indId: "S1" }) });
    expect(s).toHaveLength(1);
    expect(s[0].hidden).toBe(false);
  });
  it("سقف تعداد", () => {
    let s: ActiveInd[] = [];
    for (let i = 0; i < MAX_ACTIVE + 3; i++) s = activeReducer(s, { type: "add", item: mk(`i${i}`) });
    expect(s).toHaveLength(MAX_ACTIVE);
  });
  it("همگام‌سازی سورس ذخیره‌شده", () => {
    const s = activeReducer([mk("a", { indId: "S1" })], { type: "source", indId: "S1", name: "N", source: "x", overlay: false });
    expect(s[0]).toMatchObject({ name: "N", source: "x", overlay: false });
  });
});

describe("persistence", () => {
  it("رفت و برگشت", () => {
    const l = [mk("a", { indId: "S", inputs: { n: 3, f: true }, authorName: "Ali" })];
    expect(parseActive(serializeActive(l))).toEqual(l);
  });
  it("ورودی خراب بی‌خطر", () => {
    expect(parseActive(null)).toEqual([]);
    expect(parseActive("{")).toEqual([]);
    expect(parseActive('{"a":1}')).toEqual([]);
    expect(parseActive('[1,null,{"id":5},{"id":"x","source":"s","inputs":{"a":"bad","b":2}}]')).toEqual([
      { id: "x", name: "", source: "s", overlay: false, inputs: { b: 2 }, hidden: false },
    ]);
  });
  it("امضای کندل", () => {
    expect(candleSignature([])).toBe("0");
    expect(candleSignature([{ time: 1, close: 2 }, { time: 3, close: 4 }])).toBe("2:1:3:4");
  });
});
