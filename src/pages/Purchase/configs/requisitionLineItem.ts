import type { PurchaseResourceConfig } from "../resource/types";
import { makeRelation, toNumberOrZero } from "../resource/values";
import { PRODUCTS, PURCHASE } from "./shared";

export const requisitionLineItemConfig: PurchaseResourceConfig = {
  title: "Requisition Line Items",
  singular: "Requisition Line Item",
  editSubtitle: "Change this product line of the requisition.",
  description: "Manage line items for purchase requisitions.",
  formSubtitle: "Add a product line to this requisition.",
  endpoint: `${PURCHASE}/requisition-line-items`,
  // Lines change only while their requisition is a draft (the server refuses otherwise)
  columns: [
    { key: "productName", label: "Product" },
    { key: "productCode", label: "Code" },
    { key: "quantity", label: "Quantity" },
    { key: "unitOfMeasure", label: "UOM" },
  ],
  fields: [
    {
      name: "requisitionId",
      label: "Requisition",
      type: "select",
      required: true,
      optionsEndpoint: `${PURCHASE}/purchase-requisitions`,
      optionLabel: (row) => row.requisitionNumber || row.notes || "Requisition",
      getOptions: ({ form, options }) =>
        (options.requisitionId || []).filter(
          (option) =>
            String(option.raw?.status || "").toUpperCase() === "DRAFT" ||
            String(option.value) === String(form.requisitionId ?? "")
        ),
    },
    {
      name: "productId",
      label: "Product",
      type: "select",
      required: true,
      optionsEndpoint: PRODUCTS,
      optionLabel: "productName",
    },
    { name: "quantity", label: "Quantity", type: "number", required: true, defaultValue: 1 },
    { name: "unitOfMeasure", label: "Unit Of Measure (blank = product's unit)" },
    { name: "remarks", label: "Remarks", type: "textarea", gridClassName: "md:col-span-2" },
  ],
  searchFields: ["productName", "productCode", "unitOfMeasure", "remarks"],
  normalizeForm: (row) => ({
    requisitionId: row.requisitionId ?? row.requisition?.id ?? "",
    productId: row.productId ?? row.product?.id ?? "",
    quantity: row.quantity ?? 1,
    unitOfMeasure: row.unitOfMeasure || "",
    remarks: row.remarks || "",
  }),
  buildPayload: (form) => ({
    requisition: makeRelation(form.requisitionId),
    productId: toNumberOrZero(form.productId) || null,
    quantity: toNumberOrZero(form.quantity),
    unitOfMeasure: form.unitOfMeasure,
    remarks: form.remarks,
  }),
};
