import { INVOICE_API } from "./invoiceShared";
import type { FinancePlatform } from "./invoiceFinanceShared";

/** What the Bank Applications page and its form share (LEAD-25 step 3, backlog 10.22). */
export const BANK_APPLICATION_API = `${INVOICE_API}/bank-applications`;

export type ApplicationKind = "LC" | "LOAN";
export interface LcDocument { documentType: string; description: string | null; originals: number | null; copies: number | null }
export interface LcTerms {
  lcType: string; usanceDays: number | null; tolerancePercent: number | null; expiryDate: string; latestShipmentDate: string | null; expiryPlace: string | null;
  incoterm: string | null; partialShipments: boolean | null; transhipment: boolean | null; advisingBank: string | null; documents: LcDocument[];
}
export interface BankOffer {
  on: string; amount: number; charges: number | null; lcNumber: string | null; marginPercent: number | null; yearlyRate: number | null; interest: number | null;
  dueDate: string | null; validUntil: string | null;
}
export interface BankApplication {
  id: number; number: string; kind: ApplicationKind; status: string; revision: number; partnerId: number; bankName: string; online: FinancePlatform | null; byHand: boolean;
  purchaseOrderId: number | null; poNumber: string | null; shipmentId: number | null; shipmentNumber: string | null; vendorId: number; vendorName: string | null;
  currency: string; amount: number;
  content: {
    number: string; bank: string; preparedOn: string; vendor: string | null; currency: string; amount: number; poNumber: string | null; notes: string | null; days: number | null;
    company: { name: string; address: string | null; taxNumber: string | null; tradeLicence: string | null; phone: string | null; email: string | null };
    lc: LcTerms | null; bills: { id: number; number: string; due: string | null; amount: number }[];
    shipment: {
      number: string; incoterm: string | null; carrier: string | null; vessel: string | null; transportDocument: string | null; from: string | null; to: string | null;
      departure: string | null; arrival: string | null; goods: string[];
    } | null;
  };
  approvedBy: string | null; approvedAt: string | null; reference: string | null; sentBy: string | null; sentAt: string | null; offer: BankOffer | null; problem: string | null;
  checkedAt: string | null; finishedBy: string | null; finishedAt: string | null; letterOfCreditId: number | null; financeRequestId: number | null; resultNumber: string | null;
}
export interface LoanChoices {
  shipmentId: number; shipmentNumber: string; vendorName: string | null; orders: { id: number; poNumber: string; total: number | null; currency: string }[];
  bills: { id: number; number: string; poNumber: string | null; due: string | null; currency: string; open: number; ofShipment: boolean }[];
}
export interface OrderChoice { id: number; poNumber: string; status: string; totalAmount: number | null; currency: string | null; vendor?: { id: number; name?: string } }
export interface ShipmentChoice { id: number; shipmentNumber: string; vendorName: string | null; status: string }

export const KIND_LABEL: Record<ApplicationKind, string> = { LC: "Letter of credit", LOAN: "Import loan" };
export const APPLICATION_STATUS: Record<string, { label: string; tone: string }> = {
  DRAFT: { label: "Draft", tone: "bg-amber-50 text-amber-700 dark:!text-amber-300" },
  READY: { label: "Approved to send", tone: "bg-sky-50 text-sky-700" },
  SENDING: { label: "Not confirmed", tone: "bg-amber-50 text-amber-700 dark:!text-amber-300" },
  SENT: { label: "Waiting for the bank", tone: "bg-sky-50 text-sky-700" },
  APPROVED: { label: "Bank approved", tone: "bg-cyan-50 text-cyan-700 dark:!text-cyan-300" },
  TAKING: { label: "Not confirmed", tone: "bg-amber-50 text-amber-700 dark:!text-amber-300" },
  DONE: { label: "Done", tone: "bg-emerald-50 text-emerald-700" },
  DECLINED: { label: "Declined", tone: "bg-rose-50 text-rose-700" },
  CANCELLED: { label: "Cancelled", tone: "bg-slate-100 text-slate-600" },
};
export const LC_DOCUMENTS: Record<string, string> = {
  BILL_OF_LADING: "Bill of lading", AIRWAY_BILL: "Airway bill", COMMERCIAL_INVOICE: "Commercial invoice", PACKING_LIST: "Packing list",
  CERTIFICATE_OF_ORIGIN: "Certificate of origin", INSURANCE: "Insurance certificate", INSPECTION: "Inspection certificate", OTHER: "Other document",
};