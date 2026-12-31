import React, { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  ArrowPathIcon,
  BuildingOffice2Icon,
  CheckCircleIcon,
  ClockIcon,
  CubeIcon,
  PencilIcon,
  ShoppingBagIcon,
  TrashIcon,
  UserIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import DynamicPopup from "../../components/common/Popup";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import PaginatedPopup from "../../components/common/unpopup";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import { ListingPdfExportButton } from "../../components/common/export";
import {
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
} from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { todayIso } from "../../utils/localDate";
import { usePermissions } from "../../access/usePermissions";
import { formatDate } from "../../company/format";

import { t } from "../../i18n/i18n";
import { quantityProblem } from "../Purchase/lineNumbers";
import { codeName, overLimit, stockAt, stockText, type StockRow } from "./stockRules";
/**
 * =====================================================================================
 * A reservation names its sales order by id (made on this screen) or by order number in referenceNumber (made when the
 * order is confirmed); its customer comes from that order, its products' names from the catalogue.
 *
 * CORRECTIONS MADE:
 *   1. Added PDF export (ListingPdfExportButton) — missing entirely before,
 *      unlike every sibling module.
 *   2. Added `DRAFT` and `PARTIALLY_RESERVED` to the status type, color map,
 *      and icon map. The confirmed schema example shows "status": "DRAFT",
 *      and PARTIALLY_RESERVED appears in real data — neither was handled
 *      before, which is why they rendered as plain, uncolored badges.
 *   3. No createdBy/tenantId added — unlike every other inventory module,
 *      this confirmed schema genuinely has no such fields, so nothing to add.
 *
 * ⚠️ STILL NEEDS BACKEND CONFIRMATION:
 *   - `PUT .../update` (used here for editing a reservation) does NOT appear
 *     in the confirmed endpoint list — only PUT .../{id}/release,
 *     PUT .../{id}/consume, GET, POST, and GET/{id} were shown. Left as-is
 *     since it may simply not have been included in what was shared, but
 *     worth confirming the real update endpoint shape with backend.
 *   - DELETE was also not shown in the confirmed list — same caveat applies.
 * =====================================================================================
 */

type ReservationItem = {
  id?: number;
  productId: number;
  reservedQty: number;
  productName?: string;
  productCategory?: string;
};

// CORRECTED: added DRAFT and PARTIALLY_RESERVED, confirmed present in real
// schema/data but previously unhandled.
type ReservationStatus =
  | "DRAFT"
  | "RESERVED"
  | "PARTIALLY_RESERVED"
  | "PARTIALLY_CONSUMED"
  | "RELEASED"
  | "CONSUMED"
  | "CANCELLED"
  | "EXPIRED";

type InventoryReservation = {
  id?: number;
  reservationNo: string;
  referenceType?: string;
  referenceNumber?: string;
  salesOrderId: number | null;
  warehouseId: number;
  status: ReservationStatus;
  reservationDate: string;
  items: ReservationItem[];
  customerId?: number;
  productId?: number;
  customerName?: string;
  productName?: string;
  productCategory?: string;
};

type Warehouse = { id: number; code: string; name: string; active?: boolean };

type Product = {
  id: number;
  productId?: number;
  productName?: string;
  name?: string;
  productCode?: string;
  code?: string;
  categoryName?: string;
  productType?: string;
  uom?: string | null;
};

type Customer = {
  id: number;
  customerName?: string;
  tradeName?: string;
  email?: string;
};

type SalesOrder = {
  id: number;
  customerId: number;
  customerName?: string;
  orderNumber?: string;
};

type InventoryForm = {
  salesOrderId: string;
  warehouseId: string;
  status: string;
  reservationDate: string;
  productId: string;
  reservedQty: string;
};

const API_URL = "/v1/api/inventory/inventory-reservations";
const WAREHOUSE_API_URL = "/v1/api/inventory/warehouses";
// Products live in the product catalogue (the purchase service no longer serves them)
const PRODUCT_API_URL = "/v1/api/common/products";
const CUSTOMER_API_URL = "/v1/api/common/customers";
const STOCK_LEVELS_API_URL = "/v1/api/inventory/stock-levels";
const SALES_ORDER_API_URL = "/v1/api/sales/sales-orders";
const ENUM_API_URL = "/v1/api/inventory/enums";
const PAGE_SIZE = 10;

const PRODUCT_ROUTE = "/purchase-products";
const WAREHOUSE_ROUTE = "/warehouse";
const CUSTOMERS_PAGE_PATH = "/customer-management";
const SALES_ORDERS_ROUTE = "/sales-orders";

// CORRECTED: DRAFT and PARTIALLY_RESERVED added to the user-selectable
// fallback set (used only if the live enum fetch fails).
const USER_SELECTABLE_STATUSES = [
  "DRAFT",
  "RESERVED",
  "PARTIALLY_RESERVED",
  "RELEASED",
  "CONSUMED",
  "CANCELLED",
];

const emptyForm: InventoryForm = {
  salesOrderId: "",
  warehouseId: "",
  status: "",
  reservationDate: todayIso(),
  productId: "",
  reservedQty: "",
};

function toNumber(value: string | number | undefined | null): number {
  return Number(value || 0);
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    return data?.message || data?.detail || data?.error || fallback;
  }
  return fallback;
}

function getCustomerName(customer: Customer | undefined): string {
  if (!customer) return "--";
  return customer.customerName || customer.tradeName || "Unknown customer";
}

const InventoryReservationManager: React.FC = () => {
  const { canUpdate, canDelete: canDeleteReservations } = usePermissions();
  const token = localStorage.getItem("accessToken");
  const headers = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : undefined;
  const navigate = useNavigate();

  const [reservations, setReservations] = useState<InventoryReservation[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>([]);
  // null while unknown: the server then decides alone
  const [stockLevels, setStockLevels] = useState<StockRow[] | null>(null);
  const [form, setForm] = useState<InventoryForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [actionId, setActionId] = useState<number | null>(null);
  const [actionType, setActionType] = useState<"release" | "consume" | null>(null);

  const [statusOptions, setStatusOptions] = useState<string[]>(USER_SELECTABLE_STATUSES);
  const [enumLoading, setEnumLoading] = useState(false);

  useEffect(() => {
    fetchEnums();
    fetchReservations();
    fetchDropdowns();
    fetchStock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // =====================================================================
  // DISPLAY HELPERS — no raw IDs shown anywhere in sales-order context.
  // Underlying value submitted to the backend is still the real id.
  // =====================================================================
  const getSalesOrderLabel = (order: SalesOrder, index: number) => {
    const num = (order.orderNumber || "").trim();
    if (num) return num;
    // Positional display label only — the underlying value is still the real id.
    return `Sales Order #${index + 1}`;
  };

  const getSalesOrderDisplayById = (orderId?: number | null) => {
    if (!orderId) return "Sales Order";
    const index = salesOrders.findIndex((o) => Number(o.id) === Number(orderId));
    if (index >= 0) return getSalesOrderLabel(salesOrders[index], index);
    // Never fall back to the raw id.
    return "Sales Order";
  };

  const fetchEnums = async (): Promise<void> => {
    try {
      setEnumLoading(true);
      const response = await axios.get(`${ENUM_API_URL}?type=RESERVATION_STATUS`, { headers });
      const data = Array.isArray(response.data) ? response.data : [];

      const codes = data
        .map((item: any) => {
          if (typeof item === "string") return item;
          return item.id ?? item.value ?? item.code ?? item.key ?? item.name ?? null;
        })
        .filter(Boolean) as string[];

      const userSelectable = codes.filter((code) => code !== "EXPIRED");
      setStatusOptions(userSelectable.length > 0 ? userSelectable : USER_SELECTABLE_STATUSES);

      setForm((prev) => ({
        ...prev,
        status: userSelectable.length > 0 ? userSelectable[0] : USER_SELECTABLE_STATUSES[0],
      }));
    } catch (error) {
      console.warn("Failed to fetch reservation status, using fallback");
      setStatusOptions(USER_SELECTABLE_STATUSES);
    } finally {
      setEnumLoading(false);
    }
  };

  // CORRECTED: previously this only checked `Array.isArray(res.data)` and
  // silently fell back to `[]` otherwise — if any of these endpoints are
  // paginated (a Page<T> wrapper), the dropdown/lookup list would end up
  // completely empty with no error shown. This is the most likely reason
  // "Unknown customer" was appearing for so many rows: if salesOrders came
  // back empty due to this, NO reservation could ever resolve a customer via
  // the salesOrderId -> SalesOrder -> Customer chain, regardless of whether
  // the data actually existed on the backend. Now unwraps `.content`/`.data`
  // the same way every other module in this app already does.
  const fetchDropdowns = async (): Promise<void> => {
    try {
      const [warehouseRes, productRes, customerRes, salesOrderRes] = await Promise.all([
        axios.get<Warehouse[]>(WAREHOUSE_API_URL, { headers }),
        axios.get<Product[]>(PRODUCT_API_URL, { headers }),
        axios.get<Customer[]>(CUSTOMER_API_URL, { headers }),
        axios.get<SalesOrder[]>(SALES_ORDER_API_URL, { headers }),
      ]);

      setWarehouses(
        Array.isArray(warehouseRes.data)
          ? warehouseRes.data
          : (warehouseRes.data as any)?.content || (warehouseRes.data as any)?.data || []
      );
      setProducts(
        Array.isArray(productRes.data)
          ? productRes.data
          : (productRes.data as any)?.content || (productRes.data as any)?.data || []
      );
      setCustomers(
        Array.isArray(customerRes.data)
          ? customerRes.data
          : (customerRes.data as any)?.content || (customerRes.data as any)?.data || []
      );
      setSalesOrders(
        Array.isArray(salesOrderRes.data)
          ? salesOrderRes.data
          : (salesOrderRes.data as any)?.content || (salesOrderRes.data as any)?.data || []
      );
    } catch (error) {
      ToasterService.error("Failed to load dropdown data", getErrorMessage(error, "Please try again."));
    }
  };

  const fetchReservations = async (): Promise<void> => {
    try {
      setLoading(true);
      const response = await axios.get<InventoryReservation[]>(API_URL, { headers });
      const data = Array.isArray(response.data)
        ? response.data
        : (response.data as any)?.content || (response.data as any)?.data || [];

      // Customer / order resolution done at RENDER time — see the getReservation* helpers.
      const enrichedData = data.map((reservation: InventoryReservation) => {
        const firstItem = reservation.items?.[0];
        return {
          ...reservation,
          productId: firstItem?.productId || 0,
          productName: firstItem?.productName,
          productCategory: firstItem?.productCategory || "",
          reservedQty: reservation.items?.[0]?.reservedQty || 0,
        };
      });

      setReservations(enrichedData);
    } catch (error) {
      setReservations([]);
      ToasterService.error("Failed to load reservations", getErrorMessage(error, "Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const fetchStock = async (): Promise<void> => {
    try {
      const { data } = await axios.get(STOCK_LEVELS_API_URL, { headers });
      setStockLevels(Array.isArray(data) ? data : data?.content ?? data?.data ?? null);
    } catch {
      setStockLevels(null);
    }
  };

  const openCreate = (): void => {
    setEditingId(null);
    setForm({ ...emptyForm, status: statusOptions[0] || "RESERVED" });
    setShowFormModal(true);
  };

  const closeForm = (): void => {
    setEditingId(null);
    setForm(emptyForm);
    setShowFormModal(false);
  };

  const openEdit = (reservation: InventoryReservation): void => {
    setEditingId(reservation.id || null);
    setForm({
      salesOrderId: String(reservation.salesOrderId || ""),
      warehouseId: String(reservation.warehouseId || ""),
      status: reservation.status || statusOptions[0] || "RESERVED",
      reservationDate: reservation.reservationDate || emptyForm.reservationDate,
      productId: String(reservation.items?.[0]?.productId || ""),
      reservedQty: String(reservation.items?.[0]?.reservedQty || ""),
    });
    setShowFormModal(true);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>): void => {
    const { name, value } = e.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const buildCreatePayload = () => ({
    salesOrderId: toNumber(form.salesOrderId),
    warehouseId: toNumber(form.warehouseId),
    // The only status a new one can have; Release and Consume change it later
    status: "RESERVED",
    reservationDate: form.reservationDate,
    items: [
      { productId: toNumber(form.productId), reservedQty: toNumber(form.reservedQty) },
    ],
  });

  const buildUpdatePayload = () => ({
    id: editingId || 0,
    salesOrderId: toNumber(form.salesOrderId),
    warehouseId: toNumber(form.warehouseId),
    status: form.status,
    reservationDate: form.reservationDate,
    items: [
      { id: 0, productId: toNumber(form.productId), reservedQty: toNumber(form.reservedQty) },
    ],
  });

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();

    if (!form.salesOrderId || toNumber(form.salesOrderId) <= 0) {
      ToasterService.error("Please select a sales order");
      return;
    }
    if (!form.warehouseId || toNumber(form.warehouseId) <= 0) {
      ToasterService.error("Please select a warehouse");
      return;
    }
    if (!form.productId || toNumber(form.productId) <= 0) {
      ToasterService.error("Please select a product");
      return;
    }
    if (!form.reservedQty || toNumber(form.reservedQty) <= 0) {
      ToasterService.error("Reserved quantity is required");
      return;
    }

    const uom = products.find((p) => String(p.id) === form.productId)?.uom || "PIECES";
    const problem = quantityProblem(form.reservedQty, uom) ?? overLimit(toNumber(form.reservedQty), stockHere?.available);
    if (problem) {
      ToasterService.error("Invalid quantity", problem);
      return;
    }

    try {
      setSubmitting(true);
      const payload = editingId ? buildUpdatePayload() : buildCreatePayload();

      if (editingId) {
        // NOTE: `/update` is not in the confirmed endpoint list — see the
        // top-of-file comment. Left as-is; confirm with backend.
        await axios.put(`${API_URL}/update`, payload, { headers });
        ToasterService.success("Reservation updated successfully");
      } else {
        await axios.post(API_URL, payload, { headers });
        ToasterService.success("Reservation created successfully");
      }

      closeForm();
      await Promise.all([fetchReservations(), fetchStock()]);
    } catch (error) {
      ToasterService.error("Failed to save reservation", getErrorMessage(error, "Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRelease = async (): Promise<void> => {
    if (!actionId) return;
    try {
      setSubmitting(true);
      await axios.put(`${API_URL}/${actionId}/release`, {}, { headers });
      ToasterService.success("Reservation released successfully");
      setActionId(null);
      setActionType(null);
      await Promise.all([fetchReservations(), fetchStock()]);
    } catch (error) {
      ToasterService.error("Failed to release reservation", getErrorMessage(error, "Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConsume = async (): Promise<void> => {
    if (!actionId) return;
    try {
      setSubmitting(true);
      await axios.put(`${API_URL}/${actionId}/consume`, {}, { headers });
      ToasterService.success("Reservation consumed successfully");
      setActionId(null);
      setActionType(null);
      await Promise.all([fetchReservations(), fetchStock()]);
    } catch (error) {
      ToasterService.error("Failed to consume reservation", getErrorMessage(error, "Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async (): Promise<void> => {
    if (!deleteId) return;
    try {
      setSubmitting(true);
      // NOTE: DELETE is not in the confirmed endpoint list either — same
      // caveat as `/update` above. Left as-is; confirm with backend.
      await axios.delete(`${API_URL}/${deleteId}?cascade=true`, { headers });
      ToasterService.success("Reservation deleted successfully");
      setDeleteId(null);
      await Promise.all([fetchReservations(), fetchStock()]);
    } catch (error) {
      ToasterService.error("Failed to delete reservation", getErrorMessage(error, "Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const stockHere = stockAt(stockLevels, form.productId, form.warehouseId);

  const stats = useMemo(
    () => ({
      total: reservations.length,
      reserved: reservations.filter((r) => r.status === "RESERVED").length,
      released: reservations.filter((r) => r.status === "RELEASED").length,
      consumed: reservations.filter((r) => r.status === "CONSUMED").length,
      cancelled: reservations.filter((r) => r.status === "CANCELLED").length,
    }),
    [reservations]
  );

  const canDelete = (status: string) =>
    status === "DRAFT" || status === "RESERVED" || status === "CANCELLED" || status === "EXPIRED";
  // Those still holding stock
  const canRelease = (status: string) => ["RESERVED", "PARTIALLY_RESERVED", "PARTIALLY_CONSUMED"].includes(status);
  const canConsume = canRelease;

  const getStatusColor = (status: string) => {
    switch (status) {
      case "DRAFT":
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
      case "RESERVED":
        return "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
      case "PARTIALLY_RESERVED":
      case "PARTIALLY_CONSUMED":
        return "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300";
      case "RELEASED":
        return "bg-green-100 text-green-700 dark:bg-emerald-900/40 dark:text-emerald-300";
      case "CONSUMED":
        return "bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300";
      case "CANCELLED":
        return "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300";
      case "EXPIRED":
        return "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border-red-800";
      default:
        return "bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "DRAFT":
        return <PencilIcon className="h-4 w-4" />;
      case "RESERVED":
        return <ClockIcon className="h-4 w-4" />;
      case "PARTIALLY_RESERVED":
      case "PARTIALLY_CONSUMED":
        return <ClockIcon className="h-4 w-4" />;
      case "RELEASED":
        return <CheckCircleIcon className="h-4 w-4" />;
      case "CONSUMED":
        return <CheckCircleIcon className="h-4 w-4" />;
      case "CANCELLED":
        return <XCircleIcon className="h-4 w-4" />;
      case "EXPIRED":
        return <XCircleIcon className="h-4 w-4" />;
      default:
        return null;
    }
  };

  // =====================================================================
  // Render-time resolvers (no raw ids shown)
  // =====================================================================
  const getReservationOrder = (reservation: InventoryReservation) =>
    reservation.salesOrderId
      ? salesOrders.find((o) => Number(o.id) === Number(reservation.salesOrderId))
      : reservation.referenceType === "SALES_ORDER" && reservation.referenceNumber
        ? salesOrders.find((o) => o.orderNumber === reservation.referenceNumber)
        : undefined;

  // The order's number; else what it was reserved for (an order number, or a CRM deal)
  const getReservationOrderLabel = (reservation: InventoryReservation) => {
    const order = getReservationOrder(reservation);
    if (order) return getSalesOrderDisplayById(order.id);
    const reference = reservation.referenceNumber ?? "";
    if (reservation.referenceType === "CRM_DEAL") return reference.split("/")[0] || "—";
    return reference && !/^\d+$/.test(reference) ? reference : "—";
  };

  const productNameOf = (productId?: number, name?: string) => {
    const product = products.find((p) => Number(p.id) === Number(productId));
    return name || product?.productName || product?.name || "—";
  };

  const getReservationCustomer = (reservation: InventoryReservation) => {
    if (reservation.customerId) {
      const direct = customers.find((c) => Number(c.id) === Number(reservation.customerId));
      if (direct) return direct;
    }
    const order = getReservationOrder(reservation);
    if (order?.customerId) {
      const viaOrder = customers.find((c) => Number(c.id) === Number(order.customerId));
      if (viaOrder) return viaOrder;
    }
    return undefined;
  };

  const getReservationCustomerName = (reservation: InventoryReservation) => {
    const customer = getReservationCustomer(reservation);
    if (customer) return getCustomerName(customer);
    return getReservationOrder(reservation)?.customerName || "—";
  };

  const getReservationCustomerId = (reservation: InventoryReservation) =>
    getReservationCustomer(reservation)?.id;

  // ---------- Navigation ----------
  const goToProduct = (productId?: number, productName?: string) => {
    if (!productId) return;
    navigate(
      `${PRODUCT_ROUTE}?productId=${productId}&productName=${encodeURIComponent(
        productName || `Product #${productId}`
      )}`
    );
  };

  const goToWarehouse = (warehouseId?: number, warehouseName?: string) => {
    if (!warehouseId) return;
    navigate(
      `${WAREHOUSE_ROUTE}?warehouseId=${warehouseId}&warehouseName=${encodeURIComponent(
        warehouseName || `Warehouse #${warehouseId}`
      )}`
    );
  };

  const goToCustomer = (reservation: InventoryReservation) => {
    const customerId = getReservationCustomerId(reservation);
    if (!customerId) return;
    const name = getReservationCustomerName(reservation);
    navigate(
      `${CUSTOMERS_PAGE_PATH}?customerIds=${customerId}&customerName=${encodeURIComponent(name)}`
    );
  };

  const goToSalesOrder = (orderId?: number) => {
    if (!orderId) return;
    // URL still uses id (that's fine — it's the routing param, not display).
    navigate(`${SALES_ORDERS_ROUTE}?orderId=${orderId}`);
  };

  // ---------- Row details ----------
  const renderReservationDetails = (reservation: InventoryReservation) => {
    const warehouse = warehouses.find((w) => Number(w.id) === Number(reservation.warehouseId));
    const customerId = getReservationCustomerId(reservation);
    const customerName = getReservationCustomerName(reservation);

    const Field = ({
      label,
      children,
      full,
    }: {
      label: string;
      children: React.ReactNode;
      full?: boolean;
    }) => (
      <div
        className={`rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800 ${
          full ? "col-span-2" : ""
        }`}
      >
        <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
          {label}
        </div>
        <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
          {children}
        </div>
      </div>
    );

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Reservation No")} full>
            {reservation.reservationNo || "--"}
          </Field>

          <Field label={t("Customer")} full>
            {customerId ? (
              <button
                type="button"
                onClick={() => goToCustomer(reservation)}
                className="text-left text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {customerName}
              </button>
            ) : (
              <span>{customerName}</span>
            )}
          </Field>

          <Field label={t("Sales Order")}>
            {getReservationOrder(reservation) ? (
              <button
                type="button"
                onClick={() => goToSalesOrder(getReservationOrder(reservation)?.id)}
                className="text-left text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {getReservationOrderLabel(reservation)}
              </button>
            ) : (
              <span>{getReservationOrderLabel(reservation)}</span>
            )}
          </Field>

          <Field label={t("Warehouse")}>
            {reservation.warehouseId ? (
              <button
                type="button"
                onClick={() => goToWarehouse(reservation.warehouseId, warehouse?.name)}
                className="text-left text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {warehouse?.name || `Warehouse #${reservation.warehouseId}`}
              </button>
            ) : (
              <span>—</span>
            )}
          </Field>

          <Field label={t("Status")} full>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusColor(
                reservation.status
              )}`}
            >
              {getStatusIcon(reservation.status)}
              {codeName(reservation.status)}
            </span>
          </Field>

          <Field label={t("Reservation Date")}>
            {reservation.reservationDate || "--"}
          </Field>
          <Field label={t("Total Items")}>{reservation.items?.length || 0}</Field>
        </div>

        {reservation.items && reservation.items.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-2 text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
              {t("Items")}
            </div>
            <div className="space-y-2">
              {reservation.items.map((item, idx) => (
                <div
                  key={item.id ?? idx}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => goToProduct(item.productId, productNameOf(item.productId, item.productName))}
                    className="text-left text-sm font-medium text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
                  >
                    {productNameOf(item.productId, item.productName)}
                  </button>
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {t("Qty:")} {item.reservedQty}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const columns: ColumnDef<InventoryReservation>[] = [
    {
      key: "reservationNo",
      label: "Reservation No",
      sortable: true,
      render: (reservation) => (
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-100 bg-cyan-50 dark:border-cyan-800 dark:bg-cyan-950/40">
            <ClockIcon className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {reservation.reservationNo}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "customerName",
      label: "Customer",
      sortable: true,
      sortValueGetter: (reservation) => getReservationCustomerName(reservation),
      render: (reservation) => {
        const customerId = getReservationCustomerId(reservation);
        const customerName = getReservationCustomerName(reservation);
        return (
          <button
            type="button"
            className="flex items-center gap-2 text-sm text-slate-700 transition-colors hover:text-cyan-600 hover:underline dark:text-slate-300 dark:hover:text-cyan-400"
            onClick={(e) => {
              e.stopPropagation();
              if (customerId) goToCustomer(reservation);
            }}
            title={customerId ? `${t("View")} ${customerName}` : customerName}
          >
            <UserIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            <span>{customerName}</span>
          </button>
        );
      },
    },
    {
      key: "productName",
      label: "Product",
      sortable: true,
      sortValueGetter: (reservation) => productNameOf(reservation.productId, reservation.productName),
      render: (reservation) => (
        <button
          type="button"
          className="flex items-center gap-2 text-sm text-slate-700 transition-colors hover:text-cyan-600 hover:underline dark:text-slate-300 dark:hover:text-cyan-400"
          onClick={(e) => {
            e.stopPropagation();
            goToProduct(reservation.productId, productNameOf(reservation.productId, reservation.productName));
          }}
        >
          <CubeIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          <div className="text-left">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              {productNameOf(reservation.productId, reservation.productName)}
            </p>
            {reservation.productCategory && reservation.productCategory !== "--" && (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                {reservation.productCategory}
              </p>
            )}
          </div>
        </button>
      ),
    },
    {
      key: "salesOrderId",
      label: "Sales Order",
      sortable: true,
      sortValueGetter: (reservation) => getReservationOrderLabel(reservation),
      render: (reservation) => {
        const orderId = getReservationOrder(reservation)?.id;
        const label = getReservationOrderLabel(reservation);
        return (
          <button
            type="button"
            className="flex items-center gap-2 text-sm text-cyan-600 transition-colors hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            onClick={(e) => {
              e.stopPropagation();
              goToSalesOrder(orderId);
            }}
          >
            <ShoppingBagIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            <span>{label}</span>
          </button>
        );
      },
    },
    {
      key: "warehouseId",
      label: "Warehouse",
      sortable: true,
      render: (reservation) => {
        const warehouse = warehouses.find(
          (w) => Number(w.id) === Number(reservation.warehouseId)
        );
        const warehouseId = reservation.warehouseId;
        return (
          <button
            type="button"
            className="flex items-center gap-2 text-sm text-slate-700 transition-colors hover:text-cyan-600 hover:underline dark:text-slate-300 dark:hover:text-cyan-400"
            onClick={(e) => {
              e.stopPropagation();
              goToWarehouse(warehouseId, warehouse?.name);
            }}
          >
            <BuildingOffice2Icon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            <span>{warehouse?.name || "—"}</span>
          </button>
        );
      },
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (reservation) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${getStatusColor(
            reservation.status
          )}`}
        >
          {getStatusIcon(reservation.status)}
          {codeName(reservation.status)}
        </span>
      ),
    },
    {
      key: "reservedQty",
      label: "Qty",
      sortable: true,
      render: (reservation) => (
        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {reservation.items?.[0]?.reservedQty || 0}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (reservation) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {/* No edit: changing a reservation would re-lock stock. Release it and reserve again. */}
          {canRelease(reservation.status) && (
            canUpdate && <button
              type="button"
              onClick={() => {
                setActionId(reservation.id || null);
                setActionType("release");
              }}
              className="rounded-lg p-1.5 text-green-600 transition hover:bg-green-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
              title={t("Release")}
            >
              <ArrowPathIcon className="h-4 w-4" />
            </button>
          )}

          {canConsume(reservation.status) && (
            canUpdate && <button
              type="button"
              onClick={() => {
                setActionId(reservation.id || null);
                setActionType("consume");
              }}
              className="rounded-lg p-1.5 text-purple-600 transition hover:bg-purple-50 dark:text-purple-400 dark:hover:bg-purple-950/40"
              title={t("Consume")}
            >
              <CheckCircleIcon className="h-4 w-4" />
            </button>
          )}

          {canDeleteReservations && <button
            type="button"
            onClick={() => {
              if (canDelete(reservation.status)) {
                setDeleteId(reservation.id || null);
              } else {
                ToasterService.warning(
                  `Cannot delete ${reservation.status} reservation. Only DRAFT, RESERVED, CANCELLED or EXPIRED can be deleted.`
                );
              }
            }}
            className={`rounded-lg p-1.5 transition ${
              canDelete(reservation.status)
                ? "text-slate-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                : "cursor-not-allowed text-gray-300 dark:text-slate-600"
            }`}
            title={t(canDelete(reservation.status) ? "Delete" : "Cannot delete")}
            disabled={!canDelete(reservation.status)}
          >
            <TrashIcon className="h-4 w-4" />
          </button>}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={t("Inventory Reservations")} description="Manage inventory reservations" />
      <PageBreadcrumb
        pageTitle="Inventory Reservations"
        actions={<AddButton onClick={openCreate} label={t("Add Reservation")} />}
      />

      <div className="w-full max-w-none space-y-6 px-0 py-8">
        <div className="mb-[17px] grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard
            label={t("Total Reservations")}
            value={stats.total}
            gradient="from-cyan-50 to-blue-50"
            borderColor="border-cyan-100"
            labelColor="text-cyan-600"
            icon={<ClockIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("RESERVED")}
            value={stats.reserved}
            gradient="from-blue-50 to-indigo-50"
            borderColor="border-blue-100"
            labelColor="text-blue-600"
            icon={<ClockIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("RELEASED")}
            value={stats.released}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
            icon={<CheckCircleIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("CONSUMED / CANCELLED")}
            value={stats.consumed + stats.cancelled}
            gradient="from-gray-50 to-red-50"
            borderColor="border-gray-100"
            labelColor="text-gray-600"
            icon={<CheckCircleIcon className="h-5 w-5" />}
          />
        </div>

        {/* CORRECTED: PDF export added — previously missing entirely. */}
        <div className="mb-4 flex items-center justify-end">
          <ListingPdfExportButton
            title={t("Inventory Reservations")}
            subtitle={t("Current inventory reservations listing")}
            reportLabel="Inventory Reservations Report"
            data={reservations}
            fileName="Inventory_Reservations"
            disabled={loading}
            columns={[
              { header: "Reservation No", accessor: (row) => row.reservationNo || "-" },
              { header: "Customer", accessor: (row) => getReservationCustomerName(row) },
              { header: "Product", accessor: (row) => productNameOf(row.productId, row.productName) },
              {
                header: "Sales Order",
                accessor: (row) => getReservationOrderLabel(row),
              },
              {
                header: "Warehouse",
                accessor: (row) =>
                  warehouses.find((w) => Number(w.id) === Number(row.warehouseId))?.name ||
                  `Warehouse #${row.warehouseId}`,
              },
              { header: "Status", accessor: (row) => row.status },
              {
                header: "Quantity",
                accessor: (row) => String(row.items?.[0]?.reservedQty || 0),
              },
              {
                header: "Reservation Date",
                accessor: (row) =>
                  row.reservationDate ? formatDate(row.reservationDate) : "-",
              },
            ]}
            metadata={(rows) => [
              { label: "Total Reservations", value: rows.length },
              { label: "Reserved", value: rows.filter((r) => r.status === "RESERVED").length },
              { label: "Released", value: rows.filter((r) => r.status === "RELEASED").length },
              {
                label: "Consumed / Cancelled",
                value: rows.filter((r) => r.status === "CONSUMED" || r.status === "CANCELLED").length,
              },
            ]}
          />
        </div>

        <ReusableTable
          data={reservations}
          columns={columns}
          loading={loading || enumLoading}
          pageSize={PAGE_SIZE}
          defaultSortKey="id"
          defaultSortOrder="desc"
          enableRowDetails={true}
          rowDetailsTitle="Reservation Details"
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <ClockIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
              <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">
                {t("No reservations found")}
              </p>
              <button
                type="button"
                onClick={() => fetchReservations()}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                <ArrowPathIcon className="h-3.5 w-3.5" />
                {t("Reload all reservations")}
              </button>
            </div>
          }
        />
      </div>

      <PaginatedPopup
        isOpen={showFormModal}
        title={t(editingId ? "Edit Reservation" : "Create Reservation")}
        subtitle={t("Reserve stock for a customer order")}
        onClose={closeForm}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel={t(editingId ? "Update Reservation" : "Create Reservation")}
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Reservation Details",
            fields: [
              <FloatingSelect
                key="salesOrderId"
                label={t("Sales Order")}
                name="salesOrderId"
                value={form.salesOrderId}
                onChange={handleChange}
                options={salesOrders.map((order, index) => ({
                  id: String(order.id),
                  name: getSalesOrderLabel(order, index),
                }))}
                required
              />,
              <FloatingSelect
                key="warehouseId"
                label={t("Warehouse")}
                name="warehouseId"
                value={form.warehouseId}
                onChange={handleChange}
                options={warehouses.filter((w) => w.active !== false).map((w) => ({
                  id: String(w.id),
                  name: w.name || w.code || `Warehouse #${w.id}`,
                }))}
                required
              />,
              <FloatingInput
                key="reservationDate"
                label={t("Reservation Date")}
                name="reservationDate"
                type="date"
                value={form.reservationDate}
                onChange={handleChange}
                required
              />,
              <FloatingSelect
                key="productId"
                label={t("Product")}
                name="productId"
                value={form.productId}
                onChange={handleChange}
                options={products.map((p) => ({
                  id: String(p.id),
                  name: p.productName || p.name || `Product #${p.id}`,
                }))}
                required
              />,
              <FloatingInput
                key="reservedQty"
                label={t("Reserved Quantity")}
                name="reservedQty"
                type="number"
                min={1}
                value={form.reservedQty}
                onChange={handleChange}
                error={overLimit(toNumber(form.reservedQty), stockHere?.available) ?? undefined}
                required
              />,
              stockHere && <p key="stock-here" className="text-xs text-gray-500 dark:text-slate-400">{stockText(stockHere)}</p>,
            ],
          },
        ]}
      />

      <DynamicPopup
        isPopupOpen={!!actionId}
        setIsPopupOpen={(open) => {
          if (!open) {
            setActionId(null);
            setActionType(null);
          }
        }}
        icon={
          actionType === "consume" ? (
            <CheckCircleIcon className="h-6 w-6 text-purple-600 dark:text-purple-400" />
          ) : (
            <ArrowPathIcon className="h-6 w-6 text-green-600 dark:text-emerald-400" />
          )
        }
        iconBg={
          actionType === "consume"
            ? "bg-purple-100 dark:bg-purple-950/40"
            : "bg-green-100 dark:bg-emerald-950/40"
        }
        innerText={actionType === "consume" ? "Consume Reservation" : "Release Reservation"}
        subText={
          actionType === "consume"
            ? "Are you sure you want to consume this reservation? Items will be marked as shipped."
            : "Are you sure you want to release this reservation? Items will be available again."
        }
        confirmLabel={actionType === "consume" ? "Consume" : "Release"}
        cancelLabel={t("Cancel")}
        onConfirm={actionType === "consume" ? handleConsume : handleRelease}
        confirmBtnClass={
          actionType === "consume"
            ? "bg-purple-600 hover:bg-purple-700 text-white"
            : "bg-green-600 hover:bg-green-700 text-white"
        }
      />

      <DynamicPopup
        isPopupOpen={!!deleteId}
        setIsPopupOpen={(open) => {
          if (!open) setDeleteId(null);
        }}
        icon={<TrashIcon className="h-6 w-6 text-red-600 dark:text-red-400" />}
        iconBg="bg-red-100 dark:bg-red-950/40"
        innerText={t("Delete Reservation")}
        subText={t("Are you sure you want to delete this reservation?")}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
};

export default InventoryReservationManager;
