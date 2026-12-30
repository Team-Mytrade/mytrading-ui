import { todayIso } from "../../../company/format";
import { t } from "../../../i18n/i18n";
import CreateOrderButton from "../CreateOrderButton";
import type { LineItem } from "../LineItemsEditor";
import RequesterField from "../RequesterField";
import RequisitionItems from "../RequisitionItems";
import RequisitionItemsEditor from "../RequisitionItemsEditor";
import RequisitionWorkflowActions from "../RequisitionWorkflowActions";
import { wholeQuantityProblem } from "../lineNumbers";
import type { PurchaseRecord, PurchaseResourceConfig } from "../resource/types";
import { toNumberOrZero } from "../resource/values";
import { PRODUCTS, PURCHASE, dateOnly, dateText } from "./shared";
import { statusBadge, statusLabel } from "./status";

/**
 * The backend writes the reject / cancel reason into `notes`, e.g. ",kbhjvgh Rejected: no budget".
 * Splits it into the requester's remarks and the reason.
 */
const splitNotes = (value: unknown, row?: PurchaseRecord) => {
  const text = String(value ?? "").trim();
  const match = text.match(/\s*(Rejected|Cancelled|Canceled):\s*(.*)$/is);
  const separate = row?.rejectionReason || row?.cancellationReason;
  if (!match) return { remarks: text, reason: separate ? String(separate) : "", reasonLabel: "Reason" };
  const label = match[1].toLowerCase().startsWith("rej") ? "Rejection reason" : "Cancellation reason";
  return { remarks: text.slice(0, match.index).trim(), reason: match[2].trim(), reasonLabel: label };
};

/** A requisition without a status is a draft. */
const prStatus = (row: PurchaseRecord) => String(row.status || "DRAFT").toUpperCase();

export const purchaseRequisitionConfig: PurchaseResourceConfig = {
  title: "Purchase Requisitions",
  singular: "Purchase Requisition",
  editSubtitle: "Change the products, quantities or dates of this draft requisition.",
  formSubtitle: "Create a requisition with the products and quantities required.",
  description: "Create purchase requisitions for products from Common > Products.",
  endpoint: `${PURCHASE}/purchase-requisitions`,
  getByIdEndpoint: (row) => `${PURCHASE}/purchase-requisitions/${row.id}`,
  detailsExtra: (row) => <RequisitionItems row={row} />,
  scope: { idParam: "requisitionId", nameParam: "requisitionNumber", label: "Requisition" },
  canEditRow: (row) => prStatus(row) === "DRAFT",
  statsCards: () => [
    { key: "ALL", label: "All Requisitions", match: () => true, tone: "cyan" },
    { key: "DRAFT", label: "Draft", match: (row) => prStatus(row) === "DRAFT", tone: "slate" },
    { key: "SUBMITTED", label: "Pending Approval", match: (row) => prStatus(row) === "SUBMITTED", tone: "blue" },
    { key: "APPROVED", label: "Approved", match: (row) => prStatus(row) === "APPROVED", tone: "green" },
    { key: "REJECTED", label: "Rejected", match: (row) => prStatus(row) === "REJECTED", tone: "red" },
    { key: "CANCELLED", label: "Cancelled", match: (row) => prStatus(row) === "CANCELLED", tone: "amber" },
  ],
  canDeleteRow: (row) => prStatus(row) === "DRAFT",
  defaultSort: { key: "id", order: "desc" },
  actionsWidth: 200,
  formExtrasSection: "Items",
  columns: [
    { key: "requisitionNumber", label: "PR Number" },
    {
      key: "requiredByDate",
      label: "Required By",
      render: (row) => dateText(row.requiredByDate ?? row.requiredDate),
      sortValueGetter: (row) => dateOnly(row.requiredByDate ?? row.requiredDate),
    },
    { key: "items", label: "Items", render: (row) => String(Array.isArray(row.items) ? row.items.length : 0) },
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
    {
      name: "requiredByDate", section: "Requisition Details",
      label: "Required By Date",
      type: "date",
      required: true,
      validate: (value) => {
        const date = String(value || "");
        return date && date < todayIso() ? t("Required-by date cannot be in the past") : null;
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
    { name: "notes", section: "Requisition Details", label: "Remarks", type: "textarea", gridClassName: "md:col-span-2" },
    {
      name: "productId",
      label: "Product",
      type: "select",
      optionsEndpoint: PRODUCTS,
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
  renderRowActions: (row, { refreshRows }) => (
    <>
      <RequisitionWorkflowActions row={row} refreshRows={refreshRows} />
      {prStatus(row) === "APPROVED" && row.id != null && <CreateOrderButton requisitionId={row.id} />}
    </>
  ),
};
