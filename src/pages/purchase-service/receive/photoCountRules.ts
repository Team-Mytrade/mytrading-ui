// What AI counted on a photo of a delivery, put into the quantities of a goods receipt (inventory.photo-receiving).

/** An order line as the receipt has it. left: still to come, less what is entered already. factor: pieces in one of unit. */
export interface CountLine { id: number; name: string; code: string; unit: string; factor: number; left: number }

/** Goods of one kind on the photo, as the server answers. each: pieces in one, when the print says so. */
export interface Seen {
  lineId: number | null;
  seen: string;
  kind: "CARTON" | "BAG" | "DRUM" | "PIECE" | "OTHER";
  count: number;
  each: number | null;
  damaged: number;
  sure: boolean;
  hidden: boolean;
  how: string;
}

/** A row the person checks: which line it is, how many in the line's unit, and whether it goes on the receipt. */
export interface CountRow { key: number; seen: Seen; lineId: number | null; quantity: string; use: boolean }

// A line bought by one of these holds one packing in each, also when the product doesn't say how many pieces that is
const PACKINGS = new Set(["CARTON", "CARTONS", "CTN", "CTNS", "BOX", "BOXES", "CASE", "CASES", "CRATE", "BAG", "BAGS", "SACK", "DRUM", "DRUMS", "PACK", "PACKS", "PKT", "BUNDLE"]);

/** The count in the line's unit, or null when the photo doesn't tell: 12 cartons are not 12 pieces. */
export const inUnit = (seen: Seen, line: CountLine): number | null => {
  const factor = line.factor > 0 ? line.factor : 1;
  const packed = factor > 1 || PACKINGS.has(line.unit.trim().toUpperCase());
  if (seen.kind === "PIECE") {
    if (factor === 1 && packed) return null;
    return Number.isInteger(seen.count / factor) ? seen.count / factor : null;
  }
  // The line's own pack: how many pieces one holds only matters when the print says something else
  if (seen.each === null || (factor === 1 && packed)) return packed ? seen.count : null;
  const quantity = (seen.count * seen.each) / factor;
  return Number.isInteger(quantity) ? quantity : null;
};

export const rowsOf = (goods: Seen[], lines: CountLine[]): CountRow[] =>
  goods.map((seen, key) => {
    const line = lines.find((l) => l.id === seen.lineId);
    const quantity = line ? inUnit(seen, line) : null;
    return { key, seen, lineId: line?.id ?? null, quantity: quantity === null ? "" : String(quantity), use: !!line && quantity !== null && seen.sure };
  });

/** The person says which line it is. */
export const withLine = (row: CountRow, line: CountLine | undefined): CountRow => {
  const quantity = line ? inUnit(row.seen, line) : null;
  return { ...row, lineId: line?.id ?? null, quantity: quantity === null ? "" : String(quantity), use: quantity !== null };
};

const wholeAbove0 = (text: string) => /^\d{1,9}$/.test(text.trim()) && Number(text) > 0;
export const withQuantity = (row: CountRow, quantity: string): CountRow => ({ ...row, quantity, use: row.lineId !== null && wholeAbove0(quantity) });
export const canUse = (row: CountRow) => row.lineId !== null && wholeAbove0(row.quantity);

/** What goes on the receipt: by line, all its ticked rows together. */
export const totals = (rows: CountRow[]): Map<number, number> => {
  const sum = new Map<number, number>();
  rows.filter((r) => r.use && canUse(r)).forEach((r) => sum.set(r.lineId as number, (sum.get(r.lineId as number) ?? 0) + Number(r.quantity)));
  return sum;
};

export const over = (rows: CountRow[], lines: CountLine[]): CountLine[] => {
  const sum = totals(rows);
  return lines.filter((l) => (sum.get(l.id) ?? 0) > l.left);
};

/** Lines with goods to come that nothing on the photo was put to. */
export const notSeen = (rows: CountRow[], lines: CountLine[]): CountLine[] => lines.filter((l) => l.left > 0 && !rows.some((r) => r.lineId === l.id));
