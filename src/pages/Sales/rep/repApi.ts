import axios from "axios";
import { AccessInfo, getSelectedTenant, hasPermission, pageDenied } from "../../../access/access";
import { companyCurrency } from "../../../company/format";
import type { ScanProduct } from "../../../scan/scan";

/** Rep Mode's data (backlog 9.1.3 step 3): the same calls as the order and receipt screens. */

export interface RepAddress {
  type?: string; addressLine1?: string; addressLine2?: string; street?: string; city?: string; state?: string; country?: string; postalCode?: string;
}
export interface RepCustomer {
  id: number;
  customerCode?: string;
  customerName?: string;
  tradeName?: string;
  phone?: string;
  email?: string;
  status?: string;
  active?: boolean;
  currencyCode?: string;
  paymentTerms?: string;
  // None = no limit (0 blocks orders)
  creditLimit?: number | null;
  outstandingBalance?: number | null;
  // false: the two above are left out for this person
  figuresShown?: boolean | null;
  salesPersonId?: number | null;
  salesChannelId?: number | null;
  addresses?: RepAddress[];
}
export interface RepProduct extends ScanProduct {
  taxCode?: string | null;
  sellingPrice?: number | null;
  salesUnit?: string | null;
  active?: boolean;
}
export interface RepOrderSummary { id: number; orderNumber: string; orderDate: string; status: string; grandTotal: number; currencyCode?: string; creditHold?: boolean }
export interface SavedOrder extends RepOrderSummary {
  /** Short path S1: DONE when it was confirmed as it was saved. */
  quickOrder?: { outcome: string } | null;
  creditShortfall?: number | null; taxAmount?: number; subTotal?: number; discountAmount?: number;
  items: { id: number; productName?: string; quantity: number; unitCode?: string | null; lineTotal: number; schemeCode?: string | null }[];
}
export interface RepInvoice { id: number; invoiceNumber: string; invoiceDate?: string; dueDate?: string; status: string; currencyCode?: string; balanceAmount?: number; grandTotal?: number }
export interface SavedReceipt { id: number; receiptNumber: string; totalAmountReceived: number; unallocatedAmount: number; currency?: string | null; status: string; chequeStatus?: string | null }

/** For calls that only ask, or whose outcome the screen shows: without the app's own "Saved" / error toast (AuthContext). */
export const QUIET = { quiet: true } as object;

const listOf = <T,>(data: unknown): T[] =>
  Array.isArray(data) ? (data as T[]) : Array.isArray((data as { content?: T[] })?.content) ? (data as { content: T[] }).content : [];

export const repTenant = (access: AccessInfo) => (access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "";

/** Orders need the order page's rights, collections the receipt page's; either can also be switched off for Rep Mode itself. */
export const repRights = (access: AccessInfo) => {
  const may = (permission: string, page: string, action: string) =>
    hasPermission(access, permission) && !pageDenied(access, page, action) && !pageDenied(access, "/sales-rep", action);
  return {
    order: may("SALES:CREATE", "/sales-orders", "CREATE"),
    invoices: hasPermission(access, "INVOICE:VIEW"),
    collect: hasPermission(access, "INVOICE:VIEW") && may("INVOICE:CREATE", "/paymentReceipts", "CREATE"),
  };
};

export const customerName = (c: RepCustomer) => c.customerName || c.tradeName || `#${c.id}`;
export const customerCurrency = (c: RepCustomer) => c.currencyCode || companyCurrency();
/** Digits for a wa.me / tel: link; none for what can't be a number. */
export const phoneDigits = (phone?: string | null) => {
  const digits = String(phone ?? "").replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 7 ? digits : "";
};
export const addressText = (c: RepCustomer) => {
  const a = c.addresses?.find((x) => x.type === "SHIPPING") ?? c.addresses?.[0];
  return a ? [a.addressLine1, a.addressLine2, a.street, a.city, a.state, a.country].filter(Boolean).join(", ") : "";
};

export const repApi = {
  customers: async () => listOf<RepCustomer>((await axios.get("/v1/api/common/customers")).data).filter((c) => c.active !== false),
  /** The signed-in person's own sales person record, if they have one. */
  mySalesPerson: async (userId: string, employeeId: number | null): Promise<number | null> => {
    const people = listOf<{ id: number; userId?: string | null; employeeId?: number | null; active?: boolean }>((await axios.get("/v1/api/sales/sales-persons")).data)
      .filter((p) => p.active !== false);
    const mine = people.find((p) => !!userId && String(p.userId ?? "") === userId)
      ?? people.find((p) => employeeId != null && Number(p.employeeId) === employeeId);
    return mine?.id ?? null;
  },
  products: async () => listOf<RepProduct>((await axios.get("/v1/api/common/products")).data).filter((p) => p.active !== false),
  orders: async (customerId: number) => listOf<RepOrderSummary>((await axios.get(`/v1/api/sales/sales-orders/customer/${customerId}`)).data)
    .sort((a, b) => b.id - a.id),
  openInvoices: async (customerId: number) => listOf<RepInvoice>((await axios.get("/v1/api/invoice/invoices/outstanding", { params: { customerId } })).data)
    .filter((i) => ["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(i.status) && Number(i.balanceAmount) > 0)
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)) || a.id - b.id),
  /** What trade schemes will add or take off when the order is saved. */
  schemes: async (customerId: number, currencyCode: string, quoteDate: string, items: unknown[]) =>
    (await axios.post<{ applied?: { code: string; name: string; effect: string }[] }>("/v1/api/sales/schemes/preview", { customerId, currencyCode, quoteDate, items }, QUIET)).data?.applied ?? [],
  availableCredit: async (tenantId: string, customerId: number, orderAmount: number, currencyCode: string) =>
    (await axios.post<{ sufficient: boolean; availableCredit: number | null }>("/v1/api/sales/credit/check", { tenantId, customerId, orderAmount, currencyCode }, QUIET)).data,
};

/** One customer's unfinished order or unanswered save on this device, the person's own. */
export const repKey = (tenant: string, userId: string, kind: "order" | "order-sent" | "receipt-sent", customerId: number) =>
  `rep:${tenant}:${userId}:${kind}:${customerId}`;
