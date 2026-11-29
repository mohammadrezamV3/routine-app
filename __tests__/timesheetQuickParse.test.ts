import { describe, it, expect } from "vitest";
import { parseQuick } from "@/lib/timesheet/quickParse";

// 2026-11-29 = یکشنبه (Sunday)
const ctx = {
  today: "2026-11-29",
  categories: [{ id: "c1", name: "کار" }, { id: "c2", name: "Work" }, { id: "c3", name: "ورزش" }, { id: "c4", name: "کار شخصی" }],
  projects: [{ id: "p1", name: "Arion" }],
};
const q = (s: string) => parseQuick(s, ctx);

describe("quickParse - brief example", () => {
  it("full persian sentence", () => {
    const r = q("جلسه با تیم فردا 10 تا 11:30 #کار !زیاد ~45");
    expect(r.title).toBe("جلسه با تیم");
    expect(r.day).toBe("2026-11-30");
    expect(r.startMin).toBe(600);
    expect(r.endMin).toBe(690);
    expect(r.categoryId).toBe("c1");
    expect(r.priority).toBe(2);
    expect(r.estimateMin).toBe(45);
  });
  it("full english sentence", () => {
    const r = q("team meeting tomorrow 10-11:30 #work !high ~45");
    expect(r.title).toBe("team meeting");
    expect(r.day).toBe("2026-11-30");
    expect([r.startMin, r.endMin]).toEqual([600, 690]);
    expect(r.categoryId).toBe("c2");
    expect(r.priority).toBe(2);
    expect(r.estimateMin).toBe(45);
  });
  it("persian digits", () => {
    const r = q("جلسه ۱۰:۳۰ تا ۱۲ ~۴۵");
    expect([r.startMin, r.endMin, r.estimateMin]).toEqual([630, 720, 45]);
  });
});

describe("quickParse - plain", () => {
  it("title only", () => {
    const r = q("خرید نان");
    expect(r).toMatchObject({ title: "خرید نان", day: null, startMin: null, endMin: null, priority: null, estimateMin: null, categoryId: null });
  });
  it("empty and whitespace", () => {
    expect(q("").title).toBe("");
    expect(q("   ").title).toBe("");
  });
  it("number in title is not a time", () => {
    const r = q("buy 2 milk");
    expect(r.title).toBe("buy 2 milk");
    expect(r.startMin).toBeNull();
  });
  it("exclamation at end of title is kept", () => {
    expect(q("hello!").title).toBe("hello!");
  });
});

describe("quickParse - days", () => {
  it("today/tomorrow/after/yesterday", () => {
    expect(q("a امروز").day).toBe("2026-11-29");
    expect(q("a today").day).toBe("2026-11-29");
    expect(q("a فردا").day).toBe("2026-11-30");
    expect(q("a tomorrow").day).toBe("2026-11-30");
    expect(q("a tmr").day).toBe("2026-11-30");
    expect(q("a پس‌فردا").day).toBe("2026-12-01");
    expect(q("a پس فردا").day).toBe("2026-12-01");
    expect(q("a day after tomorrow").day).toBe("2026-12-01");
    expect(q("a دیروز").day).toBe("2026-11-28");
    expect(q("a yesterday").day).toBe("2026-11-28");
  });
  it("پس‌فردا is not read as فردا", () => {
    const r = q("کار پس‌فردا");
    expect(r.day).toBe("2026-12-01");
    expect(r.title).toBe("کار");
  });
  it("weekday names (today is Sunday)", () => {
    expect(q("a شنبه").day).toBe("2026-12-05");
    expect(q("a یکشنبه").day).toBe("2026-11-29");
    expect(q("a یک‌شنبه").day).toBe("2026-11-29");
    expect(q("a دوشنبه").day).toBe("2026-11-30");
    expect(q("a سه‌شنبه").day).toBe("2026-12-01");
    expect(q("a سه شنبه").day).toBe("2026-12-01");
    expect(q("a چهارشنبه").day).toBe("2026-12-02");
    expect(q("a پنجشنبه").day).toBe("2026-12-03");
    expect(q("a جمعه").day).toBe("2026-12-04");
    expect(q("a روز جمعه").day).toBe("2026-12-04");
    expect(q("a friday").day).toBe("2026-12-04");
    expect(q("a on mon").day).toBe("2026-11-30");
  });
  it("یکشنبه does not hit شنبه", () => {
    const r = q("جلسه یک‌شنبه");
    expect(r.day).toBe("2026-11-29");
    expect(r.title).toBe("جلسه");
  });
  it("next weekday is strictly after today", () => {
    expect(q("a next sunday").day).toBe("2026-12-06");
    expect(q("a یکشنبه بعدی").day).toBe("2026-12-06");
    expect(q("a next friday").day).toBe("2026-12-04");
  });
  it("in N days", () => {
    expect(q("a 3 روز دیگه").day).toBe("2026-12-02");
    expect(q("a in 10 days").day).toBe("2026-12-09");
  });
  it("explicit dates", () => {
    expect(q("a 2026-12-25").day).toBe("2026-12-25");
    expect(q("a 2026/12/25").day).toBe("2026-12-25");
    expect(q("a 2026-02-31").day).toBeNull();
    expect(q("a 1405/01/01").day).toBe("2026-03-21");
    expect(q("a 1405/02/32").day).toBeNull();
  });
  it("jalali day + month name (rolls to next year when passed)", () => {
    // 2026-11-29 = 8 Azar 1405
    expect(q("a 15 آذر").day).toBe("2026-12-06");
    expect(q("a 1 مهر").day).toBe("2027-09-23");
  });
  it("gregorian month names", () => {
    expect(q("a dec 25").day).toBe("2026-12-25");
    expect(q("a 25 dec").day).toBe("2026-12-25");
    expect(q("a jan 3rd").day).toBe("2027-01-03");
    expect(q("a feb 31").day).toBeNull();
  });
  it("30 min is not a month", () => {
    const r = q("study ~30 min");
    expect(r.day).toBeNull();
    expect(r.estimateMin).toBe(30);
  });
});

describe("quickParse - times", () => {
  it("range variants", () => {
    expect([q("a 10-11:30").startMin, q("a 10-11:30").endMin]).toEqual([600, 690]);
    expect([q("a 10:00-11:30").startMin, q("a 10:00-11:30").endMin]).toEqual([600, 690]);
    expect([q("a 10 تا 12").startMin, q("a 10 تا 12").endMin]).toEqual([600, 720]);
    expect([q("a از 9 تا 10:30").startMin, q("a از 9 تا 10:30").endMin]).toEqual([540, 630]);
    expect([q("a from 9 to 10").startMin, q("a from 9 to 10").endMin]).toEqual([540, 600]);
    expect([q("a ساعت 14 تا 15").startMin, q("a ساعت 14 تا 15").endMin]).toEqual([840, 900]);
  });
  it("am/pm and persian periods", () => {
    expect([q("a 3pm-4:30pm").startMin, q("a 3pm-4:30pm").endMin]).toEqual([900, 990]);
    expect([q("a 8 to 9 pm").startMin, q("a 8 to 9 pm").endMin]).toEqual([1200, 1260]);
    expect(q("a at 3pm").startMin).toBe(900);
    expect(q("a 10am").startMin).toBe(600);
    expect(q("a 12am").startMin).toBe(0);
    expect(q("a 12pm").startMin).toBe(720);
    expect(q("a ساعت 8 شب").startMin).toBe(1200);
    expect(q("a ساعت 8 صبح").startMin).toBe(480);
    expect(q("a 5 عصر").startMin).toBe(1020);
    expect(q("a ساعت 12 شب").startMin).toBe(0);
    expect(q("a ساعت 1 ظهر").startMin).toBe(780);
    expect(q("a ساعت 2 شب").startMin).toBe(120);
  });
  it("«11 تا 1» wraps to afternoon", () => {
    const r = q("a 11 تا 1");
    expect([r.startMin, r.endMin]).toEqual([660, 780]);
  });
  it("single times", () => {
    expect(q("a ساعت 10").startMin).toBe(600);
    expect(q("a at 9:15").startMin).toBe(555);
    expect(q("a 14:00").startMin).toBe(840);
    expect(q("a 14:00").endMin).toBeNull();
  });
  it("single time + estimate gives end", () => {
    const r = q("a ساعت 10 ~45");
    expect([r.startMin, r.endMin]).toEqual([600, 645]);
  });
  it("end of day", () => {
    expect(q("a 22 تا 24").endMin).toBe(1440);
  });
  it("invalid clocks are ignored", () => {
    expect(q("a 25:00").startMin).toBeNull();
    expect(q("a 10:75").startMin).toBeNull();
    expect(q("a 10:75").title).toBe("a 10:75");
  });
  it("day + time + title order independence", () => {
    const r = q("10-11 فردا ورزش");
    expect(r.title).toBe("ورزش");
    expect([r.day, r.startMin, r.endMin]).toEqual(["2026-11-30", 600, 660]);
  });
});

describe("quickParse - markers", () => {
  it("priority words", () => {
    expect(q("a !زیاد").priority).toBe(2);
    expect(q("a !high").priority).toBe(2);
    expect(q("a !متوسط").priority).toBe(1);
    expect(q("a !med").priority).toBe(1);
    expect(q("a !کم").priority).toBe(0);
    expect(q("a !low").priority).toBe(0);
    expect(q("a !x").priority).toBeNull();
    expect(q("a !x").title).toBe("a !x");
  });
  it("estimate units", () => {
    expect(q("a ~45").estimateMin).toBe(45);
    expect(q("a ~1h").estimateMin).toBe(60);
    expect(q("a ~1.5h").estimateMin).toBe(90);
    expect(q("a ~1,5h").estimateMin).toBe(90);
    expect(q("a ~2 ساعت").estimateMin).toBe(120);
    expect(q("a ~2س").estimateMin).toBe(120);
    expect(q("a ~90m").estimateMin).toBe(90);
    expect(q("a ~30 دقیقه").estimateMin).toBe(30);
    expect(q("a ~0").estimateMin).toBeNull();
    expect(q("a ~99999").estimateMin).toBeNull();
  });
  it("categories: exact, underscore, prefix, unknown", () => {
    expect(q("a #کار").categoryId).toBe("c1");
    expect(q("a #work").categoryId).toBe("c2");
    expect(q("a #WORK").categoryId).toBe("c2");
    expect(q("a #کار_شخصی").categoryId).toBe("c4");
    expect(q("a #ورز").categoryId).toBe("c3");
    const r = q("a #ناشناخته");
    expect(r.categoryId).toBeNull();
    expect(r.categoryQuery).toBe("ناشناخته");
    expect(r.title).toBe("a");
  });
  it("ambiguous prefix is not guessed", () => {
    expect(q("a #ک").categoryId).toBeNull();
  });
  it("project", () => {
    const r = q("a @arion");
    expect(r.projectId).toBe("p1");
    expect(r.title).toBe("a");
    expect(q("a @nope").projectQuery).toBe("nope");
  });
  it("without context lists", () => {
    const r = parseQuick("a #work", { today: "2026-11-29" });
    expect(r.categoryId).toBeNull();
    expect(r.categoryQuery).toBe("work");
  });
  it("matched pieces are reported", () => {
    const r = q("جلسه فردا #کار");
    expect(r.matched).toEqual(expect.arrayContaining(["#کار", "فردا"]));
  });
  it("is robust to weird input", () => {
    for (const s of ["#", "!", "~", "@", "# ! ~ @", "10-", "-10", "تا", "۱۰۰۰۰۰۰ تا ۲۰۰۰", "‌", "😀 10-11"]) {
      expect(() => q(s)).not.toThrow();
    }
    expect(q("😀 10-11").title).toBe("😀");
  });
});
