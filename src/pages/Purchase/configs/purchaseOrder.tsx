import axios from "axios";
import { companyCurrency, currencyChoices, formatMoney, roundMoney, todayIso } from "../../../company/format";
import { t } from "../../../i18n/i18n";
import ApprovalAdvice from "../../../smartchecks/ApprovalAdvice";
import LandedEstimate from "../../../smartchecks/LandedEstimate";
import { approveOrder } from "../../../purchase/orderApproval";
import { PurchasePriceCheck } from "../../../smartchecks/SmartCheckPanels";
import { APP_ROUTES, recordLink } from "../../../utils/appRoutes";
import VendorAnswerPanel from "../../Portal/VendorAnswerPanel";
import PurchaseOrderDocumentActions from "../../purchase-service/PurchaseOrderDocumentActions";
import LineItemsEditor, { type LineItem, taxRateFromCode } from "../LineItemsEditor";
import { numberProblem, wholeQuantityProblem } from "../lineNumbers";
import type { OptionsByField, PurchaseRecord, PurchaseResourceConfig } from "../resource/types";
import { toNumberOrZero } from "../resource/values";
import { PRODUCTS, PURCHASE, dateOnly, dateText, lineItemProducts } from "./shared";
import { statusBadge, statusLabel } from "./status";

const isDraft = (row: PurchaseRecord) => String(row.status || "DRAFT").toUpperCase() === "DRAFT";

/** A PO can be changed only while it waits for approval and nothing has been received. */
const isPoEditable = (row: PurchaseRecord) => {
  const approval = String(row.approvalStatus || "PENDING").toUpperCase();
  const status = String(row.status || "DRAFT").toUpperCase();
  return approval === "PENDING" && !["RECEIVED", "PARTIALLY_RECEIVED", "CANCELLED", "CLOSED"].includes(status);
};

/** Which order is being approved or rejected: its number, vendor and total. */
const approvalQuestion = (row: PurchaseRecord) =>
  [row.poNumber, row.vendor?.name || row.vendorName, row.totalAmount == null ? null : formatMoney(toNumberOrZero(row.totalAmount), { currency: row.currency })]
    .filter(Boolean).join(" · ");

const productOf = (options: OptionsByField, id: unknown) =>
  options.productId?.find((option) => String(option.value) === String(id))?.raw;

/**
 * A requisition's items as new order lines. prQuantity is what was requested, the most the order may ask for;
 * the price is the requisition's estimate, or else the product's standard cost.
 */
export const linesFromRequisition = (items: unknown, productById: (id: string) => PurchaseRecord | undefined): LineItem[] =>
  (Array.isArray(items) ? (items as PurchaseRecord[]) : []).map((item, index) => {
    const productId = item.productId ?? item.product?.id ?? "";
    const product = productById(String(productId));
    return {
      id: `new-${index}`,
      productId,
      productCode: item.productCode ?? product?.productCode ?? "",
      productName: item.productName ?? item.product?.productName ?? product?.productName ?? "",
      quantity: item.quantity ?? 1,
      prQuantity: item.quantity ?? 0,
      unitPrice: toNumberOrZero(item.estimatedUnitCost) || toNumberOrZero(product?.standardCost),
      discountAmount: 0,
      taxAmount: 0,
      unitOfMeasure: item.unitOfMeasure ?? product?.uom ?? "PIECES",
      remarks: item.remarks ?? "",
    };
  });

export const purchaseOrderConfig: PurchaseResourceConfig = {
  title: "Purchase Orders",
  singular: "Purchase Order",
  editSubtitle: "Change the vendor, delivery, terms or items of this order.",
  customRecord: "PURCHASE_ORDER",
  detailsExtra: (row) => {
    const id = Number(row.id) || null;
    return (
      <>
        {isDraft(row) && ["PENDING", "IN_REVIEW"].includes(String(row.approvalStatus)) && <ApprovalAdvice kind="orders" id={id} />}
        <PurchasePriceCheck orderId={id} />
        <LandedEstimate kind="order" id={id} />
        <VendorAnswerPanel row={row} />
      </>
    );
  },
  description: "Create and update purchase orders with vendor, requisition, terms, and totals.",
  formSubtitle: "Create a purchase order for an approved vendor.",
  drawerWide: true,
  defaultSort: { key: "id", order: "desc" },
  actionsWidth: 180,
  allowCreate: false,
  endpoint: `${PURCHASE}/purchase-orders`,
  getByIdEndpoint: (row) => `${PURCHASE}/purchase-orders/${row.id}`,
  scope: { idParam: "purchaseOrderId", nameParam: "poNumber", label: "Purchase Order" },
  canEditRow: isPoEditable,
  canDeleteRow: isPoEditable,
  formExtrasSection: "Items & Pricing",
  statsCards: () => {
    const approval = (row: PurchaseRecord) => String(row.approvalStatus || "PENDING").toUpperCase();
    const status = (row: PurchaseRecord) => String(row.status || "").toUpperCase();
    return [
      { key: "ALL", label: "All Orders", match: () => true, tone: "cyan" },
      { key: "PENDING", label: "Pending Approval", match: (row) => approval(row) === "PENDING" || approval(row) === "IN_REVIEW", tone: "blue" },
      { key: "APPROVED", label: "Approved", match: (row) => approval(row) === "APPROVED", tone: "green" },
      { key: "REJECTED", label: "Rejected", match: (row) => approval(row) === "REJECTED", tone: "red" },
      { key: "RECEIVED", label: "Received", match: (row) => status(row) === "RECEIVED", tone: "slate" },
    ];
  },
  // The statuses come early and the columns are narrow, so the pinned row actions never cover the Approval buttons
  columns: [
    { key: "poNumber", label: "PO Number", minWidth: 110 },
    {
      key: "vendorName",
      label: "Vendor",
      minWidth: 140,
      render: (row) => row.vendor?.name || row.vendorName || row.name || "--",
      link: (row) =>
        recordLink(APP_ROUTES.vendors, "vendorId", row.vendor?.id ?? row.vendorId, "vendorName", row.vendor?.name || row.vendorName),
    },
    { key: "status", label: "PO Status", minWidth: 136, render: (row) => statusBadge(row.status), exportValue: (row) => statusLabel(row.status) },
    { key: "approvalStatus", label: "Approval", minWidth: 160 },
    {
      key: "requisitionNumber",
      label: "PR Number",
      minWidth: 110,
      render: (row) => row.requisitionNumber || row.requisition?.requisitionNumber || "--",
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
  statusActions: [
    {
      name: "approvalStatus",
      // In review: over the second-approval limit and approved once, so another person must approve it too
      options: [
        { value: "PENDING", label: "Pending" },
        { value: "IN_REVIEW", label: "1 of 2 approved" },
        { value: "APPROVED", label: "Approved" },
        { value: "REJECTED", label: "Rejected" },
      ],
      buttons: [
        { value: "APPROVED", label: "Approve", tone: "success", question: approvalQuestion },
        { value: "REJECTED", label: "Reject", tone: "danger", question: approvalQuestion },
      ],
      permission: "APPROVE",
      canChangeRow: isDraft,
      lockedTitle: "Already decided: the order has moved on from draft",
      onChange: async (row, status) => {
        if (status === "APPROVED") await approveOrder(row.id as number | string);
        else await axios.put(`${PURCHASE}/approval-status/${row.id}/${status}`);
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
      // The server refuses inactive vendors; the order's own vendor stays listed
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
      readOnlyOnEdit: true,
      displayValue: (form) => form.requisitionNumber || null,
      getOptions: ({ form, options }) =>
        (options.purchaseRequisitionId || []).filter(
          (option) =>
            String(option.raw?.status || "").toUpperCase() === "APPROVED" ||
            String(option.value) === String(form.purchaseRequisitionId ?? "")
        ),
      optionsEndpoint: `${PURCHASE}/purchase-requisitions`,
      optionLabel: (row) => row.requisitionNumber || row.notes || "Requisition",
      onValueChange: (value, { options }) => {
        const requisition = options.purchaseRequisitionId?.find((option) => String(option.value) === String(value))?.raw;
        const products = options.productId ?? [];
        return {
          items: linesFromRequisition(requisition?.items, (id) => products.find((option) => String(option.value) === id)?.raw),
        };
      },
    },
    {
      name: "orderDate", section: "Vendor & Delivery",
      label: "Order Date",
      type: "date",
      required: true,
      get defaultValue() {
        return todayIso();
      },
    },
    { name: "expectedDeliveryDate", section: "Vendor & Delivery", label: "Expected Delivery Date", type: "date", required: true },
    {
      name: "currency", section: "Terms & Shipping", label: "Currency", type: "select", required: true,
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
    { name: "productId", label: "Product", type: "select", optionsEndpoint: PRODUCTS, optionLabel: "productName", gridClassName: "hidden" },
  ],
  searchFields: ["poNumber", "requisitionNumber", "approvalStatus", "status", "currency", "paymentTerms"],
  initialFormState: {
    vendorId: "",
    vendorCode: "",
    name: "",
    purchaseRequisitionId: "",
    get orderDate() {
      return todayIso();
    },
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
    const overOrdered = items.find((item) => {
      const prQuantity = toNumberOrZero(item.prQuantity);
      return prQuantity > 0 && toNumberOrZero(item.quantity) > prQuantity;
    });
    if (overOrdered) {
      const prQuantity = toNumberOrZero(overOrdered.prQuantity);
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
  normalizeForm: (row) => ({
    vendorId: row.vendor?.id ?? row.vendorId ?? "",
    vendorCode: row.vendor?.vendorCode || row.vendorCode || "",
    name: row.vendor?.name || row.vendorName || row.name || "",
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
  renderFormExtras: ({ form, setForm, options }) => (
    <LineItemsEditor
      items={Array.isArray(form.items) ? form.items : []}
      onChange={(items) => setForm((current) => ({ ...current, items }))}
      products={lineItemProducts(options.productId)}
      uomOptions={[]}
      showPricing
      currency={typeof form.currency === "string" ? form.currency : null}
      taxRateFor={(id) => taxRateFromCode(productOf(options, id)?.taxCode)}
    />
  ),
  // The goods' warehouse isn't sent: it is chosen on the goods receipt
  buildPayload: (form, editingRow, { options }) => {
    const currency = form.currency || companyCurrency();
    const round = (value: number) => roundMoney(value, currency);
    const items = (Array.isArray(form.items) ? form.items : []).map((item: LineItem) => {
      const product = productOf(options, item.productId);
      const quantity = toNumberOrZero(item.quantity);
      const unitPrice = toNumberOrZero(item.unitPrice);
      const discountAmount = toNumberOrZero(item.discountAmount);
      const rate = taxRateFromCode(product?.taxCode);
      const taxAmount = rate == null
        ? toNumberOrZero(item.taxAmount)
        : round((Math.max(0, quantity * unitPrice - discountAmount) * rate) / 100);
      return {
        ...(toNumberOrZero(item.id) > 0 ? { id: toNumberOrZero(item.id) } : {}),
        productId: toNumberOrZero(item.productId),
        productCode: String(item.productCode || product?.productCode || ""),
        productName: String(item.productName || product?.productName || ""),
        unitOfMeasure: String(item.unitOfMeasure || product?.uom || "PIECES"),
        quantity,
        unitPrice,
        discountAmount,
        taxAmount,
        totalPrice: round(quantity * unitPrice - discountAmount + taxAmount),
        remarks: String(item.remarks || "").trim(),
      };
    });

    const sum = (pick: (item: (typeof items)[number]) => number) => round(items.reduce((total, item) => total + pick(item), 0));
    const subtotal = sum((item) => item.quantity * item.unitPrice);
    const discountAmount = sum((item) => item.discountAmount);
    const taxAmount = sum((item) => item.taxAmount);
    const requisitionId = toNumberOrZero(form.purchaseRequisitionId);

    return {
      ...(editingRow ? { id: editingRow.id, poNumber: editingRow.poNumber } : {}),
      vendorId: toNumberOrZero(form.vendorId),
      vendorCode: String(form.vendorCode || "").trim(),
      vendorName: String(form.name || "").trim(),
      requisition: requisitionId > 0 ? { id: requisitionId } : null,
      orderDate: form.orderDate || "",
      expectedDeliveryDate: form.expectedDeliveryDate || "",
      currency,
      paymentTerms: form.paymentTerms || "",
      shippingAddress: String(form.shippingAddress || "").trim(),
      notes: String(form.notes || "").trim(),
      status: editingRow?.status || "DRAFT",
      approvalStatus: editingRow?.approvalStatus || "PENDING",
      subtotal,
      discountAmount,
      taxAmount,
      totalAmount: round(subtotal - discountAmount + taxAmount),
      items,
    };
  },
  renderRowActions: (row, { refreshRows }) => <PurchaseOrderDocumentActions row={row} refreshRows={refreshRows} />,
};
