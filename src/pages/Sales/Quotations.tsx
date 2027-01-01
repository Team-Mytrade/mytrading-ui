import React, { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { jsPDF } from "jspdf";
import { printPdfBlob } from "../../utils/pdfDocument";
import { openDocumentPdf, type DocumentFrame } from "../../documents/documentPdf";
import { drawQuotationLetter, letterDate } from "../../documents/quotationLetter";
import autoTable, { type RowInput } from "jspdf-autotable";
import { arabicNameFinder, withArabic, type ArabicNameFinder } from "../../names/arabicNames";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  DocumentTextIcon,
  ArrowDownTrayIcon,
  ArrowRightCircleIcon,
  PencilSquareIcon,
  TrashIcon,
  EnvelopeIcon,
  ChatBubbleLeftRightIcon,
  PrinterIcon,
  TableCellsIcon,
  BoltIcon,
} from "@heroicons/react/24/outline";
import QuotationEmailDialog from "../../components/quotation/QuotationEmailDialog";
import WhatsAppDocumentDialog from "../../components/common/WhatsAppDocumentDialog";
import QuotationShareDialog from "../../components/quotation/QuotationShareDialog";
import { AddButton } from "../../components/common/AddButton";
import DynamicPopup from "../../components/common/Popup";
import Dragger from "../../components/common/Dragger";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCardFilter, { StatsCardOption, useStatsCardFilter } from "../../components/common/StatsCardFilter";
import {
  FloatingDatePicker,
  FloatingInput,
  FloatingSelect1,
  FloatingTextarea,
} from "../../components/inputfeild/FloatingInput";
import SearchableSelect from "../../components/inputfeild/SearchableSelect";
import { fitLogo, loadImageAsDataUrl } from "../../components/common/export";
import { CompanyLogo, CompanyProfile, companyAddressArabic, companyAddressLines, companyNameArabic, companyTaxLine, loadCompanyLogo, useCompany } from "../../company/companyApi";
import { ToasterService } from "../../Services/ToasterService";
import { SellerProfile } from "../../components/quotation/QuotationPreviewTemplate";
import { GstCompany, gstPlaceOfSale, gstRows, placeLabel } from "../../utils/indiaGst";
import { toLocalIsoDate, todayIso } from "../../utils/localDate";
import { publicAsset } from "../../utils/assets";
import { usePermissions } from "../../access/usePermissions";
import { useUserDirectory } from "../../access/useUserDirectory";
import QuotationItemsEditor, {
  blankLine,
  formatPrice,
  lineAmounts,
  lineError,
  productLinePatch,
  QuotationLine,
  QuotationProduct,
  quotationTotals,
  unitSize,
} from "./QuotationItemsEditor";
import { numberProblem } from "../Purchase/lineNumbers";
import { formatAmount, formatDate, companyCurrency } from "../../company/format";

import { t } from "../../i18n/i18n";
import { DealCreditNote } from "../CRM/dealCredit";
import { PriceApprovalInfo, quoteCheckApi } from "../../sales/quoteCheckApi";
import { lineAt, useLineCheck } from "../../components/quoting/LineInsight";
import WinPrice from "../../smartchecks/WinPrice";
import PriceApprovalPanel, { priceCleared } from "../../components/quoting/PriceApprovalPanel";
import { brandShade } from "../../company/brand";
import CustomFieldsPanel from "../../customfields/CustomFieldsPanel";
import { takeQuoteRequestDraft } from "../../sales/quoteRequestDraft";
import { boqFields, hasBoqRows, printedRemark, printedRows } from "../../sales/boqLines";
import { boqText } from "../../sales/boqWords";
import { useCheck } from "../../smartchecks/SmartCheckPanels";
import BoqFillDialog from "./BoqFillDialog";
import CustomerStandingWarning from "../Invoice/CustomerStandingWarning";
import CreditGradeWarning from "../Invoice/CreditGradeWarning";
import { ActionButton } from "../Invoice/invoiceUi";
import AcceptToOrder, { acceptToOrderLabel } from "./AcceptToOrder";
import { QuotedByRule } from "./RequestToQuote";
import { allowedByBand, withinBandHint, withinBandText, withinBandTitle } from "./DiscountBands";
type Address = {
  id: number;
  customerId?: number;
  customerName: string;
  customerCode: string;
  type: "BILLING" | string;
  addressLine1: string;
  addressLine2: string;
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  primaryAddress: boolean;
  defaultAddress: boolean;
};

type QuotationItem = {
  id: number;
  categoryId: number;
  categoryName: string;
  itemType: "PRODUCT" | "SERVICE" | string;
  productId: number;
  productName: string;
  serviceItemId: number;
  description: string;
  productCode: string;
  uom: string;
  unitCode?: string | null;
  quantity: number;
  unitPrice: number;
  discountPercentage: number;
  discountAmount: number;
  taxRate: number;
  taxCode: string;
  remarks: string;
  additionalDiscount: number;
  // SAL-1: the trade scheme that made the line or gave its discount
  schemeCode?: string | null;
  // The client's bill of quantities (sales/boqLines): section and item number, and the rows of their file it answers
  boqSection?: string | null;
  boqItem?: string | null;
  boqSource?: string | null;
};

type QuotationItemPayload = Omit<QuotationItem, "categoryId" | "productId" | "serviceItemId"> & {
  categoryId?: number;
  productId?: number;
  serviceItemId?: number;
};

type SalesPerson = {
  id: number;
  createdDate?: string;
  updatedDate?: string;
  createdBy?: string;
  tenantId?: string;
  name: string;
  code: string;
  email: string;
  region: string;
  active: boolean;
  userId: string | number | null;
  employeeId: number | null;
};

type CustomerContact = {
  id: number;
  fullName: string;
  phone: string;
  email: string;
  primaryContact: boolean | null;
  role: string;
};

type Customer = {
  id: number;
  tenantId: string;
  customerCode: string;
  customerName: string;
  tradeName: string;
  customerType: string;
  status: string;
  phone: string;
  email: string;
  // The language messages to them are written in
  messageLanguage?: string | null;
  currencyCode: string;
  salesPersonId: number | null;
  salesPersonName: string | null;
  active: boolean;
  taxNumber?: string | null;
  addresses: Address[];
  contacts: CustomerContact[];
};

type Quotation = PriceApprovalInfo & {
  id: number;
  customerId: number;
  quotationType: "PRODUCT" | "SERVICE" | "MIXED" | string;
  validUntil: string;
  currencyCode: string;
  remarks: string;
  internalNotes: string;
  customerNotes: string;
  subject: string;
  email: string;
  customerTaxNumber?: string | null;
  billingAddress: Address;
  shippingAddress: Address;
  items: QuotationItem[];
  quoteNumber: string;
  quoteDate: string;
  status: string;
  subTotal: number;
  discountAmount: number;
  additionalDiscount: number;
  discountPercentage: number;
  taxAmount: number;
  grandTotal: number;
  salesPerson: SalesPerson;
  termsAndConditions: string;
  versionNo: number;
  customerReference?: string;
  customerReferenceDate?: string;
  paymentTerms?: string;
  creditDays?: number;
  deliveryTerms?: string;
  shippingMethod?: string;
  dealId?: number | null;
  /** Made from a customer's message by the rule (short path C1). */
  madeByRule?: boolean;
};

/** A CRM deal (enquiry) a quotation can be made from. */
type EnquiryDeal = {
  id: number;
  dealName: string;
  stage?: string;
  customer?: { id: number } | null;
  items?: { productId?: number | null; productName?: string; quantity?: number; expectedPrice?: number | null; remarks?: string }[];
  // The login working the deal (username)
  owner?: string | null;
};

type QuotationForm = {
  dealId: string;
  tenantId: string;
  customerId: string;
  customerName: string;
  customerCode: string;
  quotationType: string;
  validUntil: string;
  currencyCode: string;
  customerReference: string;
  customerReferenceDate: string;
  paymentTerms: string;
  creditDays: string;
  deliveryTerms: string;
  shippingMethod: string;
  quotationAdditionalDiscount: string;
  remarks: string;
  internalNotes: string;
  customerNotes: string;
  subject: string;
  email: string;
  quoteNumber: string;
  quoteDate: string;
  status: string;
  discountPercentage: string;
  salesPersonId: string;
  termsAndConditions: string;
  versionNo: string;
  billingAddressLine1: string;
  billingAddressLine2: string;
  billingStreet: string;
  billingCity: string;
  billingState: string;
  billingCountry: string;
  billingPostalCode: string;
  shippingAddressLine1: string;
  shippingAddressLine2: string;
  shippingStreet: string;
  shippingCity: string;
  shippingState: string;
  shippingCountry: string;
  shippingPostalCode: string;
};

const API_URL = "/v1/api/sales/quotations";
const CUSTOMERS_API = "/v1/api/sales/quotations/getCustomers";
// Quotation line items are sourced from Product Catalogue, not Purchase.
// Tenant context is supplied by the shared Axios interceptor via X-Tenant-ID.
const PRODUCT_CATALOGUE_PRODUCTS_API = "/v1/api/common/products";
const PAGE_SIZE = 10;
const statusOptions = ["DRAFT", "SENT", "ACCEPTED", "REJECTED"];
/** Status moves the backend allows: a draft is sent, then the customer accepts or rejects it. */
const nextQuotationStatuses: Record<string, string[]> = {
  DRAFT: ["SENT"],
  SENT: ["ACCEPTED", "REJECTED"],
  VIEWED: ["ACCEPTED", "REJECTED"],
};

/** Normalizes API status values before they drive quotation actions. */
const getQuotationStatus = (status?: string | null) => String(status || "").trim().toUpperCase();

function getQuotationCustomerName(quotation: Quotation, customers: Customer[]) {
  const customer = customers.find((item) => Number(item.id) === Number(quotation.customerId));
  return customer?.customerName || quotation.billingAddress?.customerName || "Unknown Customer";
}

function getStoredTenantId() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    return user?.tenantId || "";
  } catch {
    return "";
  }
}

// The seller block of a quotation, from Company Settings
function sellerFromCompany(company: CompanyProfile | null): SellerProfile {
  const companyName = company?.companyName || "My Trading";
  const addressLines = companyAddressLines(company);
  return {
    companyName,
    legalName: company?.legalName || companyName,
    legalNameArabic: companyNameArabic(company),
    addressArabic: companyAddressArabic(company),
    contactEmail: company?.email || "",
    contactPhone: company?.phone || "",
    gstin: company?.gstin || "",
    taxLine: companyTaxLine(company),
    gst: company ? { taxRegime: company.taxRegime, gstin: company.gstin, state: company.state } : undefined,
    addressLines: addressLines.length > 0 ? addressLines : ["Address not set (Company Settings)"],
  };
}

const today = todayIso();

/** Quotations are valid for 30 days unless the user picks another date. */
const defaultValidUntil = () => {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return toLocalIsoDate(date);
};

const emptyForm: QuotationForm = {
  dealId: "",
  tenantId: getStoredTenantId(),
  customerId: "",
  customerName: "",
  customerCode: "",
  quotationType: "PRODUCT",
  validUntil: defaultValidUntil(),
  get currencyCode() {
    return companyCurrency();
  },
  customerReference: "",
  customerReferenceDate: "",
  paymentTerms: "",
  creditDays: "",
  deliveryTerms: "",
  shippingMethod: "",
  quotationAdditionalDiscount: "0",
  remarks: "",
  internalNotes: "",
  customerNotes: "",
  subject: "",
  email: "",
  quoteNumber: "",
  quoteDate: today,
  status: "DRAFT",
  discountPercentage: "0",
  salesPersonId: "",
  termsAndConditions: "",
  versionNo: "0",
  billingAddressLine1: "",
  billingAddressLine2: "",
  billingStreet: "",
  billingCity: "",
  billingState: "",
  billingCountry: "",
  billingPostalCode: "",
  shippingAddressLine1: "",
  shippingAddressLine2: "",
  shippingStreet: "",
  shippingCity: "",
  shippingState: "",
  shippingCountry: "",
  shippingPostalCode: "",
};

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    if (String(data?.error || "").includes("feign.Response$Body.asInputStream")) {
      return "Backend could not resolve one of the referenced IDs. Check tenantId, customerId, salesPersonId, productId, serviceItemId, and categoryId.";
    }
    return data?.message || data?.detail || data?.error || data?.title || fallback;
  }
  return fallback;
}

function toNumber(value: string | number | undefined | null) {
  return Number(value || 0);
}

/** What the line check needs from the form: every line in order (a service has no product), and the extra discount. */
function lineCheckRequest(lines: QuotationLine[], form: QuotationForm, additionalDiscount: number, products: QuotationProduct[] = []) {
  return {
    customerId: form.customerId ? Number(form.customerId) : null,
    currencyCode: form.currencyCode || null,
    date: form.quoteDate || null,
    additionalDiscount,
    lines: lines.map((line) => ({
      // A trade scheme's free goods aren't judged against the margin floor (the company gave them)
      productId: line.itemType === "PRODUCT" && line.productId && !(line.schemeCode && !Number(line.unitPrice)) ? Number(line.productId) : (null as unknown as number),
      quantity: Number(line.quantity) || 0,
      unitPrice: Number(line.unitPrice) || 0,
      discountPercentage: Number(line.discountPercentage) || 0,
      // COM-2: a line in CARTONs is checked as its pieces
      unitFactor: line.itemType === "PRODUCT" ? unitSize(products.find((p) => String(p.id) === String(line.productId)), line.uom) : null,
    })),
  };
}

function money(value: number | string | undefined) {
  return formatAmount(value);
}

const formatPdfDate = (value?: string) => {
  if (!value) return "--";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : formatDate(date);
};

const quotationItemAmount = (item: QuotationItemPayload) => {
  const gross = Number(item.quantity || 0) * Number(item.unitPrice || 0);
  const discounts = Number(item.discountAmount || 0) + Number(item.additionalDiscount || 0);
  const taxable = Math.max(0, gross - discounts);
  return taxable + (taxable * Number(item.taxRate || 0)) / 100;
};

/** Printed over lines without a section, after the client's sections */
const OTHER_ITEMS = "Other items";

type QuotationPdfLogo = { dataUrl: string | null; format: CompanyLogo["format"]; width: number; height: number };

/** The company's logo when it has one, else the app logo, sized for the PDF header. */
const loadQuotationPdfLogo = async (): Promise<QuotationPdfLogo> => {
  const companyLogo = await loadCompanyLogo();
  if (companyLogo) return { dataUrl: companyLogo.dataUrl, format: companyLogo.format, ...fitLogo(companyLogo, 38, 9) };
  return { dataUrl: await loadImageAsDataUrl(publicAsset("images/logo/logo.png")), format: "PNG", width: 38, height: 9 };
};

/** Draws one quotation from the document's current page on; its pages are numbered on their own. */
const drawQuotationPdf = (
  frame: DocumentFrame,
  quotation: Quotation,
  sellerProfile: SellerProfile,
  customer: Customer | null | undefined,
  logo: QuotationPdfLogo,
  arabic: ArabicNameFinder
) => {
  const { doc } = frame;
  const firstPage = doc.getNumberOfPages();
  const logoDataUrl = logo.dataUrl;
  const logoSize = { width: logo.width, height: logo.height };
  const reportWidth = doc.internal.pageSize.getWidth();
  const reportHeight = doc.internal.pageSize.getHeight();
  const reportMargin = 14;
  const reportCurrency = quotation.currencyCode || companyCurrency();
  const reportTotals = calculateQuotationTotals(quotation.items || []);
  const apiHasTotals = [quotation.subTotal, quotation.discountAmount, quotation.additionalDiscount, quotation.taxAmount, quotation.grandTotal]
    .some((value) => Number(value || 0) !== 0);
  const resolvedTotals = apiHasTotals
    ? {
        subTotal: Number(quotation.subTotal || 0), discountAmount: Number(quotation.discountAmount || 0),
        additionalDiscount: Number(quotation.additionalDiscount || 0), taxAmount: Number(quotation.taxAmount || 0),
        grandTotal: Number(quotation.grandTotal || 0),
      }
    : { ...reportTotals, additionalDiscount: reportTotals.additionalDiscount + Number(quotation.additionalDiscount || 0), grandTotal: Math.max(0, reportTotals.grandTotal - Number(quotation.additionalDiscount || 0)) };
  const reportAddress = (address?: Address) => [address?.addressLine1, address?.addressLine2, address?.street, address?.city, address?.state, address?.country, address?.postalCode].filter(Boolean).join(", ") || "Not available";
  const gstAt = quotationGst(sellerProfile.gst, quotation);
  const taxRows = gstRows(gstAt, resolvedTotals.taxAmount, (quotation.items || []).map(quotationLineTax));
  const reportCustomerName = customer?.customerName || quotation.billingAddress?.customerName || `Customer #${quotation.customerId}`;
  // COM-1: the names in Arabic, under the usual ones
  const customerArabic = arabic.customer(quotation.customerId, reportCustomerName);
  const addressArabic = (address?: Address) => arabic.customerAddress(quotation.customerId, reportCustomerName, address);
  const itemName = (item: QuotationItem, fallback: string) => withArabic(item.productName || item.description || fallback, arabic.product(item.productId, item.productName));
  const tableEnd = () => (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 0;

  // The company's template lays quotations out as a letter (Document Templates → Quotation layout)
  if (frame.template?.design?.quotation.layout === "letter") {
    const items = quotation.items || [];
    const contact = customer?.contacts?.find((c) => c.primaryContact) ?? customer?.contacts?.[0];
    const billing = quotation.billingAddress;
    // Line amounts before tax; whatever else lowers the total (a discount on the whole quotation) shows as its own row
    const taxable = (item: QuotationItem) =>
      Math.max(0, Number(item.quantity || 0) * Number(item.unitPrice || 0) - Number(item.discountAmount || 0) - Number(item.additionalDiscount || 0));
    const lineSum = items.reduce((sum, item) => sum + taxable(item), 0);
    const taxLines: [string, number][] = taxRows ?? (resolvedTotals.taxAmount ? [["Tax", resolvedTotals.taxAmount]] : []);
    const otherDiscount = Math.round((lineSum + resolvedTotals.taxAmount - resolvedTotals.grandTotal) * 1000) / 1000;
    const discountText = (item: QuotationItem) => {
      const parts: string[] = [];
      if (Number(item.discountPercentage || 0)) parts.push(`${Number(item.discountPercentage)}%`);
      else if (Number(item.discountAmount || 0)) parts.push(formatAmount(item.discountAmount, reportCurrency));
      if (Number(item.additionalDiscount || 0)) parts.push(formatAmount(item.additionalDiscount, reportCurrency));
      return parts.join(" + ") || undefined;
    };
    const letterLines: { line: QuotationItem; heading?: string; subtotal?: [string, number] }[] = [];
    let heading: string | undefined;
    printedRows(items, taxable).forEach((row) => {
      if (row.kind === "SECTION") heading = row.title ?? OTHER_ITEMS;
      else if (row.kind === "SUBTOTAL") letterLines[letterLines.length - 1].subtotal = [`Total ${row.title ?? OTHER_ITEMS}`, row.amount];
      else { letterLines.push({ line: row.line, heading }); heading = undefined; }
    });
    drawQuotationLetter(frame, {
      number: quotation.quoteNumber || String(quotation.id),
      date: quotation.quoteDate,
      validUntil: quotation.validUntil,
      currency: reportCurrency,
      customer: {
        name: reportCustomerName,
        lines: [customerArabic, billing?.addressLine1 || "", [billing?.city, billing?.country].filter(Boolean).join(", "), addressArabic(billing)],
        attention: contact ? [contact.fullName, contact.role].filter(Boolean).join(", ") : undefined,
      },
      reference: quotation.customerReference
        ? `Your ref: ${quotation.customerReference}${quotation.customerReferenceDate ? ` of ${letterDate(quotation.customerReferenceDate)}` : ""}`
        : undefined,
      subject: quotation.subject,
      lines: letterLines.map(({ line: item, heading, subtotal }) => ({
        heading, subtotal, item: item.boqItem || undefined,
        name: itemName(item, "Item"),
        detail: [item.description && item.description !== item.productName ? item.description : "", printedRemark(item)].filter(Boolean).join("\n"),
        quantity: Number(item.quantity || 0),
        unit: item.unitCode || item.uom || undefined,
        rate: Number(item.unitPrice || 0),
        discount: discountText(item),
        tax: Number(item.taxRate || 0) ? `${Number(item.taxRate)}%` : undefined,
        amount: taxable(item),
      })),
      totals: taxLines.length || otherDiscount > 0.005
        ? [["Subtotal", lineSum], ...(otherDiscount > 0.005 ? [["Discount", -otherDiscount] as [string, number]] : []), ...taxLines]
        : [],
      grandTotal: resolvedTotals.grandTotal,
      sections: [
        ["Terms & payment", [quotation.paymentTerms, quotation.creditDays ? `${quotation.creditDays} days credit` : ""].filter(Boolean).join(", ")],
        ["Delivery", [quotation.deliveryTerms, quotation.shippingMethod].filter(Boolean).join(", ")],
        ["Notes", quotation.customerNotes],
        ["Remarks", quotation.remarks],
        ["Terms and conditions", quotation.termsAndConditions],
      ],
      values: {
        customer: reportCustomerName,
        contact: contact?.fullName || "",
        salesPerson: quotation.salesPerson?.name || "",
        salesPersonEmail: quotation.salesPerson?.email || "",
        company: sellerProfile.legalName || sellerProfile.companyName || "",
        phone: sellerProfile.contactPhone || "",
        email: sellerProfile.contactEmail || "",
      },
    });
    return;
  }

  const drawReportHeader = () => {
    // On the company's document template: its letterhead carries the brand, the quotation adds its name and number
    if (frame.letterhead) {
      frame.title("QUOTATION", [`No. ${quotation.quoteNumber || quotation.id}`, getQuotationStatus(quotation.status) || "DRAFT"]);
      return;
    }
    doc.setFillColor(...brandShade(600));
    doc.rect(0, 0, reportWidth, 31, "F");
    if (logoDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(reportMargin, 7, 42, 12, 2, 2, "F");
      doc.addImage(logoDataUrl, logo.format, reportMargin + 2 + (38 - logoSize.width) / 2, 8.5 + (9 - logoSize.height) / 2,
        logoSize.width, logoSize.height);
    } else {
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(sellerProfile.companyName || "My Trading", reportMargin, 18);
    }
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("QUOTATION", reportWidth - reportMargin, 13, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`No. ${quotation.quoteNumber || quotation.id}  |  ${getQuotationStatus(quotation.status) || "DRAFT"}`, reportWidth - reportMargin, 20, { align: "right" });
    doc.setTextColor(15, 23, 42);
  };
  const reportTableOptions = {
    theme: "grid" as const,
    styles: { font: "helvetica", fontSize: 7.7, cellPadding: 2.4, textColor: [15, 23, 42] as [number, number, number], lineColor: [226, 232, 240] as [number, number, number], lineWidth: 0.15, valign: "middle" as const },
    headStyles: { fillColor: brandShade(700), textColor: [255, 255, 255] as [number, number, number], fontStyle: "bold" as const },
    alternateRowStyles: { fillColor: [248, 250, 252] as [number, number, number] },
    margin: { left: reportMargin, right: reportMargin, top: frame.top, bottom: frame.bottom },
  };

  drawReportHeader();
  autoTable(doc, { ...reportTableOptions, startY: frame.top + 2, tableWidth: 87, head: [["SELLER"]], body: [[withArabic(sellerProfile.legalName || sellerProfile.companyName || "My Trading", sellerProfile.legalNameArabic ?? "")], [withArabic(sellerProfile.addressLines.join(", "), sellerProfile.addressArabic ?? "")], [`Email: ${sellerProfile.contactEmail || "-"}`], [[`Phone: ${sellerProfile.contactPhone || "-"}`, sellerProfile.taxLine].filter(Boolean).join("   ")]] });
  const sellerTableEnd = tableEnd();
  autoTable(doc, { ...reportTableOptions, startY: frame.top + 2, margin: { ...reportTableOptions.margin, left: 109 }, tableWidth: 87, head: [["CUSTOMER"]], body: [[withArabic(reportCustomerName, customerArabic)], [`Code: ${customer?.customerCode || quotation.billingAddress?.customerCode || "-"}   Type: ${customer?.customerType || "-"}`], [`Email: ${quotation.email || customer?.email || "-"}`], [`Phone: ${customer?.phone || "-"}`]] });
  let reportY = Math.max(sellerTableEnd, tableEnd(), frame.top + 42) + 5;
  autoTable(doc, { ...reportTableOptions, startY: reportY, head: [["QUOTE DETAILS", "", "COMMERCIAL DETAILS", ""]], body: [
    ["Quote date", formatPdfDate(quotation.quoteDate), "Customer reference", quotation.customerReference || "-"],
    ["Valid until", formatPdfDate(quotation.validUntil), "Reference date", quotation.customerReferenceDate ? formatPdfDate(quotation.customerReferenceDate) : "-"],
    ["Type", QUOTATION_TYPE_LABEL[quotationTypeOf(quotation)], "Payment terms", quotation.paymentTerms || "-"],
    ["Status", getQuotationStatus(quotation.status) || "DRAFT", "Credit days", quotation.creditDays ?? "-"],
    ["Sales person", quotation.salesPerson?.name || "-", "Delivery terms", quotation.deliveryTerms || "-"],
    ["Currency", reportCurrency, "Shipping method", quotation.shippingMethod || "-"],
    ...(gstAt && taxRows ? [["Place of supply", { content: placeLabel(gstAt), colSpan: 3 }]] : []),
    ["Version", quotation.versionNo != null ? `v${quotation.versionNo}` : "-", "Quotation discount", `${Number(quotation.discountPercentage || 0)}%`],
  ], columnStyles: { 0: { cellWidth: 28, fontStyle: "bold", textColor: [71, 85, 105] }, 1: { cellWidth: 63 }, 2: { cellWidth: 31, fontStyle: "bold", textColor: [71, 85, 105] }, 3: { cellWidth: 60 } } });
  reportY = tableEnd() + 5;
  autoTable(doc, { ...reportTableOptions, startY: reportY, head: [["BILLING ADDRESS", "SHIPPING ADDRESS"]], body: [[withArabic(reportAddress(quotation.billingAddress), addressArabic(quotation.billingAddress)), withArabic(reportAddress(quotation.shippingAddress), addressArabic(quotation.shippingAddress))]], columnStyles: { 0: { cellWidth: 91 }, 1: { cellWidth: 91 } } });
  reportY = tableEnd() + 5;
  const subjectStartY = reportY;
  autoTable(doc, { ...reportTableOptions, startY: subjectStartY, tableWidth: 100, head: [["SUBJECT"]], body: [[quotation.subject || "-"]] });
  const subjectTableEnd = tableEnd();
  autoTable(doc, { ...reportTableOptions, startY: subjectStartY, margin: { ...reportTableOptions.margin, left: 118 }, tableWidth: 78, head: [["TOTALS", "AMOUNT"]], body: [["Subtotal", `${reportCurrency} ${money(resolvedTotals.subTotal)}`], ["Item discount", `- ${reportCurrency} ${money(resolvedTotals.discountAmount)}`], ["Additional discount", `- ${reportCurrency} ${money(resolvedTotals.additionalDiscount)}`], ...(taxRows ?? [["Tax", resolvedTotals.taxAmount] as [string, number]]).map(([label, value]) => [label, `${reportCurrency} ${money(value)}`]), ["GRAND TOTAL", `${reportCurrency} ${money(resolvedTotals.grandTotal)}`]], columnStyles: { 0: { cellWidth: 43 }, 1: { cellWidth: 35, halign: "right", fontStyle: "bold" } } });
  reportY = Math.max(subjectTableEnd, tableEnd()) + 6;
  const theirItems = (quotation.items || []).some((item) => item.boqItem);
  autoTable(doc, { ...reportTableOptions, startY: reportY, head: [["#", ...(theirItems ? ["ITEM"] : []), theirItems ? "DESCRIPTION" : "ITEM / DESCRIPTION", "QTY", "RATE", "DISC.", "ADD. DISC.", "TAX", "AMOUNT"]], body: printedRows(quotation.items || [], quotationItemAmount).map((row): RowInput => {
    if (row.kind === "SECTION") return [{ content: row.title ?? OTHER_ITEMS, colSpan: theirItems ? 9 : 8, styles: { fontStyle: "bold", halign: "left", fillColor: [226, 232, 240] } }];
    if (row.kind === "SUBTOTAL") return [{ content: `Total ${row.title ?? OTHER_ITEMS}`, colSpan: theirItems ? 8 : 7, styles: { fontStyle: "bold", halign: "right" } }, { content: `${reportCurrency} ${money(row.amount)}`, styles: { fontStyle: "bold" } }];
    const { line: item, index } = row;
    return [
    String(index + 1),
    ...(theirItems ? [item.boqItem || ""] : []),
    [itemName(item, "Quotation item"), [item.productCode, item.categoryName, item.unitCode || item.uom].filter(Boolean).join(" | "), item.description && item.description !== item.productName ? item.description : "", printedRemark(item) ? `Remarks: ${printedRemark(item)}` : ""].filter(Boolean).join("\n"),
    String(item.quantity || 0), `${reportCurrency} ${money(item.unitPrice)}`, `${Number(item.discountPercentage || 0)}%`, `${reportCurrency} ${money(item.additionalDiscount)}`, `${Number(item.taxRate || 0)}%`, `${reportCurrency} ${money(quotationItemAmount(item))}`
    ];
  }), columnStyles: Object.fromEntries([
    { cellWidth: 8, halign: "center" as const }, ...(theirItems ? [{ cellWidth: 14, halign: "center" as const }] : []), { cellWidth: theirItems ? 53 : 55 },
    ...[theirItems ? 14 : 11, 22, 13, 20, 11, 27].map((cellWidth) => ({ cellWidth, halign: "right" as const })),
  ].map((style, i) => [i, style])), didDrawPage: drawReportHeader });
  reportY = tableEnd() + 6;
  // Internal notes stay inside the company (the form says so): never on the customer's PDF
  const noteRows = [["Customer notes", quotation.customerNotes], ["Terms and conditions", quotation.termsAndConditions], ["Remarks", quotation.remarks]].filter(([, value]) => Boolean(value));
  if (noteRows.length) {
    if (reportY > reportHeight - 50) { doc.addPage(); drawReportHeader(); reportY = frame.top + 3; }
    autoTable(doc, { ...reportTableOptions, startY: reportY, head: [["NOTES AND TERMS", ""]], body: noteRows, columnStyles: { 0: { cellWidth: 36, fontStyle: "bold", textColor: [71, 85, 105] }, 1: { cellWidth: 146 } } });
  }
  const lastPage = doc.getNumberOfPages();
  for (let page = firstPage; page <= lastPage; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.line(reportMargin, frame.footerRuleY, reportWidth - reportMargin, frame.footerRuleY);
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text("System generated quotation", reportMargin, frame.footerTextY);
    doc.text(`Page ${page - firstPage + 1} of ${lastPage - firstPage + 1}`, reportWidth - reportMargin, frame.footerTextY, { align: "right" });
  }
};

/** One PDF holding the given quotations, each starting on a new page (print or download several together). */
const createQuotationsPdfBlob = async (
  entries: { quotation: Quotation; customer?: Customer | null }[],
  sellerProfile: SellerProfile
): Promise<Blob> => {
  const [logo, arabic] = await Promise.all([loadQuotationPdfLogo(), arabicNameFinder()]);
  // On the company's document template for quotations, when one is finalized
  const frame = await openDocumentPdf("QUOTATION");
  entries.forEach(({ quotation, customer }, index) => {
    if (index > 0) frame.doc.addPage();
    drawQuotationPdf(frame, quotation, sellerProfile, customer, logo, arabic);
  });
  return frame.doc.output("blob");
};

/** Builds a client-side PDF for downloading an individual quotation. */
const createQuotationPdfUrl = async (quotation: Quotation, sellerProfile: SellerProfile, customer?: Customer | null) =>
  URL.createObjectURL(await createQuotationsPdfBlob([{ quotation, customer }], sellerProfile));

function customerOptionLabel(customer: Customer) {
  const name = customer.customerName || customer.tradeName || "Unnamed Customer";
  return customer.customerCode ? `${name} (${customer.customerCode})` : name;
}

function isPositiveNumber(value: string) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

function buildAddress(form: QuotationForm, type: "BILLING" | "SHIPPING"): Address {
  const prefix = type === "BILLING" ? "billing" : "shipping";
  return {
    id: 0,
    customerId: toNumber(form.customerId),
    customerName: form.customerName,
    customerCode: form.customerCode,
    type,
    addressLine1: form[`${prefix}AddressLine1` as keyof QuotationForm] as string,
    addressLine2: form[`${prefix}AddressLine2` as keyof QuotationForm] as string,
    street: form[`${prefix}Street` as keyof QuotationForm] as string,
    city: form[`${prefix}City` as keyof QuotationForm] as string,
    state: form[`${prefix}State` as keyof QuotationForm] as string,
    country: form[`${prefix}Country` as keyof QuotationForm] as string,
    postalCode: form[`${prefix}PostalCode` as keyof QuotationForm] as string,
    primaryAddress: type === "BILLING",
    defaultAddress: true,
  };
}

/** Totals of saved lines, for the PDF of a quotation that came back without totals. */
function calculateQuotationTotals(items: QuotationItemPayload[]) {
  return items.reduce(
    (acc, item) => {
      const grossAmount = toNumber(item.quantity) * toNumber(item.unitPrice);
      const discountAmount = toNumber(item.discountAmount);
      const additionalDiscount = toNumber(item.additionalDiscount);
      const taxableAmount = Math.max(0, grossAmount - discountAmount - additionalDiscount);
      const taxAmount = Number(((taxableAmount * toNumber(item.taxRate)) / 100).toFixed(2));

      acc.subTotal += grossAmount;
      acc.discountAmount += discountAmount;
      acc.additionalDiscount += additionalDiscount;
      acc.taxAmount += taxAmount;
      acc.grandTotal += taxableAmount + taxAmount;
      return acc;
    },
    { subTotal: 0, discountAmount: 0, additionalDiscount: 0, taxAmount: 0, grandTotal: 0 }
  );
}

/** India: where a quotation's supply takes place, as its invoice will have it. */
const quotationGst = (company: GstCompany | undefined, quotation: Quotation) => gstPlaceOfSale(company, {
  shipping: quotation.shippingAddress, billing: quotation.billingAddress, gstin: quotation.customerTaxNumber,
  servicesOnly: quotationTypeOf(quotation) === "SERVICE",
});
const quotationLineTax = (item: QuotationItem) => Number(calculateQuotationTotals([item]).taxAmount);

/** What a quotation sells, from its lines when they are loaded (older quotations were saved before MIXED). */
const quotationTypeOf = (quotation: { quotationType?: string; items?: { itemType?: string }[] }): "PRODUCT" | "SERVICE" | "MIXED" => {
  const lines = quotation.items || [];
  if (lines.length > 0) {
    const products = lines.some((line) => !line.itemType || line.itemType === "PRODUCT");
    const services = lines.some((line) => line.itemType && line.itemType !== "PRODUCT");
    return products && services ? "MIXED" : services ? "SERVICE" : "PRODUCT";
  }
  const stored = String(quotation.quotationType || "").toUpperCase();
  return stored === "SERVICE" || stored === "MIXED" ? stored : "PRODUCT";
};

const QUOTATION_TYPE_LABEL = { PRODUCT: "Product", SERVICE: "Service", MIXED: "Product & Service" } as const;

// Same colours as the line badges in the editor: cyan products, violet services
const QUOTATION_TYPE_BADGE = {
  PRODUCT: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300",
  SERVICE: "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300",
  MIXED: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
} as const;

/** Clickable cards above the table: click one to show only those quotations. */
const quotationCards: StatsCardOption<Quotation>[] = [
  { key: "ALL", label: "All Quotations", match: () => true, tone: "cyan" },
  { key: "DRAFT", label: "Draft", match: (row) => getQuotationStatus(row.status) === "DRAFT", tone: "slate" },
  { key: "SENT", label: "Sent", match: (row) => getQuotationStatus(row.status) === "SENT", tone: "blue" },
  { key: "ACCEPTED", label: "Accepted", match: (row) => getQuotationStatus(row.status) === "ACCEPTED", tone: "green" },
  { key: "REJECTED", label: "Rejected", match: (row) => getQuotationStatus(row.status) === "REJECTED", tone: "red" },
];

/** Section heading inside the drawer (same look as the other create / edit drawers). */
const sectionTitle =
  "col-span-full mt-2 mb-1 border-b border-slate-100 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-gray-800 dark:text-gray-400";

/** A saved line as an editable line. The discount comes back as the line's effective %. */
const toLine = (item: QuotationItem): QuotationLine => ({
  ...blankLine(item.itemType === "SERVICE" ? "SERVICE" : "PRODUCT"),
  id: item.id || undefined,
  productId: item.productId || undefined,
  categoryId: item.categoryId || undefined,
  categoryName: item.categoryName || "",
  productName: item.productName || "",
  productCode: item.productCode || "",
  description: item.description || "",
  // COM-2: the unit it is sold in (CARTON), else its base unit
  uom: item.unitCode || item.uom || "",
  quantity: Number(item.quantity) || 1,
  unitPrice: Number(item.unitPrice) || 0,
  discountPercentage: Number(item.discountPercentage) || 0,
  taxRate: Number(item.taxRate) || 0,
  taxCode: item.taxCode || "",
  remarks: item.remarks || "",
  schemeCode: item.schemeCode || undefined,
  boqSection: item.boqSection,
  boqItem: item.boqItem,
  boqSource: item.boqSource,
});

const ADDRESS_FIELDS = [
  { suffix: "AddressLine1", label: "Address" },
  { suffix: "City", label: "City" },
  { suffix: "State", label: "State" },
  { suffix: "Country", label: "Country" },
  { suffix: "PostalCode", label: "PIN Code" },
] as const;

const Quotations: React.FC = () => {
  const { canApprove, canCreate, canDelete, canExport, canUpdate } = usePermissions();
  // Statuses the user may move a quotation to: send is a POST, accept needs SALES:APPROVE, the rest are updates
  const canSetStatus = (status: string) =>
    status === "ACCEPTED" ? canApprove : status === "SENT" ? canCreate : canUpdate;
  const { canCreate: canCreateCustomer } = usePermissions("CRM");
  const navigate = useNavigate();
  const token = localStorage.getItem("accessToken");
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  const [ruleOpen, setRuleOpen] = useState(false);
  const [filling, setFilling] = useState<Quotation | null>(null);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesPersons, setSalesPersons] = useState<SalesPerson[]>([]);
  const [products, setProducts] = useState<QuotationProduct[]>([]);
  const [form, setForm] = useState<QuotationForm>(emptyForm);
  const [lines, setLines] = useState<QuotationLine[]>([]);
  // The draft being edited, as saved: its price approval (8.4.7)
  const [approvalInfo, setApprovalInfo] = useState<Quotation | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Stock, promise date, price list and margin for each line as it is typed (8.4.18 / 8.4.19); all lines go, in order,
  // so the answer's line numbers match (services count towards sharing the additional discount)
  const checkBody = lineCheckRequest(lines, form, toNumber(form.quotationAdditionalDiscount), products);
  // Trade schemes (SAL-1): what saving would do to these lines (free goods, slab discounts), a moment after typing
  const [schemePreview, setSchemePreview] = useState<{ code: string; name: string; effect: string }[]>([]);
  const schemeKey = JSON.stringify({ showForm, c: form.customerId, cur: form.currencyCode, d: form.quoteDate,
    l: lines.map((l) => [l.itemType, l.productId, l.quantity, l.unitPrice, l.discountPercentage, l.schemeCode]) });
  useEffect(() => {
    if (!showForm || !form.customerId || !lines.some((l) => l.productId)) {
      setSchemePreview([]);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await axios.post<{ applied: { code: string; name: string; effect: string }[] }>("/v1/api/sales/schemes/preview", {
          customerId: Number(form.customerId), currencyCode: form.currencyCode || null, quoteDate: form.quoteDate || null,
          items: lines.map((l) => ({ itemType: l.itemType, productId: l.itemType === "PRODUCT" ? l.productId : null, quantity: l.quantity,
            unitPrice: l.unitPrice, discountPercentage: l.discountPercentage, schemeCode: l.schemeCode || null, taxRate: l.taxRate })),
        });
        if (alive) setSchemePreview(data?.applied ?? []);
      } catch {
        if (alive) setSchemePreview([]);
      }
    }, 500);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemeKey]);

  const lineCheck = useLineCheck(JSON.stringify({ showForm, checkBody }),
    showForm && checkBody.lines.some((l) => l.productId) ? () => quoteCheckApi.quote(checkBody) : null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Line errors show only after the first Save, not while a new line is still being filled in
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [deleteQuotation, setDeleteQuotation] = useState<Quotation | null>(null);
  // Email dialog; markSent when it was opened by moving a draft to Sent
  const [emailing, setEmailing] = useState<{ quotation: Quotation; markSent: boolean } | null>(null);
  // Sending the PDF by WhatsApp (7.1.4)
  const [whatsApping, setWhatsApping] = useState<Quotation | null>(null);
  // Picking several quotations to print or send together
  const [sharing, setSharing] = useState(false);
  const [quotationApiErrors, setQuotationApiErrors] = useState<Record<number, string>>({});
  const [customersLoaded, setCustomersLoaded] = useState(false);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [salesPersonsLoaded, setSalesPersonsLoaded] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  // Logins, to find the Sales person of a deal's owner
  const { users: directoryUsers, loading: directoryLoading } = useUserDirectory();

  useEffect(() => {
    fetchQuotations();
    fetchCustomers();
    fetchSalesPersons();
    fetchProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { company } = useCompany();
  const sellerProfile = useMemo(() => sellerFromCompany(company), [company]);
  const activeProducts = useMemo(() => products.filter((product) => product.active !== false), [products]);
  const { filteredRows, cardFilterProps } = useStatsCardFilter(quotations, quotationCards);

  const customerOptions = useMemo(
    () =>
      customers.map((customer) => ({
        value: String(customer.id),
        label: customerOptionLabel(customer),
        keywords: [customer.customerCode, customer.tradeName].filter(Boolean),
      })),
    [customers]
  );
  const salesPersonOptions = salesPersons
    .filter((person) => person.active !== false || String(person.id) === form.salesPersonId)
    .map((person) => ({ id: String(person.id), name: person.name || `Sales person #${person.id}` }));

  const [listError, setListError] = useState<unknown>(null);
  const fetchQuotations = async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<Quotation[]>(API_URL, { headers });
      const data = Array.isArray(res.data) ? res.data : [];
      setQuotations(data);
      if (data.length === 0) ToasterService.noData("No quotations found");
    } catch (error) {
      setListError(error);
      ToasterService.error("Failed to load quotations", getErrorMessage(error, "Please try again."));
      setQuotations([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchSalesPersons = async () => {
    try {
      const res = await axios.get<SalesPerson[]>("/v1/api/sales/sales-persons", { headers });
      setSalesPersons(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      ToasterService.error("Failed to load sales persons", getErrorMessage(error, "Please try again."));
    } finally {
      setSalesPersonsLoaded(true);
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await axios.get<Customer[]>(CUSTOMERS_API, { headers });
      const availableCustomers = Array.isArray(res.data) ? res.data : [];
      setCustomers(availableCustomers);
      setForm((current) => {
        if (!current.customerId || availableCustomers.some((customer) => String(customer.id) === current.customerId)) {
          return current;
        }

        return { ...current, customerId: "", customerName: "", customerCode: "" };
      });
    } catch (error) {
      ToasterService.error("Failed to load customers", getErrorMessage(error, "Please try again."));
    } finally {
      setCustomersLoaded(true);
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await axios.get<QuotationProduct[]>(PRODUCT_CATALOGUE_PRODUCTS_API, { headers });
      setProducts(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      ToasterService.error("Failed to load products", getErrorMessage(error, "Please try again."));
      setProducts([]);
    } finally {
      setProductsLoaded(true);
    }
  };

  /** Sets one field. Picking a customer copies its currency, addresses, email and sales person. */
  const setField = (name: keyof QuotationForm, value: string) => {
    setForm((current) => {
      const next = { ...current, [name]: value };
      if (name === "customerId") {
        const customer = customers.find((item) => String(item.id) === value);
        const billingAddress =
          customer?.addresses?.find((address) => address.type === "BILLING") ||
          customer?.addresses?.[0];
        const shippingAddress =
          customer?.addresses?.find((address) => address.type === "SHIPPING") || billingAddress;

        next.customerName = customer?.customerName || "";
        next.customerCode = customer?.customerCode || "";
        next.currencyCode = customer?.currencyCode || current.currencyCode || companyCurrency();
        next.billingAddressLine1 = billingAddress?.addressLine1 || "";
        next.billingAddressLine2 = billingAddress?.addressLine2 || "";
        next.billingStreet = billingAddress?.street || "";
        next.billingCity = billingAddress?.city || "";
        next.billingState = billingAddress?.state || "";
        next.billingCountry = billingAddress?.country || "";
        next.billingPostalCode = billingAddress?.postalCode || "";
        next.shippingAddressLine1 = shippingAddress?.addressLine1 || "";
        next.shippingAddressLine2 = shippingAddress?.addressLine2 || "";
        next.shippingStreet = shippingAddress?.street || "";
        next.shippingCity = shippingAddress?.city || "";
        next.shippingState = shippingAddress?.state || "";
        next.shippingCountry = shippingAddress?.country || "";
        next.shippingPostalCode = shippingAddress?.postalCode || "";
        // The customer's own sales person, unless one is already chosen
        const customerSalesPerson = salesPersons.find((person) => person.id === customer?.salesPersonId);
        if (!current.salesPersonId && customerSalesPerson) {
          next.salesPersonId = String(customerSalesPerson.id);
        }
        // The quotation's email is the customer's: it is printed under Customer and is where the quotation is sent
        next.email = customer?.email || "";
      }
      return next;
    });
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => setField(e.target.name as keyof QuotationForm, e.target.value);

  const copyBillingToShipping = () =>
    setForm((current) => ({
      ...current,
      shippingAddressLine1: current.billingAddressLine1,
      shippingAddressLine2: current.billingAddressLine2,
      shippingStreet: current.billingStreet,
      shippingCity: current.billingCity,
      shippingState: current.billingState,
      shippingCountry: current.billingCountry,
      shippingPostalCode: current.billingPostalCode,
    }));

  const buildSalesPerson = (): Partial<SalesPerson> => {
    const selected = salesPersons.find((person) => String(person.id) === form.salesPersonId);
    return {
      id: toNumber(form.salesPersonId),
      tenantId: form.tenantId.trim(),
      name: selected?.name || "",
      code: selected?.code || "",
      email: selected?.email || "",
      region: selected?.region || "",
      active: selected?.active ?? true,
      userId: selected?.userId ?? "",
      employeeId: selected?.employeeId ?? 0,
    };
  };

  const buildPayload = () => {
    const totals = quotationTotals(lines, toNumber(form.quotationAdditionalDiscount), form.currencyCode);

    return {
      id: editingId || 0,
      customerId: toNumber(form.customerId),
      salesPersonId: toNumber(form.salesPersonId),
      // The type follows the lines: a quotation of services only is a service quotation
      // The server works the type out from the lines as well
      quotationType: quotationTypeOf({ items: lines }),
      validUntil: form.validUntil,
      currencyCode: form.currencyCode,
      customerReference: form.customerReference,
      customerReferenceDate: form.customerReferenceDate || null,
      paymentTerms: form.paymentTerms,
      creditDays: toNumber(form.creditDays),
      deliveryTerms: form.deliveryTerms,
      shippingMethod: form.shippingMethod,
      remarks: form.remarks,
      internalNotes: form.internalNotes,
      customerNotes: form.customerNotes,
      subject: form.subject,
      email: form.email,
      billingAddress: buildAddress(form, "BILLING"),
      shippingAddress: buildAddress(form, "SHIPPING"),
      items: lines.map((line) => ({
        id: line.id || 0,
        itemType: line.itemType,
        categoryId: line.categoryId,
        categoryName: line.categoryName,
        productId: line.itemType === "PRODUCT" ? line.productId : undefined,
        productName: line.productName.trim(),
        productCode: line.productCode,
        description: line.description.trim(),
        // Blank is sent as null: the server only accepts its own unit names
        uom: line.uom || null,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        discountPercentage: line.discountPercentage,
        discountAmount: lineAmounts(line, form.currencyCode).discount,
        taxRate: line.taxRate,
        taxCode: line.taxCode,
        remarks: line.remarks,
        // SAL-1: the server takes scheme lines back out and works the schemes out again
        schemeCode: line.schemeCode || null,
        boqSection: line.boqSection || null,
        boqItem: line.boqItem || null,
        boqSource: line.boqSource || null,
        additionalDiscount: 0,
      })),
      quoteNumber: form.quoteNumber,
      quoteDate: form.quoteDate,
      status: form.status,
      subTotal: totals.subTotal,
      // Line discounts are inside each line; the header carries only the extra discount
      // (sending the line discounts here too made the server take them off twice)
      discountAmount: 0,
      discountPercentage: 0,
      additionalDiscount: totals.additionalDiscount,
      taxAmount: totals.tax,
      grandTotal: totals.grandTotal,
      salesPerson: buildSalesPerson(),
      termsAndConditions: form.termsAndConditions,
      versionNo: toNumber(form.versionNo),
      // Links the quotation to its CRM deal (saved on create only)
      dealId: form.dealId ? Number(form.dealId) : null,
    };
  };

  /** First reason the quotation can't be saved yet, or null. */
  const formProblem = () => {
    if (!form.tenantId.trim()) return "Your session has no company selected. Sign in again.";
    if (!isPositiveNumber(form.customerId)) return "Choose the customer.";
    if (!isPositiveNumber(form.salesPersonId)) return "Choose the sales person.";
    if (!form.quoteDate || !form.validUntil) return "Enter the quote date and the valid-until date.";
    if (form.validUntil < form.quoteDate) return "Valid until can't be before the quote date.";
    if (lines.length === 0) return "Add at least one product or service.";
    const badLine = lines.findIndex((line) => lineError(line));
    if (badLine >= 0) return `Item ${badLine + 1}: ${t(lineError(lines[badLine]) ?? "")}.`;
    const discountProblem = numberProblem(form.quotationAdditionalDiscount);
    if (discountProblem) return `${t("Additional discount")}: ${discountProblem}.`;
    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    const problem = formProblem();
    if (problem) {
      ToasterService.error("Can't save the quotation yet", problem);
      return;
    }

    try {
      setSubmitting(true);
      const payload = buildPayload();
      // The current Sales API requires tenantId as a request parameter in addition
      // to the tenant context header supplied by the shared Axios interceptor.
      const requestConfig = {
        headers,
        params: { tenantId: form.tenantId.trim() },
      };
      const res = editingId
        ? await axios.put<Quotation>(`${API_URL}/${editingId}`, payload, requestConfig)
        : await axios.post<Quotation>(API_URL, payload, requestConfig);

      setQuotations((current) => {
        const exists = current.some((item) => item.id === res.data.id);
        if (exists) return current.map((item) => (item.id === res.data.id ? res.data : item));
        return [res.data, ...current];
      });
      ToasterService.success(editingId ? "Quotation updated" : "Quotation created");
      if (res.data.priceApproval === "PENDING") {
        ToasterService.warning(t("Sent for price approval"), t("A sales approver has been asked; the quotation can be sent once its prices are approved."));
      } else if (res.data.priceApproval === "APPROVED" && allowedByBand(res.data.priceApprovalByName)) {
        ToasterService.success(withinBandTitle(), withinBandText());
      }
      closeForm();
    } catch (error) {
      ToasterService.error("Failed to save quotation", getErrorMessage(error, "Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setSubmitAttempted(false);
    setLines([blankLine("PRODUCT")]);
    setForm({
      ...emptyForm,
      tenantId: getStoredTenantId(),
      quoteDate: todayIso(),
      validUntil: defaultValidUntil(),
    });
    setShowForm(true);
  };

  /** A new quotation for the deal's customer, with the products the customer asked for. */
  const openFromDeal = (deal: EnquiryDeal) => {
    const dealLines = (deal.items || []).map((item) => {
      const product = item.productId ? products.find((p) => p.id === item.productId) : undefined;
      const quantity = Number(item.quantity) || 1;
      const remarks = item.remarks || "";
      if (product) {
        const line: QuotationLine = { ...blankLine("PRODUCT"), ...productLinePatch(product), quantity, remarks };
        // The price agreed on the deal, else the catalogue price
        return item.expectedPrice != null ? { ...line, unitPrice: Number(item.expectedPrice) } : line;
      }
      // Free-text enquiry lines (or a product no longer in the catalogue) come in as service lines to edit
      return { ...blankLine("SERVICE"), productName: item.productName || "", quantity, unitPrice: Number(item.expectedPrice) || 0, remarks };
    });
    openCreate();
    setField("customerId", String(deal.customer!.id));
    // The deal owner's Sales person (so commission follows the deal), else the customer's own
    const ownerPerson = ownerSalesPerson(deal.owner);
    setForm((current) => ({
      ...current,
      dealId: String(deal.id),
      subject: current.subject || deal.dealName || "",
      quotationType: dealLines.length > 0 && dealLines.every((line) => line.itemType === "SERVICE") ? "SERVICE" : "PRODUCT",
      salesPersonId: ownerPerson ? String(ownerPerson.id) : current.salesPersonId,
    }));
    if (dealLines.length > 0) setLines(dealLines);
  };

  /** The active Sales person linked to the login that owns a deal. */
  const ownerSalesPerson = (owner?: string | null) => {
    if (!owner) return undefined;
    const user = directoryUsers.find((u) => u.username.toLowerCase() === owner.toLowerCase());
    if (!user) return undefined;
    return salesPersons.find((person) => person.active !== false && String(person.userId ?? "") === String(user.userId));
  };

  // Deals → "Create quotation" opens /quotations?dealId=..; runs once customers, products, sales persons and logins are in
  const dealParam = searchParams.get("dealId");
  useEffect(() => {
    if (!dealParam || !customersLoaded || !productsLoaded || !salesPersonsLoaded || directoryLoading) return;
    const clearParam = () => {
      const next = new URLSearchParams(searchParams);
      next.delete("dealId");
      setSearchParams(next, { replace: true });
    };
    (async () => {
      try {
        const { data: deal } = await axios.get<EnquiryDeal>(`/v1/api/crm/deals/${dealParam}`, { headers });
        if (!deal.customer?.id) {
          ToasterService.error("This deal has no customer yet", "Convert its lead to a customer first, then create the quotation.");
        } else if (!customers.some((customer) => Number(customer.id) === Number(deal.customer!.id))) {
          ToasterService.error("Customer not found", "The deal's customer is not in the customer list.");
        } else {
          openFromDeal(deal);
        }
      } catch (error) {
        ToasterService.error("Failed to load the deal", getErrorMessage(error, "Please try again."));
      } finally {
        clearParam();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealParam, customersLoaded, productsLoaded, salesPersonsLoaded, directoryLoading]);

  // Sales → Quote from a request (10.2) opens /quotations?fromRequest=1 with the lines it checked
  const requestParam = searchParams.get("fromRequest");
  useEffect(() => {
    if (!requestParam || !customersLoaded || !productsLoaded || !salesPersonsLoaded) return;
    const next = new URLSearchParams(searchParams);
    next.delete("fromRequest");
    setSearchParams(next, { replace: true });
    const draft = takeQuoteRequestDraft();
    if (!draft) return;
    const requestLines = draft.lines.map((item) => {
      const product = item.productId ? products.find((p) => p.id === item.productId) : undefined;
      const quantity = Number(item.quantity) || 1;
      if (product) {
        const line: QuotationLine = { ...blankLine("PRODUCT"), ...productLinePatch(product), quantity, remarks: item.remarks || "" };
        if (item.unitCode) line.uom = item.unitCode;
        Object.assign(line, boqFields(item.boq, product.id, line.uom));
        // The price the books gave, still following the customer, currency and quantity
        return item.unitPrice != null ? { ...line, unitPrice: Number(item.unitPrice), priceAuto: !item.fixedPrice } : line;
      }
      return { ...blankLine("SERVICE"), productName: (item.name || "").slice(0, 250), quantity, unitPrice: item.fixedPrice ? Number(item.unitPrice) || 0 : 0, remarks: item.remarks || "", ...boqFields(item.boq, null, "") };
    });
    openCreate();
    if (draft.customerId && customers.some((customer) => Number(customer.id) === Number(draft.customerId))) {
      setField("customerId", String(draft.customerId));
    }
    setForm((current) => ({
      ...current,
      customerReference: draft.customerReference || current.customerReference,
      customerReferenceDate: draft.customerReferenceDate || current.customerReferenceDate,
      internalNotes: draft.notes || current.internalNotes,
      subject: draft.subject || current.subject,
      currencyCode: draft.currencyCode || current.currencyCode,
      quotationType: requestLines.length > 0 && requestLines.every((line) => line.itemType === "SERVICE") ? "SERVICE" : "PRODUCT",
    }));
    if (requestLines.length > 0) setLines(requestLines);
    // Started from a deal (10.2 step 3): linked to it, with its name and the owner's Sales person, as "Create quotation" does
    if (draft.dealId) {
      axios.get<EnquiryDeal>(`/v1/api/crm/deals/${draft.dealId}`, { headers, quiet: true } as object)
        .then(({ data: deal }) => {
          if (Number(deal.customer?.id) !== Number(draft.customerId)) return;
          const ownerPerson = ownerSalesPerson(deal.owner);
          setForm((current) => ({
            ...current,
            dealId: String(deal.id),
            subject: current.subject || deal.dealName || "",
            salesPersonId: ownerPerson ? String(ownerPerson.id) : current.salesPersonId,
          }));
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestParam, customersLoaded, productsLoaded, salesPersonsLoaded]);

  const openEdit = async (quotation: Quotation) => {
    if (getQuotationStatus(quotation.status) !== "DRAFT") {
      ToasterService.error("Quotation cannot be edited", "Only draft quotations can be edited.");
      return;
    }

    try {
      setLoading(true);
      const res = await axios.get<Quotation>(`${API_URL}/${quotation.id}`, { headers });
      const full = res.data;
      const customer = customers.find((item) => Number(item.id) === Number(full.customerId));
      setLines((full.items || []).map(toLine));
      setApprovalInfo(full);
      setEditingId(full.id);
      setSubmitAttempted(false);
      setForm({
        ...emptyForm,
        tenantId: getStoredTenantId(),
        dealId: full.dealId ? String(full.dealId) : "",
        customerId: String(full.customerId || ""),
        customerName: customer?.customerName || full.billingAddress?.customerName || "",
        customerCode: customer?.customerCode || full.billingAddress?.customerCode || "",
        quotationType: full.quotationType || "PRODUCT",
        validUntil: full.validUntil || today,
        currencyCode: full.currencyCode || companyCurrency(),
        customerReference: full.customerReference || "",
        customerReferenceDate: full.customerReferenceDate || "",
        paymentTerms: full.paymentTerms || "",
        creditDays: String(full.creditDays || 0),
        deliveryTerms: full.deliveryTerms || "",
        shippingMethod: full.shippingMethod || "",
        quotationAdditionalDiscount: String(full.additionalDiscount || 0),
        remarks: full.remarks || "",
        internalNotes: full.internalNotes || "",
        customerNotes: full.customerNotes || "",
        subject: full.subject || "",
        email: full.email || "",
        quoteNumber: full.quoteNumber || "",
        quoteDate: full.quoteDate || today,
        status: full.status || "DRAFT",
        discountPercentage: "0",
        salesPersonId: String(full.salesPerson?.id || ""),
        termsAndConditions: full.termsAndConditions || "",
        versionNo: String(full.versionNo || 0),
        billingAddressLine1: full.billingAddress?.addressLine1 || "",
        billingAddressLine2: full.billingAddress?.addressLine2 || "",
        billingStreet: full.billingAddress?.street || "",
        billingCity: full.billingAddress?.city || "",
        billingState: full.billingAddress?.state || "",
        billingCountry: full.billingAddress?.country || "",
        billingPostalCode: full.billingAddress?.postalCode || "",
        shippingAddressLine1: full.shippingAddress?.addressLine1 || "",
        shippingAddressLine2: full.shippingAddress?.addressLine2 || "",
        shippingStreet: full.shippingAddress?.street || "",
        shippingCity: full.shippingAddress?.city || "",
        shippingState: full.shippingAddress?.state || "",
        shippingCountry: full.shippingAddress?.country || "",
        shippingPostalCode: full.shippingAddress?.postalCode || "",
      });
      setShowForm(true);
    } catch (error) {
      ToasterService.error("Failed to load quotation", getErrorMessage(error, "Please try again."));
    } finally {
      setLoading(false);
    }
  };

  // From the approvers' bell alert (/quotations?approval=<id>): open that draft, where its prices can be approved
  const approvalParam = searchParams.get("approval");
  useEffect(() => {
    if (!approvalParam || !customersLoaded || !productsLoaded || !salesPersonsLoaded || directoryLoading) return;
    const next = new URLSearchParams(searchParams);
    next.delete("approval");
    setSearchParams(next, { replace: true });
    (async () => {
      try {
        const { data } = await axios.get<Quotation>(`${API_URL}/${approvalParam}`, { headers });
        if (getQuotationStatus(data.status) === "DRAFT") {
          openEdit(data);
        } else {
          ToasterService.info(t("Quotation {number} is no longer a draft", { number: data.quoteNumber || "" }));
        }
      } catch (error) {
        ToasterService.error("Failed to load quotation", getErrorMessage(error, "Please try again."));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approvalParam, customersLoaded, productsLoaded, salesPersonsLoaded, directoryLoading]);

  /** The draft's price approval after an approver decided (and the list row with it). */
  const reloadApproval = async (id: number) => {
    try {
      const { data } = await axios.get<Quotation>(`${API_URL}/${id}`, { headers });
      setApprovalInfo(data);
      setQuotations((current) => current.map((item) => (item.id === id ? { ...item, ...data } : item)));
    } catch {
      // The panel keeps what it showed
    }
  };

  const updateQuotationStatus = async (quotation: Quotation, status: string, withoutEmail = false) => {
    if (status === getQuotationStatus(quotation.status)) return;
    // Prices waiting for (or refused) approval don't go to the customer (8.4.7); the server refuses too
    if ((status === "SENT" || status === "ACCEPTED") && !priceCleared(quotation)) {
      ToasterService.error(
        t(quotation.priceApproval === "REJECTED" ? "Its prices were rejected" : "It waits for price approval"),
        t(quotation.priceApproval === "REJECTED" ? "Change the prices and save it to ask again." : "A sales approver must approve its prices first.")
      );
      return;
    }
    // Sending a draft emails it to the customer (the dialog can still mark it sent without an email)
    if (status === "SENT" && !withoutEmail) {
      setEmailing({ quotation, markSent: true });
      return;
    }

    try {
      setLoading(true);
      const requestConfig = { headers, params: { tenantId: getStoredTenantId() } };
      // Each status move has its own endpoint; a plain edit (PUT) never changes the status
      const action = status === "SENT" ? "send" : status === "ACCEPTED" ? "accept" : "reject";
      const res = await axios.post<Quotation>(`${API_URL}/${quotation.id}/${action}`, {}, requestConfig);
      const updatedQuotation =
        res.data && typeof res.data === "object" ? res.data : {};
      setQuotations((current) =>
        current.map((item) =>
          item.id === quotation.id ? { ...item, ...updatedQuotation, status } : item
        )
      );
      setQuotationApiErrors((current) => {
        const remaining = { ...current };
        delete remaining[quotation.id];
        return remaining;
      });
      ToasterService.success("Quotation status updated");
    } catch (error) {
      const message = getErrorMessage(error, "Please try again.");
      setQuotationApiErrors((current) => ({ ...current, [quotation.id]: message }));
      ToasterService.error(
        "Failed to update quotation status",
        message
      );
    } finally {
      setLoading(false);
    }
  };

  const convertQuotationToSalesOrder = async (quotation: Quotation) => {
    try {
      setLoading(true);
      await axios.post(
        `${API_URL}/${quotation.id}/convert-to-order`,
        {},
        { headers, params: { tenantId: getStoredTenantId() } }
      );
      const refreshed = await axios.get<Quotation>(`${API_URL}/${quotation.id}`, { headers });
      setQuotations((current) =>
        current.map((item) => (item.id === quotation.id ? refreshed.data : item))
      );
      setQuotationApiErrors((current) => {
        const remaining = { ...current };
        delete remaining[quotation.id];
        return remaining;
      });
      ToasterService.success("Quotation converted to sales order");
      navigate(`/sales-orders?quotationId=${quotation.id}`, {
        state: { convertedQuotationId: quotation.id, convertedQuotationNumber: quotation.quoteNumber },
      });
    } catch (error) {
      const message = getErrorMessage(error, "Please try again.");
      setQuotationApiErrors((current) => ({ ...current, [quotation.id]: message }));
      ToasterService.error(
        "Failed to convert quotation",
        message
      );
    } finally {
      setLoading(false);
    }
  };

  /** One PDF with the given quotations (each fetched with its lines), built the same way as the download. */
  const quotationsPdfBlob = async (ids: number[]): Promise<Blob> => {
    const loaded = await Promise.all(ids.map((id) => axios.get<Quotation>(`${API_URL}/${id}`, { headers }).then((res) => res.data)));
    return createQuotationsPdfBlob(
      loaded.map((quotation) => ({
        quotation,
        customer: customers.find((item) => Number(item.id) === Number(quotation.customerId)),
      })),
      sellerProfile
    );
  };

  /** The quotation's PDF as a file, built the same way as the download. */
  const quotationPdfBlob = (quotation: Quotation): Promise<Blob> => quotationsPdfBlob([quotation.id]);

  const printQuotation = async (quotation: Quotation) => {
    try {
      printPdfBlob(await quotationPdfBlob(quotation));
    } catch (error) {
      ToasterService.error("Failed to print quotation", getErrorMessage(error, "Please try again."));
    }
  };

  const shareableQuotations = useMemo(
    () =>
      quotations.map((quotation) => {
        const customer = customers.find((item) => Number(item.id) === Number(quotation.customerId));
        return {
          id: quotation.id,
          quoteNumber: quotation.quoteNumber,
          customerName: getQuotationCustomerName(quotation, customers),
          status: getQuotationStatus(quotation.status) || "DRAFT",
          quoteDate: quotation.quoteDate,
          grandTotal: quotation.grandTotal,
          currencyCode: quotation.currencyCode,
          email: quotation.email || customer?.email || "",
          phone: customer?.phone,
          language: customer?.messageLanguage || company?.language,
        };
      }),
    [quotations, customers, company?.language]
  );

  const customerEmailFor = (quotation: Quotation) =>
    quotation.email || customers.find((item) => Number(item.id) === Number(quotation.customerId))?.email || "";

  const exportQuotationPdf = async (quotation: Quotation) => {
    try {
      const res = await axios.get<Quotation>(`${API_URL}/${quotation.id}`, { headers });
      const customer = customers.find((item) => Number(item.id) === Number(res.data.customerId));
      const pdfUrl = await createQuotationPdfUrl(res.data, sellerProfile, customer);
      const link = document.createElement("a");
      link.href = pdfUrl;
      link.download = `${String(res.data.quoteNumber || `quotation-${res.data.id}`).replace(/[^a-z0-9_-]+/gi, "-")}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(pdfUrl);
    } catch (error) {
      ToasterService.error(
        "Failed to export quotation PDF",
        getErrorMessage(error, "Please try again.")
      );
    }
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setLines([]);
    setSubmitAttempted(false);
    setForm(emptyForm);
  };

  const confirmDelete = async () => {
    if (!deleteQuotation) return;

    try {
      await axios.delete(`${API_URL}/${deleteQuotation.id}`, {
        headers,
        skipSessionExpiredHandling: true,
      } as object);
      setQuotations((current) => current.filter((item) => item.id !== deleteQuotation.id));
      ToasterService.success("Quotation deleted");
    } catch (error) {
      ToasterService.error("Failed to delete quotation", getErrorMessage(error, "Please try again."));
    } finally {
      setDeleteQuotation(null);
    }
  };

  // Smart check edition.boq-reading: the client's own Excel filled in with a quotation's rates; asked only when one could be
  const boqState = useCheck<{ on: boolean; mostRows: number }>(canCreate && canExport && quotations.some((q) => hasBoqRows(q.items)) ? `${API_URL}/from-request/boq` : null);

  const columns: ColumnDef<Quotation>[] = [
    {
      key: "quoteNumber",
      label: "Quotation",
      sortable: true,
      minWidth: 156,
      tooltipContent: (quotation) => quotation.quoteNumber || "Untitled Quotation",
      render: (quotation) => (
        <div className="min-w-0 max-w-full">
          <span className="block truncate font-medium text-cyan-700 dark:text-cyan-400">
            {quotation.quoteNumber || "Untitled Quotation"}
          </span>
          <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400" title={quotation.subject || "No subject"}>
            {quotation.subject || "No subject"}
          </div>
          <QuotedByRule made={quotation.madeByRule} draft={getQuotationStatus(quotation.status) === "DRAFT"} />
        </div>
      ),
    },
    {
      key: "customerId",
      label: "Customer",
      sortable: true,
      render: (quotation) => {
        const name = getQuotationCustomerName(quotation, customers);
        const code =
          customers.find((c) => Number(c.id) === Number(quotation.customerId))?.customerCode ||
          quotation.billingAddress?.customerCode ||
          "";
        return (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              navigate(
                `/customer-management?customerIds=${quotation.customerId}&customerName=${encodeURIComponent(
                  name
                )}`
              );
            }}
            className="max-w-full text-start"
            title={`${t("View")} ${name}`}
          >
            <div className="truncate text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300">
              {name}
            </div>
            {code && (
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">{code}</div>
            )}
          </button>
        );
      },
    },
    {
      key: "salesPerson",
      label: "Sales Person",
      sortable: true,
      minWidth: 132,
      render: (quotation) => {
        const person = salesPersons.find((sp) => sp.id === quotation.salesPerson?.id);
        const salesPerson = person || quotation.salesPerson;
        const name = salesPerson?.name || "Unassigned";
        return salesPerson?.id ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              navigate(
                `/sales-persons?salesPersonId=${salesPerson.id}&salesPersonName=${encodeURIComponent(
                  name
                )}`
              );
            }}
            className="max-w-full truncate text-start text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            title={`${t("View")} ${name}`}
          >
            {name}
          </button>
        ) : (
          <span>{name}</span>
        );
      },
    },
    {
      key: "quoteDate",
      label: "Quote Date",
      sortable: true,
      minWidth: 128,
      // 20 Oct 2026; sorting still uses the real date
      render: (quotation) => (quotation.quoteDate ? formatPdfDate(quotation.quoteDate) : "--"),
    },
    {
      key: "quotationType",
      label: "Type",
      sortable: true,
      minWidth: 100,
      // Products, services, or both on one quotation
      render: (quotation) => {
        const type = quotationTypeOf(quotation);
        return (
          <span className={`inline-block max-w-full rounded-full px-2.5 py-1 text-center text-xs font-semibold ${QUOTATION_TYPE_BADGE[type]}`}>
            {t(QUOTATION_TYPE_LABEL[type])}
          </span>
        );
      },
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (quotation) => {
        const apiError = quotationApiErrors[quotation.id];
        const currentStatus = getQuotationStatus(quotation.status) || "DRAFT";
        const next = nextQuotationStatuses[currentStatus] || [];
        const choices = statusOptions.filter(
          (status) => status === currentStatus || (next.includes(status) && canSetStatus(status))
        );
        // Price approval (8.4.7): waiting or refused, shown by the status
        const approval = quotation.priceApproval === "PENDING" || quotation.priceApproval === "REJECTED" ? (
          <span
            className={`max-w-full rounded-full px-2 py-0.5 text-center text-[11px] font-semibold ${
              quotation.priceApproval === "PENDING"
                ? "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                : "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
            }`}
            title={(quotation.priceApprovalReasons || []).join("\n") || undefined}
          >
            {t(quotation.priceApproval === "PENDING" ? "Price approval pending" : "Prices rejected")}
          </span>
        ) : null;
        if (approval) {
          return (
            <span className="inline-flex flex-wrap items-center gap-y-1">
              <span data-sales-status={currentStatus} className="rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">
                {currentStatus}
              </span>
              {approval}
            </span>
          );
        }
        if (choices.length <= 1) {
          return (
            <span data-sales-status={currentStatus} className="rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">
              {currentStatus}
            </span>
          );
        }
        return (
          <select
            data-sales-status={apiError ? undefined : currentStatus}
            value={getQuotationStatus(quotation.status) || "DRAFT"}
            onChange={(event) => updateQuotationStatus(quotation, event.target.value)}
            onClick={(event) => event.stopPropagation()}
            title={apiError || "Update quotation status"}
            // Right padding and a smaller arrow, so the arrow sits beside the status, not on it
            className={`cursor-pointer rounded-full border-0 py-1 pl-2.5 pr-7 bg-[length:14px_14px] bg-[right_0.4rem_center] text-xs font-semibold ${
              apiError
                ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                : "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300"
            }`}
          >
            {choices.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        );
      },
    },
    {
      key: "grandTotal",
      label: "Grand Total",
      sortable: true,
      minWidth: 166,
      className: "text-end tabular-nums",
      headerClassName: "text-end whitespace-nowrap",
      render: (quotation) => (
        <span className="font-semibold text-slate-900 dark:text-white">
          {formatPrice(Number(quotation.grandTotal || 0), quotation.currencyCode)}
        </span>
      ),
    },
    {
      key: "actions",
      compactActions: true,
      label: "Actions",
      sortable: false,
      headerClassName: "text-end",
      className: "text-end",
      render: (quotation) => (
        <>
          {canExport && (<button
            type="button"
            onClick={() => exportQuotationPdf(quotation)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-400"
            title={t("Export quotation as PDF")}
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
          </button>)}
          {canExport && (<button
            type="button"
            onClick={() => printQuotation(quotation)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
            title={t("Print quotation")}
          >
            <PrinterIcon className="h-4 w-4" />
          </button>)}
          {boqState?.on && hasBoqRows(quotation.items) && (
            <button
              type="button"
              data-fill-boq
              onClick={() => setFilling(quotation)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-400"
              title={boqText("Fill in the client's Excel")}
            >
              <TableCellsIcon className="h-4 w-4" />
            </button>
          )}
          {canCreate && ["DRAFT", "SENT", "VIEWED", "ACCEPTED"].includes(getQuotationStatus(quotation.status) || "DRAFT") && (
            <button
              type="button"
              onClick={() => setEmailing({ quotation, markSent: false })}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
              title={t("Email quotation to the customer")}
            >
              <EnvelopeIcon className="h-4 w-4" />
            </button>
          )}
          {canCreate && ["DRAFT", "SENT", "VIEWED", "ACCEPTED"].includes(getQuotationStatus(quotation.status) || "DRAFT") && (
            <button
              type="button"
              onClick={() => setWhatsApping(quotation)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-400"
              title={t("Send quotation by WhatsApp")}
            >
              <ChatBubbleLeftRightIcon className="h-4 w-4" />
            </button>
          )}
          {getQuotationStatus(quotation.status) === "DRAFT" && (
            canUpdate && <button
              type="button"
              onClick={() => openEdit(quotation)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
              title={t("Edit draft quotation")}
            >
              <PencilSquareIcon className="h-4 w-4" />
            </button>
          )}
          {getQuotationStatus(quotation.status) === "ACCEPTED" && canCreate && (
            <button
              type="button"
              onClick={() => convertQuotationToSalesOrder(quotation)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-400"
              title={quotationApiErrors[quotation.id] || "Convert to sales order"}
            >
              <ArrowRightCircleIcon className="h-4 w-4" />
            </button>
          )}
          {canDelete && (<button
            type="button"
            onClick={() => setDeleteQuotation(quotation)}
            className="sales-delete-action rounded-lg p-1.5 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title={t("Delete")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>)}
        </>
      ),
    },
  ];

  /** Billing or shipping address boxes, one column of the Addresses section. */
  const addressColumn = (prefix: "billing" | "shipping") => (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-600 dark:text-gray-300">
          {t(prefix === "billing" ? "Billing" : "Shipping")}
        </span>
        {prefix === "shipping" && (
          <button
            type="button"
            onClick={copyBillingToShipping}
            className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400"
          >
            {t("Same as billing")}
          </button>
        )}
      </div>
      {ADDRESS_FIELDS.map(({ suffix, label }) => {
        const name = `${prefix}${suffix}` as keyof QuotationForm;
        return (
          <FloatingInput
            key={name}
            label={label}
            name={name}
            value={form[name]}
            onChange={handleChange}
            maxLength={suffix === "PostalCode" ? 10 : 150}
          />
        );
      })}
    </div>
  );

  return (
    <>
      <PageMeta title={t("Quotations")} description="Manage sales quotations" />
      <PageBreadcrumb
        pageTitle="Quotations"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ActionButton icon={BoltIcon} label={acceptToOrderLabel()} onClick={() => setRuleOpen(true)} />
            {canCreate && <AddButton short onClick={openCreate} label={t("Add Quotation")} />}
          </div>
        }
      />
      <AcceptToOrder
        open={ruleOpen}
        canChange={canApprove}
        onClose={() => setRuleOpen(false)}
        onOpenOrder={(quotationId) => navigate(`/sales-orders?quotationId=${quotationId}`)}
      />

      <div className="w-full max-w-none px-0 py-8">
        <div className="pb-5">
          {/* Click a card to show only its quotations; click it again to show all. */}
          <StatsCardFilter {...cardFilterProps} />
          <ReusableTable
            className="quotation-list"
            data={filteredRows}
            loadError={listError}
            onRetry={fetchQuotations}
            columns={columns}
            // Toolbar Share: pick one or more quotations to print, download, email or WhatsApp
            onShare={canCreate || canExport ? () => setSharing(true) : undefined}
            loading={loading}
            pageSize={PAGE_SIZE}
            defaultSortKey="quoteDate"
            defaultSortOrder="desc"
            rowDetailsExtra={(q) => <CustomFieldsPanel record="QUOTATION" id={q.id} />}
            emptyState={
              <div className="flex flex-col items-center justify-center py-12">
                <DocumentTextIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
                <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">{t("No quotations found")}</p>
                {canCreate && (<button
                  type="button"
                  onClick={openCreate}
                  className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
                >
                  {t("Create your first quotation")}
                </button>)}
              </div>
            }
          />
        </div>
      </div>

      {/* Create / edit in the standard side drawer: sections, floating fields, Cancel / Save at the bottom */}
      <Dragger
        isOpen={showForm}
        title={t(editingId ? "Edit Quotation" : "Add Quotation")}
        subtitle={editingId ? `${t("Draft")} ${form.quoteNumber || ""}`.trim() : "Prepare a price quote for a customer."}
        onClose={closeForm}
        onSubmit={handleSubmit}
        submitLabel={t(editingId ? "Update" : "Create")}
        submitting={submitting}
        wide
      >
        {/* Three columns on the wide drawer, one on phones; items, addresses and notes take the full width */}
        <div className="grid grid-cols-1 gap-x-4 md:grid-cols-3">
          <h3 className={sectionTitle}>{t("Quotation Details")}</h3>
          {form.dealId && (
            <p className="col-span-full -mt-1 mb-2 text-xs text-cyan-700 dark:text-cyan-300">
              {t("Made from CRM deal #")}{form.dealId}: {t("accepting this quotation marks the deal as Won.")}
            </p>
          )}
          {form.dealId && <DealCreditNote dealId={form.dealId} customerId={form.customerId} />}
          {editingId && approvalInfo?.id === editingId && (
            <PriceApprovalPanel quotation={approvalInfo} onDecided={() => reloadApproval(editingId)} />
          )}
          <div className="mb-5 md:col-span-2">
            <SearchableSelect
              label={t("Customer")}
              required
              value={form.customerId}
              options={
                // A saved customer that is no longer listed still shows by name
                form.customerId && !customerOptions.some((option) => option.value === form.customerId)
                  ? [{ value: form.customerId, label: form.customerName || "Unknown customer" }, ...customerOptions]
                  : customerOptions
              }
              onChange={(value) => setField("customerId", value)}
              placeholder={t("Type a customer name or code")}
            />
            <CustomerStandingWarning customerId={form.customerId} className="mt-2" />
            <CreditGradeWarning customerId={form.customerId} className="mt-2" />
            {customers.length === 0 && canCreateCustomer && (
              <button
                type="button"
                onClick={() => navigate("/customers/new")}
                className="mt-1 px-1 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400"
              >
                {t("No customers yet: create one")}
              </button>
            )}
          </div>
          <FloatingInput
            label={t("Currency (from the customer)")}
            name="currencyCode"
            value={form.currencyCode}
            readOnly
            tabIndex={-1}
            className="cursor-default bg-slate-50"
          />
          <FloatingSelect1
            label={t("Sales Person")}
            required
            name="salesPersonId"
            value={form.salesPersonId}
            onChange={handleChange}
            options={
              form.salesPersonId && !salesPersonOptions.some((option) => option.id === form.salesPersonId)
                ? [{ id: form.salesPersonId, name: "Selected sales person" }, ...salesPersonOptions]
                : salesPersonOptions
            }
          />
          <FloatingDatePicker
            label={t("Quote Date")}
            required
            name="quoteDate"
            value={form.quoteDate}
            onChange={handleChange}
          />
          <FloatingDatePicker
            label={t("Valid Until")}
            required
            name="validUntil"
            value={form.validUntil}
            onChange={handleChange}
            minDate={form.quoteDate || undefined}
          />
          <div className="md:col-span-3">
            <FloatingInput
              label={t("Subject (e.g. Quotation for Q3 office furniture)")}
              name="subject"
              value={form.subject}
              onChange={handleChange}
              maxLength={200}
            />
          </div>

          <h3 className={sectionTitle}>{t("Items")}</h3>
          <div className="mb-5 md:col-span-3">
            <QuotationItemsEditor
              currency={form.currencyCode}
              customerId={form.customerId ? Number(form.customerId) : null}
              priceDate={form.quoteDate || null}
              lines={lines}
              onChange={setLines}
              products={activeProducts}
              additionalDiscount={toNumber(form.quotationAdditionalDiscount)}
              onAdditionalDiscountChange={(value) => setField("quotationAdditionalDiscount", String(value))}
              showErrors={submitAttempted}
              onCreateProduct={() => navigate("/purchase-products")}
              insightFor={(index) => lineAt(lineCheck, index + 1)}
              taxRows={(tax) => gstRows(gstPlaceOfSale(company, {
                shipping: buildAddress(form, "SHIPPING"), billing: buildAddress(form, "BILLING"),
                gstin: customers.find((c) => String(c.id) === form.customerId)?.taxNumber,
                servicesOnly: lines.length > 0 && lines.every((l) => l.itemType !== "PRODUCT"),
              }), tax)}
            />
            {schemePreview.length > 0 && (
              <div className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" data-scheme-preview>
                <span className="font-semibold">{t("Trade schemes on save:")}</span>{" "}
                {schemePreview.map((s) => `${s.code} (${s.name}): ${s.effect}`).join(" · ")}
              </div>
            )}
            <WinPrice quotationId={editingId} customerId={form.customerId ? Number(form.customerId) : null} currency={form.currencyCode || null} lines={lines}
              onUse={(index, unitPrice) => setLines((prev) => prev.map((l, i) => (i === index ? { ...l, unitPrice, priceAuto: false } : l)))} />
            {lineCheck?.needsApproval && (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100" data-needs-approval>
                {t("These prices need a sales approver: saving asks for approval, and the quotation can't be sent until it is given.")}
                {lineCheck.costShown && lineCheck.marginPercent != null && (
                  <> {t("Margin on the quotation: {percent}%", { percent: String(lineCheck.marginPercent) })}</>
                )}
              </p>
            )}
            {lineCheck?.withinBand != null && (
              <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" data-within-band>
                {withinBandHint(Number(lineCheck.withinBand))}
              </p>
            )}
            {!lineCheck?.needsApproval && lineCheck?.costShown && lineCheck.marginPercent != null && (
              <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
                {t("Margin on the quotation: {percent}%", { percent: String(lineCheck.marginPercent) })}
                {lineCheck.marginFloorPercent != null && <> · {t("company floor {percent}%", { percent: String(lineCheck.marginFloorPercent) })}</>}
              </p>
            )}
          </div>

          <h3 className={sectionTitle}>{t("Terms & Delivery")}</h3>
          <FloatingInput label={t("Payment Terms")} name="paymentTerms" value={form.paymentTerms} onChange={handleChange} maxLength={100} />
          <FloatingInput
            label={t("Credit Days")}
            type="number"
            min={0}
            name="creditDays"
            value={form.creditDays}
            onChange={handleChange}
            onKeyDown={(event) => ["-", "+", "e", "E", "."].includes(event.key) && event.preventDefault()}
            onWheel={(event) => event.currentTarget.blur()}
          />
          <FloatingInput label={t("Delivery Terms")} name="deliveryTerms" value={form.deliveryTerms} onChange={handleChange} maxLength={100} />
          <FloatingInput label={t("Shipping Method")} name="shippingMethod" value={form.shippingMethod} onChange={handleChange} maxLength={100} />
          <FloatingInput label={t("Customer Reference (PO / enquiry no.)")} name="customerReference" value={form.customerReference} onChange={handleChange} maxLength={100} />
          <FloatingDatePicker label={t("Customer Reference Date")} name="customerReferenceDate" value={form.customerReferenceDate} onChange={handleChange} />

          <h3 className={sectionTitle}>{t("Addresses")}</h3>
          <div className="col-span-full grid grid-cols-1 gap-x-6 md:grid-cols-2">
            {addressColumn("billing")}
            {addressColumn("shipping")}
          </div>

          <h3 className={sectionTitle}>{t("Notes")}</h3>
          <div className="col-span-full grid grid-cols-1 gap-x-4 md:grid-cols-2">
            <FloatingTextarea label={t("Customer Notes (on the quotation)")} name="customerNotes" value={form.customerNotes} onChange={handleChange} rows={3} />
            <FloatingTextarea label={t("Terms and Conditions")} name="termsAndConditions" value={form.termsAndConditions} onChange={handleChange} rows={3} />
            <FloatingTextarea label={t("Remarks")} name="remarks" value={form.remarks} onChange={handleChange} rows={3} />
            <FloatingTextarea label={t("Internal Notes (not shown to the customer)")} name="internalNotes" value={form.internalNotes} onChange={handleChange} rows={3} />
          </div>
        </div>
      </Dragger>

      <DynamicPopup
        isPopupOpen={!!deleteQuotation}
        setIsPopupOpen={(open) => {
          if (!open) setDeleteQuotation(null);
        }}
        icon={<TrashIcon className="h-6 w-6 text-red-600 dark:text-red-400" />}
        iconBg="bg-red-100 dark:bg-red-950/40"
        innerText={t("Delete Quotation")}
        subText={
          deleteQuotation
            ? `Are you sure you want to delete "${deleteQuotation.quoteNumber || "this quotation"}"?`
            : "Are you sure?"
        }
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteQuotation(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />

      {filling && <BoqFillDialog quotationId={filling.id} mostRows={boqState?.mostRows ?? 2000} onClose={() => setFilling(null)} />}
      {emailing && (
        <QuotationEmailDialog
          quotation={emailing.quotation}
          defaultTo={customerEmailFor(emailing.quotation)}
          language={customers.find((item) => Number(item.id) === Number(emailing.quotation.customerId))?.messageLanguage || company?.language}
          companyName={company?.companyName || "My Trading"}
          markSent={emailing.markSent && getQuotationStatus(emailing.quotation.status) === "DRAFT"}
          getPdf={() => quotationPdfBlob(emailing.quotation)}
          onClose={() => setEmailing(null)}
          onSent={(updated) => {
            const id = emailing.quotation.id;
            setQuotations((current) => current.map((item) => (item.id === id ? { ...item, ...updated } as Quotation : item)));
            setEmailing(null);
          }}
          onSendWithoutEmail={() => {
            const target = emailing.quotation;
            setEmailing(null);
            updateQuotationStatus(target, "SENT", true);
          }}
        />
      )}

      {sharing && (
        <QuotationShareDialog
          quotations={shareableQuotations}
          companyName={company?.companyName || "My Trading"}
          canPrint={canExport}
          canSend={canCreate}
          combinedPdf={quotationsPdfBlob}
          singlePdf={(id) => quotationsPdfBlob([id])}
          print={printPdfBlob}
          onUpdated={(updated) => {
            const byId = new Map(updated.map((item) => [Number(item.id), item]));
            setQuotations((current) => current.map((item) => (byId.has(item.id) ? { ...item, ...byId.get(item.id) } as Quotation : item)));
          }}
          onClose={() => setSharing(false)}
        />
      )}

      {whatsApping && (
        <WhatsAppDocumentDialog
          documentLabel="Quotation"
          number={whatsApping.quoteNumber || `#${whatsApping.id}`}
          customerName={getQuotationCustomerName(whatsApping, customers)}
          endpoint={`${API_URL}/${whatsApping.id}/whatsapp`}
          defaultPhone={customers.find((item) => Number(item.id) === Number(whatsApping.customerId))?.phone}
          extra={{ markSent: String(getQuotationStatus(whatsApping.status) === "DRAFT") }}
          getPdf={() => quotationPdfBlob(whatsApping)}
          onClose={() => setWhatsApping(null)}
          onSent={(response) => {
            const updated = (response.quotation as Record<string, unknown>) ?? {};
            const id = whatsApping.id;
            setQuotations((current) => current.map((item) => (item.id === id ? { ...item, ...updated } as Quotation : item)));
          }}
        />
      )}
    </>
  );
};

export default Quotations;
