import type { PackOrder, PackOrderLine, PackProduct } from "../../../offline/packs";
import type { Queued, ReceiptLine } from "../../../offline/outbox";
import { t } from "../../../i18n/i18n";

/** One order line as entered on the phone. Quantities as typed; "" = not received. */
export interface LineEntry {
  received: string;
  rejected: string;
  /** Why (RejectReason); missing on what was entered before there was one. */
  rejectReason?: string;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  serials: string[];
}
export interface ReceiveDraft {
  warehouseId: string;
  remarks: string;
  lines: Record<number, LineEntry>;
}

/** Where an order's entry waits on the device until it's saved. */
export const receiveDraftKey = (owner: string, orderId: number) => `receive:${owner}:${orderId}`;
export const emptyEntry = (): LineEntry => ({ received: "", rejected: "", batchNumber: "", manufacturingDate: "", expiryDate: "", serials: [] });
export const emptyReceive = (warehouseId = ""): ReceiveDraft => ({ warehouseId, remarks: "", lines: {} });

const whole = (text: string) => (text.trim() === "" ? 0 : Number(text));
export const tracking = (product: PackProduct | undefined) => ({
  batch: !!product?.batchTracking, expiry: !!product?.batchTracking && !!product?.expiryTracking, serial: !!product?.serialTracking,
});
/** Pieces accepted on the line: serial numbers are one per piece (2 CARTONs of 24 need 48). */
export const piecesOf = (line: PackOrderLine, entry: LineEntry) =>
  Math.round((whole(entry.received) - whole(entry.rejected)) * (Number(line.unitFactor) || 1) * 1000) / 1000;

/** What's still to come, less what this device has received and not sent yet (a refused receipt received nothing). */
export const leftOf = (order: PackOrder, line: PackOrderLine, queued: Queued[]) =>
  Math.max(0, line.pending - queued.filter((q) => !q.refused && q.body.purchaseOrderId === order.id)
    .flatMap((q) => q.body.items).filter((i) => i.purchaseOrderLineItemId === line.id).reduce((sum, i) => sum + i.acceptedQuantity, 0));

/** What is wrong with the quantities typed on a line, or null. Shown beside them while typing. */
export const quantityWarning = (entry: LineEntry, left: number): string | null => {
  const received = whole(entry.received);
  const rejected = whole(entry.rejected);
  if (!Number.isInteger(received) || received < 0 || !Number.isInteger(rejected) || rejected < 0) return t("Enter whole quantities");
  if (received > left) return t("Only {count} still to come", { count: left });
  return rejected > received ? t("More rejected than received") : null;
};

/** The lines to send, or what is wrong (the same rules as the Goods Receipt form and the service). */
export const buildLines = (order: PackOrder, draft: ReceiveDraft, products: Map<number, PackProduct>, queued: Queued[]): { lines: ReceiptLine[] } | { problem: string } => {
  const lines: ReceiptLine[] = [];
  for (const line of order.lines) {
    const entry = draft.lines[line.id];
    if (!entry || entry.received.trim() === "" || whole(entry.received) === 0) continue;
    const name = line.productName || line.productCode || `#${line.productId}`;
    const received = whole(entry.received);
    const rejected = whole(entry.rejected);
    if (!Number.isInteger(received) || received < 0 || !Number.isInteger(rejected) || rejected < 0) return { problem: t("{name}: enter whole quantities.", { name }) };
    if (rejected > received) return { problem: t("{name}: more rejected than received.", { name }) };
    const left = leftOf(order, line, queued);
    if (received > left) return { problem: t("{name}: only {count} still to come.", { name, count: left }) };
    const rules = tracking(products.get(line.productId));
    if (rules.batch && !entry.batchNumber.trim()) return { problem: t("{name}: enter the batch number.", { name }) };
    if (rules.expiry && !entry.expiryDate) return { problem: t("{name}: enter the expiry date.", { name }) };
    if (entry.manufacturingDate && entry.expiryDate && entry.expiryDate <= entry.manufacturingDate) return { problem: t("{name}: the expiry date must be after the manufacturing date.", { name }) };
    const pieces = piecesOf(line, entry);
    if (rules.serial) {
      if (entry.serials.length !== pieces) return { problem: t("{name}: scan {count} serial number(s), one for each piece.", { name, count: pieces }) };
      if (new Set(entry.serials).size !== entry.serials.length) return { problem: t("{name}: a serial number is there twice.", { name }) };
    }
    lines.push({
      purchaseOrderLineItemId: line.id, receivedQuantity: received, acceptedQuantity: received - rejected, rejectedQuantity: rejected, remarks: rejected > 0 ? entry.rejectReason || null : null,
      batchNumber: rules.batch ? entry.batchNumber.trim() : null, manufacturingDate: rules.batch ? entry.manufacturingDate || null : null,
      expiryDate: rules.batch ? entry.expiryDate || null : null, serialNumbers: rules.serial ? entry.serials : [],
    });
  }
  return lines.length ? { lines } : { problem: t("Scan or enter what came.") };
};

/** A refused receipt opened again: what was sent, as it was entered. */
export const draftOf = (entry: Queued): ReceiveDraft => ({
  warehouseId: String(entry.body.warehouseId), remarks: entry.body.remarks ?? "",
  lines: Object.fromEntries(entry.body.items.map((i) => [i.purchaseOrderLineItemId, {
    received: String(i.receivedQuantity), rejected: i.rejectedQuantity ? String(i.rejectedQuantity) : "", rejectReason: i.remarks ?? "", batchNumber: i.batchNumber ?? "",
    manufacturingDate: i.manufacturingDate ?? "", expiryDate: i.expiryDate ?? "", serials: i.serialNumbers,
  }])),
});
