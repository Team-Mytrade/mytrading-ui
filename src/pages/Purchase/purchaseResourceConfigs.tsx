import React from "react";
import axios from "axios";
import { ShoppingCartIcon } from "@heroicons/react/24/outline";
import {
  makeRelation,
  PurchaseRecord,
  PurchaseResourceConfig,
  SelectOption,
  toNumberOrZero,
} from "./PurchaseResourcePage";
import LineItemsEditor, { LineItem, taxRateFromCode } from "../Purchase/LineItemsEditor";
import { numberProblem, wholeQuantityProblem } from "./lineNumbers";
import RequisitionNote from "../../smartchecks/RequisitionNote";
import GoodsReceiptEditor from "../purchase-service/GoodsReceiptEditor";
import GoodsReceiptSyncAction from "../purchase-service/GoodsReceiptSyncAction";
import RequesterField from "./RequesterField";
import RequisitionWorkflowActions from "./RequisitionWorkflowActions";
import RequisitionItems from "./RequisitionItems";
import PurchaseOrderDocumentActions from "../purchase-service/PurchaseOrderDocumentActions";
import VendorAnswerPanel from "../Portal/VendorAnswerPanel";
import { PurchasePriceCheck } from "../../smartchecks/SmartCheckPanels";
import LandedEstimate from "../../smartchecks/LandedEstimate";
import ApprovalAdvice from "../../smartchecks/ApprovalAdvice";
import { todayIso } from "../../utils/localDate";
import { APP_ROUTES, recordLink } from "../../utils/appRoutes";
import { formatMoney, formatDate, companyCurrency, currencyChoices } from "../../company/format";

import { t } from "../../i18n/i18n";
const PURCHASE = "/v1/api/purchase";
// Products and categories live in the product catalogue (the purchase service has neither)
const CATEGORIES = "/v1/api/common/product-categories";
const PRODUCT_CATALOGUE_PRODUCTS = "/v1/api/common/products";

const boolText = (value: boolean, onText = "Enabled", offText = "Disabled") => (
  <span className={value ? "text-green-700 dark:text-green-400" : "text-gray-500 dark:text-gray-400"}>{value ? onText : offText}</span>
);

/** Status names shown to users (SUBMITTED reads better as "Pending Approval"). */
const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Pending Approval",
  PENDING: "Pending",
  APPROVED: "Approved",
  SENT: "Sent to Vendor",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  CLOSED: "Closed",
  RECEIVED: "Received",
  PARTIALLY_RECEIVED: "Partly Received",
  ISSUED: "Issued",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

/** Readable status text (for export and anywhere a badge can't be used). */
const statusLabel = (value: unknown) => {
  const status = String(value || "").toUpperCase();
  if (!status) return "--";
  return t(STATUS_LABELS[status] || status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " "));
};

const statusBadge = (value: string) => {
  const status = String(value || "").toUpperCase();
  if (!status) return <span className="text-gray-400">--</span>;
  // One colour per meaning, with dark-mode variants.
  const tone =
    ["APPROVED", "RECEIVED", "ACTIVE", "ISSUED", "ACCEPTED"].includes(status)
      ? "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300"
      : ["REJECTED", "INACTIVE"].includes(status)
        ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
        : ["SUBMITTED", "PENDING", "PARTIALLY_RECEIVED", "SENT"].includes(status)
          ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
          : status === "DRAFT"
            ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            : ["CANCELLED", "CLOSED"].includes(status)
              ? "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
              : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";

  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>
      {statusLabel(status)}
    </span>
  );
};

/**
 * Any date the API returns → "YYYY-MM-DD" (what the date picker needs), or "" if empty.
 * Handles "2026-10-22", "2026-10-22T00:00:00", [2026, 10, 22] (Java LocalDate as array)
 * and "22-10-2026" / "22/10/2026".
 */
const dateOnly = (value: unknown): string => {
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
/** A date column's text, in the company's date format. Sort these columns by dateOnly. */
const dateText = (value: unknown) => formatDate(dateOnly(value), "--");
const EMPTY_OPTIONS: SelectOption[] = [];
const EMPTY_LINE_ITEMS: LineItem[] = [];


type RequisitionItemsEditorProps = {
  form: PurchaseRecord;
  setForm: React.Dispatch<React.SetStateAction<PurchaseRecord>>;
  options: Record<string, SelectOption[]>;
};

/** Renders product choices sourced from the live Product Catalogue list. */
const RequisitionItemsEditor = ({ form, setForm, options }: RequisitionItemsEditorProps) => {
    const products = options.productId || EMPTY_OPTIONS;
  const items = Array.isArray(form.items) ? (form.items as LineItem[]) : EMPTY_LINE_ITEMS;

  // Copies product code, name and UOM from the Product Catalogue onto each line.
  const withProductDetails = (next: LineItem[]) =>
    next.map((item) => {
      const product = products.find((option) => String(option.value) === String(item.productId))?.raw;
      if (!product) return item;
      return {
        ...item,
              productCode: product.productCode ?? (item as PurchaseRecord).productCode ?? "",
        productName: product.productName ?? (item as PurchaseRecord).productName ?? "",
        unitOfMeasure: item.unitOfMeasure || product.uom || "PIECES",
      };
    });

  return (
    <>
    <RequisitionNote
      products={products.map((option) => ({
        id: String(option.value), code: option.raw?.productCode, name: option.label, uom: String(option.raw?.uom || "PIECES"),
        units: Array.isArray(option.raw?.units) ? option.raw.units : null, purchaseUnit: option.raw?.purchaseUnit ?? null,
      }))}
      items={items}
      date={String(form.requiredByDate || "")}
      notes={String(form.notes || "")}
      onAdd={(add) => setForm((current) => ({
        ...current, items: withProductDetails(add.items),
        ...(add.date ? { requiredByDate: add.date } : {}), ...(add.notes ? { notes: add.notes } : {}),
      }))}
    />
    <LineItemsEditor
      items={items}
      onChange={(next) => setForm((current) => ({ ...current, items: withProductDetails(next) }))}
      products={products.map((option) => ({
        id: option.value,
        productName: option.label,
        uom: String(option.raw?.uom || "PIECES"),
        categoryId: option.raw?.productCategory?.id ?? option.raw?.category?.id ?? option.raw?.categoryId ?? "",
        // The product's own units, as on the purchase order: that one is refused in any other
        units: Array.isArray(option.raw?.units) ? option.raw.units : null,
        purchaseUnit: option.raw?.purchaseUnit ?? null,
      }))}
      uomOptions={["PIECES", "BOX", "PACK", "KILOGRAM", "GRAM", "LITRE", "METER"]}
    />
    </>
  );
};

// ─────────────────────────────────────────────────────────────
// VENDORS
// ─────────────────────────────────────────────────────────────
export const vendorConfig: PurchaseResourceConfig = {
  title: "Vendors",
  singular: "Vendor",
  formSubtitle:"Add or update a supplier record.",
  description: "Create and manage purchase vendors from the Purchase Service vendor controller.",
  endpoint: `${PURCHASE}/vendors`,
  allowInlineActiveToggle: true,
  columns: [
    { key: "name", label: "Vendor Name" },
    { key: "contactName", label: "Contact" },
    {
      key: "contactEmail",
      label: "Email",
      render: (row) => {
        const email = row.contactEmail || "--";
        return (
          <span className="block max-w-[180px] truncate text-sm text-gray-700" title={email}>
            {email}
          </span>
        );
      },
    },
    { key: "contactPhone", label: "Phone" },
    { key: "city", label: "City" },
    { key: "active", label: "Status" },
  ],
  fields: [
    { name: "name", label: "Vendor Name", required: true },
    { name: "contactName", label: "Contact Name" },
    { name: "contactEmail", label: "Contact Email", type: "email" },
    { name: "contactPhone", label: "Contact Phone", type: "tel" },
    { name: "address", label: "Address", type: "textarea", gridClassName: "md:col-span-2" },
    { name: "city", label: "City" },
    { name: "state", label: "State" },
    { name: "postalCode", label: "Postal Code" },
    { name: "country", label: "Country" },
    { name: "active", label: "Active", type: "checkbox", defaultValue: true },
  ],
  searchFields: ["name", "contactName", "contactEmail", "city", "country"],
  buildPayload: (form) => ({
    name: form.name || "",
    contactName: form.contactName || "",
    contactEmail: form.contactEmail || "",
    contactPhone: form.contactPhone || "",
    address: form.address || "",
    city: form.city || "",
    state: form.state || "",
    postalCode: form.postalCode || "",
    country: form.country || "",
    active: Boolean(form.active),
  }),
};

// ─────────────────────────────────────────────────────────────
// TERMS AND CONDITIONS
// ─────────────────────────────────────────────────────────────
export const termsConfig: PurchaseResourceConfig = {
  title: "Terms and Conditions",
  formSubtitle: "Terms that can be attached to a purchase order.",
  description: "Maintain the terms and conditions used on purchase orders.",
  endpoint: `${PURCHASE}/terms`,
  allowInlineActiveToggle: true,
  columns: [
    { key: "title", label: "Title" },
    { key: "content", label: "Content" },
    { key: "active", label: "Status" },
  ],
  fields: [
    { name: "title", label: "Title", required: true },
    { name: "active", label: "Active", type: "checkbox", defaultValue: true },
    {
      name: "content",
      label: "Content",
      type: "textarea",
      required: true,
      gridClassName: "md:col-span-2",
    },
  ],
  searchFields: ["title", "content"],
  buildPayload: (form) => ({
    title: form.title || "",
    content: form.content || "",
    active: Boolean(form.active),
  }),
};

// ─────────────────────────────────────────────────────────────
// PRODUCT CATEGORIES
// ─────────────────────────────────────────────────────────────
export const productCategoryConfig: PurchaseResourceConfig = {
  title: "Product Categories",
  singular: "Product Category",
  description: "Manage product categories used by purchase products and requisition line items.",
  formSubtitle:"Group products under a category.",
  endpoint: CATEGORIES,
  getByIdEndpoint: (row) => `${CATEGORIES}/${row.id}`,
  columns: [
    { key: "categoryCode", label: "Code" },
    { key: "categoryName", label: "Category Name" },
    { key: "shortCode", label: "Short Code" },
    { key: "parentName", label: "Parent" },
    { key: "active", label: "Status" },
  ],
  fields: [
    { name: "categoryCode", label: "Category Code", required: true },
    { name: "categoryName", label: "Category Name", required: true },
    { name: "shortCode", label: "Short Code" },
    {
      name: "parentId",
      label: "Parent Category",
      type: "select",
      optionsEndpoint: CATEGORIES,
      optionLabel: "categoryName",
    },
    { name: "description", label: "Description", type: "textarea", gridClassName: "md:col-span-2" },
    { name: "active", label: "Active", type: "checkbox", defaultValue: true },
  ],
  searchFields: ["categoryCode", "categoryName", "shortCode", "parentName"],
  buildPayload: (form) => {
    const payload: Record<string, unknown> = {
      categoryCode: form.categoryCode,
      categoryName: form.categoryName,
      shortCode: form.shortCode,
      description: form.description,
      active: Boolean(form.active),
    };
    const parentId = toNumberOrZero(form.parentId);
    if (parentId > 0) payload.parentId = parentId;
    return payload;
  },
};

// ─────────────────────────────────────────────────────────────
// PRODUCTS
// ─────────────────────────────────────────────────────────────
export const productConfig: PurchaseResourceConfig = {
  title: "Products",
  singular: "Product",
  description: "Maintain purchase products from the purchase product controller.",
  formSubtitle: "Add or update a product you buy.",
  endpoint: `${PURCHASE}/products`,
  scope: { idParam: "productId", nameParam: "productName", label: "Product" },
  columns: [
    { key: "productCode", label: "Code" },
    { key: "productName", label: "Product Name" },
    { key: "categoryName", label: "Category" },
    { key: "brand", label: "Brand" },
    { key: "uom", label: "UOM" },
    { key: "standardCost", label: "Standard Cost" },
    { key: "sellingPrice", label: "Selling Price" },
    { key: "stockItem", label: "Stock Item", render: (row) => boolText(Boolean(row.stockItem)) },
    { key: "serviceItem", label: "Service Item", render: (row) => boolText(Boolean(row.serviceItem)) },
    { key: "active", label: "Status" },
  ],
  fields: [
    { name: "productName", label: "Product Name", required: true },
    { name: "shortName", label: "Short Name" },
    { name: "description", label: "Description", type: "textarea", gridClassName: "md:col-span-2" },
    {
      name: "categoryId",
      label: "Category",
      type: "select",
      required: true,
      optionsEndpoint: CATEGORIES,
      optionLabel: "categoryName",
    },
    { name: "brand", label: "Brand" },
    { name: "modelNo", label: "Model No" },
    { name: "barcode", label: "Barcode" },
    {
      name: "uom",
      label: "UOM",
      type: "select",
      defaultValue: "PIECES",
      options: ["PIECES", "KG", "LITER", "METER", "BOX", "PACK"].map((item) => ({
        value: item,
        label: item,
      })),
    },
    { name: "standardCost", label: "Standard Cost", type: "number", defaultValue: 0 },
    { name: "sellingPrice", label: "Selling Price", type: "number", defaultValue: 0 },
    { name: "taxCode", label: "Tax Code" },
    { name: "stockItem", label: "Stock Item", type: "checkbox", defaultValue: true },
    { name: "serviceItem", label: "Service Item", type: "checkbox", defaultValue: false },
    { name: "serialTracking", label: "Serial Tracking", type: "checkbox", defaultValue: false },
    { name: "batchTracking", label: "Batch Tracking", type: "checkbox", defaultValue: false },
    { name: "active", label: "Active", type: "checkbox", defaultValue: true },
  ],
  searchFields: ["productCode", "productName", "categoryName", "brand", "uom"],
  normalizeForm: (row) => ({ ...row, categoryId: row.category?.id ?? row.categoryId ?? "" }),
  buildPayload: (form) => ({
    productName: form.productName,
    shortName: form.shortName,
    description: form.description,
    categoryId: toNumberOrZero(form.categoryId),
    brand: form.brand,
    modelNo: form.modelNo,
    barcode: form.barcode,
    uom: form.uom || "PIECES",
    standardCost: toNumberOrZero(form.standardCost),
    sellingPrice: toNumberOrZero(form.sellingPrice),
    taxCode: form.taxCode,
    stockItem: Boolean(form.stockItem),
    serviceItem: Boolean(form.serviceItem),
    serialTracking: Boolean(form.serialTracking),
    batchTracking: Boolean(form.batchTracking),
    active: Boolean(form.active),
  }),
};

// ─────────────────────────────────────────────────────────────
// PURCHASE REQUISITIONS  — with icon-only Create PO action
// ─────────────────────────────────────────────────────────────
/** Today's date as YYYY-MM-DD in local time (toISOString() uses UTC). */
const todayLocal = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** PR status in upper case; a PR without a status is treated as DRAFT. */
/** A PO can be changed only while it is waiting for approval and nothing has been received. */
const isPoEditable = (row: PurchaseRecord) => {
  const approval = String(row.approvalStatus || "PENDING").toUpperCase();
  const status = String(row.status || "DRAFT").toUpperCase();
  return approval === "PENDING" && !["RECEIVED", "PARTIALLY_RECEIVED", "CANCELLED", "CLOSED"].includes(status);
};

/**
 * The backend writes the reject / cancel reason into `notes`, e.g. ",kbhjvgh Rejected: no budget".
 * Splits it into the requester's remarks and the reason. A separate rejectionReason /
 * cancellationReason field from the backend is used when present.
 */
const splitNotes = (value: unknown, row?: PurchaseRecord) => {
  const text = String(value ?? "").trim();
  const match = text.match(/\s*(Rejected|Cancelled|Canceled):\s*(.*)$/is);
  const separate = row?.rejectionReason || row?.cancellationReason;
  if (!match) return { remarks: text, reason: separate ? String(separate) : "", reasonLabel: "Reason" };
  const label = match[1].toLowerCase().startsWith("rej") ? "Rejection reason" : "Cancellation reason";
  return { remarks: text.slice(0, match.index).trim(), reason: match[2].trim(), reasonLabel: label };
};

const prStatus = (row: PurchaseRecord) => String(row.status || "DRAFT").toUpperCase();

export const purchaseRequisitionConfig: PurchaseResourceConfig = {
  title: "Purchase Requisitions",
  singular: "Purchase Requisition",
  editSubtitle: "Change the products, quantities or dates of this draft requisition.",
  formSubtitle: "Create a requisition with the products and quantities required.",
  description: "Create purchase requisitions for products from Common > Products.",
  endpoint: `${PURCHASE}/purchase-requisitions`,
  getByIdEndpoint: (row) => `${PURCHASE}/purchase-requisitions/${row.id}`,
  // Who asks, and for what: an approver decides on this
  detailsExtra: (row) => <RequisitionItems row={row} />,
  // Opened from a link (e.g. PR number in a PO): show only that requisition.
  scope: { idParam: "requisitionId", nameParam: "requisitionNumber", label: "Requisition" },
  // Status flow: DRAFT -> SUBMITTED -> APPROVED / REJECTED; CANCELLED.
  // Status changes only via the Submit/Approve/Reject/Cancel buttons.
  // Only a DRAFT PR can be edited or deleted; after Submit it is waiting for approval.
  canEditRow: (row) => prStatus(row) === "DRAFT",
  // Clickable status cards above the table (click one to show only those PRs).
  statsCards: () => [
    { key: "ALL", label: "All Requisitions", match: () => true, tone: "cyan" },
    { key: "DRAFT", label: "Draft", match: (row) => prStatus(row) === "DRAFT", tone: "slate" },
    { key: "SUBMITTED", label: "Pending Approval", match: (row) => prStatus(row) === "SUBMITTED", tone: "blue" },
    { key: "APPROVED", label: "Approved", match: (row) => prStatus(row) === "APPROVED", tone: "green" },
    { key: "REJECTED", label: "Rejected", match: (row) => prStatus(row) === "REJECTED", tone: "red" },
    { key: "CANCELLED", label: "Cancelled", match: (row) => prStatus(row) === "CANCELLED", tone: "amber" },
  ],
  canDeleteRow: (row) => prStatus(row) === "DRAFT",
  // Newest first
  defaultSort: { key: "id", order: "desc" },
  actionsWidth: 200,
  // Line items get their own tab.
  formExtrasSection: "Items",
  columns: [
    { key: "requisitionNumber", label: "PR Number" },
    {
      key: "requiredByDate",
      label: "Required By",
      // Shown in the company's format; sorting still uses the real date.
      render: (row) => dateText(row.requiredByDate ?? row.requiredDate),
      sortValueGetter: (row) => dateOnly(row.requiredByDate ?? row.requiredDate),
    },
    { key: "items", label: "Items", render: (row) => String(Array.isArray(row.items) ? row.items.length : 0) },
    // The backend adds "Rejected: <reason>" to the end of notes. Remarks shows the requester's text,
    // and for a rejected / cancelled PR the reason under it in red.
    {
      key: "notes",
      label: "Remarks",
      render: (row) => {
        const { remarks, reason, reasonLabel } = splitNotes(row.notes, row);
        if (!reason) return remarks || "--";
        return (
          <div className="leading-snug">
            <div>{remarks || "--"}</div>
            <div className="mt-0.5 text-xs text-red-600 dark:text-red-400">
              {t(reasonLabel)}: {reason}
            </div>
          </div>
        );
      },
      exportValue: (row) => splitNotes(row.notes, row).remarks,
      detailFormatter: (row) => splitNotes(row.notes, row).remarks || "--",
    },
    {
      key: "status",
      label: "Status",
      render: (row) => statusBadge(String(row.status ?? "")),
      detailFormatter: (row) => {
        const { reason, reasonLabel } = splitNotes(row.notes, row);
        return (
          <div className="space-y-1">
            {statusBadge(String(row.status ?? ""))}
            {reason && (
              <p className="text-sm text-red-700 dark:text-red-300">
                <span className="font-medium">{t(reasonLabel)}:</span> {reason}
              </p>
            )}
          </div>
        );
      },
      exportValue: (row) => {
        const { reason } = splitNotes(row.notes, row);
        return reason ? `${statusLabel(row.status)} (${reason})` : statusLabel(row.status);
      },
    },
  ],
  fields: [
    // Starts empty: the requester picks when the goods are really needed (today or later).
    {
      name: "requiredByDate", section: "Requisition Details",
      label: "Required By Date",
      type: "date",
      required: true,
      validate: (value) => {
        const date = String(value || "");
        if (!date) return null; // "required" message comes from required: true
        return date < todayLocal() ? t("Required-by date cannot be in the past") : null;
      },
    },
    // The requester is an employee. Blank = the signed-in user's own employee record (set by the
    // server); only approvers may raise a requisition for someone else.
    {
      name: "userId", section: "Requisition Details",
      label: "Requester",
      renderControl: ({ value, setValue }) => <RequesterField value={value} onChange={setValue} />,
      validate: (value) => (value !== "" && value != null && toNumberOrZero(value) <= 0 ? t("Enter a valid employee ID") : null),
    },
    // Shown as "Remarks"; the API field is still `notes`.
    { name: "notes", section: "Requisition Details", label: "Remarks", type: "textarea", gridClassName: "md:col-span-2" },
    {
      name: "productId",
      label: "Product",
      type: "select",
      optionsEndpoint: PRODUCT_CATALOGUE_PRODUCTS,
      optionLabel: "productName",
      gridClassName: "hidden",
    },
  ],
  searchFields: ["requisitionNumber", "notes", "status", "userId"],
  initialFormState: {
    requiredByDate: "",
    userId: "",
    notes: "",
    items: [],
  },
  normalizeForm: (row) => ({
    requiredByDate: dateOnly(row.requiredByDate ?? row.requiredDate ?? row.required_by_date),
    userId: row.userId ?? "",
    // Edit shows only the requester's remarks, not the "Rejected: …" part added by the backend.
    notes: splitNotes(row.notes || row.remarks, row).remarks,
    items: Array.isArray(row.items) ? row.items : [],
  }),
  validateForm: (form) => {
    // The date is checked on its own field
    const items = Array.isArray(form.items) ? (form.items as LineItem[]) : [];
    if (!items.length) return t("Add at least one product.");
    const problems: string[] = [];
    if (items.some((item) => toNumberOrZero(item.productId) <= 0)) problems.push(t("Select a product for every line."));
    const badQuantity = items.find((item) => toNumberOrZero(item.quantity) !== 0 && wholeQuantityProblem(item.quantity, item.unitOfMeasure));
    if (badQuantity) problems.push(`${badQuantity.productName || t("Product")}: ${wholeQuantityProblem(badQuantity.quantity, badQuantity.unitOfMeasure)}`);
    if (items.some((item) => toNumberOrZero(item.quantity) === 0)) problems.push(t("Each line must have a quantity greater than zero."));

    const productIds = items.map((item) => String(item.productId || "")).filter(Boolean);
    if (new Set(productIds).size !== productIds.length) {
      problems.push(t("The same product is added more than once. Combine them into one line."));
    }
    return problems;
  },
  renderFormExtras: ({ form, setForm, options }) => (
    <RequisitionItemsEditor form={form} setForm={setForm} options={options} />
  ),
  // Field names match the Purchase service (requiredByDate, userId, notes).
  // No status: it changes only through the workflow buttons (Submit/Approve/Reject/Cancel).
  buildPayload: (form, editingRow) => ({
    requiredByDate: form.requiredByDate,
    userId: toNumberOrZero(form.userId) || null,
    notes: String(form.notes || "").trim() || null,
    items: (Array.isArray(form.items) ? form.items : [])
      .filter((item) => item.productId && Number(item.quantity) > 0)
      .map((item) => {
        const lineId = toNumberOrZero(item.id);
        return {
          ...(lineId > 0 ? { id: lineId, requisitionId: editingRow?.id } : {}),
          productId: toNumberOrZero(item.productId),
          productCode: item.productCode || "",
          productName: item.productName || "",
          quantity: toNumberOrZero(item.quantity),
          unitOfMeasure: item.unitOfMeasure || "PIECES",
          estimatedUnitCost: toNumberOrZero(item.estimatedUnitCost ?? item.unitPrice),
          remarks: String(item.remarks || "").trim(),
        };
      }),
  }),
  // Workflow buttons by status and permission (the server enforces both), plus Create PO once approved.
  renderRowActions: (row, { refreshRows }) => (
    <>
      <RequisitionWorkflowActions row={row} refreshRows={refreshRows} />
      {/* Create PO only for an APPROVED PR. */}
      {prStatus(row) === "APPROVED" && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            document.dispatchEvent(
              new CustomEvent("purchase:convert-requisition", {
                detail: { requisitionId: row.id },
              })
            );
          }}
          title={t("Create Purchase Order")}
          aria-label={t("Create Purchase Order")}
          // Icon only, same look as the edit/delete icons; the tooltip says what it does.
          className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-cyan-50 hover:text-cyan-600 dark:text-gray-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
        >
          <ShoppingCartIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </>
  ),
};

// ─────────────────────────────────────────────────────────────
// REQUISITION LINE ITEMS
// ─────────────────────────────────────────────────────────────
export const requisitionLineItemConfig: PurchaseResourceConfig = {
  title: "Requisition Line Items",
  singular: "Requisition Line Item",
  editSubtitle: "Change this product line of the requisition.",
  description: "Manage line items for purchase requisitions.",
  formSubtitle:"Add a product line to this requisition.",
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
      optionsEndpoint: PRODUCT_CATALOGUE_PRODUCTS,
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

/** Which order is being approved or rejected: its number, vendor and total. */
const approvalQuestion = (row: PurchaseRecord) =>
  [row.poNumber, row.vendor?.name || row.vendorName, row.totalAmount == null ? null : formatMoney(toNumberOrZero(row.totalAmount), { currency: row.currency })]
    .filter(Boolean).join(" · ");

// ─────────────────────────────────────────────────────────────
// PURCHASE ORDERS  — with line items + auto-fill
// ─────────────────────────────────────────────────────────────
export const purchaseOrderConfig: PurchaseResourceConfig = {
  title: "Purchase Orders",
  singular: "Purchase Order",
  editSubtitle: "Change the vendor, delivery, terms or items of this order.",
  customRecord: "PURCHASE_ORDER",
  // PUR-1: what the vendor answered in the vendor portal
  // ... and what is above the usual price (smart check)
  detailsExtra: (row) => <>{String(row.status || "DRAFT").toUpperCase() === "DRAFT" && ["PENDING", "IN_REVIEW"].includes(String(row.approvalStatus))
    && <ApprovalAdvice kind="orders" id={Number(row.id) || null} />}<PurchasePriceCheck orderId={Number(row.id) || null} /><LandedEstimate kind="order" id={Number(row.id) || null} /><VendorAnswerPanel row={row} /></>,
  description: "Create and update purchase orders with vendor, requisition, terms, and totals.",
  formSubtitle: "Create a purchase order for an approved vendor.",
  formPresentation: "drawer",
  drawerWide: true,
  // Newest first
  defaultSort: { key: "id", order: "desc" },
  // Four icons (print, email, letter of credit, cancel)
  actionsWidth: 180,
  allowCreate: false,
  endpoint: `${PURCHASE}/purchase-orders`,
  getByIdEndpoint: (row) => `${PURCHASE}/purchase-orders/${row.id}`,
  // Opened from a link (e.g. PO number in a GRN): show only that order.
  scope: { idParam: "purchaseOrderId", nameParam: "poNumber", label: "Purchase Order" },
  // Only a PO still waiting for approval can be edited or deleted (vendor, dates, items…).
  // Once approved it has gone to the vendor: cancel it and create a new PO instead.
  canEditRow: (row) => isPoEditable(row),
  canDeleteRow: (row) => isPoEditable(row),
  formExtrasSection: "Items & Pricing",
  // Clickable cards: approval first (what needs action), then delivery progress.
  statsCards: () => {
    const approval = (row: PurchaseRecord) => String(row.approvalStatus || "PENDING").toUpperCase();
    const status = (row: PurchaseRecord) => String(row.status || "").toUpperCase();
    return [
      { key: "ALL", label: "All Orders", match: () => true, tone: "cyan" },
      // In review: a large order with its first of two approvals
      { key: "PENDING", label: "Pending Approval", match: (row) => approval(row) === "PENDING" || approval(row) === "IN_REVIEW", tone: "blue" },
      { key: "APPROVED", label: "Approved", match: (row) => approval(row) === "APPROVED", tone: "green" },
      { key: "REJECTED", label: "Rejected", match: (row) => approval(row) === "REJECTED", tone: "red" },
      { key: "RECEIVED", label: "Received", match: (row) => status(row) === "RECEIVED", tone: "slate" },
    ];
  },
  // The PO API returns the vendor as a nested object (row.vendor.name), so the column reads from there.
  // Only one Vendor column (the name). The vendor code is still shown in the details drawer.
  // The statuses come early and the columns are narrow, so the pinned row actions never cover the Approval buttons
  columns: [
    { key: "poNumber", label: "PO Number", minWidth: 110 },
    {
      key: "vendorName",
      label: "Vendor",
      minWidth: 140,
      render: (row) => row.vendor?.name || row.vendorName || row.name || "--",
      // Click → Vendors page showing only this vendor.
      link: (row) =>
        recordLink(APP_ROUTES.vendors, "vendorId", row.vendor?.id ?? row.vendorId, "vendorName", row.vendor?.name || row.vendorName),
    },
    // Two different statuses: where the PO is in its life (DRAFT → RECEIVED) and its approval.
    { key: "status", label: "PO Status", minWidth: 136, render: (row) => statusBadge(row.status), exportValue: (row) => statusLabel(row.status) },
    { key: "approvalStatus", label: "Approval", minWidth: 160 },
    {
      key: "requisitionNumber",
      label: "PR Number",
      minWidth: 110,
      render: (row) => row.requisitionNumber || row.requisition?.requisitionNumber || "--",
      // Click → Purchase Requisitions page showing only this PR.
      link: (row) =>
        recordLink(
          APP_ROUTES.purchaseRequisitions,
          "requisitionId",
          row.requisitionId ?? row.requisition?.id,
          "requisitionNumber",
          row.requisitionNumber || row.requisition?.requisitionNumber
        ),
    },
    { key: "orderDate", label: "Order Date", minWidth: 105, render: (row) => dateText(row.orderDate), sortValueGetter: (row) => dateOnly(row.orderDate) },
    { key: "expectedDeliveryDate", label: "Expected Delivery", minWidth: 105, render: (row) => dateText(row.expectedDeliveryDate), sortValueGetter: (row) => dateOnly(row.expectedDeliveryDate) },
    {
      key: "totalAmount",
      label: "Total",
      minWidth: 120,
      render: (row) =>
        row.totalAmount == null
          ? "--"
          : formatMoney(Number(row.totalAmount), row.currency),
    },
  ],
  inlineSelectFields: [
    {
      name: "approvalStatus",
      // In review: over the company's second-approval limit, approved once; Approve again (another person) approves it
      options: [
        { value: "PENDING", label: "Pending" },
        { value: "IN_REVIEW", label: "1 of 2 approved", currentOnly: true },
        { value: "APPROVED", label: "Approved" },
        { value: "REJECTED", label: "Rejected" },
      ],
      buttons: [
        { value: "APPROVED", label: "Approve", tone: "success", question: approvalQuestion },
        { value: "REJECTED", label: "Reject", tone: "danger", question: approvalQuestion },
      ],
      // Approval-status changes need PURCHASE:APPROVE, and are decided only while the PO is a draft
      permission: "APPROVE",
      canChangeRow: (row) => String(row.status || "DRAFT").toUpperCase() === "DRAFT",
      lockedTitle: "Already decided: the order has moved on from draft",
      onChange: async (row, status) => {
        await axios.put(`${PURCHASE}/approval-status/${row.id}/${status}`);
      },
    },
  ],
  fields: [
    {
      name: "vendorId", section: "Vendor & Delivery",
      label: "Vendor",
      type: "select",
      required: true,
      optionsEndpoint: "/v1/api/common/vendors",
      optionLabel: "name",
      searchable: true,
      // Only active vendors can get a new PO (the server refuses an inactive one with "Vendor is inactive").
      // The PO's current vendor stays in the list on edit, even if it was deactivated later.
      getOptions: ({ form, options }) =>
        (options.vendorId || []).filter(
          (option) => option.raw?.active !== false || String(option.value) === String(form.vendorId ?? "")
        ),
      onValueChange: (value, { options }) => {
        const vendor = options.vendorId?.find((option) => String(option.value) === String(value))?.raw;
        return { vendorCode: vendor?.vendorCode || "", name: vendor?.name || "" };
      },
    },
    {
      name: "purchaseRequisitionId", section: "Vendor & Delivery",
      label: "Purchase Requisition",
      type: "select",
      required: true,
      // One PO belongs to one PR. On edit the PR is shown as text and can't be changed;
      // the PO's items were copied from that PR.
      readOnlyOnEdit: true,
      // Read-only text: the PR number (falls back when the PR list doesn't include this PR).
      displayValue: (form) => form.requisitionNumber || null,
      // When creating, only APPROVED PRs can be picked (normally it is already filled from 🛒 Create PO).
      getOptions: ({ form, options }) =>
        (options.purchaseRequisitionId || []).filter(
          (option) =>
            String(option.raw?.status || "").toUpperCase() === "APPROVED" ||
            String(option.value) === String(form.purchaseRequisitionId ?? "")
        ),
      optionsEndpoint: `${PURCHASE}/purchase-requisitions`,
      optionLabel: (row) => row.requisitionNumber || row.notes || "Requisition",
      onValueChange: (value, { options }) => {
        const selected = options.purchaseRequisitionId?.find(
          (o) => String(o.value) === String(value)
        );
        if (!selected?.raw) return { items: [] };

        const requisitionItems: PurchaseRecord[] = Array.isArray(selected.raw.items)
          ? (selected.raw.items as PurchaseRecord[])
          : [];
        const items: LineItem[] = requisitionItems.map((item, index: number) => {
          const productId = item.productId ?? item.product?.id ?? "";
          const product = options.productId?.find(
            (option) => String(option.value) === String(productId)
          )?.raw;

          return {
            // New PO lines: no id, so they are not mistaken for existing PO line ids.
            id: `new-${index}`,
            productId,
            // The PR API returns productCode / productName at the top level of each item.
            productCode: item.productCode ?? product?.productCode ?? "",
            productName: item.productName ?? item.product?.productName ?? product?.productName ?? "",
            categoryId: item.category?.id ?? item.categoryId ?? product?.productCategory?.id ?? product?.category?.id ?? product?.categoryId ?? "",
            quantity: item.quantity ?? 1,
            // Requested quantity: the PO may order this much or less (checked on save).
            prQuantity: item.quantity ?? 1,
            // PR estimate if given, otherwise the product's standard cost; the buyer can change it.
            unitPrice: toNumberOrZero(item.estimatedUnitCost) || toNumberOrZero(product?.standardCost),
            unitOfMeasure: item.unitOfMeasure ?? product?.uom ?? "PIECES",
            remarks: item.remarks ?? "",
          };
        });

        return { items };
      },
    },
    {
      name: "orderDate", section: "Vendor & Delivery",
      label: "Order Date",
      type: "date",
      required: true,
      defaultValue: todayIso(),
    },
    { name: "expectedDeliveryDate", section: "Vendor & Delivery", label: "Expected Delivery Date", type: "date", required: true },
    {
      name: "currency", section: "Terms & Shipping", label: "Currency", type: "select", required: true,
      // Read when the form opens: the company's currency
      get defaultValue() {
        return companyCurrency();
      },
      get options() {
        return currencyChoices().map((value) => ({ value, label: value }));
      },
    },
    { name: "paymentTerms", section: "Terms & Shipping", label: "Payment Terms", type: "select", required: true, options: ["Due on Receipt", "Advance Payment", "7 Days", "15 Days", "30 Days", "45 Days", "60 Days", "90 Days"].map((value) => ({ value, label: value })) },
    { name: "shippingAddress", section: "Terms & Shipping", label: "Shipping Address", type: "textarea", required: true, gridClassName: "md:col-span-2" },
    { name: "notes", section: "Terms & Shipping", label: "Notes", type: "textarea", gridClassName: "md:col-span-2" },
    { name: "productId", label: "Product", type: "select", optionsEndpoint: PRODUCT_CATALOGUE_PRODUCTS, optionLabel: "productName", gridClassName: "hidden" },
  ],
  searchFields: ["poNumber", "requisitionNumber", "approvalStatus", "status", "currency", "paymentTerms"],
  // A new PO starts empty (it is normally pre-filled from a requisition).
  initialFormState: {
    vendorId: "",
    vendorCode: "",
    name: "",
    purchaseRequisitionId: "",
    orderDate: todayLocal(),
    expectedDeliveryDate: "",
    get currency() {
      return companyCurrency();
    },
    paymentTerms: "30 Days",
    shippingAddress: "",
    notes: "",
    items: [],
  },
  validateForm: (form) => {
    const problems: string[] = [];
    const orderDate = String(form.orderDate || "");
    const expectedDeliveryDate = String(form.expectedDeliveryDate || "");
    if (orderDate && expectedDeliveryDate && expectedDeliveryDate < orderDate) {
      problems.push(t("Expected delivery date cannot be before the order date."));
    }

    const items = Array.isArray(form.items) ? form.items as LineItem[] : [];
    if (!items.length) return [...problems, t("Add at least one purchase-order line item.")];
    if (items.some((item) => toNumberOrZero(item.productId) <= 0)) {
      problems.push(t("Select a product for every purchase-order line item."));
    }
    const badQuantity = items.find((item) => toNumberOrZero(item.quantity) !== 0 && wholeQuantityProblem(item.quantity, item.unitOfMeasure));
    if (badQuantity) problems.push(`${badQuantity.productName || t("Product")}: ${wholeQuantityProblem(badQuantity.quantity, badQuantity.unitOfMeasure)}`);
    if (items.some((item) => toNumberOrZero(item.quantity) === 0)) {
      problems.push(t("Each purchase-order line item must have a quantity greater than zero."));
    }
    // Lines created from a PR carry the PR quantity; a PO may not order more than was requested.
    const overOrdered = items.find((item) => {
      const prQuantity = toNumberOrZero((item as PurchaseRecord).prQuantity);
      return prQuantity > 0 && toNumberOrZero(item.quantity) > prQuantity;
    });
    if (overOrdered) {
      const prQuantity = toNumberOrZero((overOrdered as PurchaseRecord).prQuantity);
      problems.push(t("{name}: quantity cannot be more than the requisition quantity ({count}).", { name: overOrdered.productName || t("Product"), count: prQuantity }));
    }
    if (items.some((item) => toNumberOrZero(item.unitPrice) <= 0)) {
      problems.push(t("Enter a unit price greater than zero for every line."));
    }
    if (items.some((item) => toNumberOrZero(item.discountAmount) < 0 || toNumberOrZero(item.taxAmount) < 0)) {
      problems.push(t("Discount and tax cannot be negative."));
    }
    if (
      items.some(
        (item) => toNumberOrZero(item.discountAmount) > toNumberOrZero(item.quantity) * toNumberOrZero(item.unitPrice)
      )
    ) {
      problems.push(t("Discount cannot be more than the line amount."));
    }
    const tooBig = items.flatMap((item) => [item.unitPrice, item.discountAmount]).find((value) => toNumberOrZero(value) > 0 && numberProblem(value));
    if (tooBig !== undefined) problems.push(`${t("Unit price")} / ${t("Discount")}: ${numberProblem(tooBig)}`);
    return problems;
  },
  // The PO response nests the vendor and returns requisitionId (not purchaseRequisitionId).
  normalizeForm: (row) => ({
    vendorId: row.vendor?.id ?? row.vendorId ?? "",
    vendorCode: row.vendor?.vendorCode || row.vendorCode || "",
    name: row.vendor?.name || row.vendorName || row.name || "",
    // GET returns requisitionId; the save schema uses requisition: { id }.
    purchaseRequisitionId: row.requisitionId ?? row.requisition?.id ?? row.purchaseRequisitionId ?? "",
    requisitionNumber: row.requisitionNumber ?? row.requisition?.requisitionNumber ?? "",
    orderDate: dateOnly(row.orderDate),
    expectedDeliveryDate: dateOnly(row.expectedDeliveryDate),
    currency: row.currency || companyCurrency(),
    paymentTerms: row.paymentTerms || "",
    shippingAddress: row.shippingAddress || "",
    notes: row.notes || "",
    items: Array.isArray(row.items) ? row.items : [],
  }),
  renderFormExtras: ({ form, setForm, options }) => {
    const items: LineItem[] = Array.isArray(form.items) ? form.items : [];
    const productOptions = options.productId || [];

    return (
      <LineItemsEditor
        items={items}
        onChange={(next) => setForm((f) => ({ ...f, items: next }))}
        products={productOptions.map((p) => ({
          id: p.value,
          productName: p.label,
          uom: String(p.raw?.uom || "PIECES"),
          categoryId: p.raw?.productCategory?.id ?? p.raw?.category?.id ?? p.raw?.categoryId ?? "",
          // COM-2: ordered in the product's units (a CARTON of 24); stock still counts its pieces
          units: Array.isArray(p.raw?.units) ? p.raw.units : null,
          purchaseUnit: p.raw?.purchaseUnit ?? null,
        }))}
        // The product's own units only (a product without other units shows its base unit)
        uomOptions={[]}
        showPricing
        currency={typeof form.currency === "string" ? form.currency : null}
        // Tax = (Qty × Unit price − Discount) × the product's GST % (from its tax code, e.g. GST18 → 18%).
        taxRateFor={(productId) =>
          taxRateFromCode(productOptions.find((p) => String(p.value) === String(productId))?.raw?.taxCode)
        }
      />
    );
  },
  /**
   * Request body follows the PO schema (POST and PUT):
   * vendor id/code/name, requisition: { id }, dates, terms, totals and items with
   * product code/name/UOM/line total. No warehouse: the goods' warehouse is chosen on the GRN.
   */
  buildPayload: (form, editingRow, { options }) => {
    const products = options.productId || [];
    const items = (Array.isArray(form.items) ? form.items : []).map((item: LineItem) => {
      const product = products.find((option) => String(option.value) === String(item.productId))?.raw;
      const quantity = toNumberOrZero(item.quantity);
      const unitPrice = toNumberOrZero(item.unitPrice);
      const discountAmount = toNumberOrZero(item.discountAmount);
      // Same rule as the form: GST % of the product on (qty × price − discount); typed value if no tax code.
      const rate = taxRateFromCode(product?.taxCode);
      const taxAmount =
        rate == null
          ? toNumberOrZero(item.taxAmount)
          : Math.round(Math.max(0, quantity * unitPrice - discountAmount) * rate) / 100;
      return {
        // Existing PO lines keep their id on edit so they are updated, not duplicated.
        ...(toNumberOrZero(item.id) > 0 ? { id: toNumberOrZero(item.id) } : {}),
        productId: toNumberOrZero(item.productId),
        productCode: String((item as PurchaseRecord).productCode || product?.productCode || ""),
        productName: String(item.productName || product?.productName || ""),
        unitOfMeasure: String(item.unitOfMeasure || product?.uom || "PIECES"),
        quantity,
        unitPrice,
        discountAmount,
        taxAmount,
        totalPrice: quantity * unitPrice - discountAmount + taxAmount,
        remarks: String(item.remarks || "").trim(),
      };
    });

    const sum = (pick: (item: (typeof items)[number]) => number) => items.reduce((total, item) => total + pick(item), 0);
    const subtotal = sum((item) => item.quantity * item.unitPrice);
    const discountAmount = sum((item) => item.discountAmount);
    const taxAmount = sum((item) => item.taxAmount);
    const requisitionId = toNumberOrZero(form.purchaseRequisitionId);

    return {
      // On edit, keep the values the server created.
      ...(editingRow ? { id: editingRow.id, poNumber: editingRow.poNumber } : {}),
      vendorId: toNumberOrZero(form.vendorId),
      vendorCode: String(form.vendorCode || "").trim(),
      vendorName: String(form.name || "").trim(),
      requisition: requisitionId > 0 ? { id: requisitionId } : null,
      orderDate: form.orderDate || "",
      expectedDeliveryDate: form.expectedDeliveryDate || "",
      currency: form.currency || companyCurrency(),
      paymentTerms: form.paymentTerms || "",
      shippingAddress: String(form.shippingAddress || "").trim(),
      notes: String(form.notes || "").trim(),
      // New PO starts as DRAFT / PENDING. Editing keeps its current status — an approved PO
      // must not go back to pending just because a note was changed.
      status: editingRow?.status || "DRAFT",
      approvalStatus: editingRow?.approvalStatus || "PENDING",
      subtotal,
      discountAmount,
      taxAmount,
      totalAmount: subtotal - discountAmount + taxAmount,
      items,
    };
  },
  // No approval record is posted after create: a new PO is already PENDING on the server, and that
  // endpoint needs PURCHASE:APPROVE, so a buyer would get an error after the order was saved.
  // Print (any order; unapproved ones are marked) and email to the vendor (approved ones)
  renderRowActions: (row, { refreshRows }) => <PurchaseOrderDocumentActions row={row} refreshRows={refreshRows} />,
};

// ─────────────────────────────────────────────────────────────
// GOODS RECEIPT NOTES
// ─────────────────────────────────────────────────────────────
const grnStatus = (row: PurchaseRecord) => String(row.status || "").toUpperCase();
const grnSync = (row: PurchaseRecord) => String(row.inventorySyncStatus || "").toUpperCase();
/** Accepted, but the goods did not reach Inventory (it was down): Retry posts them. */
const grnNotInStock = (row: PurchaseRecord) => grnStatus(row) === "ACCEPTED" && grnSync(row) !== "SYNCED";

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
  formMaxWidthClassName: "max-w-3xl",
  formPresentation: "drawer",
  description: "Record received goods against purchase orders.",
  endpoint: `${PURCHASE}/grns`,
  // Newest first
  defaultSort: { key: "id", order: "desc" },
  getByIdEndpoint: (row) => `${PURCHASE}/grns/${row.id}`,
  // Cards that mean something for receipts: all, clean receipts, and receipts with rejected goods.
  statsCards: () => {
    const rejectedQty = (row: PurchaseRecord) =>
      (Array.isArray(row.items) ? row.items : []).reduce(
        (total: number, item: PurchaseRecord) => total + toNumberOrZero(item.rejectedQuantity),
        0
      );
    return [
      { key: "ALL", label: "All Receipts", match: () => true, tone: "cyan" },
      { key: "CLEAN", label: "Fully Accepted", match: (row) => rejectedQty(row) === 0, tone: "green" },
      { key: "REJECTS", label: "With Rejections", match: (row) => rejectedQty(row) > 0, tone: "red" },
      { key: "NOT_IN_STOCK", label: "Not In Stock Yet", match: (row) => grnNotInStock(row), tone: "red" },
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
      // Click → Purchase Orders page showing only this PO.
      link: (row) =>
        recordLink(APP_ROUTES.purchaseOrders, "purchaseOrderId", row.purchaseOrderId ?? row.purchaseOrder?.id, "poNumber", row.poNumber),
    },
    {
      key: "receiptDate",
      label: "Receipt Date",
      // The company's format; sorting uses the real date.
      render: (row) => dateText(row.receiptDate),
      sortValueGetter: (row) => dateOnly(row.receiptDate),
    },
    { key: "vendorName", label: "Vendor" },
    { key: "items", label: "Items", render: (row) => String(row.items?.length ?? row.lineItems?.length ?? 0) },
    {
      key: "receivedQuantity",
      label: "Accepted / Received",
      render: (row) => {
        const items: PurchaseRecord[] = Array.isArray(row.items) ? row.items : [];
        const received = items.reduce((t, i) => t + toNumberOrZero(i.receivedQuantity), 0);
        const accepted = items.reduce((t, i) => t + toNumberOrZero(i.acceptedQuantity), 0);
        return `${accepted} / ${received}`;
      },
    },
    {
      key: "status",
      label: "Status",
      render: (row) => statusBadge(row.status),
      exportValue: (row) => statusLabel(row.status),
      filterOptions: [
        { label: "Accepted", value: "ACCEPTED" },
        { label: "Cancelled", value: "CANCELLED" },
      ],
    },
    {
      key: "inventorySyncStatus",
      label: "Stock",
      render: (row) => grnStockBadge(row),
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
      defaultValue: todayIso(),
      showOnCreate: false,
      showOnEdit: false,
    },
    { name: "items", label: "Items", defaultValue: [], showOnCreate: false, showOnEdit: false },
  ],
  searchFields: ["receiptNumber", "poNumber", "vendorName", "receiptDate"],
  normalizeForm: (row) => ({
    purchaseOrderId: row.purchaseOrder?.id ?? row.purchaseOrderId ?? "",
    // Shown as text on edit (the PO may no longer be in the dropdown once fully received).
    poNumber: row.poNumber || row.purchaseOrder?.poNumber || "",
    warehouseId: row.warehouse?.id ?? row.warehouseId ?? "",
    receiptDate: dateOnly(row.receiptDate),
    items: row.items || row.lineItems || [],
    // Kept on edit (the payload sends it back)
    remarks: row.remarks ?? "",
  }),
  buildPayload: (form) => ({
    purchaseOrderId: toNumberOrZero(form.purchaseOrderId),
    warehouseId: toNumberOrZero(form.warehouseId),
    receiptDate: form.receiptDate || todayIso(),
    // PUR-1 step 3: the vendor's shipping notice it started from (marked received with it)
    shippingNoticeId: form.shippingNoticeId ? Number(form.shippingNoticeId) : null,
    // 10.8: the delivery note it was read from
    remarks: form.remarks ? String(form.remarks).slice(0, 500) : null,
    items: (Array.isArray(form.items) ? form.items : []).map((item) => ({
      purchaseOrderLineItemId: toNumberOrZero(item.purchaseOrderLineItemId),
      // Product details sent too, so the backend doesn't depend only on the PO line having them.
      productId: toNumberOrZero(item.productId) || null,
      productCode: item.productCode || null,
      productName: item.productName && item.productName !== "Product" ? item.productName : null,
      receivedQuantity: toNumberOrZero(item.receivedQuantity),
      acceptedQuantity: toNumberOrZero(item.acceptedQuantity),
      rejectedQuantity: toNumberOrZero(item.rejectedQuantity),
      // Why goods were rejected (short path P7 reads it)
      remarks: toNumberOrZero(item.rejectedQuantity) > 0 ? item.remarks || null : null,
      // Only send what the product tracks (tracking unknown = send whatever was entered).
      batchNumber: item.tracking?.batch === false ? null : item.batchNumber || null,
      manufacturingDate: item.tracking?.batch === false ? null : item.manufacturingDate || null,
      expiryDate: item.tracking?.expiry === false ? null : item.expiryDate || null,
      // Empty boxes are left out.
      serialNumbers:
        item.tracking?.serial === false
          ? []
          : Array.isArray(item.serialNumbers)
            ? item.serialNumbers.map((serial: unknown) => String(serial ?? "").trim()).filter(Boolean)
            : [],
    })),
  }),
  renderCustomForm: ({ form, setForm, options, editingRow, onClose, onSubmit, submitting }) => {
    // Only the POs the server accepts a receipt for: approved and still waiting for goods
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

// ─────────────────────────────────────────────────────────────
// DELIVERIES
// ─────────────────────────────────────────────────────────────
export const deliveryConfig: PurchaseResourceConfig = {
  title: "Deliveries",
  singular: "Delivery",
  editSubtitle: "Change the order or date of this delivery.",
  description: "Manage purchase deliveries by vendor, order, and delivery date.",
  formSubtitle:"Track delivery of a purchase order.",
  endpoint: `${PURCHASE}/deliveries`,
  // The vendor is always the purchase order's vendor (the server copies it)
  columns: [
    { key: "purchaseOrder.poNumber", label: "PO Number" },
    { key: "vendorName", label: "Vendor" },
    { key: "deliveryDate", label: "Delivery Date", sortValueGetter: (row) => dateOnly(row.deliveryDate) },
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
      defaultValue: todayIso(),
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

// ─────────────────────────────────────────────────────────────
// APPROVAL STATUS
// ─────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────
// INVENTORY
// ─────────────────────────────────────────────────────────────
export const inventoryConfig: PurchaseResourceConfig = {
  title: "Inventory",
  singular: "Inventory Record",
  description: "View and create purchase inventory records.",
  formSubtitle: "Record stock quantity for a product.",
  endpoint: `${PURCHASE}/inventory`,
  allowEdit: false,
  allowDelete: false,
  getListParams: () => ({ param: "" }),
  columns: [
    { key: "productCode", label: "Product Code" },
    { key: "productName", label: "Product Name" },
    { key: "quantityOnHand", label: "On Hand" },
    { key: "reorderLevel", label: "Reorder Level" },
    { key: "warehouseLocation", label: "Warehouse" },
  ],
  fields: [
    {
      name: "productId",
      label: "Product",
      type: "select",
      required: true,
      optionsEndpoint: `${PURCHASE}/products`,
      optionLabel: "productName",
    },
    {
      name: "quantityOnHand",
      label: "Quantity On Hand",
      type: "number",
      required: true,
      defaultValue: 0,
    },
    { name: "reorderLevel", label: "Reorder Level", type: "number", defaultValue: 0 },
    { name: "warehouseLocation", label: "Warehouse Location", required: true },
  ],
  searchFields: ["productCode", "productName", "warehouseLocation"],
  buildPayload: (form) => ({
    productId: toNumberOrZero(form.productId),
    quantityOnHand: toNumberOrZero(form.quantityOnHand),
    reorderLevel: toNumberOrZero(form.reorderLevel),
    warehouseLocation: form.warehouseLocation,
  }),
};

// ─────────────────────────────────────────────────────────────
// EXPORTS
// ─────────────────────────────────────────────────────────────
export const purchaseResourceConfigs = {
  vendors: vendorConfig,
  terms: termsConfig,
  productCategories: productCategoryConfig,
  products: productConfig,
  purchaseRequisitions: purchaseRequisitionConfig,
  requisitionLineItems: requisitionLineItemConfig,
  purchaseOrders: purchaseOrderConfig,
  goodsReceiptNotes: goodsReceiptNoteConfig,
  deliveries: deliveryConfig,
  inventory: inventoryConfig,
};

export { boolText, statusBadge };
