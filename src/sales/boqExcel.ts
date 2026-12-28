// Our rates written into the client's own Excel (docs/BOQ-READING-DESIGN.md §12). Only the cells of the rates and amounts are
// changed, inside the file: formatting, formulas, pictures, other sheets and macros stay as they were.

/** Columns from 0. quantity null or a rate without a quantity: the amount is written as a number. */
export interface CellFill { row: number; rate: number; amount: number | null; formula: boolean }
export interface SheetFill { sheet: string; rate: number | null; amount: number | null; quantity: number | null; cells: CellFill[] }
/** why: HAS_RATE (a rate is there already), FORMULA, MERGED */
export interface FillProblem { sheet: string; row: number; why: "HAS_RATE" | "FORMULA" | "MERGED" }
export interface Filled { bytes: Uint8Array; written: number; problems: FillProblem[]; amountsLeft: number }

export class BoqFillError extends Error {}
export const canBeFilled = (name: string) => /\.(xlsx|xlsm)$/i.test(name);

export const columnLetter = (c: number): string => (c >= 26 ? columnLetter(Math.floor(c / 26) - 1) : "") + String.fromCharCode(65 + (c % 26));
const columnOf = (ref: string) => [...ref.replace(/[^A-Za-z]/g, "").toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

const parse = (xml: string) => {
  const doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, ""), "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) throw new BoqFillError("The file couldn't be filled in. Save it again in Excel and try once more.");
  return doc;
};
const written = (doc: Document) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${new XMLSerializer().serializeToString(doc.documentElement)}`;
const children = (node: Element, name: string) => Array.from(node.children).filter((c) => c.localName === name);
const child = (node: Element, name: string): Element | undefined => children(node, name)[0];
const make = (like: Element, name: string) => like.ownerDocument.createElementNS(like.namespaceURI, like.prefix ? `${like.prefix}:${name}` : name);

/** What stands between the sheets and the calculation settings, in the order Excel wants */
const BEFORE_CALC = ["fileVersion", "fileSharing", "workbookPr", "workbookProtection", "bookViews", "sheets", "functionGroups", "externalReferences", "definedNames"];

interface Merge { top: number; left: number; bottom: number; right: number }

const fillSheet = (doc: Document, ask: SheetFill, overwrite: boolean, problems: FillProblem[]) => {
  const root = doc.documentElement;
  const data = child(root, "sheetData");
  if (!data) return { written: 0, amountsLeft: ask.cells.length };
  const locked = !!child(root, "sheetProtection");
  const merges: Merge[] = children(child(root, "mergeCells") ?? root, "mergeCell").map((m) => {
    const [from, to] = (m.getAttribute("ref") ?? "A1").split(":");
    const row = (ref: string) => Number(ref.replace(/\D/g, ""));
    return { top: row(from), left: columnOf(from), bottom: row(to ?? from), right: columnOf(to ?? from) };
  });
  const covered = (r: number, c: number) => merges.some((m) => r >= m.top && r <= m.bottom && c >= m.left && c <= m.right && !(r === m.top && c === m.left));
  const columnStyle = (c: number) => children(child(root, "cols") ?? root, "col")
    .find((col) => Number(col.getAttribute("min")) <= c + 1 && Number(col.getAttribute("max")) >= c + 1)?.getAttribute("style") ?? null;
  // Rows and cells may leave out where they are: then they follow the one before
  const rows = new Map<number, Element>();
  let at = 0;
  children(data, "row").forEach((row) => { at = Number(row.getAttribute("r")) || at + 1; rows.set(at, row); });
  let inserted = false;
  const cellsOf = (row: Element) => {
    let column = -1;
    return children(row, "c").map((cell) => {
      const ref = cell.getAttribute("r");
      column = ref ? columnOf(ref) : column + 1;
      return { cell, column };
    });
  };
  const cellAt = (r: number, c: number) => {
    const row = rows.get(r);
    return row && cellsOf(row).find((x) => x.column === c)?.cell;
  };
  const has = (cell: Element | undefined, name: string) => !!cell && !!child(cell, name);
  const shown = (cell: Element | undefined) => {
    if (!cell) return "";
    if (cell.getAttribute("t") === "inlineStr") return child(cell, "is")?.textContent?.trim() ?? "";
    return child(cell, "v")?.textContent?.trim() ?? "";
  };
  const empty = (cell: Element | undefined) => {
    const value = shown(cell);
    return value === "" || (cell?.getAttribute("t") !== "s" && Number(value) === 0);
  };
  const put = (r: number, c: number, value: number, formula?: string) => {
    const row = rows.get(r)!;
    let cell = cellAt(r, c);
    if (!cell) {
      cell = make(row, "c");
      cell.setAttribute("r", `${columnLetter(c)}${r}`);
      const style = (row.getAttribute("customFormat") && row.getAttribute("s")) || columnStyle(c);
      if (style) cell.setAttribute("s", style);
      const list = cellsOf(row);
      // Cells without their own place would move when one comes between them
      list.forEach((x) => { if (!x.cell.getAttribute("r")) x.cell.setAttribute("r", `${columnLetter(x.column)}${r}`); });
      const next = list.find((x) => x.column > c)?.cell ?? child(row, "extLst") ?? null;
      row.insertBefore(cell, next);
      row.removeAttribute("spans");
      inserted = true;
    }
    cell.removeAttribute("t");
    ["f", "v", "is"].forEach((name) => children(cell!, name).forEach((n) => n.remove()));
    const first = cell.firstChild;
    if (formula) { const f = make(cell, "f"); f.textContent = formula; cell.insertBefore(f, first); }
    const v = make(cell, "v");
    v.textContent = String(value);
    cell.insertBefore(v, first);
  };
  let count = 0;
  let amountsLeft = 0;
  ask.cells.forEach((fill) => {
    const refuse = (why: FillProblem["why"]) => { problems.push({ sheet: ask.sheet, row: fill.row, why }); };
    if (!rows.has(fill.row)) return refuse("MERGED");
    // The column that says the price: the rate, or the amount in a file without rates
    const main = ask.rate ?? ask.amount;
    if (main == null) return undefined;
    const value = ask.rate != null ? fill.rate : fill.amount;
    if (value == null) return refuse("HAS_RATE");
    const target = cellAt(fill.row, main);
    if (covered(fill.row, main)) return refuse("MERGED");
    if (has(target, "f")) return refuse("FORMULA");
    if (!empty(target) && !overwrite) return refuse("HAS_RATE");
    put(fill.row, main, value);
    count++;
    if (ask.rate == null || ask.amount == null || ask.amount === ask.rate || fill.amount == null) return undefined;
    const money = cellAt(fill.row, ask.amount);
    if (has(money, "f")) return undefined; // works itself out when the file is opened
    if (locked || covered(fill.row, ask.amount) || (!empty(money) && !overwrite)) { amountsLeft++; return undefined; }
    const asked = ask.quantity == null ? undefined : cellAt(fill.row, ask.quantity);
    const number = !!asked && ["", "n"].includes(asked.getAttribute("t") ?? "") && shown(asked) !== "" && Number.isFinite(Number(shown(asked)));
    put(fill.row, ask.amount, fill.amount, fill.formula && number && ask.quantity != null
      ? `${columnLetter(ask.quantity)}${fill.row}*${columnLetter(ask.rate)}${fill.row}` : undefined);
    return undefined;
  });
  if (inserted) child(root, "dimension")?.remove(); // optional, and may be too small now
  return { written: count, amountsLeft };
};

export async function fillWorkbook(bytes: ArrayBuffer, asks: SheetFill[], overwrite: boolean): Promise<Filled> {
  const { CFB } = await import("xlsx");
  const broken = () => new BoqFillError("The file couldn't be filled in. Save it again in Excel and try once more.");
  let zip: ReturnType<typeof CFB.read>;
  try {
    zip = CFB.read(new Uint8Array(bytes), { type: "buffer" });
  } catch {
    throw broken();
  }
  const root = zip.FullPaths[0];
  const names = zip.FullPaths.map((p: string) => p.slice(root.length));
  // The names inside are written back in plain letters only: anything else would lose its part
  if (names.some((n: string) => [...n].some((ch) => ch.charCodeAt(0) > 127))) throw broken();
  const entry = (path: string) => {
    const i = names.findIndex((n: string) => n.toLowerCase() === path.toLowerCase());
    return i < 0 ? undefined : zip.FileIndex[i];
  };
  const text = (path: string) => {
    const found = entry(path);
    if (!found) throw broken();
    return new TextDecoder("utf-8").decode(new Uint8Array(found.content as unknown as ArrayLike<number>));
  };
  const save = (path: string, xml: string) => {
    const found = entry(path)!;
    const content = new TextEncoder().encode(xml);
    (found as { content: unknown }).content = content;
    found.size = content.length;
  };
  const resolve = (base: string, target: string) => {
    const parts = target.startsWith("/") ? [] : base.split("/").slice(0, -1);
    target.split("/").forEach((p) => { if (p === "..") parts.pop(); else if (p && p !== ".") parts.push(p); });
    return parts.join("/");
  };
  const relations = (path: string) => Array.from(parse(text(path)).documentElement.children)
    .map((r) => ({ id: r.getAttribute("Id"), type: r.getAttribute("Type") ?? "", target: r.getAttribute("Target") ?? "" }));

  const bookPath = resolve("", relations("_rels/.rels").find((r) => r.type.endsWith("/officeDocument"))?.target ?? "xl/workbook.xml");
  const folder = bookPath.split("/").slice(0, -1).join("/");
  const file = bookPath.split("/").pop()!;
  const book = parse(text(bookPath));
  const links = relations(`${folder ? `${folder}/` : ""}_rels/${file}.rels`);
  const sheets = children(child(book.documentElement, "sheets") ?? book.documentElement, "sheet");

  const problems: FillProblem[] = [];
  let count = 0;
  let amountsLeft = 0;
  asks.forEach((ask) => {
    const sheet = sheets.find((s) => s.getAttribute("name") === ask.sheet);
    const id = sheet && Array.from(sheet.attributes).find((a) => a.localName === "id" && a.prefix)?.value;
    const link = links.find((l) => l.id === id);
    if (!link) throw broken();
    const path = resolve(bookPath, link.target);
    const doc = parse(text(path));
    const done = fillSheet(doc, ask, overwrite, problems);
    count += done.written;
    amountsLeft += done.amountsLeft;
    if (done.written > 0) save(path, written(doc));
  });
  // Totals and amounts are worked out again when the file is opened
  const top = book.documentElement;
  let calc = child(top, "calcPr");
  if (!calc) {
    calc = make(top, "calcPr");
    const before = Array.from(top.children).filter((c) => BEFORE_CALC.includes(c.localName)).pop();
    top.insertBefore(calc, before ? before.nextSibling : top.firstChild);
  }
  calc.setAttribute("fullCalcOnLoad", "1");
  save(bookPath, written(book));
  const out = CFB.write(zip, { fileType: "zip", type: "buffer", compression: true } as Parameters<typeof CFB.write>[1]) as unknown as ArrayLike<number>;
  return { bytes: Uint8Array.from(out), written: count, problems, amountsLeft };
}
