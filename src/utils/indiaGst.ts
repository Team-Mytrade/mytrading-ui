// India's GST on papers that aren't invoices yet (quotation, order, purchase order, challan; TAX-3, backlog 9.2.1). Same
// rules as the invoice service (GstSplit, GstStates): the invoice is what counts, this shows what it will be.
export interface GstAddress {
  addressLine1?: string | null;
  addressLine2?: string | null;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
}
export interface GstCompany { taxRegime?: string; gstin?: string | null; state?: string | null }
export interface GstPlaceOfSupply { code: string; name: string; interState: boolean; stateTax: "SGST" | "UTGST" }

const OTHER_COUNTRY = "96";
const STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi",
  "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh",
  "23": "Madhya Pradesh", "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands", "36": "Telangana",
  "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other Territory", "96": "Other Country",
};
const UTGST = ["04", "26", "31", "35", "38", "97"];
const key = (text: string) => text.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
// As people also write them: old names, the postal letters, the codes the portal replaced
const ALSO: Record<string, string> = {
  jk: "01", hp: "02", pb: "03", ch: "04", uk: "05", uttaranchal: "05", hr: "06", dl: "07", newdelhi: "07", nctofdelhi: "07", delhincr: "07", rj: "08",
  up: "09", br: "10", sk: "11", ar: "12", nl: "13", mn: "14", mz: "15", tr: "16", ml: "17", as: "18", wb: "19", jh: "20", orissa: "21", or: "21",
  od: "21", chattisgarh: "22", cg: "22", mp: "23", gj: "24", damananddiu: "26", dadraandnagarhaveli: "26", dn: "26", dd: "26", dh: "26", mh: "27",
  ka: "29", ga: "30", ld: "31", kl: "32", tn: "33", pondicherry: "34", py: "34", andamanandnicobar: "35", an: "35", tg: "36", ts: "36", ap: "37",
  la: "38", "25": "26", "28": "37",
};
const CODES: Record<string, string> = { ...Object.fromEntries(Object.entries(STATES).map(([code, name]) => [key(name), code])), ...ALSO };

const codeOfState = (state?: string | null): string | null => {
  const k = key(state ?? "");
  return !k ? null : STATES[k] ? k : CODES[k] ?? null;
};
const codeOfGstin = (gstin?: string | null): string | null => {
  const text = (gstin ?? "").trim().toUpperCase();
  if (!/^\d{2}[A-Z0-9]{13}$/.test(text)) return null;
  const code = text.slice(0, 2);
  return STATES[code] && code !== OTHER_COUNTRY ? code : CODES[code] ?? null;
};
const foreign = (country?: string | null) => !!country?.trim() && !["india", "in", "ind", "bharat"].includes(country.trim().toLowerCase());
const given = (a?: GstAddress | null) =>
  a && [a.addressLine1, a.addressLine2, a.street, a.city, a.state, a.postalCode].some((v) => v?.trim()) ? a : null;
const stateOf = (a?: GstAddress | null) => (!a || foreign(a.country) ? null : codeOfState(a.state));
const ownState = (company: GstCompany) => codeOfGstin(company.gstin) ?? codeOfState(company.state);
const place = (code: string | null, own: string | null): GstPlaceOfSupply | null => {
  if (!code || (!own && code !== OTHER_COUNTRY)) return null;
  return { code, name: STATES[code], interState: code === OTHER_COUNTRY || code !== own, stateTax: UTGST.includes(code) ? "UTGST" : "SGST" };
};

/** A sale's place of supply; null when the company isn't under GST or a state isn't known. */
export function gstPlaceOfSale(company: GstCompany | null | undefined,
  sale: { shipping?: GstAddress | null; billing?: GstAddress | null; gstin?: string | null; servicesOnly?: boolean }): GstPlaceOfSupply | null {
  if (company?.taxRegime !== "GST") return null;
  const own = ownState(company);
  const ship = given(sale.shipping);
  const bill = given(sale.billing);
  const to = sale.servicesOnly ? bill ?? ship : ship ?? bill;
  const registered = codeOfGstin(sale.gstin);
  if (sale.servicesOnly && registered) return place(registered, own);
  return place(stateOf(to) ?? (to && foreign(to.country) ? OTHER_COUNTRY : registered ?? (to ? null : own)), own);
}

/** A purchase: CGST and SGST from a vendor in the company's state, IGST from another or abroad; null when not known. */
export function gstPlaceOfPurchase(company: GstCompany | null | undefined,
  vendor: { gstNumber?: string | null; state?: string | null; country?: string | null } | null | undefined): GstPlaceOfSupply | null {
  if (company?.taxRegime !== "GST" || !vendor) return null;
  const own = ownState(company);
  const supplier = codeOfGstin(vendor.gstNumber) ?? (foreign(vendor.country) ? OTHER_COUNTRY : codeOfState(vendor.state));
  const p = place(supplier, own);
  return p && own ? { ...p, stateTax: UTGST.includes(own) ? "UTGST" : "SGST" } : p;
}

/**
 * The tax by kind as rows of a totals table. Divided line by line when the lines' tax adds up to the total (as the
 * invoice is), else as a whole; the state's half takes what rounding leaves.
 */
export function gstRows(at: GstPlaceOfSupply | null, total: number, lineTaxes: number[] = []): [string, number][] | null {
  const cents = Math.round(Number(total || 0) * 100);
  if (!at || cents === 0) return null;
  if (at.interState) return [["IGST", cents / 100]];
  const lines = lineTaxes.map((tax) => Math.round(Number(tax || 0) * 100));
  const parts = lines.length && lines.reduce((s, l) => s + l, 0) === cents ? lines : [cents];
  const central = parts.reduce((s, l) => s + Math.round(l / 2), 0);
  return [["CGST", central / 100], [at.stateTax, (cents - central) / 100]];
}

export const placeLabel = (at: GstPlaceOfSupply) => `${at.name} (${at.code})`;