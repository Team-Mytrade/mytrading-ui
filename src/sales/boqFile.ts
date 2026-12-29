// A contractor's bill of quantities (smart check edition.boq-reading): an Excel or CSV file, or rows pasted from a sheet,
// opened in the browser. Only the rows are sent to be read; the file isn't uploaded or kept.

/** Columns from 0 */
export interface BoqColumns { description: number | null; quantity: number | null; unit: number | null; item: number | null; rate: number | null; amount?: number | null }
/** numbers: by column, where the number behind the cell isn't the one shown (850.4 shown as 850) */
export interface BoqRow { row: number; hidden: boolean; cells: string[]; numbers?: Record<number, number> | null }
export interface BoqSheet { name: string; rows: BoqRow[]; columns: BoqColumns | null }

const MOST_COLUMNS = 60;
/** Rows looked at in one sheet, blank ones too */
const LAST_ROW = 20000;

export class BoqFileError extends Error {}

export const isSheetFile = (file: File | null) => !!file && /\.(xlsx|xlsm|xls|csv)$/i.test(file.name);

const csvText = (bytes: ArrayBuffer) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1256").decode(bytes); // an Arabic Windows' own way of saving CSV; the same for plain English
  }
};

/** The sheets of a file with something in them, and the names of the hidden ones, which aren't read. */
export async function readBoqFile(file: File, mostRows: number): Promise<{ sheets: BoqSheet[]; hidden: string[] }> {
  if (file.size > 10 * 1024 * 1024) throw new BoqFileError("The file is over 10 MB; send it in parts.");
  const XLSX = await import("xlsx");
  const bytes = await file.arrayBuffer();
  let book;
  try {
    const how = { cellStyles: true, raw: true, sheetRows: LAST_ROW };
    book = /\.csv$/i.test(file.name) ? XLSX.read(csvText(bytes), { ...how, type: "string" }) : XLSX.read(bytes, { ...how, type: "array" });
  } catch (err) {
    throw new BoqFileError(/password|encrypt/i.test(String(err)) ? "The file has a password. Save it without one and try again." : "The file couldn't be opened. Is it an Excel or CSV file?");
  }
  const sheets: BoqSheet[] = [];
  const hidden: string[] = [];
  let count = 0;
  book.SheetNames.forEach((name, i) => {
    const sheet = book.Sheets[name];
    if (!sheet?.["!ref"]) return;
    if (book.Workbook?.Sheets?.[i]?.Hidden) {
      hidden.push(name);
      return;
    }
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    const rows: BoqRow[] = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      const cells: string[] = [];
      const numbers: Record<number, number> = {};
      for (let c = 0; c <= Math.min(range.e.c, MOST_COLUMNS - 1); c++) {
        const cell = sheet[XLSX.utils.encode_cell({ r, c })];
        const shown = !cell || cell.v == null || cell.t === "e" ? "" : String(cell.w ?? cell.v).slice(0, 2000);
        cells.push(shown);
        if (shown && cell.t === "n" && Number.isFinite(cell.v) && Number(shown.replace(/,/g, "").trim()) !== cell.v) {
          numbers[c] = Math.round(cell.v * 1e6) / 1e6;
        }
      }
      while (cells.length > 0 && !cells[cells.length - 1].trim()) cells.pop();
      if (cells.length === 0) continue;
      rows.push({ row: r + 1, hidden: !!sheet["!rows"]?.[r]?.hidden, cells, numbers: Object.keys(numbers).length > 0 ? numbers : null });
    }
    count += rows.length;
    if (rows.length > 0) sheets.push({ name, rows, columns: null });
  });
  if (count > mostRows) throw new BoqFileError("The file has more rows than can be read at once; send it in parts.");
  if (count === 0) throw new BoqFileError("The file is empty.");
  return { sheets, hidden };
}

/** Rows copied in Excel and pasted are parted by tabs; a cell with a line break inside is in quotes. Null when it isn't a table. */
export function pastedBoq(text: string, name: string): BoqSheet | null {
  if (!text.includes("\t")) return null;
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const row = rows[rows.length - 1];
    const cell = row[row.length - 1];
    if (quoted) {
      if (ch !== '"') row[row.length - 1] += ch;
      else if (text[i + 1] === '"') { row[row.length - 1] += ch; i++; }
      else quoted = false;
    } else if (ch === '"' && cell === "" && /"(\t|\r|\n|$)/.test(text.slice(i + 1))) quoted = true;
    else if (ch === "\t") row.push("");
    else if (ch === "\n") rows.push([""]);
    else if (ch !== "\r") row[row.length - 1] += ch;
  }
  if (rows.filter((r) => r.filter((c) => c.trim()).length > 1).length < 2) return null;
  const used = rows.map((cells, i) => ({ row: i + 1, hidden: false, cells: cells.slice(0, MOST_COLUMNS) })).filter((r) => r.cells.some((c) => c.trim()));
  return { name, rows: used, columns: null };
}
