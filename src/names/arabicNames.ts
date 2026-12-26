import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import { payrollRegionOf } from "../company/payrollRegion";
import { arabicAddressLine, type ArabicAddress } from "../company/regionalAddress";

/**
 * Names in Arabic of the company's customers, vendors and products (COM-1, backlog 9.3.12). Lists and pickers show the
 * usual name; typing in Arabic finds the record by its Arabic name too, on every page, without each service sending it.
 * The names are read once, the first time Arabic is typed or a document is printed.
 */
interface Named {
  id: number;
  name: string;
  nameArabic: string;
}

interface UsualAddress {
  addressLine1?: string | null;
  addressLine2?: string | null;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

/** COM-1c: a customer's address that has details in Arabic, with the usual ones to know it by. */
interface Place extends UsualAddress, ArabicAddress {
  customerId: number;
  customerName: string;
}

export interface ArabicNames {
  customers: Named[];
  vendors: Named[];
  products: Named[];
  customerAddresses: Place[];
}

const API = "/v1/api/common/arabic-names";
const NONE: ArabicNames = { customers: [], vendors: [], products: [], customerAddresses: [] };
/** Names other people add are picked up after this long. */
const KEEP_MS = 10 * 60 * 1000;
/** More matches than this means one or two letters were typed: then only whole names are compared, to stay quick. */
const MOST_WITHIN = 300;

/** Whether forms ask for names in Arabic: companies in the Gulf (a saved name is always shown). */
export const asksArabicNames = (country?: string | null): boolean => payrollRegionOf(country) === "GCC";

export const hasArabic = (text: string): boolean => /[\u0600-\u06FF]/.test(text);

/** Spellings people mix up are the same: hamza on alef, ta marbuta, alef maqsura, vowel marks, tatweel, Arabic digits. */
export const foldArabic = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[آأإ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

let kept: Promise<ArabicNames> | null = null;
let keptFor = "";
let keptAt = 0;

/** The names; none when they can't be read (also for a visitor who isn't signed in). */
export const loadArabicNames = (): Promise<ArabicNames> => {
  const token = localStorage.getItem("accessToken");
  if (!token) return Promise.resolve(NONE);
  // Another company chosen, or someone else signed in, has other names
  const now = `${token}|${localStorage.getItem("selectedTenantId") ?? ""}`;
  if (!kept || keptFor !== now || Date.now() - keptAt > KEEP_MS) {
    keptFor = now;
    keptAt = Date.now();
    const asked = axios
      .get<ArabicNames>(API, { quiet: true, skipSessionExpiredHandling: true } as object)
      .then(({ data }) => ({
        customers: data?.customers ?? [], vendors: data?.vendors ?? [], products: data?.products ?? [], customerAddresses: data?.customerAddresses ?? [],
      }))
      .catch(() => {
        if (kept === asked) kept = null;
        return NONE;
      });
    kept = asked;
  }
  return kept;
};

/** After a customer, vendor or product is saved. */
export const forgetArabicNames = (): void => {
  kept = null;
};

/** The names once Arabic is typed; null until then (nothing is read for other searches). */
export const useArabicNames = (typed: string): ArabicNames | null => {
  const [names, setNames] = useState<ArabicNames | null>(null);
  const arabic = hasArabic(typed);
  useEffect(() => {
    if (!arabic) return undefined;
    let live = true;
    void loadArabicNames().then((found) => {
      if (live) setNames(found);
    });
    return () => {
      live = false;
    };
  }, [arabic, typed]);
  return names;
};

type Matcher = (...texts: unknown[]) => boolean;

/** Whether one of the texts holds what was typed, or the usual name of a record whose Arabic name holds it. */
export const textMatcher = (typed: string, names: ArabicNames | null): Matcher => {
  const term = typed.trim().toLowerCase();
  if (!term) return () => true;
  const plain = (text: unknown) => String(text ?? "").toLowerCase();
  if (!hasArabic(term)) return (...texts) => texts.some((text) => plain(text).includes(term));
  const folded = foldArabic(term);
  const usual = new Set<string>();
  if (names) {
    for (const record of [...names.customers, ...names.vendors, ...names.products]) {
      if (record.name && foldArabic(record.nameArabic).includes(folded)) usual.add(record.name.trim().toLowerCase());
    }
  }
  const within = usual.size <= MOST_WITHIN ? [...usual].filter((name) => name.length > 2) : [];
  return (...texts) =>
    texts.some((text) => {
      const own = plain(text);
      return own !== "" && (foldArabic(own).includes(folded) || usual.has(own) || within.some((name) => own.includes(name)));
    });
};

/** For a page that filters its own rows: `const matches = useTextMatch(search)`, then `rows.filter((r) => matches(r.name, r.code))`. */
export const useTextMatch = (typed: string): Matcher => {
  const names = useArabicNames(typed);
  return useMemo(() => textMatcher(typed, names), [typed, names]);
};

export interface ArabicNameFinder {
  /** For a document that knows the customer only by name; "" when two customers share it. */
  customerCalled: (name?: string | null) => string;
  customer: (id: unknown, name?: string | null) => string;
  vendor: (id: unknown, name?: string | null) => string;
  product: (id: unknown, name?: string | null) => string;
  /**
   * COM-1c: a customer's address in Arabic on one line, for the address written on a document (its parts, or the whole
   * as one text). "" unless it is one of the customer's own: a document has a copy, which may have been typed differently.
   */
  customerAddress: (id: unknown, name: string | null | undefined, written?: UsualAddress | string | null) => string;
}

/** The same words, whatever the capitals, spaces and punctuation. */
const words = (...texts: (string | null | undefined)[]): string =>
  texts.filter(Boolean).join(" ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const placeFinder = (places: Place[]): ArabicNameFinder["customerAddress"] => (id, name, written) => {
  if (!written) return "";
  const theirs = places.filter((p) => (id == null || id === "" ? p.customerName.trim() === (name ?? "").trim() : String(p.customerId) === String(id)));
  const same = (p: Place) =>
    typeof written === "string"
      ? words(written) === words(p.addressLine1, p.addressLine2, p.city, p.state, p.postalCode, p.country)
      : words(p.addressLine1) === words(written.addressLine1, written.street) && words(p.addressLine2) === words(written.addressLine2)
        && words(p.city) === words(written.city) && words(p.postalCode) === words(written.postalCode);
  return arabicAddressLine(theirs.find((p) => words(p.addressLine1) !== "" && same(p)));
};

const finder = (records: Named[]) => {
  const byId = new Map(records.map((record) => [String(record.id), record.nameArabic.trim()]));
  // Nothing when the document's own name is already the Arabic one: it would be printed twice
  return (id: unknown, name?: string | null) => {
    const found = id == null || id === "" ? "" : byId.get(String(id)) ?? "";
    return found && found !== (name ?? "").trim() ? found : "";
  };
};

const byName = (records: Named[]) => (name?: string | null) => {
  const wanted = (name ?? "").trim();
  const found = wanted ? records.filter((record) => (record.name ?? "").trim() === wanted) : [];
  return found.length === 1 && found[0].nameArabic.trim() !== wanted ? found[0].nameArabic.trim() : "";
};

/** For documents made in the browser: the Arabic name to print under a name, or "" when there is none. */
export const arabicNameFinder = async (): Promise<ArabicNameFinder> => {
  const names = await loadArabicNames();
  return {
    customerCalled: byName(names.customers), customer: finder(names.customers), vendor: finder(names.vendors), product: finder(names.products),
    customerAddress: placeFinder(names.customerAddresses),
  };
};

/** A name (or an address) with the Arabic one on the line under it. */
export const withArabic = (name: string, arabic: string): string => (arabic ? `${name}\n${arabic}` : name);
