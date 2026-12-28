import axios from "axios";
import { allowsFraction } from "../Purchase/lineNumbers";
import { rowText } from "../../sales/boqLines";

// A won tender's BOQ in the units our products are sold in, before it goes to a quotation: 850 m² of a tile sold in boxes
// is never 850 boxes. The server works out what it can (sales, AskedUnit); the rest is asked (AwardUnits.tsx). The value
// of every line stays as awarded, so its price follows the new quantity.

export interface AwardedLine { id: number; section?: string | null; itemCode?: string | null; description: string; unit?: string | null; quantity: number; productId?: number | null; unitPrice?: number | null }
/** AskedUnit.Fit: SAME, CONVERTED, or ASK when only a person can say how much it is */
export interface Fit {
  state: "SAME" | "CONVERTED" | "ASK"; unitCode: string; quantity: number | null; factor: number | null; asked: string; askedQuantity: number;
  measured: boolean; name: string | null;
}
interface Found { fit: Fit | null; units: string[]; salesUnit: string | null }

export interface UnitRow {
  line: AwardedLine;
  /** Null: a line without a product, or whose product has no unit; or no unit in the BOQ */
  fit: Fit | null;
  units: string[];
  /** What it is quoted in; null leaves it to the quotation form */
  unitCode: string | null;
  /** Typed for "How many m² in 1 BOX?" */
  answer: string;
  /** The quantity in our unit as typed, instead of an answer */
  typed: string;
}

const PART = 500;

export const readUnits = async (lines: AwardedLine[]): Promise<UnitRow[]> => {
  const ours = lines.filter((l) => l.productId);
  const found = new Map<number, Found>();
  for (let i = 0; i < ours.length; i += PART) {
    const part = ours.slice(i, i + PART);
    const { data } = await axios.post<Found[]>("/v1/api/sales/quotations/from-request/units",
      { lines: part.map((l) => ({ productId: l.productId, unitAsked: l.unit || null, quantityAsked: l.quantity })) }, { quiet: true } as object);
    part.forEach((l, k) => found.set(l.id, data[k]));
  }
  return lines.map((line) => {
    const f = found.get(line.id);
    return { line, fit: f?.fit ?? null, units: f?.units ?? [], unitCode: f?.fit?.unitCode ?? f?.salesUnit ?? null, answer: "", typed: "" };
  });
};

/** Things sold whole are rounded up, as the server does */
const roundedUp = (n: number, unit: string) => {
  const exact = Math.round(n * 1e6) / 1e6;
  return allowsFraction(unit) ? Math.max(0.001, Math.round(exact * 1000) / 1000) : Math.max(1, Math.ceil(exact));
};

/** The quantity in our unit before rounding, when it is worked out */
export const exactQuantity = (r: UnitRow): number | null => {
  if (!r.fit || r.typed) return null;
  if (r.fit.state !== "ASK") return r.fit.askedQuantity * (Number(r.fit.factor) || 1);
  const answer = Number(r.answer);
  return answer > 0 ? (r.fit.measured ? r.fit.askedQuantity / answer : r.fit.askedQuantity * answer) : null;
};

/** The quantity it is quoted at; null while it is asked */
export const quotedQuantity = (r: UnitRow): number | null => {
  if (!r.fit) return r.line.quantity;
  if (r.fit.state !== "ASK") return Number(r.fit.quantity);
  if (r.typed) return Number(r.typed) > 0 ? roundedUp(Number(r.typed), r.unitCode ?? "") : null;
  const exact = exactQuantity(r);
  return exact == null ? null : roundedUp(exact, r.unitCode ?? "");
};

/** To look at before it goes to the quotation: asked, converted, rounded, or without a unit in the BOQ */
export const toShow = (r: UnitRow) => (r.fit
  ? r.fit.state !== "SAME" || Number(r.fit.quantity) !== r.line.quantity
  : r.units.length > 0 && !r.line.unit?.trim());

const changed = (r: UnitRow) => r.fit != null && toShow(r);
const cents = (n: number, decimals: number) => Math.round((n + Number.EPSILON) * 10 ** decimals) / 10 ** decimals;

/** Awarded: the line's value stays, so 850 m² at 100 is 591 boxes at 143.824. Three decimals, as quotations keep. */
export const quotedPrice = (r: UnitRow): number | null => {
  const quantity = quotedQuantity(r);
  const price = r.line.unitPrice;
  if (price == null || !quantity || !changed(r)) return price ?? null;
  return cents((price * r.line.quantity) / quantity, 3);
};

/** What the lines add up to, as awarded and as they will be quoted */
export const totals = (rows: UnitRow[], decimals: number) => {
  let awarded = 0, quoted = 0;
  rows.forEach((r) => {
    awarded += cents((r.line.unitPrice ?? 0) * r.line.quantity, decimals);
    quoted += cents((quotedPrice(r) ?? 0) * (quotedQuantity(r) ?? 0), decimals);
  });
  return { awarded: cents(awarded, decimals), quoted: cents(quoted, decimals) };
};

/** One answer goes for every line of the same product, BOQ unit and our unit */
export const answerAll = (rows: UnitRow[], one: UnitRow, answer: string) => rows.map((r) => (r === one
  || (r.fit?.state === "ASK" && r.line.productId === one.line.productId && r.unitCode === one.unitCode && r.fit.asked.trim().toLowerCase() === one.fit?.asked.trim().toLowerCase())
  ? { ...r, answer, typed: "" } : r));

/** sections: the client's sections and item numbers go along, to be printed (smart check edition.boq-reading) */
export const quotationLines = (rows: UnitRow[], sections = false) => rows.map((r) => {
  const l = r.line;
  const moved = changed(r);
  return {
    productId: l.productId ?? null, name: l.description, quantity: quotedQuantity(r) ?? l.quantity, unitCode: l.productId ? r.unitCode : null,
    unitPrice: quotedPrice(r) ?? 0, fixedPrice: true,
    // The client's own quantity stays on the line when ours is another
    remarks: (moved ? [l.itemCode, `${l.quantity} ${l.unit}`, l.description] : [l.itemCode, l.productId ? l.description : null, l.unit]).filter(Boolean).join(" · ").slice(0, 250),
    ...(sections && (l.section?.trim() || l.itemCode?.trim()) ? { boq: {
      section: l.section ?? null, item: l.itemCode ?? null,
      // Where it stood in their file isn't kept by a tender: found again by its text, number and quantity
      rows: [{ sheet: null, row: 0, text: rowText(l.description), quantity: l.quantity, ours: quotedQuantity(r) ?? l.quantity }],
    } } : {}),
  };
});
