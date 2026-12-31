import type { PurchaseRecord } from "../Purchase/resource/types";
import { pw } from "./photoWords";

/** What AI read from a photo or a catalogue page (master.product-from-photo), and how it goes into the product form. */
export type Part = "NAME" | "NAME_ARABIC" | "BRAND" | "MODEL" | "BARCODE" | "DESCRIPTION" | "UNIT" | "WEIGHT";
export interface PhotoProduct {
  name: string; nameArabic: string; brand: string; modelNo: string; barcode: string; barcodeMisread: boolean; description: string;
  unit: string | null; weightKg: number | null; price: string; unsure: Part[];
  have: { id: number; code: string; name: string; by: "BARCODE" | "MODEL" | "NAME" } | null;
}

/** The product form opened with one of them. n: another for each opening. picture: a photo of just this product, for its own picture. */
export interface PhotoSeed { n: number; values: PurchaseRecord; note: string; picture: File | null }

const PARTS: Record<Part, string> = {
  NAME: "Name", NAME_ARABIC: "Name in Arabic", BRAND: "Brand", MODEL: "Model No", BARCODE: "Barcode", DESCRIPTION: "Description", UNIT: "Unit", WEIGHT: "Weight",
};

/** What the person has to look at: read badly, or left out because it can't be right. */
export const toCheck = (p: PhotoProduct): string[] => {
  const unsure = p.unsure.map((part) => pw(PARTS[part]));
  return p.barcodeMisread ? [...unsure.filter((u) => u !== pw(PARTS.BARCODE)), pw("Barcode (misread, left empty)")] : unsure;
};

/** As the form keeps them: names and model numbers in capitals. Only what was read, so the form's own starting values stay. */
export const formValues = (p: PhotoProduct, asksArabic: boolean): PurchaseRecord => ({
  productName: p.name.toUpperCase(),
  ...(asksArabic && p.nameArabic ? { nameArabic: p.nameArabic } : {}),
  brand: p.brand, modelNo: p.modelNo.toUpperCase(), barcode: p.barcode, description: p.description,
  ...(p.unit ? { uom: p.unit } : {}),
  ...(p.weightKg ? { weightKg: p.weightKg } : {}),
});