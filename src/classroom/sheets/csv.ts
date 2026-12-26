export type Cell = string | number | null;

/**
 * Text that a spreadsheet would run as a formula gets a ' in front, which spreadsheets show as plain text.
 * parseCsv takes it off again.
 */
const RISKY = /^['\s]*[=+\-@\t\r]/;
const safe = (text: string) => (RISKY.test(text) ? `'${text}` : text);

const field = (cell: Cell) => {
  if (cell === null) return "";
  const text = typeof cell === "number" ? String(cell) : safe(cell);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** The mark at the start tells Excel the file is UTF-8, so accents survive. */
export const csvText = (rows: readonly (readonly Cell[])[]) =>
  `\ufeff${rows.map((r) => r.map(field).join(",")).join("\r\n")}\r\n`;

/** Rows of text, from commas, semicolons (Excel in some countries) or tabs. */
export function parseCsv(text: string): string[][] {
  const body = text.replace(/^\ufeff/, "");
  const firstLine = body.split(/\r?\n/, 1)[0];
  const separator = [",", ";", "\t"].reduce((a, b) => (firstLine.split(b).length > firstLine.split(a).length ? b : a));
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(RISKY.test(cell.slice(1)) && cell.startsWith("'") ? cell.slice(1) : cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c !== "")) rows.push(row);
    row = [];
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (body[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === separator) endCell();
    else if (c === "\n") endRow();
    else if (c !== "\r") cell += c;
  }
  endRow();
  return rows;
}
