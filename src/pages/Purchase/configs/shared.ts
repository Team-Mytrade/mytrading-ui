import { formatDate } from "../../../company/format";
import type { SelectOption } from "../resource/types";

export const PURCHASE = "/v1/api/purchase";
// Products live in the product catalogue; the purchase service has none
export const PRODUCTS = "/v1/api/common/products";

/**
 * Any date the API returns → "YYYY-MM-DD" or "" if empty.
 * Handles "2026-10-22", "2026-10-22T00:00:00", [2026, 10, 22] (Java LocalDate as array)
 * and "22-10-2026" / "22/10/2026".
 */
export const dateOnly = (value: unknown): string => {
  if (value == null || value === "") return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  if (Array.isArray(value) && value.length >= 3) {
    const [year, month, day] = value.map(Number);
    return `${year}-${pad(month)}-${pad(day)}`;
  }
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const dayFirst = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2]}-${dayFirst[1]}`;
  return "";
};

/** A date column's text, in the company's format. Sort these columns by dateOnly. */
export const dateText = (value: unknown) => formatDate(dateOnly(value), "--");

/** Catalogue products as the line items editor takes them, each with its own units. */
export const lineItemProducts = (options: SelectOption[] = []) =>
  options.map(({ value, label, raw }) => ({
    id: value,
    productName: label,
    uom: String(raw?.uom || "PIECES"),
    categoryId: raw?.productCategory?.id ?? raw?.category?.id ?? raw?.categoryId ?? "",
    units: Array.isArray(raw?.units) ? raw.units : null,
    purchaseUnit: raw?.purchaseUnit ?? null,
  }));
