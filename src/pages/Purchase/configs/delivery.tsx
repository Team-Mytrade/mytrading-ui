import { todayIso } from "../../../company/format";
import type { PurchaseResourceConfig } from "../resource/types";
import { makeRelation } from "../resource/values";
import { PURCHASE, dateOnly, dateText } from "./shared";
import { statusBadge, statusLabel } from "./status";

export const deliveryConfig: PurchaseResourceConfig = {
  title: "Deliveries",
  singular: "Delivery",
  record: { code: "purchaseOrder.poNumber", party: "vendorName" },
  description: "Manage purchase deliveries by vendor, order, and delivery date.",
  formSubtitle: "Track delivery of a purchase order.",
  endpoint: `${PURCHASE}/deliveries`,
  columns: [
    { key: "purchaseOrder.poNumber", label: "PO Number" },
    { key: "vendorName", label: "Vendor" },
    { key: "deliveryDate", label: "Delivery Date", render: (row) => dateText(row.deliveryDate), sortValueGetter: (row) => dateOnly(row.deliveryDate) },
    {
      key: "purchaseOrder.status",
      label: "PO Status",
      render: (row) => statusBadge(row.purchaseOrder?.status),
      exportValue: (row) => statusLabel(row.purchaseOrder?.status),
    },
  ],
  fields: [
    {
      name: "purchaseOrderId",
      label: "Purchase Order",
      type: "select",
      required: true,
      optionsEndpoint: `${PURCHASE}/purchase-orders`,
      optionLabel: (row) => [row.poNumber, row.vendor?.name ?? row.vendorName].filter(Boolean).join(" · ") || `PO #${row.id}`,
    },
    {
      name: "deliveryDate",
      label: "Delivery Date",
      type: "date",
      required: true,
      get defaultValue() {
        return todayIso();
      },
    },
  ],
  searchFields: ["purchaseOrder.poNumber", "vendorName", "deliveryDate"],
  normalizeForm: (row) => ({
    purchaseOrderId: row.purchaseOrder?.id ?? "",
    deliveryDate: dateOnly(row.deliveryDate),
  }),
  buildPayload: (form) => ({
    purchaseOrder: makeRelation(form.purchaseOrderId),
    deliveryDate: form.deliveryDate,
  }),
};
