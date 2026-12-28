import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";

/** Units that can be measured in parts (2.5 KG). Everything else is counted in whole numbers. */
const FRACTION_UOMS = ["KG", "KILOGRAM", "GRAM", "G", "LITER", "LITRE", "L", "ML", "METER", "METRE", "M"];
export const allowsFraction = (uom: string) => FRACTION_UOMS.includes(String(uom || "").toUpperCase());

export const QUANTITY_DECIMALS = 3;

/** Biggest number accepted in any box (stops typos like 10000000000). */
const MAX_VALUE = 99999999;

const toNumber = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Whether a number has more digits after the dot than `decimals`. */
const tooManyDecimals = (value: number, decimals: number) =>
  Math.abs(value * 10 ** decimals - Math.round(value * 10 ** decimals)) > 1e-6;

/** What is wrong with a number as entered, or null. */
export const numberProblem = (value: unknown, decimals?: number): string | null => {
  const number = toNumber(value);
  if (number < 0) return t("Can't be negative");
  if (number > MAX_VALUE) return t("At most {max}", { max: formatNumber(MAX_VALUE) });
  if (decimals !== undefined && tooManyDecimals(number, decimals)) return t("At most {count} decimals", { count: decimals });
  return null;
};

/** What is wrong with a line's quantity in its unit, or null. The box shows it and the forms refuse to save it. */
export const quantityProblem = (value: unknown, uom: string): string | null => {
  const quantity = toNumber(value);
  if (uom && quantity >= 0 && !allowsFraction(uom) && tooManyDecimals(quantity, 0)) {
    return t("Whole numbers only for {unit}", { unit: uom });
  }
  return numberProblem(quantity, QUANTITY_DECIMALS) ?? (quantity === 0 ? t("Must be more than 0") : null);
};

/** As quantityProblem, where only whole numbers are kept: requisitions and purchase orders (2.5 KILOGRAM can't be saved). */
export const wholeQuantityProblem = (value: unknown, uom: string): string | null =>
  allowsFraction(uom) && toNumber(value) >= 0 && tooManyDecimals(toNumber(value), 0)
    ? t("Whole numbers only: use a smaller unit, such as GRAM")
    : quantityProblem(value, uom);

/** Typed or pasted text as a number's text, or null when it isn't one. "1,000" is 1000; "2,5" is refused, not 25. */
export const numberText = (raw: string): string | null => {
  const text = raw.trim();
  const plain = /^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(text) ? text.replace(/,/g, "") : text;
  return /^-?\d*\.?\d*$/.test(plain) ? plain : null;
};
