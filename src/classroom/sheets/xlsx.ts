import { strToU8, zipSync } from "fflate";
import type { Cell } from "./csv";

export type Look = "plain" | "head" | "good" | "late" | "bad" | "quiet";
export interface Styled {
  value: Cell;
  look?: Look;
}
export interface Sheet {
  /** The tab's name: at most 31 characters, with none of \ / ? * [ ] : in it. */
  name: string;
  rows: (Cell | Styled)[][];
  /** In characters. */
  widths?: number[];
  /** Rows and columns that stay put while scrolling. */
  frozen?: { rows: number; columns: number };
}

const LOOKS: Look[] = ["plain", "head", "good", "late", "bad", "quiet"];
const FILLS: Record<Look, string | null> = {
  plain: null,
  head: "FFE7E9ED",
  good: "FFDDF0D3",
  late: "FFFCEBCB",
  bad: "FFF9D7D3",
  quiet: null,
};

/** Control characters aren't allowed in XML at all, even escaped. */
const xml = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** 0 is A, 26 is AA. */
export function columnName(i: number): string {
  let name = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

const styled = (c: Cell | Styled): Styled => (c !== null && typeof c === "object" ? c : { value: c });

/** `place` gives the number of a text in the workbook's shared list. */
function sheetXml({ rows, widths, frozen }: Sheet, place: (text: string) => number): string {
  const cells = rows.map((row, y) => {
    const inside = row.map((c, x) => {
      const { value, look = "plain" } = styled(c);
      const at = `r="${columnName(x)}${y + 1}" s="${LOOKS.indexOf(look)}"`;
      if (value === null || value === "") return look === "plain" ? "" : `<c ${at}/>`;
      if (typeof value === "number") return `<c ${at}><v>${value}</v></c>`;
      // Always text, whatever it starts with: a cell of this kind is never a formula. Text could also go right here
      // in the cell, but Apple's programs would show it empty.
      return `<c ${at} t="s"><v>${place(value)}</v></c>`;
    });
    return `<row r="${y + 1}">${inside.join("")}</row>`;
  });
  const pane = frozen
    ? `<pane${frozen.columns ? ` xSplit="${frozen.columns}"` : ""}${frozen.rows ? ` ySplit="${frozen.rows}"` : ""} topLeftCell="${columnName(frozen.columns)}${frozen.rows + 1}" activePane="${frozen.columns ? (frozen.rows ? "bottomRight" : "topRight") : "bottomLeft"}" state="frozen"/>`
    : "";
  const cols = widths?.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>${cols}<sheetData>${cells.join("")}</sheetData></worksheet>`;
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const DOC = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";

function stylesXml(): string {
  const colors = LOOKS.map((l) => FILLS[l]).filter((c) => c !== null);
  // The first two fills are fixed by the format.
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ].concat(colors.map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/></patternFill></fill>`));
  const looks = LOOKS.map((l) => {
    const color = FILLS[l];
    const font = l === "head" ? 1 : l === "quiet" ? 2 : 0;
    const fill = color === null ? 0 : colors.indexOf(color) + 2;
    const wrap = l === "head" ? '<alignment vertical="top" wrapText="1"/>' : "";
    return `<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyFont="1" applyFill="1"${wrap ? ` applyAlignment="1">${wrap}</xf>` : "/>"}`;
  });
  const font = (more: string) => `<font>${more}<sz val="11"/><name val="Calibri"/></font>`;
  return `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="3">${font("")}${font("<b/>")}<font><sz val="11"/><color rgb="FF6B7280"/><name val="Calibri"/></font></fonts><fills count="${fills.length}">${fills.join("")}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${looks.length}">${looks.join("")}</cellXfs></styleSheet>`;
}

/** An Excel workbook. Excel, Google Sheets, Numbers and LibreOffice all open these. */
export function xlsxFile(sheets: Sheet[]): Uint8Array {
  const texts = new Map<string, number>();
  const place = (text: string) => {
    if (!texts.has(text)) texts.set(text, texts.size);
    return texts.get(text)!;
  };
  const pages = sheets.map((s) => sheetXml(s, place));
  const each = (make: (n: number, s: Sheet) => string) => sheets.map((s, i) => make(i + 1, s)).join("");
  const files: Record<string, string> = {
    "[Content_Types].xml": `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${TYPE}.sharedStrings+xml"/>${each((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TYPE}.worksheet+xml"/>`)}</Types>`,
    "_rels/.rels": `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${DOC}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${DOC}"><sheets>${each((n, s) => `<sheet name="${xml(s.name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${each((n) => `<Relationship Id="rId${n}" Type="${DOC}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${DOC}/styles" Target="styles.xml"/><Relationship Id="rId${sheets.length + 2}" Type="${DOC}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    "xl/styles.xml": stylesXml(),
    "xl/sharedStrings.xml": `${HEAD}<sst xmlns="${MAIN}">${[...texts.keys()].map((t) => `<si><t xml:space="preserve">${xml(t)}</t></si>`).join("")}</sst>`,
  };
  pages.forEach((page, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = page));
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
}
