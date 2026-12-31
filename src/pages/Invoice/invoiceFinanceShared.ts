import { INVOICE_API, todayInput } from "./invoiceShared";

/** What the Invoice Finance page, its forms and the notice on an invoice share (LEAD-15). */
export const FINANCE_API = `${INVOICE_API}/invoice-finance`;

export const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
export const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
export const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
export const CELL = "px-3 py-2 align-top text-sm";
export const PLAIN = "text-slate-700 dark:text-gray-200";
export const TD = `${CELL} ${PLAIN}`;
export const HINT = "text-xs text-slate-500 dark:text-gray-400";

export interface FinancePartner {
  id: number; name: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null; payTo: string | null;
  bankAccountId: number | null; creditLimit: number | null; advancePercent: number | null; feePercent: number | null; flatFee: number | null;
  recourse: boolean; partnerCollects: boolean; active: boolean; notes: string | null; used: number; free: number | null;
  onlinePlatform: string | null; onlineAccount: string | null;
}
export interface FinanceLine {
  invoiceId: number; invoiceNumber: string; customerId: number; customerName: string; dueDate: string; amount: number; collected: number; status: string;
}
export interface FinanceEvent {
  id: number; kind: string; date: string; collected: number; bankChange: number; fee: number; owedChange: number; dueChange: number; note: string | null; by: string | null;
}
export interface FinanceRequest {
  id: number; requestNumber: string; partnerId: number; partnerName: string; partnerReference: string | null; status: string; recourse: boolean;
  partnerCollects: boolean; bankAccountId: number | null; currency: string; total: number; advanceAmount: number; feeAmount: number; feesBase: number;
  owed: number; due: number; sentOn: string | null; fundedOn: string | null; closedOn: string | null; closeReason: string | null; notes: string | null;
  overLimit: boolean; undo: string | null; invoices: FinanceLine[]; events: FinanceEvent[];
}
export interface FinanceChoice {
  invoiceId: number; invoiceNumber: string; customerId: number; customerName: string; invoiceDate: string; dueDate: string; currency: string; balance: number;
  grade: string | null;
}

export const FINANCE_STATUS: Record<string, { label: string; tone: string }> = {
  DRAFT: { label: "Draft", tone: "bg-amber-50 text-amber-700" },
  SENT: { label: "Sent", tone: "bg-sky-50 text-sky-700" },
  FUNDED: { label: "Funded", tone: "bg-cyan-50 text-cyan-700" },
  SETTLED: { label: "Settled", tone: "bg-emerald-50 text-emerald-700" },
  DECLINED: { label: "Declined", tone: "bg-rose-50 text-rose-700" },
  CANCELLED: { label: "Cancelled", tone: "bg-slate-100 text-slate-600" },
};

// The application for a partner, and one connected online (step 3)
export interface FinancePlatform { code: string; name: string; test: boolean }
export interface FinancePack {
  hash: string; approvedBy: string | null; approvedAt: string | null; again: boolean;
  content: {
    requestNumber: string; partner: string; preparedOn: string; currency: string; baseCurrency: string;
    company: { name: string; address: string | null; taxNumber: string | null; tradeLicence: string | null; phone: string | null; email: string | null };
    invoices: { number: string; customer: string; date: string; due: string; total: number; open: number }[];
    customers: { customer: string; invoices: number; billed12m: number; paidInvoices: number; daysLate: number | null; paidLate: number | null; overdue: number; bouncedCheques: number }[];
    ageing: { customer: string | null; amounts: number[]; total: number }[];
  };
}
export interface FinanceSubmission {
  id: number; status: string; reference: string | null; offerAdvance: number | null; offerFee: number | null; offerExpires: string | null; sentBy: string | null;
  sentAt: string | null; paidOn: string | null; paymentReference: string | null; problem: string | null;
}
export interface OnlineFinance { platform: FinancePlatform | null; current: FinanceSubmission | null; earlier: FinanceSubmission[] }
export const ONLINE_STATUS: Record<string, { label: string; tone: string }> = {
  SENDING: { label: "Not confirmed", tone: "bg-amber-50 text-amber-700" },
  WAITING: { label: "Waiting for the partner", tone: "bg-sky-50 text-sky-700" },
  OFFERED: { label: "Offer received", tone: "bg-cyan-50 text-cyan-700" },
  ACCEPTING: { label: "Not confirmed", tone: "bg-amber-50 text-amber-700" },
  ACCEPTED: { label: "Offer accepted", tone: "bg-cyan-50 text-cyan-700" },
  PAID: { label: "Partner says it has paid", tone: "bg-emerald-50 text-emerald-700" },
  REFUSED: { label: "Partner declined", tone: "bg-rose-50 text-rose-700" },
  EXPIRED: { label: "Offer ended", tone: "bg-slate-100 text-slate-600" },
  WITHDRAWN: { label: "Withdrawn", tone: "bg-slate-100 text-slate-600" },
  FAILED: { label: "Not sent", tone: "bg-rose-50 text-rose-700" },
};

// Vendor bills and deposits a partner pays (step 2)
export interface BillChoice {
  billId: number; billNumber: string; vendorId: number; vendorName: string; billDate: string | null; dueDate: string | null; currency: string; balance: number;
}
export interface Instalment { id: number; dueDate: string; amount: number; paid: number }
export interface BillFinanceRequest {
  id: number; requestNumber: string; purpose: "BILLS" | "DEPOSIT"; partnerId: number; partnerName: string; partnerReference: string | null; status: string;
  vendorId: number; vendorName: string; poNumber: string | null; bankAccountId: number | null; currency: string; total: number; feeAmount: number; tax: number;
  feesBase: number; owed: number; paidOn: string | null; closedOn: string | null; closeReason: string | null; notes: string | null; overLimit: boolean; undo: string | null;
  bills: { billId: number; billNumber: string; dueDate: string | null; amount: number }[]; instalments: Instalment[]; events: FinanceEvent[];
}
/** The first repayment not fully paid, and what is left of it. */
export const nextRepayment = (r: BillFinanceRequest) => {
  const next = r.status === "FUNDED" ? r.instalments.find((i) => Number(i.paid) < Number(i.amount)) : undefined;
  return next ? { dueDate: next.dueDate, left: Math.round((Number(next.amount) - Number(next.paid)) * 1000) / 1000, late: next.dueDate < todayInput() } : null;
};

export const num = (value: string) => (value.trim() === "" ? null : Number(value));
