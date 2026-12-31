import { monthNames } from "../../company/format";
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import type { FieldValue, PurchaseRecord, SelectOption } from "../Purchase/resource/types";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { matchScan, type ScanProduct, useBarcodeScanner } from "../../scan/scan";
import { CameraScanButton } from "../../scan/CameraScan";
import RejectReason from "./RejectReason";
import PhotoCount from "./receive/PhotoCount";
import "../../styles/GoodsReceiptEditor.css";

/** A vendor's shipping notice from the vendor portal (PUR-1 step 3). */
type ShippingNotice = {
  id: number; noticeNumber: string; status: string; shipDate: string; carrier: string | null; trackingNumber: string | null;
  lines: { purchaseOrderLineItemId: number; quantity: number; batchNumber: string | null; expiryDate: string | null }[];
};

type GrnItem = {
  id?: number | string;
  purchaseOrderLineItemId: number | string;
  productId?: number | string;
  productName?: string;
  productCode?: string;
  orderedQuantity?: number;
  pendingQuantity?: number;
  /** On edit: what this GRN already received on the line (it may be received again up to pending + this). */
  originalReceived?: number;
  receivedQuantity: number | string;
  acceptedQuantity: number | string;
  rejectedQuantity: number | string;
  /** Why goods were rejected (RejectReason). */
  remarks?: string | null;
  batchNumber: string | null;
  manufacturingDate: string | null;
  expiryDate: string | null;
  serialNumbers: string[];
  /** COM-2: base units in one of the line's unit (24 for a CARTON of 24); serials are one per piece. */
  unitFactor?: number;
  /** What the product master says to capture for this line. Missing = not known, so all fields are shown. */
  tracking?: Tracking;
};

/** Product master flags (Products → Inventory Tracking). */
type Tracking = { batch: boolean; expiry: boolean; serial: boolean };

/** One line of the purchase order, shown read-only in "Ordered products". */
type OrderLine = {
  key: string;
  productName: string;
  productCode: string;
  unitOfMeasure: string;
  ordered: number;
  received: number;
  pending: number;
};

type Props = {
  form: PurchaseRecord;
  purchaseOrders: SelectOption[];
  warehouses: SelectOption[];
  isEditing: boolean;
  onChange: (name: string, value: FieldValue) => void;
  onCancel: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  submitting: boolean;
};

const PO_API = "/v1/api/purchase/purchase-orders";
const PRODUCTS_API = "/v1/api/common/products";

/** Product Catalogue lookup by id, used when the PO line comes back without a product name or code. */
type ProductInfo = { name: string; code: string; tracking: Tracking };
let productCache: Promise<Record<string, ProductInfo>> | null = null;
// The catalogue as it came, for barcode scans too (9.1.3): one GET per page load, shared by every GRN form
let productListCache: Promise<PurchaseRecord[]> | null = null;
const loadProductList = () => {
  productListCache ??= axios
    .get(PRODUCTS_API)
    .then((response) => (Array.isArray(response.data) ? response.data : response.data?.content || response.data?.data || []) as PurchaseRecord[])
    .catch((error) => {
      productListCache = null; // try again next time
      throw error;
    });
  return productListCache;
};
const loadProductLookup = () => {
  // One GET per page load, shared by every GRN form opened afterwards.
  productCache ??= loadProductList()
    .then((list) => {
      return Object.fromEntries(
        list.map((p: PurchaseRecord) => [
          String(p.id),
          {
            name: String(p.productName || ""),
            code: String(p.productCode || ""),
            tracking: trackingOf(p) ?? { batch: false, expiry: false, serial: false },
          },
        ])
      );
    })
    .catch(() => {
      productCache = null; // try again next time
      return {};
    });
  return productCache;
};

/** Adds productName / productCode from the catalogue to PO lines that are missing them. */
const withProductNames = (order: PurchaseRecord, lookup: Record<string, ProductInfo>): PurchaseRecord => {
  const fill = (line: PurchaseRecord) => {
    const info = lookup[String(line.productId ?? line.product?.id ?? "")];
    if (!info) return line;
    return {
      ...line,
      productName: line.productName || info.name,
      productCode: line.productCode || info.code,
      tracking: trackingOf(line) ?? info.tracking,
    };
  };
  return {
    ...order,
    items: linesOf(order).map(fill),
    lineItems: undefined,
    purchaseOrderLineItems: undefined,
  };
};

/**
 * Tracking flags from a product (or a PO line that carries its product).
 * Returns undefined when the record has none of the flags, so the caller can look elsewhere.
 */
function trackingOf(record: PurchaseRecord | undefined): Tracking | undefined {
  if (!record) return undefined;
  if (record.tracking) return record.tracking as Tracking;
  const source = [record, record.product].find(
    (r) => r && (r.batchTracking != null || r.serialTracking != null || r.expiryTracking != null)
  );
  if (!source) return undefined;
  const batch = Boolean(source.batchTracking);
  return { batch, expiry: batch && Boolean(source.expiryTracking), serial: Boolean(source.serialTracking) };
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Date as yyyy-MM-dd for <input type="date">; accepts "2026-10-14", "2026-10-14T10:00" or [2026,10,14]. */
const toInputDate = (value: unknown): string | null => {
  if (Array.isArray(value) && value.length >= 3) {
    const [y, m, d] = value;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const text = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
};

/** "2026-10-09" → "09 Oct 2026" for the receipt header. */
const displayDate = (value: unknown) => {
  const iso = toInputDate(value);
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  const month = monthNames("short")[Number(m) - 1];
  return `${d} ${month} ${y}`;
};

/** Serial numbers can come back as an array, a comma/line separated string, or null. Always returns an array. */
const toSerials = (value: unknown): string[] => {
  // Keep empty slots in an array: each one is a box on screen, so positions must not shift while typing.
  if (Array.isArray(value)) return value.map((s) => String(s ?? "").trim());
  if (typeof value === "string") return value.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
  return [];
};

const productNameOf = (line: PurchaseRecord) =>
  line.productName || line.product?.productName || line.product?.name || line.purchaseOrderLineItem?.productName || "";
const productCodeOf = (line: PurchaseRecord) =>
  line.productCode || line.product?.productCode || line.purchaseOrderLineItem?.productCode || "";

/** Quantity still to be received on a PO line (uses backend values when they are provided). */
const pendingFor = (line: PurchaseRecord) => {
  if (line.pendingQuantity != null) return Math.max(0, num(line.pendingQuantity));
  return Math.max(0, num(line.quantity) - num(line.receivedQuantity));
};

const linesOf = (order: PurchaseRecord): PurchaseRecord[] => {
  const lines = order.items || order.lineItems || order.purchaseOrderLineItems;
  return Array.isArray(lines) ? lines : [];
};

/** PO lines for the read-only "Ordered products" table. */
const asOrderLines = (order: PurchaseRecord): OrderLine[] =>
  linesOf(order).map((line, index) => {
    const ordered = num(line.quantity);
    const pending = pendingFor(line);
    return {
      key: String(line.id ?? index),
      productName: productNameOf(line) || "Product",
      productCode: productCodeOf(line),
      unitOfMeasure: String(line.unitOfMeasure || line.uom || ""),
      ordered,
      received: line.receivedQuantity != null ? num(line.receivedQuantity) : Math.max(0, ordered - pending),
      pending,
    };
  });

/** Create: turns PO lines into GRN lines, leaving received and accepted quantities for manual entry. */
const asItems = (order: PurchaseRecord): GrnItem[] =>
  linesOf(order)
    .map((line) => {
      const pending = pendingFor(line);
      return {
        purchaseOrderLineItemId: line.id ?? line.purchaseOrderLineItemId,
        productId: line.productId ?? line.product?.id,
        productName: productNameOf(line) || productCodeOf(line) || "Product",
        productCode: productCodeOf(line),
        orderedQuantity: num(line.quantity),
        pendingQuantity: pending,
        receivedQuantity: "",
        acceptedQuantity: "",
        rejectedQuantity: 0,
        batchNumber: null,
        manufacturingDate: null,
        expiryDate: null,
        serialNumbers: [],
        tracking: trackingOf(line),
        unitFactor: Number(line.unitFactor) || 1,
      };
    })
    // Lines with nothing left to receive are left out.
    .filter((item) => item.pendingQuantity !== 0);

/** 10.8: a delivery note read with AI — only the lines that came, with their batch and dates (the receiver still checks them). */
type NoteItem = { purchaseOrderLineItemId: number; quantity: number; batchNumber: string | null; manufacturingDate: string | null; expiryDate: string | null };
const fromDeliveryNote = (fresh: GrnItem[], noteItems: unknown): GrnItem[] => {
  if (!Array.isArray(noteItems) || noteItems.length === 0) return fresh;
  return (noteItems as NoteItem[]).flatMap((n) => {
    const line = fresh.find((item) => String(item.purchaseOrderLineItemId) === String(n.purchaseOrderLineItemId));
    if (!line) return [];
    const quantity = line.pendingQuantity != null ? Math.min(n.quantity, line.pendingQuantity) : n.quantity;
    return [{ ...line, receivedQuantity: quantity, acceptedQuantity: quantity, rejectedQuantity: 0, batchNumber: n.batchNumber ?? line.batchNumber,
      manufacturingDate: n.manufacturingDate ?? line.manufacturingDate, expiryDate: n.expiryDate ?? line.expiryDate }];
  });
};

/**
 * Edit: a saved GRN line from the API, made safe to show.
 * Fills anything missing (serial numbers, dates, ids) so the form never crashes on null.
 */
const toGrnItem = (raw: PurchaseRecord): GrnItem => ({
  id: raw.id,
  purchaseOrderLineItemId: raw.purchaseOrderLineItemId ?? raw.purchaseOrderLineItem?.id ?? "",
  productId: raw.productId ?? raw.product?.id ?? raw.purchaseOrderLineItem?.productId,
  productName: productNameOf(raw) || productCodeOf(raw) || "Product",
  productCode: productCodeOf(raw),
  orderedQuantity: raw.orderedQuantity != null ? num(raw.orderedQuantity) : undefined,
  pendingQuantity: raw.pendingQuantity != null ? num(raw.pendingQuantity) : undefined,
  originalReceived: raw.originalReceived != null ? num(raw.originalReceived) : num(raw.receivedQuantity),
  receivedQuantity: raw.receivedQuantity ?? 0,
  acceptedQuantity: raw.acceptedQuantity ?? 0,
  rejectedQuantity: raw.rejectedQuantity ?? 0,
  remarks: raw.remarks ?? null,
  batchNumber: raw.batchNumber ?? null,
  manufacturingDate: toInputDate(raw.manufacturingDate),
  expiryDate: toInputDate(raw.expiryDate),
  serialNumbers: toSerials(raw.serialNumbers),
  tracking: trackingOf(raw),
  unitFactor: Number(raw.unitFactor ?? raw.purchaseOrderLineItem?.unitFactor) || 1,
});

/**
 * Most this line can receive: what's pending, plus (on edit) what this GRN already took.
 * Never more than the ordered quantity (protects against pending values that don't count this GRN).
 */
const maxFor = (item: GrnItem, isEditing: boolean) => {
  if (item.pendingQuantity == null) return undefined;
  const max = item.pendingQuantity + (isEditing ? num(item.originalReceived) : 0);
  return item.orderedQuantity != null && item.orderedQuantity > 0 ? Math.min(max, item.orderedQuantity) : max;
};

/** Returns an error message for the first invalid line, or null when all lines are valid. */
const validateItems = (items: GrnItem[], isEditing: boolean): string | null => {
  if (!items.length) return "This purchase order has nothing left to receive.";

  for (const item of items) {
    const name = item.productName || "A line";
    const received = num(item.receivedQuantity);
    const rejected = num(item.rejectedQuantity);
    const accepted = num(item.acceptedQuantity);
    // Serial numbers are one per piece: 2 CARTONs of 24 need 48 (COM-2)
    const pieces = Math.round(accepted * (item.unitFactor || 1) * 1000) / 1000;
    if (item.acceptedQuantity === "") return `${name}: enter the accepted quantity.`;
    const max = maxFor(item, isEditing);

    if (received <= 0) return `${name}: received quantity must be more than 0.`;
    if (accepted < 0 || rejected < 0) return `${name}: quantities cannot be negative.`;
    if (round3(accepted + rejected) !== received) {
      return `${name}: accepted (${accepted}) + rejected (${rejected}) must equal received (${received}).`;
    }
    if (max != null && accepted > max) return `${name}: only ${max} still to receive, so no more can be accepted.`;
    // Required by the product's tracking settings (only when known).
    const tracking = item.tracking;
    if (tracking?.batch && !item.batchNumber) return `${name}: enter the batch number (this product is batch tracked).`;
    if (tracking?.expiry && !item.expiryDate) return `${name}: enter the expiry date (this product is expiry tracked).`;
    if (tracking?.serial && accepted > 0 && !item.serialNumbers.some(Boolean)) {
      return `${name}: enter ${pieces} serial number(s) (this product is serial tracked).`;
    }
    if (item.manufacturingDate && item.expiryDate && item.expiryDate <= item.manufacturingDate) {
      return `${name}: expiry date must be after the manufacturing date.`;
    }

    const serials = item.serialNumbers.filter(Boolean);
    if (serials.length) {
      if (new Set(serials).size !== serials.length) return `${name}: the same serial number is entered twice.`;
      if (serials.length !== pieces) {
        return `${name}: enter exactly ${pieces} serial number(s), one for each accepted piece.`;
      }
    }
  }
  return null;
};

const MAX_SERIAL_BOXES = 200;

/**
 * One box per accepted unit (3 accepted = 3 boxes). Easier than one big text box:
 * - Enter (or a barcode scanner, which types the code + Enter) jumps to the next box.
 * - Pasting several lines into a box fills the following boxes.
 * - A duplicate serial is marked red.
 */
function SerialInputs({
  count,
  required,
  values,
  onChange,
}: {
  count: number;
  required: boolean;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const boxes = Math.min(Math.max(0, Math.floor(count)), MAX_SERIAL_BOXES);
  const slots = Array.from({ length: boxes }, (_, i) => values[i] ?? "");
  const filled = slots.filter(Boolean).length;
  const seen = new Map<string, number>();
  slots.forEach((v) => v && seen.set(v, (seen.get(v) || 0) + 1));

  const setAt = (start: number, incoming: string[]) => {
    const next = [...slots];
    incoming.forEach((v, i) => {
      if (start + i < boxes) next[start + i] = v.trim().toUpperCase();
    });
    onChange(next);
  };

  const focusBox = (form: HTMLFormElement | null, i: number) =>
    (form?.querySelector(`[data-serial-box="${i}"]`) as HTMLInputElement | null)?.focus();

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span>
          {t("Serial numbers")}{required && <span className="text-red-500"> *</span>}
        </span>
        {boxes > 0 && (
          <span className={`text-xs ${filled === boxes ? "text-green-700 dark:text-green-400" : "text-gray-500 dark:text-gray-400"}`}>
            {filled} of {boxes} entered
          </span>
        )}
      </div>
      {boxes === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("Enter the accepted quantity first; one box appears per unit.")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {slots.map((value, i) => {
            const duplicate = Boolean(value) && (seen.get(value) || 0) > 1;
            return (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 shrink-0 text-right text-xs text-gray-400 dark:text-gray-500">{i + 1}.</span>
                <input
                  data-serial-box={i}
                  value={value}
                  aria-label={`Serial number ${i + 1}`}
                  aria-invalid={duplicate}
                  title={duplicate ? "This serial number is entered twice" : undefined}
                  placeholder={`Serial ${i + 1}`}
                  className={duplicate ? "!border-red-400 !text-red-700 dark:!text-red-300" : undefined}
                  onChange={(event) => setAt(i, [event.target.value])}
                  onPaste={(event) => {
                    const lines = event.clipboardData.getData("text").split(/[\n,\t]+/).map((l) => l.trim()).filter(Boolean);
                    if (lines.length > 1) {
                      event.preventDefault();
                      setAt(i, lines);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault(); // don't submit the form
                      focusBox(event.currentTarget.form, i + 1);
                    }
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
      {count > MAX_SERIAL_BOXES && (
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
          {t("Showing the first")} {MAX_SERIAL_BOXES} boxes. For more units, split the receipt into two GRNs.
        </p>
      )}
    </div>
  );
}

/** In-page GRN receipt form. Its submitted fields map to the GRN API payload. */
export default function GoodsReceiptEditor({
  form,
  purchaseOrders,
  warehouses,
  isEditing,
  onChange,
  onCancel,
  onSubmit,
  submitting,
}: Props) {
  const [loadingItems, setLoadingItems] = useState(false);
  const [orderLines, setOrderLines] = useState<OrderLine[]>([]);
  // PUR-1 step 3: the vendor's shipping notices still waiting on the chosen order (create only)
  const [notices, setNotices] = useState<ShippingNotice[]>([]);

  // Every line goes through toGrnItem, so a null or odd value from the API can't crash the page.
  const items: GrnItem[] = Array.isArray(form.items) ? (form.items as PurchaseRecord[]).map(toGrnItem) : [];

  /** Loads the PO fresh (so pending quantities include earlier GRNs). Returns null if it fails. */
  const fetchOrder = async (id: string): Promise<PurchaseRecord | null> => {
    let order: PurchaseRecord | null;
    try {
      const response = await axios.get(`${PO_API}/${id}`);
      order = response.data || {};
    } catch {
      order = purchaseOrders.find((option) => String(option.value) === id)?.raw ?? null;
    }
    if (!order) return null;
    // The PO line may not carry the product name yet: fill it from the Product Catalogue.
    // Fill missing product names and the tracking flags from the Product Catalogue (one cached GET).
    const needsLookup = linesOf(order).some(
      (line) => !productNameOf(line) || !productCodeOf(line) || !trackingOf(line)
    );
    return needsLookup ? withProductNames(order, await loadProductLookup()) : order;
  };

  /** Create: picking a PO fills the GRN lines and the "Ordered products" table. */
  const latestOrder = useRef("");
  const loadItems = async (id: string, preserveExistingItems = false) => {
    latestOrder.current = id;
    onChange("purchaseOrderId", id);
    if (!id) {
      setOrderLines([]);
      setNotices([]);
      setLoadingItems(false);
      onChange("items", []);
      return;
    }
    setLoadingItems(true);
    const order = await fetchOrder(id);
    // Another order was chosen while this one loaded
    if (latestOrder.current !== id) return;
    setOrderLines(order ? asOrderLines(order) : []);
    if (!preserveExistingItems) onChange("items", order ? fromDeliveryNote(asItems(order), form.deliveryNoteItems) : []);
    // Used once: choosing another order starts from its lines
    if (form.deliveryNoteItems) onChange("deliveryNoteItems", null);
    onChange("shippingNoticeId", "");
    setNotices([]);
    if (!isEditing) {
      axios.get<ShippingNotice[]>("/v1/api/purchase/shipping-notices", { params: { purchaseOrderId: id } })
        .then((r) => latestOrder.current === id && setNotices((Array.isArray(r.data) ? r.data : []).filter((n) => n.status === "SENT")))
        .catch(() => setNotices([]));
    }
    if (order?.warehouseId && !form.warehouseId) onChange("warehouseId", String(order.warehouseId));
    setLoadingItems(false);
  };

  // Create: load lines if a PO is already set (e.g. opened from the PO page).
  useEffect(() => {
    if (!isEditing && form.purchaseOrderId && !orderLines.length) loadItems(String(form.purchaseOrderId), items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, form.purchaseOrderId]);

  // Edit: load the PO only for the "Ordered products" table and the pending limits. The saved lines stay as they are.
  useEffect(() => {
    if (!isEditing || !form.purchaseOrderId) return;
    let cancelled = false;
    fetchOrder(String(form.purchaseOrderId)).then((order) => {
      if (cancelled || !order) return;
      const lines = linesOf(order);
      setOrderLines(asOrderLines(order));
      // Copy ordered / pending numbers onto the saved lines so limits and labels work.
      onChange(
        "items",
        items.map((item) => {
          const line = lines.find((l) => String(l.id) === String(item.purchaseOrderLineItemId));
          if (!line) return item;
          return {
            ...item,
            productName: item.productName !== "Product" ? item.productName : productNameOf(line) || "Product",
            productCode: item.productCode || productCodeOf(line),
            productId: item.productId ?? line.productId ?? line.product?.id,
            orderedQuantity: num(line.quantity),
            pendingQuantity: pendingFor(line),
            tracking: item.tracking ?? trackingOf(line),
          };
        })
      );
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, form.purchaseOrderId]);

  /** Fills received quantities, batches and expiry dates from the vendor's notice (still checked by the receiver). */
  const startFromNotice = (id: string) => {
    onChange("shippingNoticeId", id);
    const notice = notices.find((n) => String(n.id) === id);
    if (!notice) return;
    onChange("items", items.map((item) => {
      const line = notice.lines.find((l) => String(l.purchaseOrderLineItemId) === String(item.purchaseOrderLineItemId));
      if (!line) return item;
      const quantity = item.pendingQuantity != null ? Math.min(line.quantity, item.pendingQuantity) : line.quantity;
      return { ...item, receivedQuantity: quantity, acceptedQuantity: quantity, rejectedQuantity: 0,
        batchNumber: line.batchNumber ? line.batchNumber.toUpperCase() : item.batchNumber, expiryDate: line.expiryDate ?? item.expiryDate };
    }));
  };

  /** Several fields in one change: separate updates would overwrite each other. */
  const updateItem = (index: number, changes: Partial<GrnItem>) =>
    onChange("items", items.map((item, current) => (current === index ? { ...item, ...changes } : item)));

  // Editing either received or accepted recalculates rejected; rejected stays editable.
  const updateQuantity = (index: number, field: "receivedQuantity" | "acceptedQuantity" | "rejectedQuantity", value: string) => {
    const current = items[index];
    const lineMaximum = maxFor(current, isEditing);
    const capped = (amount: string, maximum?: number) =>
      amount === "" ? "" : String(Math.min(num(amount), maximum ?? Number.MAX_SAFE_INTEGER));
    const safeValue = field === "receivedQuantity"
      ? value
      : field === "acceptedQuantity"
        ? capped(value, Math.min(num(current.receivedQuantity), lineMaximum ?? Number.MAX_SAFE_INTEGER))
        : capped(value, num(current.receivedQuantity));
    const next = { ...current, [field]: safeValue };
    const changes: Partial<GrnItem> = { [field]: safeValue };
    if (field === "rejectedQuantity") {
      if (next.receivedQuantity !== "" && safeValue !== "") {
        const minimumRejected = Math.max(0, num(next.receivedQuantity) - (lineMaximum ?? Number.MAX_SAFE_INTEGER));
        const rejected = Math.max(minimumRejected, num(safeValue));
        changes.rejectedQuantity = rejected;
        changes.acceptedQuantity = Math.max(0, round3(num(next.receivedQuantity) - rejected));
      }
    } else {
      if (field === "receivedQuantity" && next.acceptedQuantity !== "") {
        changes.acceptedQuantity = Math.min(num(next.acceptedQuantity), num(safeValue));
      }
      changes.rejectedQuantity = next.receivedQuantity === "" || next.acceptedQuantity === ""
        ? ""
        : Math.max(0, round3(num(next.receivedQuantity) - num(changes.acceptedQuantity ?? next.acceptedQuantity)));
    }
    updateItem(index, changes);
  };

  // 9.1.3: a barcode scan adds one of the unit scanned to its line, in the line's unit (a carton's barcode on a line
  // kept in pieces adds its pieces); never past what's still to receive
  const [scanProducts, setScanProducts] = useState<ScanProduct[]>([]);
  const [scanCode, setScanCode] = useState("");
  useEffect(() => {
    // Not read: scanning says so, and the lines still work as they did
    loadProductList().then((list) => setScanProducts(list as unknown as ScanProduct[])).catch(() => setScanProducts([]));
  }, []);
  const receiveScan = (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    if (scanProducts.length === 0) return ToasterService.error(t("The products couldn't be loaded, so barcodes can't be read. Reload the page."));
    const found = matchScan(scanProducts, code);
    if (!found) return ToasterService.error(t("No product with the barcode or code {code}", { code }));
    // The order may have the product on several lines (pieces and cartons): the one in the unit scanned first, then any
    // line that can take it
    const candidates = items.map((item, at) => ({ item, at })).filter(({ item }) => String(item.productId ?? "") === String(found.product.id)
      || (!!item.productCode && item.productCode === found.product.productCode));
    const step = (item: GrnItem) => found.factor / (Number(item.unitFactor) || 1);
    const takes = (item: GrnItem) => Number.isInteger(step(item)) && num(item.receivedQuantity) + step(item) <= (maxFor(item, isEditing) ?? Number.MAX_SAFE_INTEGER);
    const index = (candidates.find(({ item }) => step(item) === 1 && takes(item)) ?? candidates.find(({ item }) => takes(item)) ?? candidates[0])?.at ?? -1;
    if (index < 0) return ToasterService.error(t("{name} isn't on this purchase order", { name: found.product.productName ?? code }));
    const item = items[index];
    const lineFactor = Number(item.unitFactor) || 1;
    const increment = found.factor / lineFactor;
    if (!Number.isInteger(increment)) {
      return ToasterService.error(lineFactor > 1
        ? t("{name} is received in packs of {n} on this line: scan the pack's barcode", { name: item.productName ?? code, n: lineFactor })
        : t("{name}: what was scanned isn't a whole number of this line's unit; type the quantity instead", { name: item.productName ?? code }));
    }
    const received = num(item.receivedQuantity) + increment;
    const maximum = maxFor(item, isEditing);
    if (maximum != null && received > maximum) {
      return ToasterService.error(t("{name}: only {n} left to receive", { name: item.productName ?? code, n: maximum }));
    }
    const accepted = item.acceptedQuantity === "" || num(item.acceptedQuantity) === num(item.receivedQuantity) ? received : num(item.acceptedQuantity);
    updateItem(index, { receivedQuantity: received, acceptedQuantity: accepted, rejectedQuantity: Math.max(0, received - accepted) });
  };
  // Smart check inventory.photo-receiving: what was counted on a photo is added to what is entered, like scans
  const addCounted = (counted: Map<number, number>) =>
    onChange("items", items.map((item) => {
      const more = counted.get(Number(item.purchaseOrderLineItemId));
      if (!more) return item;
      const received = num(item.receivedQuantity) + more;
      const accepted = item.acceptedQuantity === "" || num(item.acceptedQuantity) === num(item.receivedQuantity) ? received : num(item.acceptedQuantity);
      return { ...item, receivedQuantity: received, acceptedQuantity: accepted, rejectedQuantity: Math.max(0, received - accepted) };
    }));
  // A scan while the cursor is in a quantity box must not type the barcode into it: the lines go back as they were
  useBarcodeScanner(receiveScan, items.length > 0, () => {
    const saved = form.items;
    return () => onChange("items", saved);
  });

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const error = validateItems(items, isEditing);
    if (error) {
      event.preventDefault();
      ToasterService.error(error);
      return;
    }
    onSubmit(event);
  };

  // On edit the PO may already be fully received, so it is no longer in the dropdown: show its number as text.
  const poLabel =
    form.poNumber ||
    purchaseOrders.find((option) => String(option.value) === String(form.purchaseOrderId))?.label ||
    "";

  // Same padding for header and cells; nowrap keeps every heading on one line, so the header row stays short.
  const th = "whitespace-nowrap px-4 py-3 text-left align-middle text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400";
  const td = "px-4 py-3 align-middle text-sm text-gray-800 dark:text-gray-200";

  return (
    <form className="goods-receipt-editor" onSubmit={handleSubmit}>
      {form.lastGrnReview && (
        <section className="mb-4 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-950 dark:border-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-100">
          <div className="font-semibold">{t("Previous GRN review")}</div>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs">
            <span>{t("GRN:")} {(form.lastGrnReview as PurchaseRecord).receiptNumber || "--"}</span>
            <span>{t("Last updated:")} {displayDate((form.lastGrnReview as PurchaseRecord).updatedDate)}</span>
            <span>{t("Received:")} {num((form.lastGrnReview as PurchaseRecord).receivedQuantity)}</span>
            <span>{t("Accepted:")} {num((form.lastGrnReview as PurchaseRecord).acceptedQuantity)}</span>
          </div>
        </section>
      )}
      <section className="goods-receipt-editor__receipt">
        <div className="goods-receipt-editor__receipt-head">
          <span>{t("GRN RECEIPT")}</span>
          <time>{displayDate(form.receiptDate)}</time>
        </div>
        <div className="goods-receipt-editor__controls">
          <label>
            {t("Purchase order")}
            {isEditing ? (
              // Can't move a saved GRN to another PO.
              <input value={poLabel} readOnly aria-readonly="true" />
            ) : (
              <select required value={form.purchaseOrderId || ""} onChange={(event) => loadItems(event.target.value)}>
                <option value="">{t("Select purchase order")}</option>
                {purchaseOrders.map((option) => (
                  <option key={String(option.value)} value={String(option.value)}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </label>
          <label>
            {t("Warehouse")}
            <select
              required
              value={form.warehouseId || ""}
              onChange={(event) => onChange("warehouseId", event.target.value)}
            >
              <option value="">{t("Select warehouse")}</option>
              {warehouses.map((option) => (
                <option key={String(option.value)} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Receipt date")}
            <input
              required
              type="date"
              value={form.receiptDate || ""}
              onChange={(event) => onChange("receiptDate", event.target.value)}
            />
          </label>
          {!isEditing && form.remarks && (
            <p className="basis-full text-xs text-slate-500">{String(form.remarks)}</p>
          )}
          {!isEditing && notices.length > 0 && (
            <label>
              {t("Start from the vendor's shipping notice")}
              <select value={String(form.shippingNoticeId || "")} onChange={(event) => startFromNotice(event.target.value)}>
                <option value="">{t("None")}</option>
                {notices.map((n) => (
                  <option key={n.id} value={String(n.id)}>
                    {n.noticeNumber} · {n.shipDate}{n.carrier ? ` · ${n.carrier}` : ""}{n.trackingNumber ? ` (${n.trackingNumber})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </section>

      {/* Ordered products: every line of the PO, read-only.
          The outer section uses the same class as "Received items", so both have the same side margins. */}
      {orderLines.length > 0 && (
        <section className="goods-receipt-editor__items">
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
            {/* Header bar: same left padding (px-4) as the table cells, so the title lines up with "Product". */}
            <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-800/60">
              <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">{t("Ordered products")}</h3>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {orderLines.length} product{orderLines.length === 1 ? "" : "s"} on this purchase order
              </span>
            </div>
            <div className="overflow-x-auto">
              {/* Product takes the free space; the 4 quantity columns are all the same width, so the gaps are even. */}
              <table className="w-full min-w-[760px] table-fixed">
                <colgroup>
                  <col />
                  <col className="w-[170px]" />
                  <col className="w-[90px]" />
                  <col className="w-[125px]" />
                  <col className="w-[90px]" />
                  <col className="w-[90px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800">
                    <th className={th}>{t("Product")}</th>
                    <th className={th}>{t("Code")}</th>
                    <th className={`${th} text-center`}>{t("Ordered")}</th>
                    <th className={`${th} text-center`}>{t("Received so far")}</th>
                    <th className={`${th} text-center`}>{t("Pending")}</th>
                    <th className={`${th} text-center`}>{t("UOM")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {orderLines.map((line) => (
                    <tr key={line.key}>
                      <td className={`${td} truncate font-medium`} title={line.productName}>
                        {line.productName}
                      </td>
                      <td className={`${td} truncate text-gray-500 dark:text-gray-400`} title={line.productCode}>
                        {line.productCode}
                      </td>
                      <td className={`${td} text-center tabular-nums`}>{line.ordered}</td>
                      <td className={`${td} text-center tabular-nums`}>{line.received}</td>
                      <td className={`${td} text-center font-semibold tabular-nums`}>
                        {line.pending === 0 ? (
                          <span className="text-green-700 dark:text-green-400">{t("Done")}</span>
                        ) : (
                          line.pending
                        )}
                      </td>
                      <td className={`${td} text-center text-gray-500 dark:text-gray-400`}>{line.unitOfMeasure}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <section className="goods-receipt-editor__items">
        <div className="goods-receipt-editor__section-title">
          <h3>{t("Received items")}</h3>
          <span>
            {items.length} item{items.length === 1 ? "" : "s"}
          </span>
        </div>
        {loadingItems && <p className="goods-receipt-editor__empty">{t("Loading purchase order items…")}</p>}
        {items.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input className="h-9 min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white"
              value={scanCode} onChange={(event) => setScanCode(event.target.value)} autoComplete="off"
              placeholder={t("Scan a barcode, or type it and press Enter: each scan adds one received")} aria-label={t("Scan a barcode")}
              onKeyDown={(event) => {
                // Enter here receives the scan; it must not submit the form
                if (event.key === "Enter") {
                  event.preventDefault();
                  receiveScan(scanCode);
                  setScanCode("");
                }
              }} />
            <CameraScanButton onScan={receiveScan} />
          </div>
        )}
        {!isEditing && !loadingItems && items.length > 0 && Number(form.purchaseOrderId) > 0 && (
          <div className="mb-3">
            <PhotoCount orderId={Number(form.purchaseOrderId)} onAdd={addCounted} lines={items.map((item) => ({
              id: Number(item.purchaseOrderLineItemId), name: item.productName || item.productCode || "", code: item.productCode ?? "",
              unit: orderLines.find((l) => l.key === String(item.purchaseOrderLineItemId))?.unitOfMeasure ?? "", factor: Number(item.unitFactor) || 1,
              left: Math.max(0, num(item.pendingQuantity) - num(item.receivedQuantity)),
            }))} />
          </div>
        )}
        {!loadingItems && !items.length && (
          <p className="goods-receipt-editor__empty">
            {form.purchaseOrderId
              ? t("Nothing left to receive on this purchase order.")
              : t("Select a purchase order to load its line items.")}
          </p>
        )}

        {items.map((item, index) => {
          const max = maxFor(item, isEditing);
          return (
            <article className="goods-receipt-editor__item" key={String(item.id ?? item.purchaseOrderLineItemId ?? index)}>
              <header>
                <div>
                  <span>
                    {item.productCode || "PO line"}
                    {item.orderedQuantity != null && ` · ${t("Ordered")} ${item.orderedQuantity}`}
                    {max != null && ` · ${t("Still to receive")} ${max}`}
                  </span>
                  <h4>{item.productName || "Product"}</h4>
                </div>
              </header>
              <div className="goods-receipt-editor__quantities">
                <label>
                  {t("Received quantity")}
                  <input
                    required
                    min="0"
                    type="number"
                    value={item.receivedQuantity}
                    onKeyDown={(event) => ["-", "+", "e", "E"].includes(event.key) && event.preventDefault()}
                    onWheel={(event) => (event.target as HTMLInputElement).blur()}
                    onChange={(event) => updateQuantity(index, "receivedQuantity", event.target.value)}
                  />
                </label>
                <label>
                  {t("Accepted quantity")}
                  <input
                    required
                    type="number"
                    min="0"
                    max={item.receivedQuantity === "" ? undefined : Math.min(num(item.receivedQuantity), max ?? Number.MAX_SAFE_INTEGER)}
                    value={item.acceptedQuantity}
                    onKeyDown={(event) => ["-", "+", "e", "E"].includes(event.key) && event.preventDefault()}
                    onWheel={(event) => (event.target as HTMLInputElement).blur()}
                    onChange={(event) => updateQuantity(index, "acceptedQuantity", event.target.value)}
                  />
                  {max != null && (
                    <span className="mt-1 block text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {t("Still to receive")}: {max}
                    </span>
                  )}
                </label>
                <label>
                  {t("Rejected quantity")}
                  <input
                    required
                    min="0"
                    type="number"
                    value={item.rejectedQuantity}
                    onKeyDown={(event) => ["-", "+", "e", "E"].includes(event.key) && event.preventDefault()}
                    onWheel={(event) => (event.target as HTMLInputElement).blur()}
                    onChange={(event) => updateQuantity(index, "rejectedQuantity", event.target.value)}
                  />
                </label>
                {num(item.rejectedQuantity) > 0 && (
                  <RejectReason value={item.remarks} onChange={(remarks) => updateItem(index, { remarks })} />
                )}
              </div>
              {(() => {
                // Unknown tracking (product not found) → show every field, all optional, as before.
                const tracking = item.tracking;
                const showBatch = !tracking || tracking.batch;
                const showExpiry = !tracking || tracking.expiry;
                const showSerial = !tracking || tracking.serial;
                if (!showBatch && !showExpiry && !showSerial) {
                  return (
                    <p className="px-1 pb-1 text-xs text-gray-500 dark:text-gray-400">
                      {t("No batch, expiry or serial tracking for this product.")}
                    </p>
                  );
                }
                return (
                  <div className="goods-receipt-editor__tracking">
                    {showBatch && (
                      <label>
                        {t("Batch number")}{tracking?.batch && <span className="text-red-500"> *</span>}
                        <input
                          value={item.batchNumber || ""}
                          onChange={(event) => updateItem(index, { batchNumber: event.target.value.toUpperCase() || null })}
                          onBlur={() => updateItem(index, { batchNumber: item.batchNumber?.trim() || null })}
                          placeholder={t(tracking?.batch ? "e.g. B2026-10" : "Optional")}
                        />
                      </label>
                    )}
                    {showBatch && (
                      <label>
                        {t("Manufacturing date")}
                        <input
                          type="date"
                          value={item.manufacturingDate || ""}
                          onChange={(event) => updateItem(index, { manufacturingDate: event.target.value || null })}
                        />
                      </label>
                    )}
                    {showExpiry && (
                      <label>
                        {t("Expiry date")}{tracking?.expiry && <span className="text-red-500"> *</span>}
                        <input
                          type="date"
                          min={item.manufacturingDate || undefined}
                          value={item.expiryDate || ""}
                          onChange={(event) => updateItem(index, { expiryDate: event.target.value || null })}
                        />
                      </label>
                    )}
                    {showSerial && (
                      <div className="goods-receipt-editor__serials">
                        <SerialInputs
                          count={Math.round(num(item.acceptedQuantity) * (item.unitFactor || 1))}
                          required={Boolean(tracking?.serial)}
                          values={item.serialNumbers}
                          onChange={(serialNumbers) => updateItem(index, { serialNumbers })}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}
            </article>
          );
        })}
      </section>

      {/* Same footer and buttons as every other create / edit drawer (styles from Dragger.css). */}
      <footer className="dragger__footer mt-6">
        <div className="dragger__footer-actions">
          <button type="button" className="dragger__cancel" onClick={onCancel}>
            {t("Cancel")}
          </button>
          <button type="submit" className="dragger__submit" disabled={submitting || loadingItems || !items.length}>
            {t(submitting ? "Saving..." : isEditing ? "Update" : "Create")}
          </button>
        </div>
      </footer>
    </form>
  );
}
