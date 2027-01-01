// The short paths that have a switch, and how to read them (docs/SHORT-PATHS-BY-MODULE.md). Used by the overview page
// (ShortPathsPage.tsx) and by Home's "Needs your attention". A new short path must be added to RULES.
import axios from "axios";
import { getSelectedTenant } from "../access/access";
import type { Mode } from "./ShortPathDialog";
export type Group = "Sales" | "CRM and service" | "Purchase and payables" | "Inventory" | "Delivery" | "Receivables and banking" | "Ledger and close" | "POS" | "HR, attendance and payroll" | "Projects";
/** api: the rule's settings and runs ("/settings", "/runs"); plain: a switch with only {on} at api. */
export interface Rule { code: string; name: string; group: Group; api: string; page: string; plain?: boolean }

// In the order of docs/SHORT-PATHS-BY-MODULE.md; L2 (close checks tick themselves) has no switch
export const RULES: Rule[] = [
  { code: "S1", name: "Quick order", group: "Sales", api: "/v1/api/sales/sales-orders/quick-order", page: "/sales-orders" },
  { code: "S2", name: "Accept to order", group: "Sales", api: "/v1/api/sales/quotations/accept-to-order", page: "/quotations" },
  { code: "S3", name: "Discount bands", group: "Sales", api: "/v1/api/sales/quotations/discount-bands", page: "/quotations" },
  { code: "S4", name: "Confirm and dispatch", group: "Sales", api: "/v1/api/sales/sales-orders/confirm-dispatch/settings", page: "/sales-orders", plain: true },
  { code: "S5", name: "Invoice on dispatch", group: "Sales", api: "/v1/api/invoice/invoice-on-dispatch", page: "/invoices" },
  { code: "S6", name: "Confirm on payment", group: "Sales", api: "/v1/api/sales/sales-orders/on-payment", page: "/sales-orders" },
  { code: "S7", name: "Hold released on payment", group: "Sales", api: "/v1/api/sales/sales-orders/hold-release", page: "/sales-orders" },
  { code: "S8", name: "Portal orders confirmed", group: "Sales", api: "/v1/api/sales/sales-orders/portal-confirm", page: "/sales-orders" },
  { code: "S9", name: "Returns approved", group: "Sales", api: "/v1/api/sales/returns/auto-approve", page: "/return-requests" },
  { code: "C1", name: "Price requests answered with a quotation", group: "CRM and service", api: "/v1/api/sales/quotations/request-to-quote", page: "/quotations" },
  { code: "C2", name: "Order requests become customers", group: "CRM and service", api: "/v1/api/crm/lead-rules", page: "/leads" },
  { code: "C3", name: "Exact duplicates merged", group: "CRM and service", api: "/v1/api/crm/merge-rules", page: "/crm-duplicates" },
  { code: "C4", name: "Tickets given and closed", group: "CRM and service", api: "/v1/api/crm/ticket-rules", page: "/tickets" },
  { code: "C5", name: "Warranty claims accepted", group: "CRM and service", api: "/v1/api/crm/claim-rules", page: "/tickets" },
  { code: "P1", name: "Small requisitions approved", group: "Purchase and payables", api: "/v1/api/purchase/purchase-requisitions/auto-approve", page: "/purchase-service/requisitions" },
  { code: "P2", name: "Orders approved with their requisition", group: "Purchase and payables", api: "/v1/api/purchase/purchase-orders/from-requisition", page: "/purchase-service/orders" },
  { code: "P3", name: "The reorder agent's orders approved", group: "Purchase and payables", api: "/v1/api/purchase/reorder/agent/auto-approve", page: "/purchase-service/reorder" },
  { code: "P4", name: "Orders on a rate contract", group: "Purchase and payables", api: "/v1/api/purchase/rate-contracts/call-off", page: "/purchase-service/rate-contracts" },
  { code: "P5", name: "Bills from vendors' invoices", group: "Purchase and payables", api: "/v1/api/invoice/vendor-bill-uploads/auto-bill", page: "/purchaseInvoices" },
  { code: "P6", name: "Weekly payment run", group: "Purchase and payables", api: "/v1/api/invoice/vendor-payments/payment-runs", page: "/vendorPayments" },
  { code: "P7", name: "Rejected goods returned", group: "Purchase and payables", api: "/v1/api/purchase/returns/rejected-goods", page: "/purchase-service/returns" },
  { code: "I1", name: "Only batch used", group: "Inventory", api: "/v1/api/inventory/batches/single/settings", page: "/batch", plain: true },
  { code: "I2", name: "Prices lowered near expiry", group: "Inventory", api: "/v1/api/inventory/price-suggestions/expiring", page: "/price-suggestions" },
  { code: "D1", name: "Delivery confirmed on proof", group: "Delivery", api: "/v1/api/delivery/delivery-notes/on-proof", page: "/delivery-note" },
  { code: "D2", name: "Trips built at cut-off", group: "Delivery", api: "/v1/api/delivery/runs/auto", page: "/delivery-runs" },
  { code: "R1", name: "Receipts from bank lines", group: "Receivables and banking", api: "/v1/api/invoice/bank-accounts/auto-receipt", page: "/paymentReceipts" },
  { code: "R2", name: "Small differences written off", group: "Receivables and banking", api: "/v1/api/invoice/receipts/small-differences", page: "/paymentReceipts" },
  { code: "R3", name: "Credit limits raised", group: "Receivables and banking", api: "/v1/api/invoice/credit-score/limit-rule", page: "/creditScore" },
  { code: "L1", name: "Month-end accruals", group: "Ledger and close", api: "/v1/api/invoice/month-close/auto-accruals", page: "/monthClose" },
  { code: "L3", name: "Bills from group companies", group: "Ledger and close", api: "/v1/api/invoice/group-bills/rule", page: "/group-bills" },
  { code: "POS1", name: "Discount band at the till", group: "POS", api: "/v1/api/sales/pos/discount-band", page: "/sales-pos" },
  { code: "H1", name: "Leave approved", group: "HR, attendance and payroll", api: "/v1/api/attendance/leave-approvals/rule", page: "/att_leaveRequest" },
  { code: "H2", name: "Corrections approved", group: "HR, attendance and payroll", api: "/v1/api/attendance/regularization/rule", page: "/att_regularizationApproval" },
  { code: "H3", name: "Work from home and on duty approved", group: "HR, attendance and payroll", api: "/v1/api/attendance/attendance-approvals/rule", page: "/att_onDutyApproval" },
  { code: "H4", name: "Comp-off credited", group: "HR, attendance and payroll", api: "/v1/api/attendance/comp-off-requests/rule", page: "/att_compOffApproval" },
  { code: "H5", name: "Steady payroll released", group: "HR, attendance and payroll", api: "/v1/api/payroll/batches/rule", page: "/payrollEngine" },
  { code: "H6", name: "Documents verified", group: "HR, attendance and payroll", api: "/v1/api/payroll/empdocuments/rule", page: "/employeeDocuments" },
  { code: "J1", name: "Claim on milestone", group: "Projects", api: "/v1/api/invoice/projects/milestone-claims", page: "/projects" },
];

interface Settings { mode?: Mode; on?: boolean; ownerName?: string | null; stoppedReason?: string | null }
export interface Counts { would: number; done: number; left: number; waiting: number; toCheck: number }
/** null: still reading; "failed": no right, or the service is down. */
export type State = null | "failed" | { mode: Mode; owner: string | null; stopped: string | null; counts: Counts | null; plain: boolean };

/** Reads one rule: its settings, then (not for a plain switch) the counts. Quiet, so a refused rule makes no toast. */
export async function readRule(rule: Rule): Promise<Exclude<State, null>> {
  const quiet = { quiet: true } as object;
  try {
    if (rule.plain) {
      const { data } = await axios.get<Settings>(rule.api, quiet);
      return { mode: data.on ? "ON" : "OFF", owner: null, stopped: null, counts: null, plain: true };
    }
    const { data } = await axios.get<Settings>(`${rule.api}/settings`, quiet);
    const counts = await axios.get<Counts>(`${rule.api}/runs`, { ...quiet, params: { page: 0, size: 1 } }).then((r) => r.data).catch(() => null);
    return { mode: data.mode ?? "OFF", owner: data.ownerName ?? null, stopped: data.stoppedReason ?? null, counts, plain: false };
  } catch {
    return "failed";
  }
}

/** Runs the reads a few at a time, so the page doesn't send some seventy requests at once. */
export async function inTurns<T>(items: T[], each: (item: T) => Promise<void>, together = 6) {
  let next = 0;
  await Promise.all(Array.from({ length: together }, async () => {
    while (next < items.length) await each(items[next++]);
  }));
}

const SAMPLES_KEY = "short-path-samples";
const SAMPLES_FOR_MS = 15 * 60 * 1000;
const samplesKey = () => `${SAMPLES_KEY}:${getSelectedTenant() ?? "own"}`;

/** Keeps the number of samples still to look at, so Home reads all rules at most every 15 minutes. */
export function rememberSamples(count: number) {
  try { sessionStorage.setItem(samplesKey(), JSON.stringify({ count, at: Date.now() })); } catch { /* private mode */ }
}

/**
 * Documents the rules picked for a second look and nobody looked at yet, over every rule the reader may see.
 * Only the counts are read (not the settings); a rule that can't be read counts nothing. null: no rule could be read.
 */
export async function samplesToLookAt(): Promise<number | null> {
  try {
    const kept = JSON.parse(sessionStorage.getItem(samplesKey()) ?? "null") as { count: number; at: number } | null;
    if (kept && Date.now() - kept.at < SAMPLES_FOR_MS) return kept.count;
  } catch { /* read again */ }
  let total = 0, read = 0;
  await inTurns(RULES.filter((r) => !r.plain), async (rule) => {
    const counts = await axios.get<Counts>(`${rule.api}/runs`, { quiet: true, params: { page: 0, size: 1 } } as object).then((r) => r.data).catch(() => null);
    if (counts) { read++; total += counts.toCheck ?? 0; }
  });
  if (!read) return null;
  rememberSamples(total);
  return total;
}