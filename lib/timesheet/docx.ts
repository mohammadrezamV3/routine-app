// نویسنده‌ی DOCX حداقلی (عنوان، پاراگراف خلاصه، جدول‌ها) بدون وابستگی؛ جایگزین خروجی گوگل داکس.
import { utf8, zipStore } from "./zip";
import { XML_HEAD, xmlEscape } from "./xml";

export type DocxTable = { title: string; columns: string[]; rows: (string | number | null | undefined)[][] };
export type DocxInput = { title: string; summary: string[]; tables: DocxTable[]; rtl?: boolean };

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function run(text: string, o: { bold?: boolean; size?: number; rtl?: boolean }): string {
  const rpr = `${o.bold ? "<w:b/><w:bCs/>" : ""}${o.size ? `<w:sz w:val="${o.size}"/><w:szCs w:val="${o.size}"/>` : ""}${o.rtl ? "<w:rtl/>" : ""}`;
  return `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}<w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
}

function para(text: string, o: { bold?: boolean; size?: number; rtl?: boolean; after?: number } = {}): string {
  const ppr = `${o.rtl ? "<w:bidi/>" : ""}<w:spacing w:after="${o.after ?? 120}"/>`;
  return `<w:p><w:pPr>${ppr}</w:pPr>${run(text, o)}</w:p>`;
}

function table(t: DocxTable, rtl: boolean): string {
  const border = ["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>`).join("");
  const cell = (v: string, header: boolean) =>
    `<w:tc><w:tcPr>${header ? '<w:shd w:val="clear" w:color="auto" w:fill="EEEEEE"/>' : ""}</w:tcPr><w:p><w:pPr>${rtl ? "<w:bidi/>" : ""}<w:spacing w:after="0"/></w:pPr>${run(v, { bold: header, size: 20, rtl })}</w:p></w:tc>`;
  const str = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : typeof v === "number" ? String(v) : v);
  const head = `<w:tr>${t.columns.map((c) => cell(c, true)).join("")}</w:tr>`;
  const body = t.rows.map((r) => `<w:tr>${t.columns.map((_, i) => cell(str(r[i]), false)).join("")}</w:tr>`).join("");
  return `${para(t.title, { bold: true, size: 26, rtl, after: 80 })}<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${rtl ? "<w:bidiVisual/>" : ""}<w:tblBorders>${border}</w:tblBorders></w:tblPr>${head}${body}</w:tbl>${para("", { rtl })}`;
}

export function buildDocx(d: DocxInput, when: Date = new Date()): Uint8Array {
  const rtl = !!d.rtl;
  const bodyXml = [
    para(d.title, { bold: true, size: 36, rtl, after: 200 }),
    ...d.summary.map((s) => para(s, { size: 22, rtl })),
    ...d.tables.map((t) => table(t, rtl)),
  ].join("");
  const doc = `${XML_HEAD}<w:document ${W}><w:body>${bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="900" w:bottom="1000" w:left="900" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const ct = `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const rels = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zipStore([
    { name: "[Content_Types].xml", data: utf8(ct) },
    { name: "_rels/.rels", data: utf8(rels) },
    { name: "word/document.xml", data: utf8(doc) },
  ], when);
}

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
