// COM-5 (backlog 7.1.8): what the report builder reads. Every source is a list the services already give the person,
// so a designed report never shows more than the person's own rights (and branches, and CRM ownership) allow.
import axios from "axios";
import { INVOICE_API } from "../../Invoice/invoiceShared";
import type { CustomRecord } from "../../../customfields/customFields";

export type ColumnKind = "text" | "number" | "money" | "date";
export type Row = Record<string, unknown>;

export interface SourceColumn {
  key: string;
  label: string;
  kind: ColumnKind;
  /** For money in the document's currency: the row's currency. Without it, money is in the company's currency. */
  currency?: (row: Row) => string | null | undefined;
  value: (row: Row) => unknown;
}

export interface Source {
  id: string;
  label: string;
  /** "A:VIEW|B:VIEW": any of them opens it. */
  rights: string;
  /** Modules whose EXPORT right allows Excel / PDF. */
  modules: string[];
  /** Read for a period (from, to: yyyy-MM-dd); without one, everything. */
  load: (from: string, to: string) => Promise<Row[]>;
  /** The column the period is about; none: the source isn't by date. */
  dateKey?: string;
  /** The register endpoints need dates. */
  needsDates?: boolean;
  record?: CustomRecord;
  /** The record of this row for its custom fields; none: this row has none. */
  idOf?: (row: Row) => number | null;
  columns: SourceColumn[];
}

const asArray = (data: unknown): Row[] =>
  Array.isArray(data) ? (data as Row[]) : Array.isArray((data as { content?: unknown })?.content) ? (data as { content: Row[] }).content : [];
const quiet = { skipSessionExpiredHandling: true } as object;
const list = (url: string) => () => axios.get(url, quiet).then((r) => asArray(r.data));
const dated = (from: string, to: string) => ({ ...quiet, params: { from: from || undefined, to: to || undefined } });

const get = (path: string) => (row: Row): unknown => path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Row)[k] : undefined), row);
const text = (key: string, label: string, path = key): SourceColumn => ({ key, label, kind: "text", value: get(path) });
const words = (key: string, label: string, path = key): SourceColumn => ({
  key, label, kind: "text",
  value: (row) => {
    const v = get(path)(row);
    return typeof v === "string" ? v.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : v;
  },
});
const date = (key: string, label: string, path = key): SourceColumn => ({
  key, label, kind: "date", value: (row) => { const v = get(path)(row); return typeof v === "string" ? v.slice(0, 10) : v; },
});
const number = (key: string, label: string, path = key): SourceColumn => ({ key, label, kind: "number", value: get(path) });
const money = (key: string, label: string, currency?: string, path = key): SourceColumn => ({
  key, label, kind: "money", value: get(path), currency: currency ? (row) => get(currency)(row) as string : undefined,
});
const yesNo = (key: string, label: string, path = key): SourceColumn => ({
  key, label, kind: "text", value: (row) => { const v = get(path)(row); return v === true ? "Yes" : v === false ? "No" : v; },
});

export const SOURCES: Source[] = [
  {
    id: "sales-documents", label: "Invoices and credit notes", rights: "SALES:VIEW|INVOICE:VIEW", modules: ["SALES", "INVOICE"],
    load: (from, to) => axios.get(`${INVOICE_API}/reports/sales/register`, dated(from, to)).then((r) => asArray((r.data as { rows?: unknown })?.rows)),
    dateKey: "date", needsDates: true, record: "INVOICE", idOf: (r) => (r.type === "INVOICE" ? Number(r.documentId) : null),
    columns: [
      date("date", "Date"), words("type", "Type"), text("number", "Document"), text("invoiceNumber", "Invoice"), text("customerName", "Customer"),
      text("salesPersonName", "Sales person"), text("currency", "Currency"), money("documentTotal", "Document total", "currency"),
      money("net", "Net"), money("tax", "Tax"), money("total", "Total"),
    ],
  },
  {
    id: "purchase-documents", label: "Vendor bills and debit notes", rights: "PURCHASE:VIEW|INVOICE:VIEW", modules: ["PURCHASE", "INVOICE"],
    load: (from, to) => axios.get(`${INVOICE_API}/reports/purchases/register`, dated(from, to)).then((r) => asArray((r.data as { rows?: unknown })?.rows)),
    dateKey: "date", needsDates: true, record: "BILL", idOf: (r) => (r.type === "BILL" ? Number(r.documentId) : null),
    columns: [
      date("date", "Date"), words("type", "Type"), text("number", "Document"), text("billNumber", "Bill"), text("vendorName", "Vendor"),
      text("poNumber", "Purchase order"), text("grnNumber", "Goods receipt"), text("currency", "Currency"),
      money("documentTotal", "Document total", "currency"), money("net", "Net"), money("tax", "Tax"), money("total", "Total"),
    ],
  },
  {
    id: "quotations", label: "Quotations", rights: "SALES:VIEW", modules: ["SALES"], load: list("/v1/api/sales/quotations"),
    dateKey: "quoteDate", record: "QUOTATION", idOf: (r) => Number(r.id),
    columns: [
      text("quoteNumber", "Quotation"), date("quoteDate", "Date"), date("validUntil", "Valid until"), words("status", "Status"),
      text("customerName", "Customer"), text("salesPerson", "Sales person", "salesPerson.name"), text("currencyCode", "Currency"),
      money("subTotal", "Subtotal", "currencyCode"), money("taxAmount", "Tax", "currencyCode"), money("grandTotal", "Total", "currencyCode"),
    ],
  },
  {
    id: "sales-orders", label: "Sales orders", rights: "SALES:VIEW", modules: ["SALES"], load: list("/v1/api/sales/sales-orders"),
    dateKey: "orderDate", record: "SALES_ORDER", idOf: (r) => Number(r.id),
    columns: [
      text("orderNumber", "Sales order"), date("orderDate", "Date"), words("status", "Status"), text("customerName", "Customer"),
      text("quotationNumber", "Quotation"), text("currencyCode", "Currency"), money("grandTotal", "Total", "currencyCode"),
      money("paidAmount", "Paid", "currencyCode"), money("balanceAmount", "Balance", "currencyCode"), date("dueDate", "Due date"),
    ],
  },
  {
    id: "purchase-orders", label: "Purchase orders", rights: "PURCHASE:VIEW", modules: ["PURCHASE"], load: list("/v1/api/purchase/purchase-orders"),
    dateKey: "orderDate", record: "PURCHASE_ORDER", idOf: (r) => Number(r.id),
    columns: [
      text("poNumber", "Purchase order"), date("orderDate", "Date"), date("expectedDeliveryDate", "Expected delivery"), words("status", "Status"),
      words("approvalStatus", "Approval"), text("vendor", "Vendor", "vendor.name"), text("currency", "Currency"),
      money("subtotal", "Subtotal", "currency"), money("taxAmount", "Tax", "currency"), money("totalAmount", "Total", "currency"),
    ],
  },
  {
    id: "leads", label: "Leads", rights: "CRM:VIEW", modules: ["CRM"], load: list("/v1/api/crm/leads"),
    dateKey: "createdAt", record: "LEAD", idOf: (r) => Number(r.id),
    columns: [
      text("name", "Name"), text("companyName", "Company"), words("status", "Status"), text("source", "Source"), text("campaign", "Campaign"),
      text("ownerName", "Owner"), text("country", "Country"), text("city", "City"), text("interest", "Interest"), text("lostReason", "Lost reason"),
      text("currencyCode", "Currency"), money("expectedValue", "Expected value", "currencyCode"), date("createdAt", "Created"),
    ],
  },
  {
    id: "deals", label: "Deals", rights: "CRM:VIEW", modules: ["CRM"], load: list("/v1/api/crm/deals"),
    dateKey: "expectedCloseDate", record: "DEAL", idOf: (r) => Number(r.id),
    columns: [
      text("dealName", "Deal"), words("stage", "Stage"), words("status", "Status"), text("customer", "Customer", "customer.customerName"),
      text("ownerName", "Owner"), number("probability", "Probability %"), text("lostReason", "Lost reason"), text("currencyCode", "Currency"),
      money("amount", "Amount", "currencyCode"), money("companyAmount", "Amount in company currency"), date("expectedCloseDate", "Expected close"),
      date("closedOn", "Closed on"),
    ],
  },
  {
    id: "customers", label: "Customers", rights: "CRM:VIEW", modules: ["CRM"], load: list("/v1/api/common/customers"),
    record: "CUSTOMER", idOf: (r) => Number(r.id),
    columns: [
      text("customerCode", "Code"), text("customerName", "Customer"), words("customerType", "Type"), words("status", "Status"),
      text("salesPersonName", "Sales person"), text("paymentTerms", "Payment terms"), text("currencyCode", "Currency"),
      money("creditLimit", "Credit limit", "currencyCode"), money("outstandingBalance", "Outstanding"), date("createdDate", "Added"),
      text("nameArabic", "Name in Arabic"),
    ],
  },
  {
    id: "vendors", label: "Vendors", rights: "PRODUCT_CATALOGUE:VIEW", modules: ["PRODUCT_CATALOGUE"], load: list("/v1/api/common/vendors"),
    record: "VENDOR", idOf: (r) => Number(r.id),
    columns: [
      text("vendorCode", "Code"), text("name", "Vendor"), text("category", "Category"), text("city", "City"), text("country", "Country"),
      text("paymentTerms", "Payment terms"), text("currency", "Currency"), yesNo("active", "Active"), text("nameArabic", "Name in Arabic"),
    ],
  },
  {
    id: "products", label: "Products", rights: "PRODUCT_CATALOGUE:VIEW", modules: ["PRODUCT_CATALOGUE"], load: list("/v1/api/common/products"),
    record: "PRODUCT", idOf: (r) => Number(r.id),
    columns: [
      text("productCode", "Code"), text("productName", "Product"), text("categoryName", "Category"), text("brand", "Brand"),
      text("hsCode", "HS code"), money("sellingPrice", "Selling price"), yesNo("stockItem", "Kept in stock"), yesNo("active", "Active"),
      text("nameArabic", "Name in Arabic"),
    ],
  },
];

export const sourceOf = (id: string | undefined) => SOURCES.find((s) => s.id === id);
