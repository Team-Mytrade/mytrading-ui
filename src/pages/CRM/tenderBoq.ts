import axios from "axios";
import type { Boq, BoqChosen, BoqView } from "../Sales/BoqSections";
import type { BoqSheet } from "../../sales/boqFile";
import { pageRow } from "../../sales/boqPages";

// A tender's BOQ read by the rules of Quote from a request, and our products suggested for it (smart check
// edition.boq-reading, docs/BOQ-READING-DESIGN.md slice 2). Nothing is saved until the person saves the BOQ.

const API = "/v1/api/crm/tenders";
const QUIET = { quiet: true } as object;

export const BOQ_STATE = `${API}/boq-reading`;
export interface BoqState { on: boolean; mostRows: number; mostLines: number }
/** Whether a PDF or photo can be read with AI now; message: why not */
export const BOQ_AI = `${BOQ_STATE}/ai`;
export interface BoqAi { usedThisMonth: number; monthlyLimit: number | null; message: string | null }
export const pagesUrl = (tenderId: number) => `${API}/${tenderId}/boq/pages`;

export interface ProductChoice { id: number; name: string; matchedBy: string }
interface Suggestion { product: ProductChoice | null; choices: ProductChoice[] }

/**
 * What a line of the table carries besides what is saved. key: which line it is while suggestions are on their way; check: the
 * page whose own text doesn't have this quantity (a PDF read with AI), until it is changed or saved.
 */
export interface TenderBoqLine {
  id?: number; section?: string | null; itemCode?: string | null; description: string; unit?: string | null; quantity: number | string;
  productId?: number | null; productName?: string | null; note?: string | null;
  key?: number; choices?: ProductChoice[]; suggested?: "NAME" | "REMEMBERED"; check?: number;
}

export const readSheets = async (tenderId: number, sheets: BoqSheet[]) =>
  (await axios.post<BoqView>(`${API}/${tenderId}/boq/read`, { sheets }, QUIET)).data;

const same = (a?: string | null, b?: string | null) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
let keys = 0;
export const newKey = () => ++keys;

/** The chosen lines in the order of the file. A product matched before stays with the same item, as its price does (TenderService.sameItem). */
export function tenderLines(boq: Boq, chosen: BoqChosen[], before: TenderBoqLine[]): TenderBoqLine[] {
  const several = boq.view.sheets.filter((s) => s.items > 0).length > 1;
  const had = [...before];
  return [...chosen].sort((a, b) => (a.sheet ?? 0) - (b.sheet ?? 0) || a.line.row - b.line.row).map(({ line, sheet, section, why }) => {
    const made: TenderBoqLine = {
      key: newKey(),
      section: (section ?? (several ? boq.view.sheets[sheet ?? 0]?.name : null))?.slice(0, 100) ?? null,
      itemCode: line.item, description: line.description,
      unit: line.unit?.slice(0, 20) ?? (why === "LUMP_SUM" ? "LS" : null),
      // A lump sum is one; "rate only" and a missing quantity are for the person to fill in
      quantity: why && why !== "LUMP_SUM" ? "" : line.quantity,
      note: (line.ditto ?? line.heading)?.slice(0, 500) ?? null,
    };
    const from = pageRow(boq.ai, line.row);
    if (from?.check && !why) made.check = from.page;
    const at = had.findIndex((l) => same(l.itemCode, made.itemCode) && same(l.description, made.description) && same(l.unit, made.unit));
    if (at < 0) return made;
    const [old] = had.splice(at, 1);
    return { ...made, productId: old.productId ?? null };
  });
}

const number = (v: number | string) => (Number(v) > 0 ? Number(v) : null);

/** Our products for these lines, a part at a time; onPart gets each part as it comes. */
export async function suggestProducts(tenderId: number, lines: TenderBoqLine[], most: number, onPart: (found: Map<number, Suggestion>, done: number) => void) {
  for (let at = 0; at < lines.length; at += most) {
    const part = lines.slice(at, at + most);
    const { data } = await axios.post<Suggestion[]>(`${API}/${tenderId}/boq/products`,
      { lines: part.map((l) => ({ description: l.description, quantity: number(l.quantity), heading: l.note || null })) }, QUIET);
    onPart(new Map(part.map((l, i) => [l.key as number, data[i]])), at + part.length);
  }
}

/** After saving: the products chosen now, remembered for the next BOQ. It never stands in the way. */
export async function rememberProducts(tenderId: number, lines: TenderBoqLine[], before: TenderBoqLine[], most: number) {
  const had = new Map(before.filter((l) => l.id != null).map((l) => [l.id, l.productId ?? null]));
  const chosen = lines.filter((l) => l.productId && (l.id == null || had.get(l.id) !== l.productId));
  try {
    for (let at = 0; at < chosen.length; at += most) {
      await axios.post(`${API}/${tenderId}/boq/learn`, {
        lines: chosen.slice(at, at + most).map((l) => ({ description: l.description, quantity: number(l.quantity), heading: l.note || null, productId: l.productId })),
      }, QUIET);
    }
  } catch { /* the BOQ is saved; only the memory is missing */ }
}
