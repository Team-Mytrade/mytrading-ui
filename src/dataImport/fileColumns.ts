// Data Import → Match the columns, business records: another system's Excel or CSV file is read here in the browser, its
// headers are matched to the import's columns, and a copy with MyTrade's headers goes to the same check as a filled template.
import * as XLSX from "xlsx";
import type { ImportColumn } from "./importApi";

export type How = "EXACT" | "SYNONYM" | "FUZZY" | "AI" | "AI_CHECK" | "PERSON" | "NONE";

export interface FileColumn {
  /** Its place in the sheet. */
  at: number;
  header: string;
  /** Its filled cells, in order. */
  values: string[];
}

export interface FileTable {
  name: string;
  book: XLSX.WorkBook;
  sheet: XLSX.WorkSheet;
  headerRow: number;
  columns: FileColumn[];
}

/** Other names for a template's column, by its header; each import has only some of these columns. */
const OTHER_NAMES: Record<string, string[]> = {
  "Product code": ["Item code", "SKU", "Part no", "Part number", "Item no", "Item number", "Stock code", "Material code"],
  "Product name": ["Item name", "Product", "Item", "Material name"],
  Category: ["Item group", "Product group", "Product category", "Item category"],
  Unit: ["UOM", "Unit of measure", "Base unit", "Units"],
  "Model no": ["Model", "Model number"],
  Barcode: ["EAN", "UPC", "GTIN", "Bar code"],
  "Standard cost": ["Cost", "Cost price", "Purchase price", "Unit cost", "Buying price"],
  "Selling price": ["Sales price", "Sale price", "Price", "Unit price", "List price"],
  "HS / SAC code": ["HS code", "HSN", "HSN code", "HSN/SAC", "SAC code"],
  "Customer code": ["Customer ID", "Customer no", "Client code"],
  "Customer name": ["Customer", "Client", "Client name", "Company name"],
  "Vendor code": ["Supplier code", "Supplier ID", "Vendor ID", "Vendor no", "Supplier no"],
  "Vendor name": ["Vendor", "Supplier", "Supplier name", "Company name"],
  "Tax number": ["TRN", "VAT number", "VAT no", "GSTIN", "GST no", "GST number", "VAT registration number"],
  "Registration number": ["CR number", "Trade licence", "Trade license", "Licence number"],
  Phone: ["Mobile", "Telephone", "Tel", "Phone number", "Mobile number", "Contact number"],
  "Contact phone": ["Phone", "Mobile", "Telephone", "Tel", "Phone number", "Contact number"],
  Email: ["Email address", "Mail", "Email ID"],
  "Contact email": ["Email", "Email address", "Mail", "Email ID"],
  "Contact name": ["Contact person", "Contact"],
  "Payment terms": ["Terms", "Credit terms"],
  Currency: ["Currency code", "CCY"],
  "Address line 1": ["Address", "Street", "Address 1", "Billing address"],
  "Address line 2": ["Address 2"],
  Address: ["Address line 1", "Street", "Address 1"],
  "State / emirate": ["State", "Emirate", "Province"],
  "Postal code / PO Box": ["Postal code", "PO Box", "ZIP", "ZIP code", "PIN code", "Postcode"],
  "Bank account / IBAN": ["IBAN", "Bank account", "Account number", "Bank account number"],
  "Bank code": ["SWIFT", "SWIFT code", "IFSC", "IFSC code", "BIC"],
  Warehouse: ["Store", "Godown", "Warehouse name", "Warehouse code"],
  Quantity: ["Qty", "On hand", "Closing stock", "Opening stock", "Stock quantity", "Closing qty"],
  "Unit cost": ["Cost", "Cost price", "Average cost", "Valuation rate"],
  "Batch number": ["Batch", "Batch no", "Lot", "Lot no", "Lot number"],
  "Manufacturing date": ["Mfg date", "Production date", "Manufacture date"],
  "Expiry date": ["Expiry", "Exp date", "Expiration date", "Best before"],
  "Serial numbers": ["Serial no", "Serial number"],
  "Reorder level": ["Reorder point", "Minimum stock", "Min stock"],
  "Account code": ["GL code", "Ledger code", "Account no", "Account number"],
  Debit: ["Dr", "Debit balance"],
  Credit: ["Cr", "Credit balance"],
  "Invoice number": ["Invoice no", "Document no"],
  "Bill number": ["Bill no", "Supplier invoice no", "Invoice no", "Invoice number"],
  "Bill date": ["Invoice date"],
  "Amount due": ["Balance due", "Outstanding", "Outstanding amount", "Open amount", "Balance"],
  "Exchange rate": ["FX rate", "Conversion rate"],
  Name: ["Lead name", "Contact name", "Contact person", "Full name"],
  Company: ["Company name", "Organization", "Organisation", "Account name"],
  "Job title": ["Designation", "Position"],
  Source: ["Lead source"],
  Owner: ["Salesperson", "Assigned to", "Lead owner"],
  "Expected value": ["Deal value", "Estimated value", "Budget"],
};

const FUZZY_AT_LEAST = 0.82;

/** As ImportColumn.normalise in the services. */
export const normalise = (header: string) => {
  const latin = header.toLowerCase().replace(/[^a-z0-9]/g, "");
  return latin || header.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
};

/** 1 for the same text, falling towards 0 with the edits needed. */
const similarity = (a: string, b: string) => {
  if (!a || !b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length);
};

const textOf = (cell: XLSX.CellObject | undefined) =>
  !cell || cell.v == null || cell.t === "e" || cell.t === "z" ? "" : String(cell.t === "n" && cell.w ? cell.w : cell.v).trim();

/** The sheet the services read (Data, else the first), its header row and its columns; null when there is nothing in it. */
export async function readTable(file: File): Promise<FileTable | null> {
  // A CSV's cells stay as written (raw), so 007 keeps its zeros
  const book = /\.csv$/i.test(file.name)
    ? XLSX.read((await file.text()).replace(/^\uFEFF/, ""), { type: "string", raw: true })
    : XLSX.read(await file.arrayBuffer(), { type: "array", cellNF: true });
  const sheet = book.Sheets.Data ?? book.Sheets[book.SheetNames[0]];
  if (!sheet) return null;
  // By filled cells, not by the sheet's size: formatting can stretch that to a million rows
  const cells = Object.keys(sheet).filter((a) => a[0] !== "!" && textOf(sheet[a])).map((a) => ({ ...XLSX.utils.decode_cell(a), text: textOf(sheet[a]) }));
  if (cells.length === 0) return null;
  const headerRow = cells.reduce((least, x) => Math.min(least, x.r), Infinity);
  const columns = cells.filter((x) => x.r === headerRow).sort((a, b) => a.c - b.c).map((x): FileColumn => ({ at: x.c, header: x.text, values: [] }));
  const byPlace = new Map(columns.map((c) => [c.at, c]));
  cells.filter((x) => x.r > headerRow).sort((a, b) => a.r - b.r).forEach((x) => byPlace.get(x.c)?.values.push(x.text));
  return { name: file.name, book, sheet, headerRow, columns };
}

/** The import's column (its place) for each of the file's columns, by name; null: none. Each is used once. */
export function matchByName(headers: string[], columns: ImportColumn[]): { column: number | null; how: How }[] {
  const names = headers.map(normalise);
  const own = columns.map((c) => normalise(c.header));
  const others = columns.map((c) => (OTHER_NAMES[c.header] ?? []).map(normalise));
  const found: { column: number | null; how: How }[] = headers.map(() => ({ column: null, how: "NONE" }));
  const taken = new Set<number>();
  const pass = (how: How, find: (name: string) => number) => names.forEach((name, i) => {
    if (!name || found[i].column !== null) return;
    const column = find(name);
    if (column < 0) return;
    taken.add(column);
    found[i] = { column, how };
  });
  pass("EXACT", (name) => own.findIndex((n, c) => n === name && !taken.has(c)));
  pass("SYNONYM", (name) => others.findIndex((list, c) => list.includes(name) && !taken.has(c)));
  pass("FUZZY", (name) => {
    let best = -1;
    let score = FUZZY_AT_LEAST;
    own.forEach((n, c) => {
      if (taken.has(c)) return;
      const s = Math.max(similarity(name, n), ...others[c].map((o) => similarity(name, o)));
      if (s >= score && (best < 0 || s > score)) { best = c; score = s; }
    });
    return best;
  });
  return found;
}

/** Whether the file needs a look before its check: a required column is missing, or one goes by another name. */
export const needsMatching = (found: { column: number | null; how: How }[], columns: ImportColumn[]) =>
  found.some((f) => f.how === "SYNONYM" || f.how === "FUZZY")
  || columns.some((c, i) => c.required && !found.some((f) => f.column === i));

const YES_NO = ["Y", "N", "TRUE", "FALSE", "1", "0"];
const asChoice = (value: string) => value.trim().toUpperCase().replace(/[\s-]+/g, "_");

/** The values that aren't in a column's list, most used first. */
export function unknownWords(values: string[], choices: string[]): { word: string; rows: number }[] {
  if (choices.length === 0) return [];
  const known = new Set(choices.map(asChoice));
  if (known.has("YES") && known.has("NO")) YES_NO.forEach((v) => known.add(v));
  const counts = new Map<string, number>();
  values.forEach((v) => { if (v && !known.has(asChoice(v))) counts.set(v, (counts.get(v) ?? 0) + 1); });
  return [...counts].map(([word, rows]) => ({ word, rows })).sort((a, b) => b.rows - a.rows);
}

// ── what AI may see of the values ──

export const MOST_WORDS = 20;
const LONGEST_WORD = 30;

/** What a value looks like, without the value: "Al Noor 12" is "Aa Aaaa 99". */
export const shape = (value: string) =>
  value.slice(0, 24).replace(/\p{L}|\p{N}/gu, (c) => (/\p{N}/u.test(c) ? "9" : /[a-z]/.test(c) ? "a" : /[A-Z]/.test(c) ? "A" : "x"));

export const shapes = (values: string[]) => [...new Set(values.slice(0, 50).map(shape))].slice(0, 3);

/** The values of a column nobody has placed yet, only when they are clearly the words of a list: few, short, no digits, much repeated. */
export function listWords(values: string[]): string[] {
  const words = [...new Set(values)];
  return words.length > 0 && words.length <= 12 && values.length >= words.length * 5
    && words.every((w) => w.length <= 20 && !/[\p{N}@]/u.test(w)) ? words : [];
}

export const sendable = (words: string[]) => words.filter((w) => w.length <= LONGEST_WORD).slice(0, MOST_WORDS);

// ── the file for the check ──

/**
 * The file with MyTrade's headers and words. Every row stays where it was, so a problem's row number is the one in the
 * person's own file. column: the import's column by the file column's place in the list, null to leave it out.
 */
export function withOurColumns(table: FileTable, columns: ImportColumn[], column: (number | null)[], meanings: Record<string, string>[]): File {
  const sheet: XLSX.WorkSheet = { ...table.sheet };
  delete sheet["!autofilter"];
  const at = new Map(table.columns.map((c, i) => [c.at, i]));
  Object.keys(sheet).filter((a) => a[0] !== "!").forEach((address) => {
    const { r, c } = XLSX.utils.decode_cell(address);
    const i = at.get(c);
    const to = i === undefined ? null : column[i];
    if (i === undefined || to === null) { delete sheet[address]; return; }
    const cell = { ...(sheet[address] as XLSX.CellObject) };
    // Only the value: a formula may point at a sheet that isn't sent
    delete cell.f;
    delete cell.F;
    delete cell.l;
    if (r === table.headerRow) {
      sheet[address] = { t: "s", v: columns[to].header };
      return;
    }
    const meant = meanings[i]?.[textOf(cell)];
    sheet[address] = meant && columns[to].choices.includes(meant) ? { t: "s", v: meant } : cell;
  });
  const book = XLSX.utils.book_new();
  if (table.book.Workbook?.WBProps?.date1904) book.Workbook = { WBProps: { date1904: true } };
  XLSX.utils.book_append_sheet(book, sheet, "Data");
  const data = XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new File([data], `${table.name.replace(/\.[^.]+$/, "")}.xlsx`, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
