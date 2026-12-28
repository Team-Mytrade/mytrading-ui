import type { BoqColumns, BoqSheet } from "./boqFile";
import type { BoqView } from "../pages/Sales/BoqSections";
import { roundMoney } from "../company/format";

// What a quotation line keeps of the bill of quantities it answers (docs/BOQ-READING-DESIGN.md §12): the client's section and
// item number, printed on the quotation, and which rows of their file it is, so that the file can be filled in with our rates.

/** One row of their file. sheet null: not known (a tender's BOQ). quantity null: a lump sum or "rate only" (why). ours: how much of our unit it is; left out when that isn't known any more. */
export interface BoqRowRef { sheet: string | null; row: number; text: string; quantity: number | null; ours?: number | null; why?: string; columns?: BoqColumns | null }
/** What the lines handed to the quotation form carry; auto: the remark made by itself, not printed beside the section and item */
export interface BoqDraft { section: string | null; item: string | null; auto?: string | null; rows: BoqRowRef[] }
export interface BoqFields { boqSection?: string | null; boqItem?: string | null; boqSource?: string | null }

interface Source { product: number | null; unit: string; auto?: string; rows: BoqRowRef[] }

const MOST_SOURCE = 8000; // as the server allows
const cut = (text: string | null | undefined, most: number) => {
  const tidy = (text ?? "").replace(/\s+/g, " ").trim();
  return tidy.length > most ? `${tidy.slice(0, most - 1)}…` : tidy;
};
export const rowText = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase().slice(0, 60);

export const boqFields = (draft: BoqDraft | null | undefined, product: number | null, unit: string): BoqFields => {
  if (!draft) return {};
  const source: Source = { product, unit, ...(draft.auto ? { auto: draft.auto } : {}), rows: draft.rows };
  const kept = JSON.stringify(source);
  return { boqSection: cut(draft.section, 200) || null, boqItem: cut(draft.item, 100) || null, boqSource: draft.rows.length > 0 && kept.length <= MOST_SOURCE ? kept : null };
};

const sourceOf = (kept: string | null | undefined): Source | null => {
  if (!kept) return null;
  try {
    const source = JSON.parse(kept) as Source;
    return Array.isArray(source?.rows) ? source : null;
  } catch {
    return null;
  }
};

/* ---------------- On the printed quotation ---------------- */

/** The remark, unless it only says the section and item number that are printed anyway */
export const printedRemark = (line: BoqFields & { remarks?: string | null }) =>
  (line.remarks && (line.boqSection || line.boqItem) && sourceOf(line.boqSource)?.auto === line.remarks ? "" : line.remarks ?? "");

export type PrintedRow<T> = { kind: "SECTION"; title: string | null } | { kind: "LINE"; line: T; index: number } | { kind: "SUBTOTAL"; title: string | null; amount: number };

/** The lines under the client's sections. Without sections: the lines as they are. Subtotals only when there are several. */
export const printedRows = <T extends BoqFields>(lines: T[], amount: (line: T) => number): PrintedRow<T>[] => {
  const plain = lines.map((line, index) => ({ kind: "LINE" as const, line, index }));
  if (!lines.some((l) => l.boqSection)) return plain;
  const groups: { title: string | null; rows: typeof plain }[] = [];
  plain.forEach((row) => {
    const title = row.line.boqSection || null;
    if (groups.length === 0 || groups[groups.length - 1].title !== title) groups.push({ title, rows: [] });
    groups[groups.length - 1].rows.push(row);
  });
  return groups.flatMap((g, i): PrintedRow<T>[] => [
    // Lines before the first section need no heading; after one they would look like part of it
    ...(g.title || i > 0 ? [{ kind: "SECTION" as const, title: g.title }] : []),
    ...g.rows,
    ...(groups.length > 1 && (g.title || i > 0) ? [{ kind: "SUBTOTAL" as const, title: g.title, amount: g.rows.reduce((sum, r) => sum + amount(r.line), 0) }] : []),
  ]);
};

/* ---------------- Their file, filled in ---------------- */

export interface QuotedItem extends BoqFields {
  productId?: number | null; productName?: string | null; description?: string | null; uom?: string | null; unitCode?: string | null;
  quantity: number; unitPrice: number; discountAmount?: number | null; additionalDiscount?: number | null;
}
/** quantity null: a lump sum (amount) or "rate only". quoted: the same on the quotation, before rounding. changed: the quantity the quotation has now, when it was changed after. */
export interface Fill { sheet: number; row: number; item: string | null; text: string; quantity: number | null; rate: number; amount: number | null; quoted: number; changed?: number }
export interface NotFilled { name: string; why: string }
export interface FillPlan { fills: Fill[]; left: NotFilled[]; ofFile: number }
/** For a "rate only" row: how much of our unit one of theirs is; null when it isn't sure */
export type UnitFactor = (productId: number, theirUnit: string | null, ourUnit: string) => number | null;

interface Candidate { sheet: number; row: number; item: string | null; section: string | null; text: string; quantity: number | null; unit: string | null; why?: string }

const FILLABLE = ["LUMP_SUM", "RATE_ONLY"];
export const candidates = (view: BoqView): Candidate[] => [
  ...view.sections.flatMap((s) => s.lines.map(({ line }) => ({ sheet: s.sheet, row: line.row, item: line.item, section: s.title, text: line.description, quantity: Number(line.quantity), unit: line.unit }))),
  ...view.notUsed.filter((n) => FILLABLE.includes(n.why)).map((n) => ({
    sheet: n.sheet, row: n.row, item: n.item ?? null, section: n.section, text: n.description ?? n.text, quantity: null, unit: n.unit ?? null, why: n.why })),
];

export const hasBoqRows = (items: BoqFields[] | null | undefined) => !!items?.some((i) => i.boqSource);

/** The columns a person chose when the file was first read: chosen again, so that it is read the same way */
export const withChosenColumns = (sheets: BoqSheet[], items: BoqFields[]): BoqSheet[] => {
  const chosen = new Map<string, BoqColumns>();
  items.forEach((i) => sourceOf(i.boqSource)?.rows.forEach((r) => { if (r.sheet && r.columns) chosen.set(r.sheet, r.columns); }));
  return sheets.map((s) => (chosen.has(s.name) ? { ...s, columns: chosen.get(s.name)! } : s));
};

const same = (a: string | null | undefined, b: string | null | undefined) => cut(a, 200).toLowerCase() === cut(b, 200).toLowerCase();
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/**
 * Which rate goes on which row of their file. Nothing is guessed: a row must be the one that was read (the same place, text
 * and quantity), or the only one that fits; a rate is in their unit and before tax, after the line's own discount.
 */
export const planFill = (items: QuotedItem[], view: BoqView, sheets: { name: string }[], factor: UnitFactor, currency?: string | null): FillPlan => {
  const all = candidates(view);
  const used = new Set<Candidate>();
  const fills: Fill[] = [];
  const left: NotFilled[] = [];
  const find = (ref: BoqRowRef, item: QuotedItem): Candidate | "SEVERAL" | "QUANTITY" | null => {
    const free = all.filter((c) => !used.has(c));
    const fits = (c: Candidate) => (ref.quantity == null ? c.why === ref.why : c.quantity != null && near(c.quantity, ref.quantity));
    const sameText = (c: Candidate) => rowText(c.text) === ref.text;
    const place = free.find((c) => ref.sheet != null && sheets[c.sheet]?.name === ref.sheet && c.row === ref.row && sameText(c));
    if (place) return fits(place) ? place : "QUANTITY";
    const byText = free.filter((c) => fits(c) && sameText(c));
    if (byText.length === 1) return byText[0];
    const byNumber = (byText.length > 1 ? byText : free.filter(fits)).filter((c) => item.boqItem && same(c.item, item.boqItem) && same(c.section, item.boqSection));
    if (byNumber.length === 1) return byNumber[0];
    if (byText.length > 1 || byNumber.length > 1) return "SEVERAL";
    return free.some(sameText) ? "QUANTITY" : null;
  };
  items.forEach((item) => {
    const name = [item.boqItem, item.productName || item.description].filter(Boolean).join(" · ");
    const no = (why: string) => left.push({ name, why });
    const source = sourceOf(item.boqSource);
    if (!source) { no(item.boqItem || item.boqSection ? "It stands for more rows than are kept" : "It isn't from their file"); return; }
    const quantity = Number(item.quantity) || 0;
    const net = Math.max(0, quantity * (Number(item.unitPrice) || 0) - (Number(item.discountAmount) || 0) - (Number(item.additionalDiscount) || 0));
    if (!(quantity > 0) || !(net > 0)) { no("It has no price"); return; }
    const unit = item.unitCode || item.uom || "";
    if (item.productId && !same(unit, source.unit)) { no("Its unit was changed on the quotation"); return; }
    const converted = source.rows.some((r) => r.quantity != null && !(r.ours != null && near(r.ours, r.quantity)));
    if (converted && (item.productId ?? null) !== source.product) { no("Its product was changed on the quotation"); return; }
    const price = net / quantity;
    const expected = source.rows.reduce((sum, r) => sum + (r.quantity == null ? 1 : Number(r.ours) || 0), 0);
    source.rows.forEach((ref) => {
      const row = find(ref, item);
      if (row === "QUANTITY") { no("The quantity in this file is another one"); return; }
      if (row === "SEVERAL") { no("Several rows of the file could be it"); return; }
      if (!row) { no("Its row isn't in this file"); return; }
      let each: number | null;
      let amount: number | null;
      if (row.why === "LUMP_SUM") {
        if (source.rows.length > 1) { no("A lump sum was added up with other rows"); return; }
        each = net;
      } else if (row.why === "RATE_ONLY") {
        const per = item.productId ? factor(item.productId, row.unit, unit) : 1;
        if (per == null) { no("Rate only: their unit isn't surely ours"); return; }
        each = price * per;
      } else {
        if (!(Number(ref.ours) > 0) || !row.quantity) { no("Its unit was changed on the quotation"); return; }
        each = (price * Number(ref.ours)) / row.quantity;
      }
      const rate = Math.round((each + Number.EPSILON) * 1000) / 1000;
      if (!(rate > 0)) { no("Its rate is under 0.001"); return; }
      if (row.why === "LUMP_SUM") amount = rate;
      else amount = row.quantity == null ? null : roundMoney(rate * row.quantity, currency);
      used.add(row);
      const quoted = row.why === "RATE_ONLY" ? 0 : row.why ? net : price * Number(ref.ours);
      const other = row.quantity != null && Math.abs(quantity - expected) > 0.0015;
      fills.push({ sheet: row.sheet, row: row.row, item: row.item, text: row.text, quantity: row.quantity, rate, amount, quoted, ...(other ? { changed: quantity } : {}) });
    });
  });
  fills.sort((a, b) => a.sheet - b.sheet || a.row - b.row);
  return { fills, left, ofFile: all.length };
};
