import React, { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";
import { takeOrderFromRequestDraft } from "../../sales/quoteRequestDraft";
import {
  ArchiveBoxXMarkIcon,
  LockOpenIcon,
  BanknotesIcon,
  CalendarDaysIcon,
  CheckBadgeIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  PencilSquareIcon,
  ShoppingCartIcon,
  TrashIcon,
  TruckIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import CloseOrderDialog from "../../components/common/CloseOrderDialog";
import DynamicPopup from "../../components/common/Popup";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import PaginatedPopup from "../../components/common/unpopup";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import {
  FloatingDateRangePicker,
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
  FloatingTextarea,
} from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { todayIso } from "../../utils/localDate";
import { usePermissions } from "../../access/usePermissions";
import { formatAmount, companyCurrency } from "../../company/format";
import { useCompany } from "../../company/companyApi";
import DocumentEmailDialog from "../../components/common/DocumentEmailDialog";
import { proformaText } from "../../components/common/customerTexts";
import { createProformaPdf } from "./proformaPdf";
import { gstPlaceOfSale, gstRows } from "../../utils/indiaGst";
import { batchApi, LineBatches, pickLabel, tb } from "../../sales/batchSuggestApi";

import { t } from "../../i18n/i18n";
import { useCardView } from "../Dashboard/cardViews";
import CardNotice from "../Dashboard/CardNotice";
import { ShieldCheckIcon as ProofIcon } from "lucide-react";
import { ProofOfDelivery, tp } from "../Delivery/proofOfDelivery";
import CustomFieldsPanel from "../../customfields/CustomFieldsPanel";
import ConfirmWarehousePicker from "./ConfirmWarehousePicker";
import { OrderChecks } from "../../smartchecks/SmartCheckPanels";
import ItemSuggestions from "../../smartchecks/ItemSuggestions";
import DispatchOrder from "../../smartchecks/DispatchOrder";
import ApprovalAdvice from "../../smartchecks/ApprovalAdvice";
import CreditHoldAdvice from "../../smartchecks/CreditHoldAdvice";
import { OrderMadeByRule } from "./AcceptToOrder";
import QuickOrder, { ConfirmedByRule, QuickOrderResult, quickOrderLabel, quickOrderMessage } from "./QuickOrder";
import ConfirmDispatch, { ConfirmDispatchResult, SendNow, SendNowChoice, confirmAndSendLabel, confirmDispatchLabel, showConfirmDispatchResult } from "./ConfirmDispatch";
import ConfirmOnPayment, { ConfirmedOnPayment, confirmOnPaymentLabel } from "./ConfirmOnPayment";
import HoldRelease, { HoldReleasedByRule, holdReleaseLabel } from "./HoldRelease";
import ShortPathMenu from "../../shortpaths/ShortPathMenu";
import PortalAutoConfirm, { PortalConfirmedByRule, portalAutoConfirmLabel } from "./PortalAutoConfirm";
import DirectOrderItems, { CatalogueProduct, directWords, priceKey } from "./DirectOrderItems";
import { taxRateFromCode } from "../Purchase/LineItemsEditor";
import CustomerStandingWarning from "../Invoice/CustomerStandingWarning";
import CreditGradeWarning from "../Invoice/CreditGradeWarning";
import { DrawerHeader } from "../../components/common/DrawerParts";
type Address = {
  id: number;
  customerId: number;
  customerName: string;
  customerCode: string;
  type: "BILLING" | "SHIPPING" | string;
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

type SalesOrderItem = {
  id: number;
  // None on an order that came without a quotation
  quotationItemId?: number;
  itemType: "PRODUCT" | "SERVICE" | string;
  serviceItemId: number;
  productId: number;
  productCode: string;
  productName: string;
  description: string;
  uom: string;
  // COM-2: the unit it is sold in when not the base unit (CARTON)
  unitCode?: string | null;
  quantity: number;
  unitPrice: number;
  discountPercentage: number;
  discountAmount: number;
  additionalDiscount: number;
  taxRate: number;
  taxCode: string;
  remarks: string;
  status: "NEW" | string;
  grossAmount: number;
  taxableAmount: number;
  taxAmount: number;
  lineTotal: number;
  deliveredQuantity: number;
  pendingQuantity: number;
  schemeCode?: string | null;
};

type WarehouseOption = {
  id: number;
  name?: string;
  code?: string;
  active?: boolean;
  // CUSTOMER_SITE / VENDOR_OWNED: consignment stock, not ours to sell from
  consignmentType?: string | null;
};

type SalesOrder = {
  id: number;
  orderNumber: string;
  quotationType: "PRODUCT" | "SERVICE" | string;
  orderDate: string;
  status: string;
  quotationId: number;
  quotationNumber: string;
  quotationVersionNo: number;
  customerId: number;
  salesChannelId: number;
  subTotal: number;
  discountAmount: number;
  additionalDiscount: number;
  discountPercentage: number;
  taxAmount: number;
  grandTotal: number;
  currencyCode: string;
  remarks: string;
  internalNotes: string;
  customerNotes: string;
  billingAddress: Address;
  shippingAddress: Address;
  // Where the goods go, for VAT (7.2.1 step 4)
  supplyType?: SupplyType;
  importEntryNumber?: string | null;
  designatedZone?: string | null;
  salesPersonId: number;
  subject: string;
  customerReference?: string | null;
  termsAndConditions: string;
  email: string;
  quotationDate: string;
  quotationValidUntil: string;
  paid: boolean;
  paidAmount: number;
  balanceAmount: number;
  creditDays: number;
  paymentTerms: string;
  dueDate: string;
  items: SalesOrderItem[];
  // Cancelled or closed short: when and why
  closedAt?: string | null;
  closeReason?: string | null;
  // Over the customer's available credit: not confirmable until an approver (not its creator) releases it
  createdBy?: string | null;
  confirmedBy?: string | null;
  quickOrder?: QuickOrderResult | null;
  creditHold?: boolean;
  creditShortfall?: number;
  creditReleasedBy?: string | null;
  creditReleaseReason?: string | null;
  // PORTAL: sent by the customer from the customer portal (8.7.1)
  source?: string | null;
  /** 8.5.9 step 2: the conversation an order from a message came from */
  messageChannel?: string | null;
  // Its proforma invoice (PF-YYYY-NNNNN), once issued
  proformaNumber?: string | null;
  proformaIssuedAt?: string | null;
};

/** What is still left to dispatch on one order line. */
type DispatchableItem = {
  salesOrderItemId: number;
  productId?: number | null;
  productCode?: string;
  productName?: string;
  /** PRODUCT, or SERVICE / LABOUR / MISC / OTHER: lines delivered without stock */
  itemType?: string;
  orderedQuantity: number;
  dispatchedQuantity: number;
  /** Held by draft dispatches that are not confirmed yet */
  draftQuantity?: number;
  remainingQuantity: number;
  // COM-2: the unit the quantities are in when it isn't the base unit (CARTON)
  unitCode?: string | null;
};

type SalesDispatch = {
  id: number;
  salesOrderId: number;
  dispatchNumber: string;
  dispatchDate: string;
  status: string;
  deliveryReference?: string;
  vehicleNumber?: string;
  items: Array<{ id: number; salesOrderItemId: number; productName?: string; quantity: number }>;
};

type DispatchDetails = {
  deliveryReference: string;
  transporterName: string;
  vehicleNumber: string;
  trackingNumber: string;
  remarks: string;
};

const emptyDispatchDetails: DispatchDetails = {
  deliveryReference: "",
  transporterName: "",
  vehicleNumber: "",
  trackingNumber: "",
  remarks: "",
};

type SalesPersonOption = {
  id?: number;
  salesPersonId?: number;
  personId?: number;
  employeeId?: number;
  name?: string;
  code?: string;
};

type SalesChannelOption = {
  id?: number;
  salesChannelId?: number;
  channelId?: number;
  name?: string;
  channelType?: string;
};

type CustomerOption = {
  id: number;
  customerName?: string;
  tradeName?: string;
  email?: string;
  // The language messages to them are written in
  messageLanguage?: string | null;
  currencyCode?: string;
  addresses?: Partial<Address>[];
};

type QuotationItemOption = {
  id?: number;
  quotationItemId?: number;
  productId?: number;
  productCode?: string;
  productName?: string;
  description?: string;
  uom?: string;
  unitCode?: string | null;
  quantity?: number;
  unitPrice?: number;
  discountPercentage?: number;
  discountAmount?: number;
  additionalDiscount?: number;
  taxRate?: number;
  taxCode?: string;
  remarks?: string;
  schemeCode?: string | null;
};

type QuotationOption = {
  id?: number;
  status?: string;
  currencyCode?: string;
  convertedSalesOrderId?: number | null;
  quotationId?: number;
  quoteId?: number;
  quoteNumber?: string;
  quotationNumber?: string;
  versionNo?: number;
  quotationVersionNo?: number;
  quoteDate?: string;
  quotationDate?: string;
  validUntil?: string;
  quotationValidUntil?: string;
  customerId?: number;
  customer?: { id?: number; email?: string };
  email?: string;
  subject?: string;
  grandTotal?: number;
  totalAmount?: number;
  items?: QuotationItemOption[];
  billingAddress?: Partial<Address> | null;
  shippingAddress?: Partial<Address> | null;
};

type OrderItemForm = {
  key: string;
  id: string;
  quotationItemId: string;
  itemType: string;
  serviceItemId: string;
  productId: string;
  productCode: string;
  productName: string;
  description: string;
  uom: string;
  quantity: string;
  unitPrice: string;
  discountPercentage: string;
  discountAmount: string;
  additionalDiscount: string;
  taxRate: string;
  taxCode: string;
  remarks: string;
  status: string;
  deliveredQuantity: string;
  pendingQuantity: string;
  schemeCode?: string | null;
};

type OrderForm = {
  orderNumber: string;
  quotationType: string;
  orderDate: string;
  status: string;
  quotationId: string;
  quotationNumber: string;
  quotationVersionNo: string;
  customerId: string;
  salesChannelId: string;
  salesPersonId: string;
  subject: string;
  customerReference: string;
  email: string;
  currencyCode: string;
  subTotal: string;
  discountAmount: string;
  additionalDiscount: string;
  discountPercentage: string;
  taxAmount: string;
  grandTotal: string;
  paid: string;
  paidAmount: string;
  balanceAmount: string;
  creditDays: string;
  paymentTerms: string;
  dueDate: string;
  quotationDate: string;
  quotationValidUntil: string;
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
  remarks: string;
  internalNotes: string;
  customerNotes: string;
  termsAndConditions: string;
  billingAddressSnapshot: Partial<Address>;
  shippingAddressSnapshot: Partial<Address>;
  supplyType: SupplyType;
  importEntryNumber: string;
  designatedZone: string;
  items: OrderItemForm[];
};

type SupplyType = "DOMESTIC" | "EXPORT" | "RE_EXPORT" | "DESIGNATED_ZONE";
const SUPPLY_OPTIONS: { id: SupplyType; name: string }[] = [
  { id: "DOMESTIC", name: "Domestic — VAT as on the lines" },
  { id: "EXPORT", name: "Export outside the GCC — zero-rated" },
  { id: "RE_EXPORT", name: "Re-export of imported goods — zero-rated" },
  { id: "DESIGNATED_ZONE", name: "Into a designated zone — outside VAT" },
];

const API_URL = "/v1/api/sales/sales-orders";
const DISPATCH_API_URL = "/v1/api/sales/dispatch";
const WAREHOUSE_API_URL = "/v1/api/inventory/warehouses";
// Confirmed orders ship in one or more dispatches; a confirmed dispatch issues the stock and can be invoiced
const DISPATCHABLE_STATUSES = ["CONFIRMED", "PARTIALLY_DELIVERED"];
// Services are dispatched (delivered) too, without stock. Orders delivered before that may still have some left.
const canDispatchOrder = (order: SalesOrder) =>
  !order.closedAt && (DISPATCHABLE_STATUSES.includes(order.status) ||
  (order.status === "DELIVERED" && (order.items || []).some((item) => Number(item.pendingQuantity) > 0)));
// Only products are reserved in a warehouse; an order of services alone needs none
const needsWarehouse = (order: SalesOrder | null) =>
  !!order && (order.items || []).some((item) => (item.itemType || "PRODUCT") === "PRODUCT");
const isServiceLine = (itemType?: string) => !!itemType && itemType !== "PRODUCT";
// Nothing delivered yet: cancel; part delivered: close short (SALES:APPROVE; the server checks the same)
const canCancelOrder = (order: SalesOrder) =>
  !order.closedAt && ["CONFIRMED", "APPROVED", "PROCESSING"].includes(order.status)
  && !(order.items || []).some((item) => Number(item.deliveredQuantity) > 0);
const canCloseShort = (order: SalesOrder) =>
  !order.closedAt && ["PARTIALLY_DELIVERED", "DELIVERED"].includes(order.status)
  && (order.items || []).some((item) => Number(item.deliveredQuantity) > 0)
  && (order.items || []).some((item) => Number(item.pendingQuantity) > 0);
const EDITABLE_STATUSES = ["DRAFT"];
const DELETABLE_STATUSES = ["DRAFT", "CANCELLED"];
const PAGE_SIZE = 10;

function getStoredTenantId() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    return user?.tenantId || "";
  } catch {
    return "";
  }
}

let itemKeySeq = 0;
function nextItemKey() {
  itemKeySeq += 1;
  return `item-${itemKeySeq}`;
}

function itemFromQuotationItem(qItem: QuotationItemOption): OrderItemForm {
  return {
    key: nextItemKey(),
    id: "0",
    quotationItemId: String(firstPositiveNumber(qItem.id, qItem.quotationItemId)),
    itemType: "PRODUCT",
    serviceItemId: "0",
    productId: String(firstPositiveNumber(qItem.productId)),
    productCode: qItem.productCode || "",
    productName: qItem.productName || "",
    description: qItem.description || "",
    // COM-2: the unit it was quoted in (CARTON), else the base unit
    uom: qItem.unitCode || qItem.uom || "",
    quantity: String(qItem.quantity ?? 1),
    unitPrice: String(qItem.unitPrice ?? 0),
    discountPercentage: String(qItem.discountPercentage ?? 0),
    discountAmount: String(qItem.discountAmount ?? 0),
    additionalDiscount: String(qItem.additionalDiscount ?? 0),
    taxRate: String(qItem.taxRate ?? 0),
    taxCode: qItem.taxCode || "",
    remarks: qItem.remarks || "",
    // SAL-1: a trade scheme's line (its free goods or discount); saving works it out again
    schemeCode: qItem.schemeCode || undefined,
    status: "NEW",
    deliveredQuantity: "0",
    pendingQuantity: String(qItem.quantity ?? 1),
  };
}

function itemFromOrderItem(item: SalesOrderItem): OrderItemForm {
  return {
    key: nextItemKey(),
    id: String(item.id || 0),
    quotationItemId: String(item.quotationItemId || 0),
    itemType: item.itemType || "PRODUCT",
    serviceItemId: String(item.serviceItemId || 0),
    productId: String(item.productId || ""),
    productCode: item.productCode || "",
    productName: item.productName || "",
    description: item.description || "",
    uom: item.unitCode || item.uom || "",
    quantity: String(item.quantity || 1),
    unitPrice: String(item.unitPrice || 0),
    discountPercentage: String(item.discountPercentage || 0),
    discountAmount: String(item.discountAmount || 0),
    additionalDiscount: String(item.additionalDiscount || 0),
    taxRate: String(item.taxRate || 0),
    taxCode: item.taxCode || "",
    remarks: item.remarks || "",
    schemeCode: item.schemeCode || undefined,
    status: item.status || "NEW",
    deliveredQuantity: String(item.deliveredQuantity || 0),
    pendingQuantity: String(item.pendingQuantity ?? item.quantity ?? 0),
  };
}

const emptyForm: OrderForm = {
  orderNumber: "",
  quotationType: "PRODUCT",
  orderDate: todayIso(),
  status: "DRAFT",
  quotationId: "",
  quotationNumber: "",
  quotationVersionNo: "0",
  customerId: "",
  salesChannelId: "",
  salesPersonId: "",
  subject: "",
  customerReference: "",
  email: "",
  get currencyCode() {
    return companyCurrency();
  },
  subTotal: "0",
  discountAmount: "0",
  additionalDiscount: "0",
  discountPercentage: "0",
  taxAmount: "0",
  grandTotal: "0",
  paid: "false",
  paidAmount: "0",
  balanceAmount: "0",
  creditDays: "0",
  paymentTerms: "",
  dueDate: "",
  quotationDate: "",
  quotationValidUntil: "",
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
  remarks: "",
  internalNotes: "",
  customerNotes: "",
  termsAndConditions: "",
  billingAddressSnapshot: {},
  shippingAddressSnapshot: {},
  supplyType: "DOMESTIC",
  importEntryNumber: "",
  designatedZone: "",
  items: [],
};

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    if (String(data?.error || "").includes("feign.Response$Body.asInputStream")) {
      return "Backend could not resolve one of the referenced IDs. Check quotationId, customerId, salesChannelId, salesPersonId, productId, and quotationItemId.";
    }
    return data?.message || data?.detail || data?.error || data?.title || fallback;
  }
  return fallback;
}

function toNumber(value: string) {
  return Number(value || 0);
}

function money(value: number | string | undefined) {
  return formatAmount(value);
}

function toDateValue(value?: string) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toInputDateValue(date: Date | null) {
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isPositiveNumber(value: string) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

function isPercent(value: string) {
  const numeric = Number(value || 0);
  return Number.isFinite(numeric) && numeric >= 0 && numeric <= 100;
}

function firstPositiveNumber(...values: Array<number | string | undefined | null>) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
  }
  return 0;
}

function getSalesPersonId(person: SalesPersonOption) {
  return firstPositiveNumber(person.id, person.salesPersonId, person.personId, person.employeeId);
}

function getSalesChannelId(channel: SalesChannelOption) {
  return firstPositiveNumber(channel.id, channel.salesChannelId, channel.channelId);
}

function getQuotationId(quotation: QuotationOption) {
  return firstPositiveNumber(quotation.id, quotation.quotationId, quotation.quoteId);
}

function customerOptionLabel(customer: CustomerOption) {
  return customer.customerName || customer.tradeName || `Customer #${customer.id}`;
}

function hasAddress(address?: Partial<Address> | null): address is Partial<Address> {
  return !!address && [address.addressLine1, address.addressLine2, address.street, address.city, address.postalCode]
    .some((part) => !!part && String(part).trim() !== "");
}

function customerAddresses(customer?: CustomerOption) {
  const list = (customer?.addresses || []).filter(hasAddress);
  const billing = list.find((address) => address.type === "BILLING") || list[0];
  const shipping = list.find((address) => address.type === "SHIPPING") || billing;
  return { billing, shipping };
}

/** Copies an address into the form's billing or shipping fields (blank when there is none). */
function fillAddress(form: OrderForm, prefix: "billing" | "shipping", address?: Partial<Address>) {
  const target = form as unknown as Record<string, unknown>;
  target[`${prefix}AddressLine1`] = address?.addressLine1 || "";
  target[`${prefix}AddressLine2`] = address?.addressLine2 || "";
  target[`${prefix}Street`] = address?.street || "";
  target[`${prefix}City`] = address?.city || "";
  target[`${prefix}State`] = address?.state || "";
  target[`${prefix}Country`] = address?.country || "";
  target[`${prefix}PostalCode`] = address?.postalCode || "";
  target[`${prefix}AddressSnapshot`] = address || {};
}

function buildAddress(form: OrderForm, type: "BILLING" | "SHIPPING"): Address {
  const prefix = type === "BILLING" ? "billing" : "shipping";
  const snapshot = form[`${prefix}AddressSnapshot` as keyof OrderForm] as Partial<Address>;
  return {
    id: Number(snapshot?.id || 0),
    customerId: toNumber(form.customerId),
    customerName: snapshot?.customerName || "",
    customerCode: snapshot?.customerCode || "",
    type,
    addressLine1: form[`${prefix}AddressLine1` as keyof OrderForm] as string,
    addressLine2: form[`${prefix}AddressLine2` as keyof OrderForm] as string,
    street: form[`${prefix}Street` as keyof OrderForm] as string,
    city: form[`${prefix}City` as keyof OrderForm] as string,
    state: form[`${prefix}State` as keyof OrderForm] as string,
    country: form[`${prefix}Country` as keyof OrderForm] as string,
    postalCode: form[`${prefix}PostalCode` as keyof OrderForm] as string,
    primaryAddress: snapshot?.primaryAddress ?? type === "BILLING",
    defaultAddress: snapshot?.defaultAddress ?? true,
  };
}

function computeItemTotals(item: OrderItemForm) {
  const quantity = toNumber(item.quantity);
  const unitPrice = toNumber(item.unitPrice);
  const additionalDiscount = toNumber(item.additionalDiscount);
  const taxRate = toNumber(item.taxRate);
  const grossAmount = quantity * unitPrice;
  // As the server works it out: the discount amount when one is entered, else the discount %
  const enteredAmount = toNumber(item.discountAmount);
  const discountPercent = toNumber(item.discountPercentage);
  const discountAmount = enteredAmount > 0
    ? enteredAmount
    : discountPercent > 0 ? Number(((grossAmount * discountPercent) / 100).toFixed(2)) : 0;
  const taxableAmount = Math.max(0, grossAmount - discountAmount - additionalDiscount);
  const taxAmount = Number(((taxableAmount * taxRate) / 100).toFixed(2));
  const lineTotal = Number((taxableAmount + taxAmount).toFixed(2));
  return {
    quantity,
    unitPrice,
    discountAmount,
    additionalDiscount,
    taxRate,
    grossAmount,
    taxableAmount,
    taxAmount,
    lineTotal,
  };
}

function buildOrderItemPayload(item: OrderItemForm): SalesOrderItem {
  const totals = computeItemTotals(item);
  return {
    id: toNumber(item.id),
    quotationItemId: toNumber(item.quotationItemId) || undefined,
    itemType: item.itemType,
    serviceItemId: toNumber(item.serviceItemId),
    productId: toNumber(item.productId),
    productCode: item.productCode,
    productName: item.productName,
    description: item.description,
    uom: item.uom,
    quantity: totals.quantity,
    unitPrice: totals.unitPrice,
    discountPercentage: toNumber(item.discountPercentage),
    discountAmount: totals.discountAmount,
    additionalDiscount: totals.additionalDiscount,
    taxRate: totals.taxRate,
    taxCode: item.taxCode,
    remarks: item.remarks,
    schemeCode: item.schemeCode || null,
    status: item.status || "NEW",
    grossAmount: totals.grossAmount,
    taxableAmount: totals.taxableAmount,
    taxAmount: totals.taxAmount,
    lineTotal: totals.lineTotal,
    deliveredQuantity: toNumber(item.deliveredQuantity),
    pendingQuantity: item.pendingQuantity === "" ? totals.quantity : toNumber(item.pendingQuantity),
  };
}

const SalesOrders: React.FC = () => {
  const { canCreate, canUpdate, canDelete, canApprove } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const token = localStorage.getItem("accessToken");
  const headers = useMemo(
    () => (token ? { Authorization: `Bearer ${token}` } : undefined),
    [token]
  );

  const [listError, setListError] = useState<unknown>(null);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [form, setForm] = useState<OrderForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  // An order from the customer portal, the website or a message came without a quotation: it is edited without one
  const [cameWithoutQuotation, setCameWithoutQuotation] = useState(false);
  // Short path S1, on or being tried: a new order may be made without a quotation, from the catalogue at the price list
  const [directAllowed, setDirectAllowed] = useState(false);
  const [pricedFor, setPricedFor] = useState("");
  const directOrder = editingId == null && directAllowed && !isPositiveNumber(form.quotationId);
  const withoutQuotation = directOrder || (editingId != null && cameWithoutQuotation && !isPositiveNumber(form.quotationId));
  const [showFormModal, setShowFormModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteOrder, setDeleteOrder] = useState<SalesOrder | null>(null);
  const [salesPersons, setSalesPersons] = useState<SalesPersonOption[]>([]);
  const [salesChannels, setSalesChannels] = useState<SalesChannelOption[]>([]);
  const [quotations, setQuotations] = useState<QuotationOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [customerOrders, setCustomerOrders] = useState<SalesOrder[]>([]);
  const [confirmOrder, setConfirmOrder] = useState<SalesOrder | null>(null);
  const [confirmWarehouseId, setConfirmWarehouseId] = useState("");
  // The chosen warehouse holds all of the order (or stock couldn't be checked and one is chosen)
  const [confirmReady, setConfirmReady] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [dispatchOrder, setDispatchOrder] = useState<SalesOrder | null>(null);
  // Cancelling an order, or closing it short, with a reason
  const [closingOrder, setClosingOrder] = useState<{ order: SalesOrder; kind: "cancel" | "close" } | null>(null);
  // Proof of delivery captured by drivers for the order's deliveries (DEL-1)
  const [proofOrder, setProofOrder] = useState<SalesOrder | null>(null);
  const [releasingOrder, setReleasingOrder] = useState<SalesOrder | null>(null);
  // Proforma invoice: the order it was issued for, and whether its email dialog is open
  const [proforma, setProforma] = useState<SalesOrder | null>(null);
  const [proformaEmailing, setProformaEmailing] = useState(false);
  const { company } = useCompany();
  const [dispatchableItems, setDispatchableItems] = useState<DispatchableItem[]>([]);
  const [dispatchQuantities, setDispatchQuantities] = useState<Record<number, string>>({});
  // INV-3: the first-expiring batches each line would take (batch-tracked products only)
  const [dispatchBatches, setDispatchBatches] = useState<Record<number, LineBatches>>({});
  useEffect(() => {
    if (!dispatchOrder?.id || dispatchableItems.length === 0) {
      setDispatchBatches({});
      return;
    }
    const lines = dispatchableItems.filter((item) => !isServiceLine(item.itemType) && Number(dispatchQuantities[item.salesOrderItemId]) > 0)
      .map((item) => ({ salesOrderItemId: item.salesOrderItemId, quantity: Number(dispatchQuantities[item.salesOrderItemId]) }));
    if (lines.length === 0) {
      setDispatchBatches({});
      return;
    }
    let stale = false;
    const timer = window.setTimeout(() => {
      batchApi.forOrder(Number(dispatchOrder.id), lines)
        .then((found) => { if (!stale) setDispatchBatches(Object.fromEntries(found.filter((f) => f.batchTracked).map((f) => [f.salesOrderItemId, f]))); })
        .catch(() => { if (!stale) setDispatchBatches({}); });
    }, 400);
    return () => { stale = true; window.clearTimeout(timer); };
  }, [dispatchOrder?.id, dispatchableItems, dispatchQuantities]);
  const [dispatchDetails, setDispatchDetails] = useState<DispatchDetails>(emptyDispatchDetails);
  const [orderDispatches, setOrderDispatches] = useState<SalesDispatch[]>([]);
  const [confirmDispatchNow, setConfirmDispatchNow] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [creditCheck, setCreditCheck] = useState<{
    status: "idle" | "checking" | "ok" | "insufficient" | "error";
    // None: no limit, or not shown to this person
    availableCredit?: number | null;
    message?: string;
  }>({ status: "idle" });
  const convertedQuotationId = useMemo(() => {
    const fromQuery = Number(new URLSearchParams(location.search).get("quotationId") || 0);
    const fromState = Number((location.state as { convertedQuotationId?: number } | null)?.convertedQuotationId || 0);
    return fromQuery || fromState;
  }, [location.search, location.state]);
  const convertedQuotationNumber = (location.state as { convertedQuotationNumber?: string } | null)?.convertedQuotationNumber;
  // Orders customers sent from the customer portal (8.7.1 step 2); ?source=portal (the bell alert's link) opens with it
  const [sourceFilter, setSourceFilter] = useState<"" | "PORTAL" | "PORTAL_DRAFT">(
    () => (new URLSearchParams(location.search).get("source") === "portal" ? "PORTAL_DRAFT" : ""));
  // Short path S1: its dialog, and the order opened from its list
  const [quickOrderOpen, setQuickOrderOpen] = useState(false);
  const [onPaymentOpen, setOnPaymentOpen] = useState(false);
  const [holdReleaseOpen, setHoldReleaseOpen] = useState(false);
  const [confirmDispatchOpen, setConfirmDispatchOpen] = useState(false);
  // S4: the order being confirmed is sent out too
  const [sendNow, setSendNow] = useState<SendNow | null>(null);
  const [portalConfirmOpen, setPortalConfirmOpen] = useState(false);
  // ?order= opens with one order (What needs me today)
  const [onlyOrderId, setOnlyOrderId] = useState<number | null>(() => Number(new URLSearchParams(location.search).get("order")) || null);
  // Asked again once an order's state changed
  const dispatchVersion = useMemo(() => String(orders.filter((x) => canDispatchOrder(x)).reduce((sum, x) => sum + Number(x.id) * (x.status === "CONFIRMED" ? 1 : 2), 0)), [orders]);
  // Opened from a dashboard card: the orders it counts. One order opened from a dialog is shown either way
  const card = useCardView();
  const { keep } = card;
  const displayedOrders = useMemo(
    () => (onlyOrderId ? orders.filter((order) => order.id === onlyOrderId) : convertedQuotationId ? orders.filter((order) => Number(order.quotationId) === convertedQuotationId) : orders.filter(keep))
      .filter((order) => !sourceFilter || (order.source === "PORTAL" && (sourceFilter === "PORTAL" || order.status === "DRAFT"))),
    [convertedQuotationId, keep, onlyOrderId, orders, sourceFilter]
  );

  useEffect(() => {
    fetchOrders();
    fetchDropdowns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const totalsPerItem = form.items.map(computeItemTotals);
    const subTotal = totalsPerItem.reduce((sum, t) => sum + t.grossAmount, 0);
    const discountAmount = totalsPerItem.reduce((sum, t) => sum + t.discountAmount, 0);
    const additionalDiscount = totalsPerItem.reduce((sum, t) => sum + t.additionalDiscount, 0);
    const taxAmount = Number(totalsPerItem.reduce((sum, t) => sum + t.taxAmount, 0).toFixed(2));
    const grandTotal = Number(totalsPerItem.reduce((sum, t) => sum + t.lineTotal, 0).toFixed(2));
    const discountPercentage =
      subTotal > 0
        ? Number((((discountAmount + additionalDiscount) / subTotal) * 100).toFixed(2))
        : 0;

    setForm((current) => {
      const next = {
        subTotal: String(subTotal),
        discountAmount: String(discountAmount),
        additionalDiscount: String(additionalDiscount),
        taxAmount: String(taxAmount),
        grandTotal: String(grandTotal),
        discountPercentage: String(discountPercentage),
      };
      const unchanged = (Object.keys(next) as (keyof typeof next)[]).every(
        (key) => current[key] === next[key]
      );
      return unchanged ? current : { ...current, ...next };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.items]);

  useEffect(() => {
    const isPaid = form.paid === "true";
    const nextPaidAmount = isPaid ? form.grandTotal : "0";
    const nextBalanceAmount = isPaid ? "0" : form.grandTotal;

    setForm((current) => {
      if (current.paidAmount === nextPaidAmount && current.balanceAmount === nextBalanceAmount) {
        return current;
      }
      return { ...current, paidAmount: nextPaidAmount, balanceAmount: nextBalanceAmount };
    });
  }, [form.paid, form.grandTotal]);

  useEffect(() => {
    const customerId = Number(form.customerId);
    if (!Number.isFinite(customerId) || customerId <= 0) {
      setCustomerOrders([]);
      return;
    }
    let cancelled = false;
    axios
      .get<SalesOrder[]>(`${API_URL}/customer/${customerId}`, { headers })
      .then((res) => {
        if (cancelled) return;
        setCustomerOrders(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        if (cancelled) return;
        setCustomerOrders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [form.customerId, headers]);

  useEffect(() => {
    const customerId = Number(form.customerId);
    const orderAmount = Number(form.grandTotal);

    if (
      !Number.isFinite(customerId) ||
      customerId <= 0 ||
      !Number.isFinite(orderAmount) ||
      orderAmount <= 0
    ) {
      setCreditCheck({ status: "idle" });
      return;
    }

    setCreditCheck({ status: "checking" });
    const timeoutId = setTimeout(async () => {
      try {
        const res = await axios.post<{ sufficient: boolean; availableCredit: number | null }>(
          "/v1/api/sales/credit/check",
          { tenantId: getStoredTenantId(), customerId, orderAmount, currencyCode: form.currencyCode || null, orderId: editingId },
          // A check, nothing saved: no "Saved successfully" (AuthContext)
          { headers, quiet: true } as object
        );
        setCreditCheck({
          status: res.data.sufficient ? "ok" : "insufficient",
          availableCredit: res.data.availableCredit,
        });
      } catch (error) {
        setCreditCheck({
          status: "error",
          message: getErrorMessage(error, "Could not verify credit."),
        });
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [form.customerId, form.grandTotal, form.currencyCode, editingId, headers]);

  const upsertOrder = (order: SalesOrder) => {
    setOrders((current) => {
      const exists = current.some((item) => item.id === order.id);
      if (exists) return current.map((item) => (item.id === order.id ? order : item));
      return [order, ...current];
    });
  };

  const fetchOrders = async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<SalesOrder[]>(API_URL, { headers });
      const data = Array.isArray(res.data) ? res.data : [];
      setOrders(data);
      if (data.length === 0) ToasterService.noData("No sales orders found");
    } catch (error) {
      setListError(error);
      ToasterService.error(
        "Failed to load sales orders",
        getErrorMessage(error, "Please try again.")
      );
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchDropdowns = async () => {
    const [personsRes, channelsRes, quotationsRes, customersRes, warehousesRes] = await Promise.allSettled([
      axios.get<SalesPersonOption[]>("/v1/api/sales/sales-persons", { headers }),
      axios.get<SalesChannelOption[]>("/v1/api/sales/channels", { headers }),
      axios.get<QuotationOption[]>("/v1/api/sales/quotations", { headers }),
      axios.get<CustomerOption[]>("/v1/api/common/customers", { headers }),
      axios.get<WarehouseOption[]>(WAREHOUSE_API_URL, { headers }),
    ]);

    if (personsRes.status === "fulfilled") {
      setSalesPersons(Array.isArray(personsRes.value.data) ? personsRes.value.data : []);
    } else {
      console.error("Failed to load sales persons:", personsRes.reason);
      ToasterService.error(
        "Failed to load sales persons",
        getErrorMessage(personsRes.reason, "Please try again.")
      );
    }

    if (channelsRes.status === "fulfilled") {
      setSalesChannels(Array.isArray(channelsRes.value.data) ? channelsRes.value.data : []);
    } else {
      console.error("Failed to load sales channels:", channelsRes.reason);
      ToasterService.error(
        "Failed to load sales channels",
        getErrorMessage(channelsRes.reason, "Please try again.")
      );
    }

    if (quotationsRes.status === "fulfilled") {
      setQuotations(Array.isArray(quotationsRes.value.data) ? quotationsRes.value.data : []);
    } else {
      console.error("Failed to load quotations:", quotationsRes.reason);
      ToasterService.error(
        "Failed to load quotations",
        getErrorMessage(quotationsRes.reason, "Please try again.")
      );
    }

    if (customersRes.status === "fulfilled") {
      setCustomers(Array.isArray(customersRes.value.data) ? customersRes.value.data : []);
    } else {
      console.error("Failed to load customers:", customersRes.reason);
      ToasterService.error(
        "Failed to load customers",
        getErrorMessage(customersRes.reason, "Please try again.")
      );
    }

    if (warehousesRes.status === "fulfilled") {
      const data = warehousesRes.value.data;
      setWarehouses(Array.isArray(data) ? data : []);
    } else {
      ToasterService.error(
        "Failed to load warehouses",
        getErrorMessage(warehousesRes.reason, "Please try again.")
      );
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setForm((current) => {
      const next = { ...current, [name]: value };
      // Exports, re-exports and designated-zone sales carry no VAT (the server drops it too)
      if (name === "supplyType" && value !== "DOMESTIC") {
        next.items = current.items.map((item) => ({ ...item, taxRate: "0" }));
      } else if (name === "supplyType" && directOrder) {
        next.items = current.items.map((item) => ({ ...item, taxRate: String(taxRateFromCode(item.taxCode) ?? 0) }));
      }

      if (name === "quotationId") {
        const quotation = quotations.find((item) => String(getQuotationId(item)) === value);
        if (quotation) {
          fillFromQuotation(next, quotation);
        } else {
          next.items = [];
        }
      }

      if (name === "customerId") {
        const customer = customers.find((item) => String(item.id) === value);
        if (customer) {
          next.email = customer.email || next.email;
          next.currencyCode = customer.currencyCode || next.currencyCode || companyCurrency();
          // Another customer: their addresses (kept as they are when this customer has none on file)
          const { billing, shipping } = customerAddresses(customer);
          if (billing) {
            fillAddress(next, "billing", billing);
            fillAddress(next, "shipping", shipping);
          }
        }
      }

      return next;
    });
  };

  // The chosen quotation's number, dates, customer, addresses and lines
  const fillFromQuotation = (next: OrderForm, quotation: QuotationOption) => {
    next.quotationNumber = quotation.quoteNumber || quotation.quotationNumber || "";
    next.quotationVersionNo = String(
      quotation.versionNo ?? quotation.quotationVersionNo ?? 0
    );
    next.quotationDate = quotation.quoteDate || quotation.quotationDate || "";
    next.quotationValidUntil =
      quotation.validUntil || quotation.quotationValidUntil || "";

    const quotationCustomerId = quotation.customerId ?? quotation.customer?.id;
    next.customerId = String(quotationCustomerId ?? next.customerId);
    const matchedCustomer = customers.find(
      (c) => Number(c.id) === Number(quotationCustomerId)
    );
    next.email =
      matchedCustomer?.email || quotation.customer?.email || quotation.email || "";
    next.subject = quotation.subject || next.subject;
    // The order is in the quotation's currency (the customer field, which would set it, is locked to the quotation)
    next.currencyCode = quotation.currencyCode || matchedCustomer?.currencyCode || next.currencyCode;
    // The quotation's addresses, or the customer's where the quotation has none
    const fromCustomer = customerAddresses(matchedCustomer);
    const billing = hasAddress(quotation.billingAddress) ? quotation.billingAddress : fromCustomer.billing;
    fillAddress(next, "billing", billing);
    fillAddress(next, "shipping",
      hasAddress(quotation.shippingAddress) ? quotation.shippingAddress : fromCustomer.shipping || billing);

    next.items =
      quotation.items && quotation.items.length > 0
        ? quotation.items.map(itemFromQuotationItem)
        : [];
  };

  // 10.8: a customer's purchase order read in Quote from a request: its quotation, only the ordered lines, the ordered quantities
  const orderDraftTaken = useRef(false);
  useEffect(() => {
    if (orderDraftTaken.current || !new URLSearchParams(location.search).has("fromOrder") || customers.length === 0) return;
    orderDraftTaken.current = true;
    const draft = takeOrderFromRequestDraft();
    navigate("/sales-orders", { replace: true });
    if (!draft) return;
    axios.get<QuotationOption>(`/v1/api/sales/quotations/${draft.quotationId}`, { headers })
      .then(({ data: quotation }) => {
        const id = getQuotationId(quotation);
        // Just accepted: not in the list loaded with the page
        setQuotations((current) => [quotation, ...current.filter((q) => getQuotationId(q) !== id)]);
        const next: OrderForm = { ...emptyForm, quotationId: String(id) };
        fillFromQuotation(next, quotation);
        const ordered = new Map(draft.lines.map((l) => [String(l.quotationItemId), l.quantity]));
        next.items = next.items
          .filter((item) => ordered.has(item.quotationItemId))
          .map((item) => {
            const quantity = ordered.get(item.quotationItemId);
            return quantity && quantity > 0 ? { ...item, quantity: String(quantity), pendingQuantity: String(quantity) } : item;
          });
        next.customerReference = draft.customerReference;
        next.internalNotes = draft.notes;
        setEditingId(null);
        setCustomerOrders([]);
        setForm(next);
        setShowFormModal(true);
      })
      .catch((error) => ToasterService.error(t("The quotation couldn't be opened"), getErrorMessage(error, "Please try again.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, customers]);

  const updateItemField = (index: number, patch: Partial<OrderItemForm>) => {
    setForm((current) => ({
      ...current,
      // A discount changed by hand takes the line off its trade scheme (SAL-1)
      items: current.items.map((item, i) => (i === index ? { ...item, ...patch, ...("discountPercentage" in patch ? { schemeCode: undefined } : {}) } : item)),
    }));
  };

  const handleItemInputChange =
    (index: number) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const { name, value } = e.target;
      updateItemField(index, { [name]: value } as Partial<OrderItemForm>);
    };

  /** A product put on an order without a quotation; one that is on it already gets one more. */
  const addDirect = (product: CatalogueProduct, unit: string) => setForm((current) => {
    const at = current.items.findIndex((i) => i.productId === String(product.id) && i.uom === unit);
    return { ...current, items: at >= 0
      ? current.items.map((i, n) => (n === at ? { ...i, quantity: String((Number(i.quantity) || 0) + 1) } : i))
      : [...current.items, {
        ...itemFromOrderItem({ productId: product.id, productCode: product.productCode ?? "", productName: product.productName ?? "", uom: unit, taxCode: product.taxCode ?? "",
          taxRate: current.supplyType === "DOMESTIC" ? taxRateFromCode(product.taxCode) ?? 0 : 0 } as SalesOrderItem),
        // Empty: all of it is pending when it is saved
        pendingQuantity: "",
      }] };
  });
  const addSuggested = (productId: number) => {
    axios.get<CatalogueProduct>(`/v1/api/common/products/${productId}`)
      .then(({ data }) => addDirect(data, data.salesUnit && data.units?.some((u) => u.unitCode === data.salesUnit) ? data.salesUnit : data.uom ?? ""))
      .catch((error) => ToasterService.error(t("Please try again."), getErrorMessage(error, "")));
  };
  const suggestFor = useMemo(() => form.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unit: i.uom })), [form.items]);

  const removeItem = (index: number) => {
    setForm((current) => ({
      ...current,
      items: current.items.filter((_, i) => i !== index),
    }));
  };

  const buildPayload = () => ({
    id: editingId || 0,
    orderNumber: form.orderNumber,
    quotationType: form.quotationType,
    orderDate: form.orderDate,
    status: form.status,
    // None is sent as none: 0 would be looked for as a quotation, channel or sales person
    quotationId: toNumber(form.quotationId) || null,
    quotationNumber: form.quotationNumber,
    quotationVersionNo: toNumber(form.quotationVersionNo),
    customerId: toNumber(form.customerId),
    salesChannelId: toNumber(form.salesChannelId) || null,
    subTotal: toNumber(form.subTotal),
    discountAmount: toNumber(form.discountAmount),
    additionalDiscount: toNumber(form.additionalDiscount),
    discountPercentage: toNumber(form.discountPercentage),
    taxAmount: toNumber(form.taxAmount),
    grandTotal: toNumber(form.grandTotal),
    currencyCode: form.currencyCode,
    remarks: form.remarks,
    internalNotes: form.internalNotes,
    customerNotes: form.customerNotes,
    billingAddress: buildAddress(form, "BILLING"),
    shippingAddress: buildAddress(form, "SHIPPING"),
    supplyType: form.supplyType,
    importEntryNumber: form.supplyType === "RE_EXPORT" ? form.importEntryNumber.trim() || null : null,
    designatedZone: form.supplyType === "DESIGNATED_ZONE" ? form.designatedZone.trim() || null : null,
    salesPersonId: toNumber(form.salesPersonId) || null,
    subject: form.subject,
    customerReference: form.customerReference.trim() || null,
    termsAndConditions: form.termsAndConditions,
    email: form.email,
    quotationDate: form.quotationDate,
    quotationValidUntil: form.quotationValidUntil,
    paid: form.paid === "true",
    paidAmount: toNumber(form.paidAmount),
    balanceAmount: toNumber(form.balanceAmount),
    creditDays: toNumber(form.creditDays),
    paymentTerms: form.paymentTerms,
    dueDate: form.dueDate,
    items: form.items.map(buildOrderItemPayload),
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Over the customer's credit the order is still saved, on credit hold until an approver releases it

    if (!form.customerId || !form.orderDate) {
      ToasterService.error("Required fields missing", "Customer ID and order date are required.");
      return;
    }

    const missingReferences = [
      !withoutQuotation && !isPositiveNumber(form.quotationId) ? "Quotation" : "",
      !isPositiveNumber(form.customerId) ? "Customer ID" : "",
      !withoutQuotation && !isPositiveNumber(form.salesChannelId) ? "Sales Channel" : "",
      !withoutQuotation && !isPositiveNumber(form.salesPersonId) ? "Sales Person" : "",
    ].filter(Boolean);

    if (missingReferences.length > 0) {
      ToasterService.error(
        "Valid referenced IDs required",
        `${missingReferences.join(", ")} ${
          missingReferences.length === 1 ? "is" : "are"
        } missing. Select from the dropdowns or enter a valid ID.`
      );
      return;
    }

    if (directOrder && form.items.length > 0 && pricedFor !== priceKey(form.customerId, form.currencyCode, form.orderDate, form.items)) {
      const words = directWords.notPriced();
      ToasterService.error(words.title, words.text);
      return;
    }

    if (form.items.length === 0) {
      ToasterService.error(
        "At least one item required",
        directOrder ? "Add a product under Items." : "Pick a quotation that has line items, or add items before submitting."
      );
      return;
    }

    for (const item of form.items) {
      if (
        !isPositiveNumber(item.productId) ||
        !isPositiveNumber(item.quantity) ||
        (!isPositiveNumber(item.unitPrice) && !item.schemeCode)
      ) {
        ToasterService.error(
          "Line item incomplete",
          "Every item needs a product, a quantity, and a unit price greater than zero."
        );
        return;
      }
      if (!withoutQuotation && !isPositiveNumber(item.quotationItemId)) {
        ToasterService.error(
          "Valid item reference required",
          "Every item must be linked to a quotation item."
        );
        return;
      }
      if (!isPercent(item.discountPercentage) || !isPercent(item.taxRate)) {
        ToasterService.error(
          "Invalid percentage",
          "Discount and tax percentages must be between 0 and 100."
        );
        return;
      }
    }

    try {
      setSubmitting(true);
      const payload = buildPayload();
      const config = { headers, params: { tenantId: getStoredTenantId() } };
      const res = editingId
        ? await axios.put<SalesOrder>(`${API_URL}/${editingId}`, payload, config)
        : await axios.post<SalesOrder>(API_URL, payload, config);

      upsertOrder(res.data);
      if (res.data?.creditHold) {
        ToasterService.success(t(editingId ? "Sales order updated, on credit hold" : "Sales order saved on credit hold"),
          `${res.data.creditShortfall == null ? t("It is over the customer's available credit") : `${t("It is over the customer's available credit by")} ${money(res.data.creditShortfall)}`}. ${t("Someone with approval rights, other than you, must release the hold before it can be confirmed.")}`);
      } else {
        const quick = editingId ? null : quickOrderMessage(res.data?.quickOrder);
        if (quick) ToasterService.success(quick.title, quick.text);
        else ToasterService.success(editingId ? "Sales order updated" : "Sales order created");
      }
      closeForm();
    } catch (error) {
      ToasterService.error(
        "Failed to save sales order",
        getErrorMessage(error, "Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setPricedFor("");
    setCustomerOrders([]);
    setShowFormModal(true);
    // Not known (an older server, or no right): a quotation is asked for, as before
    axios.get<{ mode: string }>("/v1/api/sales/sales-orders/quick-order/settings", { headers })
      .then((r) => setDirectAllowed(r.data?.mode === "TRY" || r.data?.mode === "ON"))
      .catch(() => setDirectAllowed(false));
  };

  const populateOrderForm = (order: SalesOrder) => {
    setForm({
      orderNumber: order.orderNumber || "",
      quotationType: order.quotationType || "PRODUCT",
      orderDate: order.orderDate || todayIso(),
      status: order.status || "DRAFT",
      quotationId: String(order.quotationId || ""),
      quotationNumber: order.quotationNumber || "",
      quotationVersionNo: String(order.quotationVersionNo || 0),
      customerId: String(order.customerId || ""),
      salesChannelId: String(order.salesChannelId || ""),
      salesPersonId: String(order.salesPersonId || ""),
      subject: order.subject || "",
      customerReference: order.customerReference || "",
      email: order.email || "",
      currencyCode: order.currencyCode || companyCurrency(),
      subTotal: String(order.subTotal || 0),
      discountAmount: String(order.discountAmount || 0),
      additionalDiscount: String(order.additionalDiscount || 0),
      discountPercentage: String(order.discountPercentage || 0),
      taxAmount: String(order.taxAmount || 0),
      grandTotal: String(order.grandTotal || 0),
      paid: String(order.paid ?? false),
      paidAmount: String(order.paidAmount || 0),
      balanceAmount: String(order.balanceAmount || 0),
      creditDays: String(order.creditDays || 0),
      paymentTerms: order.paymentTerms || "",
      dueDate: order.dueDate || "",
      quotationDate: order.quotationDate || "",
      quotationValidUntil: order.quotationValidUntil || "",
      billingAddressLine1: order.billingAddress?.addressLine1 || "",
      billingAddressLine2: order.billingAddress?.addressLine2 || "",
      billingStreet: order.billingAddress?.street || "",
      billingCity: order.billingAddress?.city || "",
      billingState: order.billingAddress?.state || "",
      billingCountry: order.billingAddress?.country || "",
      billingPostalCode: order.billingAddress?.postalCode || "",
      shippingAddressLine1: order.shippingAddress?.addressLine1 || "",
      shippingAddressLine2: order.shippingAddress?.addressLine2 || "",
      shippingStreet: order.shippingAddress?.street || "",
      shippingCity: order.shippingAddress?.city || "",
      shippingState: order.shippingAddress?.state || "",
      shippingCountry: order.shippingAddress?.country || "",
      shippingPostalCode: order.shippingAddress?.postalCode || "",
      remarks: order.remarks || "",
      internalNotes: order.internalNotes || "",
      customerNotes: order.customerNotes || "",
      termsAndConditions: order.termsAndConditions || "",
      billingAddressSnapshot: order.billingAddress || {},
      shippingAddressSnapshot: order.shippingAddress || {},
      supplyType: order.supplyType || "DOMESTIC",
      importEntryNumber: order.importEntryNumber || "",
      designatedZone: order.designatedZone || "",
      items: (order.items || []).map(itemFromOrderItem),
    });
  };

  const openEdit = async (order: SalesOrder) => {
    try {
      setLoading(true);
      const response = await axios.get<SalesOrder>(`${API_URL}/${order.id}`, { headers });
      setEditingId(order.id);
      setCameWithoutQuotation(!response.data.quotationId);
      populateOrderForm(response.data);
      setShowFormModal(true);
    } catch (error) {
      ToasterService.error(
        "Failed to load sales order",
        getErrorMessage(error, "Please refresh and try again.")
      );
    } finally {
      setLoading(false);
    }
  };

  const openConfirm = async (order: SalesOrder) => {
    setConfirmOrder(order);
    setSendNow(null);
    setConfirmWarehouseId("");
    setConfirmReady(false);
    if (!needsWarehouse(order)) return;
    try {
      const response = await axios.get<WarehouseOption[]>(WAREHOUSE_API_URL, { headers });
      const listedWarehouses = Array.isArray(response.data) ? response.data : [];
      const detailedWarehouses = await Promise.all(
        listedWarehouses.map(async (warehouse) => {
          try {
            const detail = await axios.get<WarehouseOption>(`${WAREHOUSE_API_URL}/${warehouse.id}`, {
              headers,
            });
            return { ...warehouse, ...detail.data };
          } catch {
            return { ...warehouse, active: false };
          }
        })
      );
      const activeWarehouses = detailedWarehouses.filter((warehouse) => warehouse.active === true);
      setWarehouses(activeWarehouses);
      if (activeWarehouses.length === 0) {
        ToasterService.error("No active warehouses", "Create or activate a warehouse before confirming this sales order.");
      }
    } catch (error) {
      ToasterService.error(
        "Failed to load active warehouses",
        getErrorMessage(error, "Please refresh and try again.")
      );
    }
  };

  const confirmSalesOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!confirmOrder) return;
    const warehouseNeeded = needsWarehouse(confirmOrder);
    if (warehouseNeeded && !isPositiveNumber(confirmWarehouseId)) {
      ToasterService.error("Warehouse required", "Select the warehouse that will fulfil this sales order.");
      return;
    }

    try {
      setConfirming(true);
      if (sendNow && warehouseNeeded) {
        const { data } = await axios.post<ConfirmDispatchResult<SalesOrder>>(
          `${API_URL}/${confirmOrder.id}/confirm-dispatch`,
          { warehouseId: toNumber(confirmWarehouseId), ...sendNow },
          { headers }
        );
        upsertOrder(data.order);
        setConfirmOrder(null);
        setConfirmWarehouseId("");
        // Not sent: the dispatch popup shows the draft to confirm again, or lets one be made
        if (!showConfirmDispatchResult(data)) void openDispatch(data.order);
        return;
      }
      const response = await axios.post<SalesOrder>(
        `${API_URL}/${confirmOrder.id}/confirm`,
        { warehouseId: warehouseNeeded ? toNumber(confirmWarehouseId) : null },
        { headers }
      );
      upsertOrder(response.data);
      setConfirmOrder(null);
      setConfirmWarehouseId("");
      ToasterService.success("Sales order confirmed");
    } catch (error) {
      ToasterService.error("Unable to confirm sales order", getErrorMessage(error, "Please try again."));
    } finally {
      setConfirming(false);
    }
  };

  // Cancels an order nothing was delivered from, or closes a part-delivered one short; its stock goes back
  // The customer's name as the proforma shows it
  const proformaCustomer = (order: SalesOrder) =>
    order.billingAddress?.customerName
    || customers.find((c) => Number(c.id) === Number(order.customerId))?.customerName
    || `Customer #${order.customerId}`;

  const proformaStart = (order: SalesOrder) => proformaText(order.proformaNumber ?? undefined, order.orderNumber, proformaCustomer(order),
    company?.companyName || "", customers.find((c) => Number(c.id) === Number(order.customerId))?.messageLanguage || company?.language);

  /** Issues (or reopens) the order's proforma invoice; its number stays the same each time. */
  const openProforma = async (order: SalesOrder) => {
    try {
      const response = await axios.post<SalesOrder>(`${API_URL}/${order.id}/proforma`, {}, { headers });
      upsertOrder(response.data);
      // The full order (lines and addresses) for the PDF
      const full = await axios.get<SalesOrder>(`${API_URL}/${order.id}`, { headers });
      setProforma({ ...full.data, proformaNumber: response.data.proformaNumber, proformaIssuedAt: response.data.proformaIssuedAt });
    } catch (error) {
      ToasterService.error("Unable to issue the proforma invoice", getErrorMessage(error, "Please try again."));
    }
  };

  const customerGstin = (id?: number | string) => (customers.find((c) => Number(c.id) === Number(id)) as { taxNumber?: string | null } | undefined)?.taxNumber;
  // India: the tax of the order being written, by kind
  const orderGst = showFormModal ? gstRows(gstPlaceOfSale(company, {
    shipping: buildAddress(form, "SHIPPING"), billing: buildAddress(form, "BILLING"), gstin: customerGstin(form.customerId),
    servicesOnly: form.items.length > 0 && form.items.every((i) => isServiceLine(i.itemType)),
  }), toNumber(form.taxAmount), form.items.map((i) => computeItemTotals(i).taxAmount)) : null;
  const proformaPdf = (order: SalesOrder) => createProformaPdf({ ...order, customerTaxNumber: customerGstin(order.customerId) }, company, proformaCustomer(order));

  const downloadProforma = async (order: SalesOrder) => {
    try {
      const url = URL.createObjectURL(await proformaPdf(order));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${String(order.proformaNumber || order.orderNumber).replace(/[^a-z0-9_-]+/gi, "-")}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      ToasterService.error("Failed to make the proforma PDF", getErrorMessage(error, "Please try again."));
    }
  };

  // An advance against the proforma: a receipt without invoices, kept as the customer's credit for the final invoice
  const recordAdvance = (order: SalesOrder) => {
    const params = new URLSearchParams({
      customerId: String(order.customerId),
      amount: String(order.grandTotal ?? ""),
      currency: order.currencyCode || "",
      notes: `Advance for proforma ${order.proformaNumber} (sales order ${order.orderNumber})`,
      reference: order.proformaNumber || "",
    });
    navigate(`/paymentReceipts?${params.toString()}`);
  };

  const releaseCredit = async (reason: string) => {
    if (!releasingOrder) return;
    try {
      const response = await axios.post<SalesOrder>(`${API_URL}/${releasingOrder.id}/release-credit`, { reason }, { headers });
      upsertOrder(response.data);
      setReleasingOrder(null);
      ToasterService.success(`${releasingOrder.orderNumber}: ${t("credit hold released")}`, t("The order can now be confirmed."));
    } catch (error) {
      ToasterService.error("Unable to release the credit hold", getErrorMessage(error, "Please try again."));
    }
  };

  const closeOrder = async (reason: string) => {
    if (!closingOrder) return;
    const { order, kind } = closingOrder;
    try {
      const response = await axios.post<SalesOrder>(`${API_URL}/${order.id}/${kind}`, { reason }, { headers });
      upsertOrder(response.data);
      setClosingOrder(null);
      ToasterService.success(
        `${order.orderNumber}: ${t(kind === "cancel" ? "cancelled" : "closed short")}`,
        t("The stock it still reserved is available again.")
      );
    } catch (error) {
      ToasterService.error(kind === "cancel" ? "Unable to cancel the order" : "Unable to close the order",
        getErrorMessage(error, "Please try again."));
    }
  };

  /** Loads what is left to ship on the order and the dispatches made so far. */
  const loadDispatchData = async (orderId: number) => {
    const [itemsRes, dispatchesRes] = await Promise.all([
      axios.get<DispatchableItem[]>(`${API_URL}/${orderId}/dispatchable-items`, { headers }),
      axios.get<SalesDispatch[]>(`${DISPATCH_API_URL}/dispatches`, { headers }),
    ]);
    const items = (Array.isArray(itemsRes.data) ? itemsRes.data : []).filter(
      (item) => Number(item.remainingQuantity) > 0
    );
    setDispatchableItems(items);
    setDispatchQuantities(
      Object.fromEntries(items.map((item) => [item.salesOrderItemId, String(item.remainingQuantity)]))
    );
    setOrderDispatches(
      (Array.isArray(dispatchesRes.data) ? dispatchesRes.data : []).filter(
        (dispatch) => Number(dispatch.salesOrderId) === orderId
      )
    );
  };

  const refreshOrder = async (orderId: number) => {
    try {
      const response = await axios.get<SalesOrder>(`${API_URL}/${orderId}`, { headers });
      upsertOrder(response.data);
      return response.data;
    } catch {
      return null;
    }
  };

  const openDispatch = async (order: SalesOrder) => {
    setDispatchOrder(order);
    setDispatchableItems([]);
    setOrderDispatches([]);
    setDispatchDetails(emptyDispatchDetails);
    setConfirmDispatchNow(canApprove);
    try {
      await loadDispatchData(Number(order.id));
    } catch (error) {
      ToasterService.error("Failed to load the order's dispatch details", getErrorMessage(error, "Please try again."));
    }
  };

  const closeDispatch = () => {
    setDispatchOrder(null);
    setDispatchableItems([]);
    setOrderDispatches([]);
    setDispatchQuantities({});
  };

  const confirmDispatch = async (dispatchId: number) => {
    await axios.post(`${DISPATCH_API_URL}/dispatches/${dispatchId}/confirm`, {}, { headers });
  };

  const createDispatch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dispatchOrder) return;

    const lines = dispatchableItems
      .map((item) => ({ item, quantity: Number(dispatchQuantities[item.salesOrderItemId] || 0) }))
      .filter((line) => line.quantity > 0);
    if (lines.length === 0) {
      ToasterService.error("Nothing to dispatch", "Enter a quantity for at least one item.");
      return;
    }
    const tooMuch = lines.find((line) => line.quantity > Number(line.item.remainingQuantity));
    if (tooMuch) {
      ToasterService.error(
        "Quantity too high",
        `Only ${tooMuch.item.remainingQuantity} of ${tooMuch.item.productName || "this item"} is left to dispatch.`
      );
      return;
    }

    const orderId = Number(dispatchOrder.id);
    try {
      setDispatching(true);
      const response = await axios.post<SalesDispatch>(
        `${DISPATCH_API_URL}/orders/${orderId}/dispatches`,
        {
          ...dispatchDetails,
          items: lines.map((line) => ({ salesOrderItemId: line.item.salesOrderItemId, quantity: line.quantity })),
        },
        { headers }
      );
      if (confirmDispatchNow && canApprove) {
        try {
          await confirmDispatch(response.data.id);
          ToasterService.success(`Dispatch ${response.data.dispatchNumber} confirmed`, "Delivered; it can now be invoiced.");
        } catch (error) {
          ToasterService.error(
            `Dispatch ${response.data.dispatchNumber} saved as draft`,
            getErrorMessage(error, "It could not be confirmed. Confirm it from the list below.")
          );
        }
      } else {
        ToasterService.success(`Dispatch ${response.data.dispatchNumber} created`, "Confirm it once the goods leave or the service is done.");
      }
      setDispatchDetails(emptyDispatchDetails);
      await refreshOrder(orderId);
      await loadDispatchData(orderId);
    } catch (error) {
      ToasterService.error("Unable to create dispatch", getErrorMessage(error, "Please try again."));
    } finally {
      setDispatching(false);
    }
  };

  const confirmDraftDispatch = async (dispatch: SalesDispatch) => {
    if (!dispatchOrder) return;
    try {
      setDispatching(true);
      await confirmDispatch(dispatch.id);
      ToasterService.success(`Dispatch ${dispatch.dispatchNumber} confirmed`, "Delivered; it can now be invoiced.");
      await refreshOrder(Number(dispatchOrder.id));
      await loadDispatchData(Number(dispatchOrder.id));
    } catch (error) {
      ToasterService.error("Unable to confirm dispatch", getErrorMessage(error, "Please try again."));
    } finally {
      setDispatching(false);
    }
  };

  const closeForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setCustomerOrders([]);
    setShowFormModal(false);
  };

  const confirmDelete = async () => {
    if (!deleteOrder) return;
    const orderId = Number(deleteOrder.id);

    if (!Number.isFinite(orderId) || orderId <= 0) {
      ToasterService.error("Invalid order ID");
      setDeleteOrder(null);
      return;
    }

    try {
      await axios.delete(`${API_URL}/${orderId}`, {
        headers,
        skipSessionExpiredHandling: true,
      } as any);
      setOrders((current) => current.filter((order) => Number(order.id) !== orderId));
      ToasterService.success("Sales order deleted");
    } catch (error) {
      ToasterService.error(
        "Failed to delete sales order",
        getErrorMessage(error, "Please try again.")
      );
    } finally {
      setDeleteOrder(null);
    }
  };

  const stats = useMemo(
    () => ({
      total: orders.length,
      draft: orders.filter((order) => order.status === "DRAFT").length,
      paid: orders.filter((order) => order.paid).length,
      unpaid: orders.filter((order) => !order.paid).length,
    }),
    [orders]
  );

  const customerOutstanding = useMemo(
    () => customerOrders.reduce((sum, o) => sum + Number(o.balanceAmount || 0), 0),
    [customerOrders]
  );

  // Widths that fit each column's values: together (997px) the list fits a 1366px screen without scrolling sideways,
  // and wider screens share the extra room in the same proportions
  const columns: ColumnDef<SalesOrder>[] = [
    {
      key: "orderNumber",
      label: "Order",
      minWidth: 160,
      sortable: true,
      render: (order) => (
        <div>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            {order.orderNumber || `Order #${order.id}`}
            {order.source === "PORTAL" && (
              <span className="ms-1.5 inline-flex rounded-full bg-cyan-50 px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300"
                title={t("Sent by the customer from the customer portal")}>{t("Portal")}</span>
            )}
            {order.source === "MESSAGE" && (
              <span data-from-message className="ms-1.5 inline-flex rounded-full bg-emerald-50 px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                title={t("Made from a WhatsApp message or an email")}>{order.messageChannel === "WHATSAPP" ? t("WhatsApp") : order.messageChannel === "EMAIL" ? t("Email") : t("From a message")}</span>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {order.subject || order.quotationNumber || "No subject"}
          </div>
          <OrderMadeByRule createdBy={order.createdBy} />
          <ConfirmedByRule confirmedBy={order.confirmedBy} />
          <ConfirmedOnPayment confirmedBy={order.confirmedBy} />
          <PortalConfirmedByRule confirmedBy={order.confirmedBy} />
          <HoldReleasedByRule releasedBy={order.creditReleasedBy} />
        </div>
      ),
    },
    {
      key: "customerId",
      label: "Customer",
      minWidth: 170,
      sortable: true,
      render: (order) => {
        const customer = customers.find((item) => Number(item.id) === Number(order.customerId));
        const name = customer
          ? customerOptionLabel(customer)
          : order.customerId
          ? `Customer #${order.customerId}`
          : "--";
        return order.customerId ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              navigate(
                `/customer-management?customerIds=${order.customerId}&customerName=${encodeURIComponent(
                  name
                )}`
              );
            }}
            className="max-w-[220px] truncate text-left text-sm text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            title={`${t("View")} ${name}`}
          >
            {name}
          </button>
        ) : (
          <span className="text-sm text-slate-700 dark:text-slate-300">{name}</span>
        );
      },
    },
    {
      key: "salesChannelId",
      label: "Channel",
      minWidth: 110,
      sortable: true,
      render: (order) => {
        const channel = salesChannels.find(
          (item) => Number(getSalesChannelId(item)) === Number(order.salesChannelId)
        );
        const name =
          channel?.name || (order.salesChannelId ? `Channel #${order.salesChannelId}` : "--");
        return order.salesChannelId ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              navigate(
                `/sales-channels?channelId=${order.salesChannelId}&channelName=${encodeURIComponent(
                  name
                )}`
              );
            }}
            className="max-w-[180px] truncate text-left text-sm text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            title={`${t("View")} ${name}`}
          >
            {name}
          </button>
        ) : (
          <span className="text-sm text-slate-700 dark:text-slate-300">{name}</span>
        );
      },
    },
    {
      key: "orderDate",
      label: "Order Date",
      minWidth: 110,
      sortable: true,
      render: (order) => (
        <span className="text-sm text-slate-700 dark:text-slate-300">
          {order.orderDate || "--"}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      minWidth: 125,
      sortable: true,
      render: (order) => (
        <div className="flex flex-col items-start gap-1">
          <span data-sales-status={order.status} className="rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">
            {order.status || "N/A"}
          </span>
          {order.closedAt && order.status !== "CANCELLED" && (
            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400" title={order.closeReason || undefined}>
              {t("Closed short")}
            </span>
          )}
          {order.creditHold && order.status === "DRAFT" && (
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
              title={order.creditShortfall == null ? t("Over the customer's available credit") : `${t("Over the customer's available credit by")} ${money(order.creditShortfall)}`}>
              {t("Credit hold")}{order.creditShortfall != null && <> · {money(order.creditShortfall)}</>}
            </span>
          )}
          {!order.creditHold && order.creditReleasedBy && order.status === "DRAFT" && (
            <span className="max-w-[180px] truncate text-[11px] text-emerald-700 dark:text-emerald-400" title={order.creditReleaseReason || undefined}>
              {t("Credit hold released")}
            </span>
          )}
          {order.closedAt && order.closeReason && order.status === "CANCELLED" && (
            <span className="max-w-[180px] truncate text-[11px] text-slate-500 dark:text-slate-400" title={order.closeReason}>
              {order.closeReason}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "grandTotal",
      label: "Grand Total",
      minWidth: 110,
      sortable: true,
      render: (order) => (
        <span className="font-semibold text-slate-900 dark:text-white">
          {money(order.grandTotal)}
        </span>
      ),
    },
    {
      key: "paid",
      label: "Paid",
      minWidth: 80,
      sortable: true,
      render: (order) => t(order.paid ? "Yes" : "No"),
    },
    {
      key: "actions",
      compactActions: true,
      // Two icons and the "more" button with its count
      minWidth: 132,
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (order) => (
        <>
          {order.status !== "CANCELLED" && (<button
            type="button"
            onClick={() => void openProforma(order)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
            title={t("Proforma invoice")}
            aria-label={t("Proforma invoice")}
          >
            <DocumentTextIcon className="h-4 w-4" />
          </button>)}
          {canApprove && order.status === "DRAFT" && order.creditHold && (<button
            type="button"
            onClick={() => setReleasingOrder(order)}
            className="rounded-lg p-1.5 text-rose-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
            title={t("Release credit hold")}
            aria-label={t("Release credit hold")}
          >
            <LockOpenIcon className="h-4 w-4" />
          </button>)}
          {canApprove && order.status === "DRAFT" && !order.creditHold && (<button
            type="button"
            onClick={() => openConfirm(order)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-400"
            title={t("Confirm order (reserve stock)")}
          >
            <CheckBadgeIcon className="h-4 w-4" />
          </button>)}
          {canCreate && canDispatchOrder(order) && (<button
            type="button"
            onClick={() => openDispatch(order)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-500 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
            title={t("Dispatch goods")}
          >
            <TruckIcon className="h-4 w-4" />
          </button>)}
          {!["DRAFT", "CANCELLED"].includes(order.status || "DRAFT") && (<button
            type="button"
            onClick={() => setProofOrder(order)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-green-50 hover:text-green-600 dark:text-slate-500 dark:hover:bg-green-950/40 dark:hover:text-green-400"
            title={tp("Proof of delivery")}
            aria-label={tp("Proof of delivery")}
          >
            <ProofIcon className="h-4 w-4" />
          </button>)}
          {canApprove && canCancelOrder(order) && (<button
            type="button"
            onClick={() => setClosingOrder({ order, kind: "cancel" })}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title={t("Cancel order")}
            aria-label={t("Cancel order")}
          >
            <XCircleIcon className="h-4 w-4" />
          </button>)}
          {canApprove && canCloseShort(order) && (<button
            type="button"
            onClick={() => setClosingOrder({ order, kind: "close" })}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-amber-50 hover:text-amber-600 dark:text-slate-500 dark:hover:bg-amber-950/40 dark:hover:text-amber-400"
            title={t("Close short")}
            aria-label={t("Close short")}
          >
            <ArchiveBoxXMarkIcon className="h-4 w-4" />
          </button>)}
          {canUpdate && EDITABLE_STATUSES.includes(order.status || "DRAFT") && (<button
            type="button"
            onClick={() => openEdit(order)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
            title={t("Edit")}
          >
            <PencilSquareIcon className="h-4 w-4" />
          </button>)}
          {canDelete && DELETABLE_STATUSES.includes(order.status || "DRAFT") && (<button
            type="button"
            onClick={() => setDeleteOrder(order)}
            className="sales-delete-action rounded-lg p-1.5 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title={t("Delete")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>)}
        </>
      ),
    },
  ];

  // ✅ Dark variants added to the shared class strings used inside the Items tab.
  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-cyan-500";
  const readOnlyClass =
    "w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
  const miniLabelClass =
    "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

  return (
    <>
      <PageMeta title={t("Sales Orders")} description="Manage sales orders" />
      <PageBreadcrumb
        pageTitle="Sales Orders"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ShortPathMenu items={[
              { label: quickOrderLabel(), onClick: () => setQuickOrderOpen(true) },
              { label: confirmOnPaymentLabel(), onClick: () => setOnPaymentOpen(true) },
              { label: holdReleaseLabel(), onClick: () => setHoldReleaseOpen(true) },
              { label: portalAutoConfirmLabel(), onClick: () => setPortalConfirmOpen(true) },
              { label: confirmDispatchLabel(), onClick: () => setConfirmDispatchOpen(true) },
            ]} />
            <AddButton short onClick={openCreate} label={t("Add Order")} />
          </div>
        }
      />
      <QuickOrder open={quickOrderOpen} canChange={canApprove} onClose={() => setQuickOrderOpen(false)}
        onOpenOrder={(id) => { setQuickOrderOpen(false); setOnlyOrderId(id); }} />
      <ConfirmDispatch open={confirmDispatchOpen} canChange={canApprove} onClose={() => setConfirmDispatchOpen(false)} />
      <ConfirmOnPayment open={onPaymentOpen} canChange={canApprove} onClose={() => setOnPaymentOpen(false)}
        onOpenOrder={(id) => { setOnPaymentOpen(false); setOnlyOrderId(id); }} />
      <HoldRelease open={holdReleaseOpen} canChange={canApprove} onClose={() => setHoldReleaseOpen(false)}
        onOpenOrder={(id) => { setHoldReleaseOpen(false); setOnlyOrderId(id); }} />
      <PortalAutoConfirm open={portalConfirmOpen} canChange={canApprove} onClose={() => setPortalConfirmOpen(false)}
        onOpenOrder={(id) => { setPortalConfirmOpen(false); setOnlyOrderId(id); }} />

      <div className="w-full max-w-none space-y-6 px-0 py-8">
        <DispatchOrder onOpen={setOnlyOrderId} version={dispatchVersion} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard label={t("Orders")} value={stats.total} icon={<ShoppingCartIcon />} />
          <StatsCard
            label={t("Draft")}
            value={stats.draft}
            gradient="from-orange-50 to-yellow-50"
            borderColor="border-orange-100"
            labelColor="text-orange-600"
            icon={<CalendarDaysIcon />}
          />
          <StatsCard
            label={t("Paid")}
            value={stats.paid}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
            icon={<CheckCircleIcon />}
          />
          <StatsCard
            label={t("Unpaid")}
            value={stats.unpaid}
            gradient="from-purple-50 to-pink-50"
            borderColor="border-purple-100"
            labelColor="text-purple-600"
            icon={<BanknotesIcon />}
          />
        </div>

        {onlyOrderId !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-800 dark:border-cyan-900/70 dark:bg-cyan-950/30 dark:text-cyan-200">
            <span>{orders.find((order) => order.id === onlyOrderId)?.orderNumber ?? t("No sales orders found")}</span>
            <button type="button" onClick={() => setOnlyOrderId(null)} className="font-semibold underline underline-offset-2">{t("Show all orders")}</button>
          </div>
        )}
        {onlyOrderId === null && convertedQuotationId > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200">
            <span>{t("Showing the sales order created from quotation")} {convertedQuotationNumber || `#${convertedQuotationId}`}.</span>
            <button type="button" onClick={() => navigate("/sales-orders")} className="font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-100">
              {t("Show all orders")}
            </button>
          </div>
        )}

        {onlyOrderId === null && !convertedQuotationId && <CardNotice card={card} rows={displayedOrders} loading={loading} />}
        <ReusableTable
          data={displayedOrders}
          loadError={listError}
          onRetry={fetchOrders}
          columns={columns}
          loading={loading}
          pageSize={PAGE_SIZE}
          defaultSortKey="orderDate"
          defaultSortOrder="desc"
          toolbar={orders.some((o) => o.source === "PORTAL") || sourceFilter ? (
            <select aria-label={t("Where the orders came from")} value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-200">
              <option value="">{t("All orders")}</option>
              <option value="PORTAL">{t("From the customer portal")}</option>
              <option value="PORTAL_DRAFT">{t("From the portal, to confirm")}</option>
            </select>
          ) : undefined}
          rowDetailsExtra={(o) => <CustomFieldsPanel record="SALES_ORDER" id={o.id} />}
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <ShoppingCartIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
              <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">
                {t("No sales orders found")}
              </p>
              {canCreate && (<button
                type="button"
                onClick={openCreate}
                className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {t("Create your first sales order")}
              </button>)}
            </div>
          }
        />
      </div>

      <PaginatedPopup
        isOpen={showFormModal}
        title={t(editingId ? "Edit Sales Order" : "Create Sales Order")}
        subtitle={
          editingId
            ? `Status: ${form.status || "DRAFT"} — status changes are managed elsewhere, not from this form`
            : "Start from a quotation — its customer and items carry over automatically"
        }
        onClose={closeForm}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel={t(editingId ? "Update Sales Order" : "Create Sales Order")}
        maxWidthClassName="max-w-5xl"
        tabs={[
          {
            label: "Quotation",
            fields: [
              ...(editingId
                ? [
                    <FloatingInput
                      key="orderNumber"
                      label={t("Order Number")}
                      name="orderNumber"
                      value={form.orderNumber}
                      onChange={handleChange}
                      disabled
                    />,
                  ]
                : []),
              <FloatingSelect
                key="quotationId"
                label={t("Quotation")}
                name="quotationId"
                value={form.quotationId}
                onChange={handleChange}
                emptyOptionLabel=""
                options={quotations
                  // A quotation becomes one order, once accepted: offer those still free, and this order's own
                  .filter((quotation) =>
                    String(getQuotationId(quotation)) === form.quotationId ||
                    (quotation.status === "ACCEPTED" && !quotation.convertedSalesOrderId))
                  .map((quotation) => {
                    const id = getQuotationId(quotation);
                    return {
                      id: String(id),
                      name: `${quotation.quoteNumber || quotation.quotationNumber || `Quotation #${id}`}`,
                    };
                  })
                  .filter((quotation) => Number(quotation.id) > 0)}
                required={!withoutQuotation}
              />,
              <FloatingInput
                key="quotationVersionNo"
                label={t("Quotation Version")}
                name="quotationVersionNo"
                type="number"
                value={form.quotationVersionNo}
                onChange={handleChange}
                disabled
              />,
              <FloatingDateRangePicker
                key="quotationDates"
                label={t("Quotation Date Range")}
                startDate={toDateValue(form.quotationDate)}
                endDate={toDateValue(form.quotationValidUntil)}
                onChange={([start, end]) =>
                  setForm((current) => ({
                    ...current,
                    quotationDate: toInputDateValue(start),
                    quotationValidUntil: toInputDateValue(end),
                  }))
                }
                placeholder=""
              />,
              <FloatingSelect
                key="customerId"
                label={t("Customer")}
                name="customerId"
                value={form.customerId}
                onChange={handleChange}
                emptyOptionLabel=""
                disabled={isPositiveNumber(form.quotationId)}
                options={customers.map((customer) => ({
                  id: String(customer.id),
                  name: customerOptionLabel(customer),
                }))}
                required
              />,
              ...(directOrder
                ? [<p key="directHint" className="md:col-span-2 -mt-2 text-xs text-slate-500 dark:text-slate-400">{directWords.hint()}</p>]
                : []),
              <CustomerStandingWarning key="customerStanding" customerId={form.customerId} className="md:col-span-2 -mt-2" />,
              <CreditGradeWarning key="creditGrade" customerId={form.customerId} className="md:col-span-2 -mt-2" />,
              ...(isPositiveNumber(form.quotationId)
                ? [
                    <p
                      key="customerLockedHint"
                      className="md:col-span-2 -mt-2 text-xs text-slate-400 dark:text-slate-500"
                    >
                      {t("Customer follows the selected quotation. Clear the Quotation above to pick a different customer.")}
                    </p>,
                  ]
                : []),

              ...(customerOrders.length > 0
                ? [
                    <div
                      key="customerOrdersPanel"
                      className="md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/60"
                    >
                      <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                        {t("Existing orders for this customer")}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {customerOrders.length} order(s) · Outstanding balance{" "}
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {money(customerOutstanding)}
                        </span>
                      </div>
                    </div>,
                  ]
                : []),

              <div key="creditCheckBanner" className="md:col-span-2">
                {creditCheck.status === "checking" && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {t("Checking available credit for this customer…")}
                  </div>
                )}
                {creditCheck.status === "ok" && (
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                    {creditCheck.availableCredit == null ? t("Credit check passed.")
                      : <>{t("Credit check passed —")} {money(creditCheck.availableCredit)} available against this order.</>}
                  </div>
                )}
                {creditCheck.status === "insufficient" && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                    <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {creditCheck.availableCredit == null ? t("This order is over the customer's available credit")
                        : <>{t("Insufficient credit for this customer. Available:")}{" "}
                          {money(creditCheck.availableCredit)}, {t("this order requires")} {money(form.grandTotal)}</>}. {t("It will be saved on credit hold: it can't be confirmed until someone with approval rights, other than you, releases the hold.")}
                    </span>
                  </div>
                )}
                {creditCheck.status === "error" && (
                  <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                    Could not verify credit automatically ({creditCheck.message}). If the order is over the
                    customer's credit it is saved on credit hold.
                  </div>
                )}
              </div>,
            ],
          },
          {
            label: "Order Details",
            fields: [
              // The type (product / service / both) is worked out from the lines by the server
              <FloatingDateRangePicker
                key="orderDate"
                label={t("Order Date")}
                startDate={toDateValue(form.orderDate)}
                endDate={toDateValue(form.orderDate)}
                onChange={([start, end]) =>
                  setForm((current) => ({
                    ...current,
                    orderDate: toInputDateValue(end || start),
                  }))
                }
                placeholder=""
                required
                singleSelection
              />,
              <FloatingDateRangePicker
                key="dueDate"
                label={t("Due Date")}
                startDate={toDateValue(form.dueDate)}
                endDate={toDateValue(form.dueDate)}
                onChange={([start, end]) =>
                  setForm((current) => ({
                    ...current,
                    dueDate: toInputDateValue(end || start),
                  }))
                }
                placeholder=""
                singleSelection
              />,
              <FloatingSelect
                key="salesChannelId"
                label={t("Sales Channel")}
                name="salesChannelId"
                value={form.salesChannelId}
                onChange={handleChange}
                emptyOptionLabel=""
                options={salesChannels
                  .map((channel) => {
                    const id = getSalesChannelId(channel);
                    return {
                      id: String(id),
                      name: `${channel.name || `Channel #${id}`}${
                        channel.channelType ? ` (${channel.channelType})` : ""
                      }`,
                    };
                  })
                  .filter((channel) => Number(channel.id) > 0)}
                required={!withoutQuotation}
              />,
              <FloatingSelect
                key="salesPersonId"
                label={t("Sales Person")}
                name="salesPersonId"
                value={form.salesPersonId}
                onChange={handleChange}
                emptyOptionLabel=""
                options={salesPersons
                  .map((person) => {
                    const id = getSalesPersonId(person);
                    return {
                      id: String(id),
                      name: `${person.name || `Person #${id}`}${
                        person.code ? ` (${person.code})` : ""
                      }`,
                    };
                  })
                  .filter((person) => Number(person.id) > 0)}
                required={!withoutQuotation}
              />,
              <FloatingInput
                key="subject"
                label={t("Subject")}
                name="subject"
                value={form.subject}
                onChange={handleChange}
              />,
              <FloatingInput
                key="customerReference"
                label={t("Customer PO number")}
                name="customerReference"
                value={form.customerReference}
                onChange={handleChange}
              />,
              <FloatingInput
                key="email"
                label={t("Email (from customer/quotation)")}
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                disabled
              />,
              <FloatingInput
                key="currencyCode"
                label={t("Currency Code (from customer)")}
                name="currencyCode"
                value={form.currencyCode}
                onChange={handleChange}
                disabled
              />,
            ],
          },
          {
            label: "Items",
            fields: [
              <div key="itemsList" className="md:col-span-2 space-y-3">
                {directOrder && (
                  <DirectOrderItems customerId={form.customerId} currency={form.currencyCode} date={form.orderDate} lines={form.items} pricedFor={pricedFor}
                    onAdd={addDirect}
                    onAmount={(key, quantity, unit) => setForm((current) => ({ ...current, items: current.items.map((i) => (i.key === key ? { ...i, quantity: String(quantity), uom: unit } : i)) }))}
                    onPrices={(prices, key) => {
                      setForm((current) => ({ ...current, items: current.items.map((i) => (i.key in prices ? { ...i, unitPrice: String(prices[i.key] ?? 0) } : i)) }));
                      setPricedFor(key);
                    }} />
                )}
                {directOrder && form.customerId && <ItemSuggestions lines={suggestFor} onAdd={addSuggested} />}
                {form.items.length === 0 ? directOrder ? null : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                    {t("Select a quotation on the Quotation tab to load its items here. Items are inherited from the quotation and cannot be swapped out — change the quotation instead.")}
                  </div>
                ) : (
                  form.items.map((item, index) => {
                    const lineTotals = computeItemTotals(item);
                    return (
                      <div
                        key={item.key}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {t("Item")} {index + 1}
                            </span>
                            {!directOrder && (
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {t("Quotation item #")}{item.quotationItemId}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(index)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            title={t("Remove item from this order")}
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800">
                          <div>
                            <div className="text-sm font-medium text-slate-900 dark:text-white">
                              {item.productName ||
                                item.productCode ||
                                `Product #${item.productId}`}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {item.uom ? `${item.uom} · ` : ""}
                              Qty {item.quantity} × {money(item.unitPrice)}
                              {item.taxRate ? ` · Tax ${item.taxRate}%` : ""}
                            </div>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {money(lineTotals.lineTotal)}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className={miniLabelClass}>{t("Quantity")}</label>
                            <input
                              name="quantity"
                              type="number"
                              className={inputClass}
                              value={item.quantity}
                              onChange={handleItemInputChange(index)}
                            />
                          </div>
                          <div>
                            <label className={miniLabelClass}>
                              {directOrder ? directWords.unitPrice() : t("Unit Price (from quotation)")}
                            </label>
                            <input className={readOnlyClass} value={item.unitPrice} readOnly />
                          </div>

                          <div>
                            <label className={miniLabelClass}>{t("Discount %")}</label>
                            <input
                              name="discountPercentage"
                              type="number"
                              className={inputClass}
                              value={item.discountPercentage}
                              onChange={handleItemInputChange(index)}
                            />
                          </div>
                          <div>
                            <label className={miniLabelClass}>{t("Discount Amount")}</label>
                            <input
                              name="discountAmount"
                              type="number"
                              className={inputClass}
                              value={item.discountAmount}
                              onChange={handleItemInputChange(index)}
                            />
                          </div>

                          <div>
                            <label className={miniLabelClass}>{t("Additional Discount")}</label>
                            <input
                              name="additionalDiscount"
                              type="number"
                              className={inputClass}
                              value={item.additionalDiscount}
                              onChange={handleItemInputChange(index)}
                            />
                          </div>
                          <div>
                            <label className={miniLabelClass}>{t("Tax Rate")}</label>
                            <input
                              name="taxRate"
                              type="number"
                              className={inputClass}
                              value={form.supplyType !== "DOMESTIC" ? "0" : item.taxRate}
                              disabled={form.supplyType !== "DOMESTIC"}
                              title={form.supplyType !== "DOMESTIC" ? t("No VAT: this order is an export, re-export or designated-zone sale") : undefined}
                              onChange={handleItemInputChange(index)}
                            />
                          </div>

                          <div>
                            <label className={miniLabelClass}>{t("Tax Code")}</label>
                            <input
                              name="taxCode"
                              className={inputClass}
                              value={item.taxCode}
                              onChange={handleItemInputChange(index)}
                            />
                          </div>
                          <div>
                            <label className={miniLabelClass}>{t("UOM")}</label>
                            <input className={readOnlyClass} value={item.uom} readOnly />
                          </div>

                          <div className="sm:col-span-2">
                            <label className={miniLabelClass}>{t("Remarks")}</label>
                            <input
                              name="remarks"
                              className={inputClass}
                              value={item.remarks}
                              onChange={handleItemInputChange(index)}
                            />
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800">
                            <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                              {t("Gross")}
                            </div>
                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                              {money(lineTotals.grossAmount)}
                            </div>
                          </div>
                          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800">
                            <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                              {t("Taxable")}
                            </div>
                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                              {money(lineTotals.taxableAmount)}
                            </div>
                          </div>
                          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800">
                            <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                              {t("Tax")}
                            </div>
                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                              {money(lineTotals.taxAmount)}
                            </div>
                          </div>
                          <div className="rounded-lg bg-cyan-50 px-2.5 py-1.5 text-xs dark:bg-cyan-950/40">
                            <div className="text-[10px] uppercase tracking-[0.1em] text-cyan-600 dark:text-cyan-400">
                              {t("Line Total")}
                            </div>
                            <div className="font-semibold text-cyan-800 dark:text-cyan-300">
                              {money(lineTotals.lineTotal)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}

                {!directOrder && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t("Items are inherited from the selected quotation. To change which products appear on this order, change the quotation — not the rows below.")}
                  </p>
                )}
              </div>,

              <div
                key="itemTotalsSummary"
                className="md:col-span-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/60"
              >
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  {t("Order totals (summed from all items above)")}
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                      {t("Sub Total")}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {money(form.subTotal)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                      Discount ({form.discountPercentage || 0}%)
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {money(toNumber(form.discountAmount) + toNumber(form.additionalDiscount))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                      {t("Tax")}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {money(form.taxAmount)}
                    </div>
                    {orderGst?.map(([label, value]) => <div key={label} className="text-[10px] text-slate-500 dark:text-slate-400">{label} {money(value)}</div>)}
                  </div>
                  <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-2.5 dark:border-cyan-800 dark:bg-cyan-950/40">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-cyan-600 dark:text-cyan-400">
                      {t("Grand Total")}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-cyan-800 dark:text-cyan-300">
                      {money(form.grandTotal)}
                    </div>
                  </div>
                </div>
              </div>,
            ],
          },
          {
            label: "Payment",
            fields: [
              <FloatingInput
                key="paymentTerms"
                label={t("Payment Terms")}
                name="paymentTerms"
                value={form.paymentTerms}
                onChange={handleChange}
              />,
              <FloatingInput
                key="creditDays"
                label={t("Credit Days")}
                name="creditDays"
                type="number"
                value={form.creditDays}
                onChange={handleChange}
              />,
              <FloatingSelect
                key="paid"
                label={t("Paid")}
                name="paid"
                value={form.paid}
                onChange={handleChange}
                includeEmptyOption={false}
                options={[
                  { id: "true", name: "Yes — fully paid" },
                  { id: "false", name: "No — unpaid" },
                ]}
              />,
              <div
                key="settlementNote"
                className="md:col-span-2 text-xs text-slate-500 dark:text-slate-400"
              >
                {t("Paid Amount and Balance Amount follow this setting automatically. True partial payments would need a real payment-status field from backend rather than a strict yes/no flag.")}
              </div>,
              <FloatingInput
                key="paidAmount"
                label={t("Paid Amount")}
                name="paidAmount"
                type="number"
                value={form.paidAmount}
                onChange={handleChange}
                disabled
              />,
              <FloatingInput
                key="balanceAmount"
                label={t("Balance Amount")}
                name="balanceAmount"
                type="number"
                value={form.balanceAmount}
                onChange={handleChange}
                disabled
              />,
            ],
          },
          {
            label: "VAT & export",
            fields: [
              <FloatingSelect
                key="supplyType"
                label={t("Where the goods go")}
                name="supplyType"
                value={form.supplyType}
                onChange={handleChange}
                includeEmptyOption={false}
                options={SUPPLY_OPTIONS.map((o) => ({ id: o.id, name: t(o.name) }))}
              />,
              ...(form.supplyType === "RE_EXPORT" ? [
                <FloatingInput
                  key="importEntryNumber"
                  label={t("Import customs entry (bill of entry) no.")}
                  name="importEntryNumber"
                  value={form.importEntryNumber}
                  onChange={handleChange}
                />,
              ] : []),
              ...(form.supplyType === "DESIGNATED_ZONE" ? [
                <FloatingInput
                  key="designatedZone"
                  label={t("Designated zone")}
                  name="designatedZone"
                  value={form.designatedZone}
                  onChange={handleChange}
                />,
              ] : []),
              <p key="supplyHint" className="md:col-span-2 text-xs text-slate-500 dark:text-slate-400">
                {t(form.supplyType === "DOMESTIC"
                  ? "Each line's VAT applies."
                  : form.supplyType === "DESIGNATED_ZONE"
                    ? "Goods sold into a designated zone and staying there are outside the scope of VAT: no VAT on any line."
                    : "Zero-rated: no VAT on any line. Fill in the shipping address abroad (with its country), and record the proof of exit on the invoice within 90 days.")}
              </p>,
            ],
          },
          {
            label: "Addresses",
            fields: [
              <p
                key="addressesHint"
                className="md:col-span-2 text-xs text-slate-500 dark:text-slate-400"
              >
                {t("Both addresses belong to the customer — Billing is where the invoice is addressed, Shipping is where goods/services are delivered. Neither is your company's own address.")}
              </p>,
              <FloatingInput
                key="billingAddressLine1"
                label={t("Billing Address")}
                name="billingAddressLine1"
                value={form.billingAddressLine1}
                onChange={handleChange}
              />,
              <FloatingInput
                key="shippingAddressLine1"
                label={t("Shipping Address")}
                name="shippingAddressLine1"
                value={form.shippingAddressLine1}
                onChange={handleChange}
              />,
              <FloatingInput
                key="billingAddressLine2"
                label={t("Billing Address Line 2")}
                name="billingAddressLine2"
                value={form.billingAddressLine2}
                onChange={handleChange}
              />,
              <FloatingInput
                key="shippingAddressLine2"
                label={t("Shipping Address Line 2")}
                name="shippingAddressLine2"
                value={form.shippingAddressLine2}
                onChange={handleChange}
              />,
              <FloatingInput
                key="billingStreet"
                label={t("Billing Street")}
                name="billingStreet"
                value={form.billingStreet}
                onChange={handleChange}
              />,
              <FloatingInput
                key="shippingStreet"
                label={t("Shipping Street")}
                name="shippingStreet"
                value={form.shippingStreet}
                onChange={handleChange}
              />,
              <FloatingInput
                key="billingCity"
                label={t("Billing City")}
                name="billingCity"
                value={form.billingCity}
                onChange={handleChange}
              />,
              <FloatingInput
                key="shippingCity"
                label={t("Shipping City")}
                name="shippingCity"
                value={form.shippingCity}
                onChange={handleChange}
              />,
              <FloatingInput
                key="billingState"
                label={t("Billing State")}
                name="billingState"
                value={form.billingState}
                onChange={handleChange}
              />,
              <FloatingInput
                key="shippingState"
                label={t("Shipping State")}
                name="shippingState"
                value={form.shippingState}
                onChange={handleChange}
              />,
              <FloatingInput
                key="billingCountry"
                label={t("Billing Country")}
                name="billingCountry"
                value={form.billingCountry}
                onChange={handleChange}
              />,
              <FloatingInput
                key="shippingCountry"
                label={t("Shipping Country")}
                name="shippingCountry"
                value={form.shippingCountry}
                onChange={handleChange}
              />,
              <FloatingInput
                key="billingPostalCode"
                label={t("Billing Postal Code")}
                name="billingPostalCode"
                value={form.billingPostalCode}
                onChange={handleChange}
              />,
              <FloatingInput
                key="shippingPostalCode"
                label={t("Shipping Postal Code")}
                name="shippingPostalCode"
                value={form.shippingPostalCode}
                onChange={handleChange}
              />,
            ],
          },
          {
            label: "Notes",
            fields: [
              <FloatingTextarea
                key="remarks"
                label={t("Remarks")}
                name="remarks"
                value={form.remarks}
                onChange={handleChange}
                rows={3}
              />,
              <FloatingTextarea
                key="termsAndConditions"
                label={t("Terms and Conditions")}
                name="termsAndConditions"
                value={form.termsAndConditions}
                onChange={handleChange}
                rows={3}
              />,
              <FloatingTextarea
                key="internalNotes"
                label={t("Internal Notes")}
                name="internalNotes"
                value={form.internalNotes}
                onChange={handleChange}
                rows={3}
              />,
              <FloatingTextarea
                key="customerNotes"
                label={t("Customer Notes")}
                name="customerNotes"
                value={form.customerNotes}
                onChange={handleChange}
                rows={3}
              />,
            ],
          },
        ]}
      />

      {proofOrder && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center"
          onClick={() => setProofOrder(null)}>
          <div data-overlay-panel role="dialog" aria-modal="true" aria-label={tp("Proof of delivery")}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-5 dark:bg-gray-900" onClick={(e) => e.stopPropagation()}>
            <DrawerHeader title={tp("Proof of delivery")} subtitle={proofOrder.orderNumber} onClose={() => setProofOrder(null)} />
            <ProofOfDelivery query={{ salesOrderId: proofOrder.id }} showEmpty />
          </div>
        </div>
      )}

      {closingOrder && (
        <CloseOrderDialog
          title={closingOrder.kind === "cancel" ? t("Cancel sales order") : t("Close sales order short")}
          subtitle={closingOrder.kind === "cancel"
            ? `${closingOrder.order.orderNumber}: ${t("nothing will be dispatched, and its reserved stock is released.")}`
            : `${closingOrder.order.orderNumber}: ${t("what wasn't dispatched won't be; what was delivered stays invoiceable.")}`}
          submitLabel={closingOrder.kind === "cancel" ? t("Cancel order") : t("Close short")}
          onSubmit={closeOrder}
          onClose={() => setClosingOrder(null)}
        />
      )}

      <PaginatedPopup
        isOpen={!!proforma && !proformaEmailing}
        title={`${t("Proforma invoice")} ${proforma?.proformaNumber ?? ""}`}
        subtitle={proforma ? `${t("Sales order")} ${proforma.orderNumber} · ${proformaCustomer(proforma)} · ${money(proforma.grandTotal)} ${proforma.currencyCode || ""}` : ""}
        onClose={() => setProforma(null)}
        maxWidthClassName="max-w-lg"
        content={proforma ? (
          <div className="space-y-3 px-4 py-4 sm:px-5">
            <p className="text-xs text-slate-600 dark:text-gray-300">
              {t("For the customer to pay in advance, open a letter of credit or clear customs. It is not a tax invoice: nothing is posted and nothing is e-invoiced. Printing it again keeps the same number.")}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void downloadProforma(proforma)}
                className="rounded-lg bg-cyan-600 px-3 py-2 text-sm font-medium text-white hover:bg-cyan-700">{t("Download PDF")}</button>
              <button type="button" onClick={() => setProformaEmailing(true)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-200">{t("Email to customer")}</button>
              <button type="button" onClick={() => recordAdvance(proforma)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-200">{t("Record advance")}</button>
            </div>
            <p className="text-[11px] text-slate-500">
              {t("Record advance opens Payment Receipts for this customer: the money is kept as their credit and applied to the tax invoice when it is issued.")}
            </p>
          </div>
        ) : null}
      />

      {proforma && proformaEmailing && (
        <DocumentEmailDialog
          documentLabel="Proforma invoice"
          number={proforma.proformaNumber || proforma.orderNumber}
          endpoint={`${API_URL}/${proforma.id}/proforma`}
          recipient="customer"
          defaultTo={proforma.email || customers.find((c) => Number(c.id) === Number(proforma.customerId))?.email || ""}
          defaultSubject={proformaStart(proforma).subject}
          defaultMessage={proformaStart(proforma).message}
          markSent={false}
          getPdf={() => proformaPdf(proforma)}
          onClose={() => setProformaEmailing(false)}
          onSent={() => setProformaEmailing(false)}
        />
      )}

      {releasingOrder && (
        <CloseOrderDialog
          title={t("Release credit hold")}
          subtitle={`${releasingOrder.orderNumber} ${t("would go over the customer's available credit by")} ${money(releasingOrder.creditShortfall)}. ${t("Releasing lets the order be confirmed; it is recorded with your reason.")}`}
          submitLabel={t("Release hold")}
          note={<div className="space-y-2"><ApprovalAdvice kind="credit" id={releasingOrder.id} /><CreditHoldAdvice<SalesOrder> id={releasingOrder.id} onSplit={(order, rest) => {
            if (rest) upsertOrder(rest);
            upsertOrder(order);
            setReleasingOrder(null);
          }} /></div>}
          onSubmit={releaseCredit}
          onClose={() => setReleasingOrder(null)}
        />
      )}

      <PaginatedPopup
        isOpen={!!confirmOrder}
        title={t("Confirm Sales Order")}
        subtitle={needsWarehouse(confirmOrder)
          ? `Select the fulfilment warehouse for ${confirmOrder?.orderNumber || "this sales order"}.`
          : `Confirm ${confirmOrder?.orderNumber || "this sales order"}.`}
        onClose={() => {
          setConfirmOrder(null);
          setConfirmWarehouseId("");
        }}
        onSubmit={confirmSalesOrder}
        submitLabel={sendNow ? confirmAndSendLabel() : t("Confirm Order")}
        submitting={confirming}
        canSubmit={!needsWarehouse(confirmOrder) || confirmReady}
        maxWidthClassName="max-w-lg"
        fields={!needsWarehouse(confirmOrder) ? [
          <p key="no-warehouse" className="text-sm text-gray-600 dark:text-gray-300">
            {t("This order has only services, so no stock is reserved and no warehouse is needed.")}
          </p>,
          ...(confirmOrder ? [<div key="checks" className="col-span-full"><OrderChecks orderId={confirmOrder.id} /></div>] : []),
        ] : [
          // col-span-full: a global popup rule narrows md:col-span-2 wrappers holding one input
          <div key="warehouseId" className="col-span-full">
            <ConfirmWarehousePicker
              orderId={confirmOrder!.id}
              headers={headers}
              warehouses={warehouses.filter((warehouse) => warehouse.active === true)}
              value={confirmWarehouseId}
              onChange={setConfirmWarehouseId}
              onReadyChange={setConfirmReady}
            />
          </div>,
          <div key="sendNow" className="col-span-full"><SendNowChoice orderId={confirmOrder!.id} warehouseId={toNumber(confirmWarehouseId) || null} value={sendNow} onChange={setSendNow} /></div>,
          <div key="checks" className="col-span-full"><OrderChecks orderId={confirmOrder!.id} /></div>,
        ]}
      />

      <PaginatedPopup
        isOpen={!!dispatchOrder}
        title={t("Dispatch Goods")}
        subtitle={`Ship items of ${dispatchOrder?.orderNumber || "this sales order"}. A confirmed dispatch issues the stock and is ready to invoice.`}
        onClose={closeDispatch}
        maxWidthClassName="max-w-3xl"
        content={
          <form onSubmit={createDispatch} noValidate className="flex flex-col">
            <div className="space-y-5 px-4 py-4 sm:px-5">
              {orderDispatches.length > 0 && (
                <section>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{t("Dispatches so far")}</h4>
                  <div className="overflow-x-auto rounded-lg border border-gray-200">
                    <table className="sales-action-table min-w-full text-sm">
                      <thead className="bg-gray-50 text-left text-xs text-gray-500 dark:bg-slate-800">
                        <tr>
                          <th className="px-3 py-2 font-medium">{t("Dispatch")}</th>
                          <th className="px-3 py-2 font-medium">{t("Date")}</th>
                          <th className="px-3 py-2 font-medium">{t("Items")}</th>
                          <th className="px-3 py-2 font-medium">{t("Status")}</th>
                          <th className="px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {orderDispatches.map((dispatch) => (
                          <tr key={dispatch.id}>
                            <td className="px-3 py-2 font-medium text-gray-900">{dispatch.dispatchNumber}</td>
                            <td className="px-3 py-2 text-gray-500">{dispatch.dispatchDate}</td>
                            <td className="px-3 py-2 text-gray-500">
                              {(dispatch.items || [])
                                .map((item) => `${item.productName || `Item #${item.salesOrderItemId}`} × ${item.quantity}`)
                                .join(", ")}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                  dispatch.status === "CONFIRMED"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                    : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                }`}
                              >
                                {dispatch.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              {dispatch.status === "DRAFT" && canApprove && (
                                <button
                                  type="button"
                                  disabled={dispatching}
                                  onClick={() => confirmDraftDispatch(dispatch)}
                                  className="rounded-lg border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-60 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                                >
                                  {t("Confirm")}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {dispatchOrder && <ProofOfDelivery className="mt-3" query={{ salesOrderId: dispatchOrder.id }} />}
                </section>
              )}

              <section>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{t("New dispatch")}</h4>
                {dispatchableItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-200 px-3 py-4 text-sm text-gray-500">
                    {orderDispatches.some((dispatch) => dispatch.status === "DRAFT")
                      ? "Everything left is already on a draft dispatch. Confirm it above once the goods leave."
                      : "Nothing is left to dispatch on this order."}
                  </p>
                ) : (
                  <>
                  {dispatchableItems.some((item) => isServiceLine(item.itemType)) && (
                    <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
                      {t("Services take no stock: confirming their dispatch marks them delivered, ready to invoice.")}
                    </p>
                  )}
                  <div className="overflow-x-auto rounded-lg border border-gray-200">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-50 text-left text-xs text-gray-500 dark:bg-slate-800">
                        <tr>
                          <th className="px-3 py-2 font-medium">{t("Item")}</th>
                          <th className="px-3 py-2 text-right font-medium">{t("Ordered")}</th>
                          <th className="px-3 py-2 text-right font-medium">{t("Dispatched")}</th>
                          <th className="px-3 py-2 text-right font-medium">{t("Left")}</th>
                          <th className="px-3 py-2 text-right font-medium">{t("Dispatch now")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {dispatchableItems.map((item) => (
                          <tr key={item.salesOrderItemId}>
                            <td className="px-3 py-2 text-gray-900">
                              {item.productName || `Product #${item.productId}`}
                              {item.productCode && <span className="ml-1 text-xs text-gray-500">{item.productCode}</span>}
                              {isServiceLine(item.itemType) && (
                                <span className="ml-2 rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-950/40 dark:text-violet-300">
                                  {t("Service")}
                                </span>
                              )}
                              {dispatchBatches[item.salesOrderItemId] && (
                                <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
                                  {tb("Batches")}: {dispatchBatches[item.salesOrderItemId].picks.map(pickLabel).join(", ") || "—"}
                                  {dispatchBatches[item.salesOrderItemId].shortBy > 0 && (
                                    <span className="ml-1 text-amber-600">
                                      · {tb("{count} more than the unexpired batches hold", { count: dispatchBatches[item.salesOrderItemId].shortBy })}
                                    </span>
                                  )}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-500">{item.orderedQuantity}</td>
                            <td className="px-3 py-2 text-right text-gray-500">
                              {item.dispatchedQuantity}
                              {Number(item.draftQuantity) > 0 && (
                                <span className="ml-1 text-xs text-amber-600">+{item.draftQuantity} draft</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-500">{item.remainingQuantity}{item.unitCode ? ` ${item.unitCode}` : ""}</td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                max={item.remainingQuantity}
                                step="any"
                                aria-label={`Quantity of ${item.productName || "item"} to dispatch`}
                                value={dispatchQuantities[item.salesOrderItemId] ?? ""}
                                onChange={(event) =>
                                  setDispatchQuantities((current) => ({
                                    ...current,
                                    [item.salesOrderItemId]: event.target.value,
                                  }))
                                }
                                className="w-24 rounded-lg border border-gray-300 px-2 py-1 text-right text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
              </section>

              {dispatchableItems.length > 0 && (
                <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FloatingInput
                    label={t("Delivery Note / Reference")}
                    name="deliveryReference"
                    value={dispatchDetails.deliveryReference}
                    onChange={(event) => setDispatchDetails((current) => ({ ...current, deliveryReference: event.target.value }))}
                  />
                  <FloatingInput
                    label={t("Transporter")}
                    name="transporterName"
                    value={dispatchDetails.transporterName}
                    onChange={(event) => setDispatchDetails((current) => ({ ...current, transporterName: event.target.value }))}
                  />
                  <FloatingInput
                    label={t("Vehicle Number")}
                    name="vehicleNumber"
                    value={dispatchDetails.vehicleNumber}
                    onChange={(event) => setDispatchDetails((current) => ({ ...current, vehicleNumber: event.target.value }))}
                  />
                  <FloatingInput
                    label={t("Tracking Number")}
                    name="trackingNumber"
                    value={dispatchDetails.trackingNumber}
                    onChange={(event) => setDispatchDetails((current) => ({ ...current, trackingNumber: event.target.value }))}
                  />
                  <div className="md:col-span-2">
                    <FloatingTextarea
                      label={t("Remarks")}
                      name="remarks"
                      value={dispatchDetails.remarks}
                      onChange={(event) => setDispatchDetails((current) => ({ ...current, remarks: event.target.value }))}
                      rows={2}
                    />
                  </div>
                  {canApprove && (
                    <label className="flex items-center gap-2 text-sm text-gray-900 md:col-span-2">
                      <input
                        type="checkbox"
                        checked={confirmDispatchNow}
                        onChange={(event) => setConfirmDispatchNow(event.target.checked)}
                        className="h-4 w-4 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500"
                      />
                      {t("Confirm now: the goods are leaving, issue the stock and make it ready to invoice")}
                    </label>
                  )}
                </section>
              )}
            </div>

            <div className="flex flex-col justify-end gap-2 border-t border-gray-100 px-4 py-4 sm:flex-row sm:px-5">
              <button
                type="button"
                onClick={closeDispatch}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:bg-slate-800 dark:text-slate-200"
              >
                {t("Close")}
              </button>
              {dispatchableItems.length > 0 && (
                <button
                  type="submit"
                  disabled={dispatching}
                  className="rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:from-cyan-700 hover:to-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {t(dispatching ? "Saving..." : confirmDispatchNow && canApprove ? "Dispatch & Confirm" : "Create Dispatch")}
                </button>
              )}
            </div>
          </form>
        }
      />

      <DynamicPopup
        isPopupOpen={!!deleteOrder}
        setIsPopupOpen={(open) => {
          if (!open) setDeleteOrder(null);
        }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete Sales Order")}
        subText={
          deleteOrder
            ? `Are you sure you want to delete order #${deleteOrder.id}?`
            : "Are you sure?"
        }
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOrder(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
};

export default SalesOrders;
