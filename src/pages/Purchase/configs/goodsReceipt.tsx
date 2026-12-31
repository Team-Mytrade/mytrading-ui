import { todayIso } from "../../../company/format";
import { t } from "../../../i18n/i18n";
import { APP_ROUTES, recordLink } from "../../../utils/appRoutes";
import GoodsReceiptEditor from "../../purchase-service/GoodsReceiptEditor";
import GoodsReceiptSyncAction from "../../purchase-service/GoodsReceiptSyncAction";
import type { PurchaseRecord, PurchaseResourceConfig } from "../resource/types";
import { toNumberOrZero } from "../resource/values";
import { PURCHASE, dateOnly, dateText } from "./shared";
import { statusBadge, statusLabel } from "./status";

const grnStatus = (row: PurchaseRecord) => String(row.status || "").toUpperCase();
const grnSync = (row: PurchaseRecord) => String(row.inventorySyncStatus || "").toUpperCase();
/** Accepted, but the goods did not reach Inventory (it was down): Retry posts them. */
const grnNotInStock = (row: PurchaseRecord) => grnStatus(row) === "ACCEPTED" && grnSync(row) !== "SYNCED";

const itemsTotal = (row: PurchaseRecord, field: string): number =>
  (Array.isArray(row.items) ? row.items : []).reduce((sum: number, item: PurchaseRecord) => sum + toNumberOrZero(item[field]), 0);

/** The service calls every posted receipt ACCEPTED, also one with rejected goods. */
const shownStatus = (row: PurchaseRecord) => {
  if (grnStatus(row) !== "ACCEPTED" || itemsTotal(row, "rejectedQuantity") === 0) return row.status;
  return itemsTotal(row, "acceptedQuantity") > 0 ? "PARTLY_ACCEPTED" : "REJECTED";
};

const grnStockText = (row: PurchaseRecord) => {
  if (grnStatus(row) === "CANCELLED") return "--";
  if (grnSync(row) === "SYNCED") return "In stock";
  return grnSync(row) === "FAILED" ? "Not posted" : "Waiting";
};

const grnStockBadge = (row: PurchaseRecord) => {
  const text = grnStockText(row);
  if (text === "--") return <span className="text-gray-400">--</span>;
  const tone =
    text === "In stock"
      ? "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300"
      : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300";
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
      // The reason Inventory gave (e.g. not reachable) is on hover
      title={text === "In stock" ? undefined : String(row.inventorySyncError || t("Not sent to Inventory yet"))}
    >
      {t(text)}
    </span>
  );
};

export const goodsReceiptNoteConfig: PurchaseResourceConfig = {
  title: "Goods Receipt Notes",
  singular: "Goods Receipt Note",
  description: "Record received goods against purchase orders.",
  endpoint: `${PURCHASE}/grns`,
  defaultSort: { key: "id", order: "desc" },
  getByIdEndpoint: (row) => `${PURCHASE}/grns/${row.id}`,
  statsCards: () => {
    const rejectedQty = (row: PurchaseRecord) => itemsTotal(row, "rejectedQuantity");
    return [
      { key: "ALL", label: "All Receipts", match: () => true, tone: "cyan" },
      { key: "CLEAN", label: "Fully Accepted", match: (row) => rejectedQty(row) === 0, tone: "green" },
      { key: "REJECTS", label: "With Rejections", match: (row) => rejectedQty(row) > 0, tone: "red" },
      { key: "NOT_IN_STOCK", label: "Not In Stock Yet", match: grnNotInStock, tone: "red" },
    ];
  },
  // A receipt is posted when it is saved: it can't be edited, only cancelled while its goods are not in stock
  canEditRow: (row) => grnStatus(row) === "DRAFT",
  canDeleteRow: (row) => grnStatus(row) !== "CANCELLED" && grnSync(row) !== "SYNCED",
  deleteWording: {
    action: "Cancel receipt",
    question:
      "Its quantities count as pending on the purchase order again. Goods already in stock can't be cancelled; return them with a Supplier Return stock movement.",
    done: "Goods receipt cancelled",
  },
  renderRowActions: (row, { refreshRows, openCreate }) => (
    <GoodsReceiptSyncAction row={row} refreshRows={refreshRows} onReceive={openCreate} />
  ),
  columns: [
    { key: "receiptNumber", label: "GRN Number" },
    {
      key: "poNumber",
      label: "PO Number",
      link: (row) =>
        recordLink(APP_ROUTES.purchaseOrders, "purchaseOrderId", row.purchaseOrderId ?? row.purchaseOrder?.id, "poNumber", row.poNumber),
    },
    {
      key: "receiptDate",
      label: "Receipt Date",
      render: (row) => dateText(row.receiptDate),
      sortValueGetter: (row) => dateOnly(row.receiptDate),
    },
    { key: "vendorName", label: "Vendor" },
    { key: "items", label: "Items", render: (row) => String(row.items?.length ?? row.lineItems?.length ?? 0) },
    {
      key: "receivedQuantity",
      label: "Accepted / Received",
      render: (row) => `${itemsTotal(row, "acceptedQuantity")} / ${itemsTotal(row, "receivedQuantity")}`,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => statusBadge(shownStatus(row)),
      exportValue: (row) => statusLabel(shownStatus(row)),
      filterOptions: [
        { label: "Accepted", value: "ACCEPTED" },
        { label: "Cancelled", value: "CANCELLED" },
      ],
    },
    {
      key: "inventorySyncStatus",
      label: "Stock",
      render: grnStockBadge,
      exportValue: (row) => t(grnStockText(row)),
    },
  ],
  fields: [
    {
      name: "purchaseOrderId",
      label: "Purchase Order",
      type: "select",
      required: true,
      optionsEndpoint: `${PURCHASE}/purchase-orders`,
      optionLabel: "poNumber",
      showOnCreate: false,
      showOnEdit: false,
    },
    {
      name: "warehouseId",
      label: "Warehouse",
      type: "select",
      required: true,
      optionsEndpoint: "/v1/api/inventory/warehouses",
      optionLabel: "name",
      showOnCreate: false,
      showOnEdit: false,
    },
    {
      name: "receiptDate",
      label: "Receipt Date",
      type: "date",
      required: true,
      get defaultValue() {
        return todayIso();
      },
      showOnCreate: false,
      showOnEdit: false,
    },
    { name: "items", label: "Items", defaultValue: [], showOnCreate: false, showOnEdit: false },
  ],
  searchFields: ["receiptNumber", "poNumber", "vendorName", "receiptDate"],
  normalizeForm: (row) => ({
    purchaseOrderId: row.purchaseOrder?.id ?? row.purchaseOrderId ?? "",
    poNumber: row.poNumber || row.purchaseOrder?.poNumber || "",
    warehouseId: row.warehouse?.id ?? row.warehouseId ?? "",
    receiptDate: dateOnly(row.receiptDate),
    items: row.items || row.lineItems || [],
    remarks: row.remarks ?? "",
  }),
  buildPayload: (form) => ({
    purchaseOrderId: toNumberOrZero(form.purchaseOrderId),
    warehouseId: toNumberOrZero(form.warehouseId),
    receiptDate: form.receiptDate || todayIso(),
    shippingNoticeId: form.shippingNoticeId ? Number(form.shippingNoticeId) : null,
    remarks: form.remarks ? String(form.remarks).slice(0, 500) : null,
    items: (Array.isArray(form.items) ? form.items : []).map((item) => ({
      purchaseOrderLineItemId: toNumberOrZero(item.purchaseOrderLineItemId),
      productId: toNumberOrZero(item.productId) || null,
      productCode: item.productCode || null,
      productName: item.productName && item.productName !== "Product" ? item.productName : null,
      receivedQuantity: toNumberOrZero(item.receivedQuantity),
      acceptedQuantity: toNumberOrZero(item.acceptedQuantity),
      rejectedQuantity: toNumberOrZero(item.rejectedQuantity),
      remarks: toNumberOrZero(item.rejectedQuantity) > 0 ? item.remarks || null : null,
      // Only send what the product tracks (tracking unknown = send whatever was entered).
      batchNumber: item.tracking?.batch === false ? null : item.batchNumber || null,
      manufacturingDate: item.tracking?.batch === false ? null : item.manufacturingDate || null,
      expiryDate: item.tracking?.expiry === false ? null : item.expiryDate || null,
      serialNumbers:
        item.tracking?.serial === false
          ? []
          : Array.isArray(item.serialNumbers)
            ? item.serialNumbers.map((serial: unknown) => String(serial ?? "").trim()).filter(Boolean)
            : [],
    })),
  }),
  renderCustomForm: ({ form, setForm, options, editingRow, onClose, onSubmit, submitting }) => {
    const approvedPurchaseOrders = (options.purchaseOrderId || []).filter((option) =>
      ["APPROVED", "SENT", "PARTIALLY_RECEIVED"].includes(String(option.raw?.status || "").toUpperCase())
    );

    return (
      <GoodsReceiptEditor
        form={form}
        purchaseOrders={approvedPurchaseOrders}
        // Goods go into a warehouse in use (the server refuses an inactive one, and a vendor's consignment location);
        // a receipt being edited keeps showing the warehouse it already names
        warehouses={(options.warehouseId || []).filter(
          (option) =>
            String(option.value) === String(form.warehouseId ?? "") ||
            (option.raw?.active !== false && option.raw?.isActive !== false && option.raw?.consignmentType !== "VENDOR_OWNED")
        )}
        isEditing={Boolean(editingRow)}
        onChange={(name, value) => setForm((current) => ({ ...current, [name]: value }))}
        onCancel={onClose}
        onSubmit={onSubmit}
        submitting={submitting}
      />
    );
  },
};
