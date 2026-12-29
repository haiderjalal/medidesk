export type CsvCell = string | number | boolean | null;

/** Excel reads a file as Urdu-safe UTF-8 only when it starts with this mark. */
export const CSV_START = "\uFEFF";

const PLAIN_NUMBER = /^[+-]?\d[\d ]*(\.\d+)?$/;

function formatCell(cell: CsvCell): string {
  if (cell === null) return "";
  if (typeof cell === "boolean") return cell ? "yes" : "no";
  let text = String(cell);
  // A spreadsheet runs a cell that starts like this as a formula. Phone numbers and amounts are harmless.
  if (/^[=+\-@\t\r]/.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return rows.map((row) => `${row.map(formatCell).join(",")}\r\n`).join("");
}
