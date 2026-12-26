import { strFromU8, unzipSync } from "fflate";
import type { Cell } from "./csv";

const plain = (t: string) =>
  t
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

/** For tests: every tab of a workbook, with each cell where its address says it is. */
export function readXlsx(file: Uint8Array): Record<string, Cell[][]> {
  const files = unzipSync(file);
  const text = (name: string) => strFromU8(files[name]);
  const texts = [...text("xl/sharedStrings.xml").matchAll(/<si><t[^>]*>([^<]*)<\/t><\/si>/g)].map((m) => plain(m[1]));
  const names = [...text("xl/workbook.xml").matchAll(/<sheet name="([^"]*)"/g)].map((m) => plain(m[1]));
  return Object.fromEntries(
    names.map((name, i) => {
      const sheet = text(`xl/worksheets/sheet${i + 1}.xml`);
      if (/<f[ >]/.test(sheet)) throw new Error("There's a formula in this sheet");
      const rows: Cell[][] = Array.from({ length: sheet.split("<row ").length - 1 }, () => []);
      for (const [, letters, row, more, inside] of sheet.matchAll(
        /<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs,
      )) {
        const column = [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
        const value = /<v>([^<]*)<\/v>/.exec(inside ?? "")?.[1];
        if (value !== undefined) rows[+row - 1][column] = more.includes('t="s"') ? texts[+value] : Number(value);
      }
      return [name, rows.map((r) => Array.from(r, (c) => c ?? null))];
    }),
  );
}
