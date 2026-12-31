import axios from "axios";
import { AccessInfo, hasModule, hasPermission, pageDenied } from "../../access/access";
import { approvalReasonText } from "../../components/quoting/PriceApprovalPanel";
import { formatDate, formatMoney, formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import { quoteCheckApi } from "../../sales/quoteCheckApi";
import type { AdviceKind } from "../../smartchecks/ApprovalAdvice";
import { APPROVAL_CONFIG, ApprovalKind } from "../Attendance/approvalDeskConfig";

/**
 * What the Approvals page gathers (backlog 9.1.3 step 3): one queue per kind of decision, each read and decided through
 * the same calls as its own page, so the services apply the same rules (limits, not your own, page access).
 */
export interface ApprovalCard {
  id: number;
  title: string;
  /** Who it is for or from. */
  who: string;
  amount?: string;
  /** What the decider should know before deciding. */
  details: string[];
  /** Only someone else may decide it. */
  mine?: boolean;
  /** Where it is decided, when the id alone doesn't say. */
  path?: string;
  /** A stock count's list, for what may explain the difference. */
  countList?: number;
}

export interface ApprovalQueue {
  key: string;
  label: string;
  module: string;
  /** The page it belongs to: its own page access counts, and it opens there. */
  page: string;
  load: () => Promise<ApprovalCard[]>;
  approve: (card: ApprovalCard, remarks: string) => Promise<unknown>;
  /** None: it can only be approved here (its page has the other choices). */
  reject?: (card: ApprovalCard, remarks: string) => Promise<unknown>;
  approveLabel?: string;
  /** Whether a reason must be given / can be given. */
  approveReason: "required" | "optional" | "none";
  rejectReason: "required" | "none";
  /** The approval helper (a smart check) has something to say on these. */
  advice?: AdviceKind;
}

type Row = Record<string, unknown>;
// The page shows the outcome itself (no toast from AuthContext's safety net)
const QUIET = { quiet: true } as object;
/** Reads a list; the home page passes its own, which reads each address once. */
export type ReadRows = <T = Row>(url: string) => Promise<T[]>;
const readRows: ReadRows = async <T = Row>(url: string): Promise<T[]> => {
  const { data } = await axios.get(url);
  return Array.isArray(data) ? data : Array.isArray(data?.content) ? data.content : [];
};
const text = (value: unknown) => (value == null ? "" : String(value));
const money = (value: unknown, currency?: unknown) => formatMoney(value, { currency: text(currency) || undefined });
const compact = (lines: (string | false | null | undefined)[]) => lines.filter(Boolean) as string[];

interface Line { productName?: string; itemName?: string; description?: string; quantity?: number; orderedQuantity?: number; unitCode?: string | null; unitOfMeasure?: string | null }
// The first few lines of a document, so it needn't be opened to know what it is
const linesOf = (items: unknown, most = 6): string[] => {
  const list = Array.isArray(items) ? (items as Line[]) : [];
  const shown = list.slice(0, most).map((l) =>
    `${l.productName || l.itemName || l.description || "—"} × ${formatNumber(l.quantity ?? l.orderedQuantity ?? 0, 3)}${l.unitCode || l.unitOfMeasure ? ` ${l.unitCode || l.unitOfMeasure}` : ""}`);
  return list.length > most ? [...shown, t("and {count} more", { count: list.length - most })] : shown;
};

const attendance = (key: string, kind: ApprovalKind, label: string, employeeId: number | null, rows: ReadRows): ApprovalQueue => {
  const config = APPROVAL_CONFIG[kind];
  return {
    key, label, module: "ATTENDANCE", page: "/att_leaveManagerDashboard",
    load: async () => config.toRows(await rows(config.list("pending"))).map((r) => ({
      id: r.id, title: r.type, who: r.employee,
      details: compact([r.dates, r.days, r.reason, ...r.details]),
      mine: employeeId != null && r.employeeId === employeeId,
    })),
    approve: (card, remarks) => axios.put(config.act(card.id, "approve"), config.body("approve", remarks), QUIET),
    reject: (card, remarks) => axios.put(config.act(card.id, "reject"), config.body("reject", remarks), QUIET),
    // A correction's approval keeps no remark
    approveReason: kind === "regularization" ? "none" : "optional", rejectReason: "required",
  };
};

const queues = (userId: string, employeeId: number | null, rows: ReadRows): ApprovalQueue[] => [
  {
    key: "credit", label: "Sales orders on credit hold", module: "SALES", page: "/sales-orders",
    load: async () => (await rows("/v1/api/sales/sales-orders")).filter((o) => o.creditHold === true && o.status === "DRAFT" && !o.closedAt).map((o) => ({
      id: Number(o.id), title: text(o.orderNumber), who: text(o.customerName) || t("Customer #{id}", { id: text(o.customerId) }), amount: money(o.grandTotal, o.currencyCode),
      details: compact([t("{amount} over the customer's available credit", { amount: money(o.creditShortfall, o.currencyCode) }), formatDate(o.orderDate), ...linesOf(o.items)]),
      mine: !!userId && text(o.createdBy) === userId,
    })),
    approve: (card, remarks) => axios.post(`/v1/api/sales/sales-orders/${card.id}/release-credit`, { reason: remarks }, QUIET),
    approveLabel: "Release hold", approveReason: "required", rejectReason: "none", advice: "credit",
  },
  {
    key: "prices", label: "Quotation prices", module: "SALES", page: "/quotations",
    load: async () => (await rows("/v1/api/sales/quotations")).filter((q) => q.priceApproval === "PENDING").map((q) => ({
      id: Number(q.id), title: text(q.quoteNumber), who: text(q.customerName), amount: money(q.grandTotal, q.currencyCode),
      details: compact([...(Array.isArray(q.priceApprovalReasons) ? q.priceApprovalReasons.map((r) => approvalReasonText(text(r))) : []), ...linesOf(q.items)]),
      mine: !!userId && text(q.priceApprovalAskedBy) === userId,
    })),
    approve: (card, remarks) => quoteCheckApi.approve(card.id, remarks),
    reject: (card, remarks) => quoteCheckApi.reject(card.id, remarks),
    approveLabel: "Approve prices", approveReason: "required", rejectReason: "required", advice: "prices",
  },
  {
    key: "orders", label: "Purchase orders", module: "PURCHASE", page: "/purchase-service/orders",
    load: async () => (await rows("/v1/api/purchase/purchase-orders"))
      .filter((o) => o.status === "DRAFT" && ["PENDING", "IN_REVIEW"].includes(text(o.approvalStatus))).map((o) => ({
        id: Number(o.id), title: text(o.poNumber), amount: money(o.totalAmount, o.currency),
        who: text((o.vendor as Row | undefined)?.vendorName ?? (o.vendor as Row | undefined)?.name),
        details: compact([
          o.approvalStatus === "IN_REVIEW" && t("1 of 2 approved: a second person must approve it"),
          o.expectedDeliveryDate ? `${t("Expected")} ${formatDate(o.expectedDeliveryDate)}` : null, text(o.notes), ...linesOf(o.items)]),
        mine: !!userId && o.approvalStatus === "IN_REVIEW" && text(o.firstApprovedBy) === userId,
      })),
    approve: (card) => axios.put(`/v1/api/purchase/approval-status/${card.id}/APPROVED`, undefined, QUIET),
    reject: (card) => axios.put(`/v1/api/purchase/approval-status/${card.id}/REJECTED`, undefined, QUIET),
    approveReason: "none", rejectReason: "none", advice: "orders",
  },
  {
    key: "requisitions", label: "Purchase requisitions", module: "PURCHASE", page: "/purchase-service/requisitions",
    load: async () => (await rows("/v1/api/purchase/purchase-requisitions")).filter((r) => ["SUBMITTED", "IN_REVIEW"].includes(text(r.status))).map((r) => ({
      id: Number(r.id), title: text(r.requisitionNumber), who: r.requiredByDate ? `${t("Needed by")} ${formatDate(r.requiredByDate)}` : "",
      details: compact([text(r.notes), ...linesOf(r.items)]),
      mine: employeeId != null && Number(r.userId) === employeeId,
    })),
    approve: (card) => axios.post(`/v1/api/purchase/purchase-requisitions/${card.id}/approve`, undefined, QUIET),
    reject: (card, remarks) => axios.post(`/v1/api/purchase/purchase-requisitions/${card.id}/reject`, null, { params: { reason: remarks }, ...QUIET }),
    approveReason: "none", rejectReason: "required", advice: "requisitions",
  },
  {
    key: "payments", label: "Vendor payments", module: "INVOICE", page: "/vendorPayments",
    load: async () => (await rows("/v1/api/invoice/vendor-payments")).filter((p) => p.approvalStatus === "PENDING").map((p) => {
      const bill = p.invoice as Row | undefined;
      return {
        id: Number(p.id), title: text((p.vendor as Row | undefined)?.name), who: text(bill?.invoiceNumber) && `${t("Bill")} ${text(bill?.invoiceNumber)}`,
        amount: money(p.amountPaid, p.currency ?? bill?.currency),
        details: compact([formatDate(p.paymentDate), text(p.paymentReference) && `${t("Reference")} ${text(p.paymentReference)}`]),
        mine: !!userId && text(p.paidBy) === userId,
      };
    }),
    approve: (card) => axios.post(`/v1/api/invoice/vendor-payments/${card.id}/approve`, undefined, QUIET),
    reject: (card, remarks) => axios.post(`/v1/api/invoice/vendor-payments/${card.id}/reject`, { reason: remarks }, QUIET),
    approveLabel: "Approve and pay", approveReason: "none", rejectReason: "required", advice: "payments",
  },
  {
    key: "claims", label: "Expense claims", module: "INVOICE", page: "/expenseClaims",
    load: async () => (await rows("/v1/api/invoice/expense-claims")).filter((c) => c.status === "SUBMITTED").map((c) => ({
      id: Number(c.id), title: text(c.number), who: text(c.employeeName) || text(c.employeeCode), amount: money(c.total, c.currency),
      details: compact([text(c.purpose), c.submittedAt ? formatDate(c.submittedAt) : null, t("Approving here approves all of it. To approve less or see the receipts, open Expense Claims.")]),
      mine: c.own === true,
    })),
    approve: (card, remarks) => axios.post(`/v1/api/invoice/expense-claims/${card.id}/approve`, { answer: remarks || null }, QUIET),
    reject: (card, remarks) => axios.post(`/v1/api/invoice/expense-claims/${card.id}/refuse`, { reason: remarks }, QUIET),
    approveLabel: "Approve in full", approveReason: "optional", rejectReason: "required", advice: "claims",
  },
  {
    // INV-2: counted, and further from the books than the count plan books by itself
    key: "counts", label: "Stock count differences", module: "INVENTORY", page: "/cycle-counts",
    load: async () => (await rows("/v1/api/inventory/cycle-counts/waiting")).map((c) => ({
      id: Number(c.itemId), title: text(c.productName) || `#${text(c.productId)}`, who: text(c.warehouseName),
      amount: c.differenceValue == null ? undefined : money(c.differenceValue),
      details: compact([
        t("Counted {counted}, {expected} in the books ({difference})", { counted: formatNumber(c.counted, 0), expected: formatNumber(c.expected, 0), difference: `\u2066${Number(c.difference) > 0 ? "+" : ""}${formatNumber(c.difference, 0)}\u2069` }),
        c.batchNumber ? `${t("Batch")} ${text(c.batchNumber)}` : null,
        Array.isArray(c.missingSerials) && c.missingSerials.length > 0 && `${t("Missing serial numbers")}: ${c.missingSerials.join(", ")}`,
        Array.isArray(c.extraSerials) && c.extraSerials.length > 0 && `${t("Serial numbers not in the books here")}: ${c.extraSerials.join(", ")}`,
        `${text(c.countedByName)}, ${formatDate(c.countedAt)}`, text(c.note)]),
      mine: c.mine === true, countList: Number(c.listId), path: `/v1/api/inventory/cycle-counts/${text(c.listId)}/items/${text(c.itemId)}`,
    })),
    approve: (card, remarks) => axios.post(`${card.path}/approve`, { note: remarks }, QUIET),
    reject: (card, remarks) => axios.post(`${card.path}/reject`, { note: remarks }, QUIET),
    approveLabel: "Approve and change the stock", approveReason: "optional", rejectReason: "required",
  },
  { ...attendance("leave", "leave", "Leave", employeeId, rows), advice: "leave" },
  { ...attendance("corrections", "regularization", "Attendance corrections", employeeId, rows), advice: "corrections" },
  { ...attendance("requests", "request", "On duty and work from home", employeeId, rows), advice: "requests" },
  { ...attendance("compoff", "compoff", "Comp off", employeeId, rows), advice: "compoff" },
  attendance("leavecancel", "leavecancel", "Leave cancellations", employeeId, rows),
  attendance("requestcancel", "requestcancel", "On-duty / WFH cancellations", employeeId, rows),
  attendance("compoffcancel", "compoffcancel", "Comp-off cancellations", employeeId, rows),
];

/** The queues this person may decide: the module, its approve right, and the page's own access. */
export const approvalQueues = (access: AccessInfo, userId: string, rows: ReadRows = readRows): ApprovalQueue[] =>
  queues(userId, access.employeeId, rows).filter((q) =>
    hasModule(access, q.module) && hasPermission(access, `${q.module}:APPROVE`)
    && !pageDenied(access, q.page, "APPROVE") && !pageDenied(access, q.page, "VIEW"));
