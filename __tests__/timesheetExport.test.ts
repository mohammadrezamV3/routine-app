import { describe, it, expect } from "vitest";
import { buildXlsx, colName, sheetName } from "@/lib/timesheet/xlsx";
import { buildDocx } from "@/lib/timesheet/docx";
import { crc32, utf8, zipStore } from "@/lib/timesheet/zip";
import { buildReport } from "@/lib/timesheet/report";
import { buildExportDoc } from "@/lib/timesheet/exportTables";
import { signState, verifyState } from "@/lib/timesheet/google";
import { fmtClock, fmtHM, hoursDecimal } from "@/lib/timesheet/format";

type Part = { name: string; data: Buffer; crc: number };
/** خواننده‌ی ساده‌ی ZIP از دایرکتوری مرکزی (فقط STORE) */
function readZip(buf: Uint8Array): Part[] {
  const b = Buffer.from(buf);
  const eocd = b.length - 22;
  expect(b.readUInt32LE(eocd)).toBe(0x06054b50);
  const n = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  const out: Part[] = [];
  for (let i = 0; i < n; i++) {
    expect(b.readUInt32LE(p)).toBe(0x02014b50);
    const crc = b.readUInt32LE(p + 16), size = b.readUInt32LE(p + 24), nl = b.readUInt16LE(p + 28), el = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42);
    const name = b.subarray(p + 46, p + 46 + nl).toString("utf8");
    expect(b.readUInt32LE(off)).toBe(0x04034b50);
    const lnl = b.readUInt16LE(off + 26), lel = b.readUInt16LE(off + 28);
    out.push({ name, crc, data: b.subarray(off + 30 + lnl + lel, off + 30 + lnl + lel + size) });
    p += 46 + nl + el + cl;
  }
  return out;
}

describe("zip", () => {
  it("crc32 known vector", () => {
    expect(crc32(utf8("123456789"))).toBe(0xcbf43926);
  });
  it("store entries roundtrip", () => {
    const parts = readZip(zipStore([{ name: "a.txt", data: utf8("hello") }, { name: "d/b.txt", data: utf8("سلام") }]));
    expect(parts.map((x) => x.name)).toEqual(["a.txt", "d/b.txt"]);
    expect(parts[0].data.toString()).toBe("hello");
    expect(parts[1].data.toString("utf8")).toBe("سلام");
    expect(parts[0].crc).toBe(crc32(utf8("hello")));
  });
});

describe("xlsx", () => {
  it("contains required parts and escapes content", () => {
    const parts = readZip(buildXlsx([
      { name: "Entries", rows: [["A", "B"], ["=SUM(1)", 5], ["x<y&z", null]], rtl: true },
      { name: "Entries", rows: [["H"]] },
    ]));
    const names = parts.map((p) => p.name);
    for (const n of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]) expect(names).toContain(n);
    for (const p of parts) expect(p.crc).toBe(crc32(p.data));
    const s1 = parts.find((p) => p.name === "xl/worksheets/sheet1.xml")!.data.toString();
    expect(s1).toContain('rightToLeft="1"');
    expect(s1).toContain("'=SUM(1)");
    expect(s1).toContain("<v>5</v>");
    expect(s1).toContain("x&lt;y&amp;z");
    const wb = parts.find((p) => p.name === "xl/workbook.xml")!.data.toString();
    expect(wb).toContain('name="Entries"');
    expect(wb).toContain('name="Entries 2"');
  });
  it("helpers", () => {
    expect(colName(0)).toBe("A"); expect(colName(26)).toBe("AA");
    expect(sheetName("a/b:c[d]", new Set())).toBe("a b c d");
    expect(sheetName("x".repeat(50), new Set())).toHaveLength(31);
  });
});

describe("docx and export tables", () => {
  it("builds docx with rtl and tables", () => {
    const parts = readZip(buildDocx({ title: "گزارش", summary: ["s"], tables: [{ title: "T", columns: ["a", "b"], rows: [["1", 2]] }], rtl: true }));
    const doc = parts.find((p) => p.name === "word/document.xml")!.data.toString();
    expect(doc).toContain("<w:bidi/>");
    expect(doc).toContain("<w:tbl>");
    expect(doc).toContain("گزارش");
    expect(parts.map((p) => p.name)).toContain("[Content_Types].xml");
  });
  it("export doc has entries table last with member column in group scope", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    const rows = [{
      id: "1", userId: "u", userName: "Ali", title: "T", note: "n", groupId: "g", groupName: "G", projectId: null, projectName: null, projectColor: null,
      routineKey: null, routineTitle: null, source: "TIMER", startedAt: new Date("2026-11-30T08:00:00Z"), endedAt: new Date("2026-11-30T09:30:00Z"), day: "2026-11-30",
    }];
    const rep = buildReport({ scope: "group", groupId: "g", groupName: "G", from: "2026-11-28", to: "2026-12-04", today: "2026-11-30", now, rows, prevTotalMinutes: 0 });
    const doc = buildExportDoc(rep, rows, "UTC", now);
    const last = doc.tables[doc.tables.length - 1];
    expect(last.rows[0].slice(0, 5)).toEqual(["2026-11-30", "08:00", "09:30", 90, 1.5]);
    expect(last.columns).toHaveLength(last.rows[0].length);
    expect(last.rows[0]).toContain("Ali");
  });
});

describe("google state and format", () => {
  const s = { uid: "u1", target: "doc" as const, scope: "me" as const, groupId: null, from: "2026-11-01", to: "2026-11-30" };
  it("signs and verifies", () => {
    const t = signState(s, 1000, "secret");
    expect(verifyState(t, 2000, "secret")).toMatchObject(s);
    expect(verifyState(t, 1000 + 11 * 60_000, "secret")).toBeNull();
    expect(verifyState(t, 2000, "other")).toBeNull();
    expect(verifyState(t.slice(0, -2) + "xx", 2000, "secret")).toBeNull();
    expect(verifyState("garbage", 2000, "secret")).toBeNull();
  });
  it("formats", () => {
    expect(fmtHM(312)).toBe("5h 12m"); expect(fmtHM(60)).toBe("1h"); expect(fmtHM(5)).toBe("5m");
    expect(fmtClock(5047)).toBe("01:24:07");
    expect(hoursDecimal(90)).toBe(1.5);
  });
});
