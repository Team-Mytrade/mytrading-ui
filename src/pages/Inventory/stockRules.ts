import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import { todayIso } from "../../utils/localDate";

export interface StockRow {
  productId?: number;
  quantity?: number;
  reserved?: number;
  available?: number;
  warehouse?: { id?: number } | string | null;
}

export interface StockAt {
  onHand: number;
  reserved: number;
  available: number;
}

/** A product's stock in a warehouse; zeros when it has no record there. null while either isn't chosen or the levels aren't known. */
export const stockAt = (levels: StockRow[] | null, productId: string | number, warehouseId: string | number): StockAt | null => {
  if (!levels || !Number(productId) || !Number(warehouseId)) return null;
  return levels
    .filter((row) => Number(row.productId) === Number(productId)
      && typeof row.warehouse === "object" && Number(row.warehouse?.id) === Number(warehouseId))
    .reduce<StockAt>((sum, row) => {
      const onHand = Number(row.quantity) || 0;
      const reserved = Number(row.reserved) || 0;
      return {
        onHand: sum.onHand + onHand,
        reserved: sum.reserved + reserved,
        available: sum.available + (row.available == null ? onHand - reserved : Number(row.available) || 0),
      };
    }, { onHand: 0, reserved: 0, available: 0 });
};

/** Shown under the quantity: what the warehouse has. */
export const stockText = (stock: StockAt) =>
  t("{onHand} on hand here, {available} available", { onHand: formatNumber(stock.onHand), available: formatNumber(stock.available) });

/** Why this much can't be taken, or null. An unknown limit is left to the server. */
export const overLimit = (quantity: number, limit: number | null | undefined): string | null =>
  limit != null && quantity > limit ? t("Only {count} can be taken from this warehouse.", { count: formatNumber(Math.max(0, limit)) }) : null;

/** Stock is recorded when it has moved, not before. */
export const futureDate = (date: string): string | null => (date > todayIso() ? t("The date can't be in the future.") : null);

const NAMES: Record<string, string> = {
  GRN: "Goods receipt",
  RETURN: "Return",
  ISSUE: "Issue",
};

/** "PARTIALLY_CONSUMED" → "Partially consumed": for names the server gives only as codes. */
export const codeName = (code: string | null | undefined): string => {
  if (!code) return "";
  if (!/^[A-Z][A-Z0-9_]*$/.test(code)) return code;
  const words = code.toLowerCase().replace(/_/g, " ");
  return t(NAMES[code] ?? words.charAt(0).toUpperCase() + words.slice(1));
};
