import React, { FormEvent, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { parseReorderLevel } from "./reorderLevel";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AdjustmentsHorizontalIcon,
  ArrowsRightLeftIcon,
  BuildingOffice2Icon,
  ChartBarIcon,
  CheckCircleIcon,
  ClipboardDocumentCheckIcon,
  CubeIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import PaginatedPopup from "../../components/common/unpopup";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import { ListingPdfExportButton } from "../../components/common/export";
import { FloatingInput, FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { formatNumber } from "../../company/format";

import { t } from "../../i18n/i18n";
import { useCardView } from "../Dashboard/cardViews";
import CardNotice from "../Dashboard/CardNotice";
import { DrawerSection } from "../../components/common/DrawerParts";
/**
 * Inventory Stock: the real stock per product and warehouse (the same records sales reservations, purchase
 * receipts, stock movements and adjustments change). Stock is not typed in here: it is received on the Stock
 * Movement screen and corrected with Stock Adjustments. What is set here is each record's reorder level, which
 * drives the low-stock alerts.
 */

type Warehouse = {
  id: number;
  code?: string;
  name?: string;
  locationType?: string;
  active?: boolean;
};

type ProductOption = {
  id: number;
  productCode?: string;
  productName?: string;
};

type StockRecord = {
  id: number;
  productId: number;
  quantity: number;
  reserved: number;
  available: number;
  reorderLevel?: number | null;
  warehouse?: Warehouse | null;
};

// A reservation as GET /inventory-reservations lists it; quantities still held are reservedQty (consuming lowers it)
type ReservationRecord = {
  id: number;
  reservationNo?: string;
  referenceType?: string;
  referenceNumber?: string;
  salesOrderId?: number | null;
  warehouseId?: number | null;
  status?: string;
  reservationDate?: string | null;
  items?: { productId: number; reservedQty?: number | null }[];
};

type SalesOrderOption = { id: number; orderNumber?: string; customerName?: string };

// Who one stock record's reserved quantity is held for
type Hold = {
  key: string;
  document: string;
  forWhom: string;
  quantity: number;
  date?: string | null;
  link: string;
};

type AvailabilityCheck = {
  requiredQty: number;
  isAvailable: boolean;
  availableQty: number;
  totalQty: number;
  reservedQty: number;
};

const STOCK_LEVELS_API_URL = "/v1/api/inventory/stock-levels";
const WAREHOUSE_API_URL = "/v1/api/inventory/warehouses";
const PRODUCT_API_URL = "/v1/api/common/products";
const RESERVATIONS_API_URL = "/v1/api/inventory/inventory-reservations";
const SALES_ORDER_API_URL = "/v1/api/sales/sales-orders";
// Reservations still holding stock; consumed, released and cancelled ones hold nothing
const OPEN_RESERVATION = new Set(["RESERVED", "PARTIALLY_CONSUMED"]);
const PAGE_SIZE = 10;

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    return data?.message || data?.detail || data?.error || fallback;
  }
  return fallback;
}

function productLabel(product?: ProductOption, productId?: number): string {
  if (!product) return `Product #${productId ?? "?"}`;
  const name = product.productName || `Product #${product.id}`;
  return product.productCode ? `${name} (${product.productCode})` : name;
}

function warehouseLabel(warehouse?: Warehouse | null): string {
  if (!warehouse) return "--";
  return warehouse.name || warehouse.code || `Warehouse #${warehouse.id}`;
}

const num = (value: unknown) => Number(value || 0);

function getStockStatus(stock: StockRecord) {
  const available = num(stock.available);
  if (available <= 0) {
    return {
      key: "out",
      label: "Out of Stock",
      className: "bg-red-50 text-red-700 border-red-200",
      icon: <ExclamationTriangleIcon className="h-3.5 w-3.5" />,
    };
  }
  if (stock.reorderLevel != null && available <= stock.reorderLevel) {
    return {
      key: "low",
      label: "Low Stock",
      className: "bg-yellow-50 text-yellow-700 border-yellow-200",
      icon: <ExclamationTriangleIcon className="h-3.5 w-3.5" />,
    };
  }
  return {
    key: "ok",
    label: "Healthy",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: <CheckCircleIcon className="h-3.5 w-3.5" />,
  };
}

/** The documents a stock record's reserved quantity is held for: order or deal, customer, quantity, since when. */
const ReservedFor: React.FC<{ holds: Hold[]; unassigned: number; onOpen: (path: string) => void; compact?: boolean }> = ({
  holds,
  unassigned,
  onOpen,
  compact,
}) => {
  if (holds.length === 0 && unassigned <= 0) {
    return compact ? null : <DrawerSection title={t("Reserved for")}><p className="text-sm text-slate-500">{t("Nothing is reserved.")}</p></DrawerSection>;
  }
  const list = (
      <div className="overflow-hidden rounded-lg border border-orange-100 dark:border-orange-900/40">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-orange-50 dark:divide-orange-900/30">
            {holds.map((h) => (
              <tr key={h.key} className="bg-white dark:bg-transparent">
                <td className="px-3 py-1.5">
                  <button type="button" className="font-medium text-cyan-700 hover:underline" onClick={() => onOpen(h.link)}>
                    {h.document}
                  </button>
                  {!compact && h.date && <p className="text-xs text-slate-400">{t("since")} {h.date}</p>}
                </td>
                <td className="px-3 py-1.5 text-slate-700 dark:text-slate-300">{h.forWhom}</td>
                <td className="px-3 py-1.5 text-right font-semibold text-orange-600">{h.quantity}</td>
              </tr>
            ))}
            {unassigned > 0 && (
              <tr className="bg-white dark:bg-transparent">
                <td className="px-3 py-1.5 text-slate-500" colSpan={2}>
                  {t("Reserved on the stock record, no document")}
                </td>
                <td className="px-3 py-1.5 text-right font-semibold text-orange-600">{unassigned}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
  );
  if (!compact) return <DrawerSection title={t("Reserved for")}>{list}</DrawerSection>;
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("Reserved for")}</p>
      {list}
    </div>
  );
};

const InventoryStockManager: React.FC = () => {
  const { canUpdate } = usePermissions();
  const token = localStorage.getItem("accessToken");
  const headers = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : undefined;

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const warehouseFilter = searchParams.get("warehouseId") || "";

  const [listError, setListError] = useState<unknown>(null);
  const [stocks, setStocks] = useState<StockRecord[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrderOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [lowOnly, setLowOnly] = useState(false);

  const [reorderStock, setReorderStock] = useState<StockRecord | null>(null);
  const [reorderValue, setReorderValue] = useState("");
  const [savingReorder, setSavingReorder] = useState(false);

  const [showAvailabilityModal, setShowAvailabilityModal] = useState(false);
  const [availabilityCheck, setAvailabilityCheck] = useState<AvailabilityCheck | null>(null);
  const [availabilityForm, setAvailabilityForm] = useState({ productId: "", warehouseId: "", requiredQty: "" });

  const [showProductStockModal, setShowProductStockModal] = useState(false);
  const [selectedProductForStock, setSelectedProductForStock] = useState<number | null>(null);

  useEffect(() => {
    fetchStock();
    fetchDropdowns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchStock = async () => {
    setListError(null);
    try {
      setLoading(true);
      const response = await axios.get<StockRecord[]>(STOCK_LEVELS_API_URL, { headers });
      setStocks(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      setListError(error);
      setStocks([]);
      ToasterService.error("Failed to load stock", getErrorMessage(error, "Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const fetchDropdowns = async () => {
    const [productsRes, warehousesRes, reservationsRes, ordersRes] = await Promise.allSettled([
      axios.get<ProductOption[]>(PRODUCT_API_URL, { headers }),
      axios.get<Warehouse[]>(WAREHOUSE_API_URL, { headers }),
      axios.get<ReservationRecord[]>(RESERVATIONS_API_URL, { headers }),
      axios.get<SalesOrderOption[]>(SALES_ORDER_API_URL, { headers }),
    ]);
    // Who stock is reserved for; without these the counts still show, only the names are missing
    if (reservationsRes.status === "fulfilled" && Array.isArray(reservationsRes.value.data)) {
      setReservations(reservationsRes.value.data);
    }
    if (ordersRes.status === "fulfilled" && Array.isArray(ordersRes.value.data)) {
      setSalesOrders(ordersRes.value.data);
    }
    if (productsRes.status === "fulfilled") {
      setProducts(Array.isArray(productsRes.value.data) ? productsRes.value.data : []);
    } else {
      ToasterService.error("Failed to load products", getErrorMessage(productsRes.reason, "Product names may be missing."));
    }
    if (warehousesRes.status === "fulfilled") {
      setWarehouses(Array.isArray(warehousesRes.value.data) ? warehousesRes.value.data : []);
    }
  };

  const productById = useMemo(() => new Map(products.map((p) => [Number(p.id), p])), [products]);
  const productName = (productId: number) => productLabel(productById.get(Number(productId)), productId);

  // Open reservation quantities per product and warehouse, each with the document and customer it is held for
  const holdsByStock = useMemo(() => {
    const orderById = new Map(salesOrders.map((o) => [Number(o.id), o]));
    const orderByNumber = new Map(salesOrders.filter((o) => o.orderNumber).map((o) => [o.orderNumber as string, o]));
    const result = new Map<string, Hold[]>();
    for (const r of reservations) {
      if (!r.status || !OPEN_RESERVATION.has(r.status) || r.warehouseId == null) continue;
      const reference = r.referenceNumber ?? "";
      let document: string;
      let forWhom: string;
      let link = `/inventory-reservation`;
      if (r.referenceType === "CRM_DEAL") {
        // DEAL-12/<warehouse>/<stamp>
        document = reference.split("/")[0] || t("CRM deal");
        forWhom = t("CRM deal");
      } else if (r.referenceType === "SALES_ORDER" || r.salesOrderId) {
        const order = (r.salesOrderId ? orderById.get(Number(r.salesOrderId)) : undefined) ?? orderByNumber.get(reference);
        document = order?.orderNumber || (reference && !/^\d+$/.test(reference) ? reference : t("Sales order"));
        forWhom = order?.customerName || "—";
        link = "/sales-orders";
      } else {
        document = reference || r.reservationNo || t("Reservation");
        forWhom = r.referenceType ? r.referenceType.replace(/_/g, " ").toLowerCase() : "—";
      }
      const perProduct = new Map<number, number>();
      for (const item of r.items ?? []) {
        const qty = num(item.reservedQty);
        if (qty > 0) perProduct.set(Number(item.productId), (perProduct.get(Number(item.productId)) ?? 0) + qty);
      }
      perProduct.forEach((quantity, productId) => {
        const key = `${productId}-${r.warehouseId}`;
        const list = result.get(key) ?? [];
        list.push({ key: `${r.id}-${productId}`, document, forWhom, quantity, date: r.reservationDate, link });
        result.set(key, list);
      });
    }
    result.forEach((list) => list.sort((a, b) => b.quantity - a.quantity));
    return result;
  }, [reservations, salesOrders]);

  const holdsOf = (stock: StockRecord) => holdsByStock.get(`${stock.productId}-${stock.warehouse?.id}`) ?? [];

  // Reserved straight on the stock record (Stock Level → Reserve), with no document behind it
  const unassignedOf = (stock: StockRecord, holds: Hold[]) =>
    Math.max(0, num(stock.reserved) - holds.reduce((sum, h) => sum + h.quantity, 0));

  // Opened from a dashboard card: the stock it counts
  const card = useCardView();
  const { keep } = card;
  const visibleStocks = useMemo(
    () =>
      stocks.filter(
        (s) =>
          keep(s) &&
          (!warehouseFilter || String(s.warehouse?.id) === warehouseFilter) &&
          (!lowOnly || getStockStatus(s).key !== "ok")
      ),
    [stocks, keep, warehouseFilter, lowOnly]
  );

  const stats = useMemo(
    () => ({
      records: stocks.length,
      onHand: stocks.reduce((sum, s) => sum + num(s.quantity), 0),
      reserved: stocks.reduce((sum, s) => sum + num(s.reserved), 0),
      lowOrOut: stocks.filter((s) => getStockStatus(s).key !== "ok").length,
    }),
    [stocks]
  );

  const openReorder = (stock: StockRecord) => {
    setReorderStock(stock);
    setReorderValue(stock.reorderLevel != null ? String(stock.reorderLevel) : "");
  };

  const saveReorder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reorderStock) return;
    const level = parseReorderLevel(reorderValue);
    if (level === undefined) {
      ToasterService.error("Invalid reorder level", "Enter a whole number of zero or more, or leave it empty.");
      return;
    }
    try {
      setSavingReorder(true);
      const response = await axios.put<StockRecord>(
        `${STOCK_LEVELS_API_URL}/${reorderStock.id}/reorder-level`,
        null,
        { headers, params: level === null ? {} : { level } }
      );
      setStocks((current) => current.map((s) => (s.id === reorderStock.id ? { ...s, ...response.data } : s)));
      ToasterService.success(level === null ? "Reorder level removed" : "Reorder level saved");
      setReorderStock(null);
    } catch (error) {
      ToasterService.error("Failed to save the reorder level", getErrorMessage(error, "Please try again."));
    } finally {
      setSavingReorder(false);
    }
  };

  const handleAvailabilityCheck = async () => {
    const { productId, warehouseId, requiredQty } = availabilityForm;
    const required = num(requiredQty);
    try {
      const response = await axios.get<StockRecord>(
        `${STOCK_LEVELS_API_URL}/warehouse/${warehouseId}/product/${productId}`,
        { headers }
      );
      const stock = response.data;
      setAvailabilityCheck({
        requiredQty: required,
        isAvailable: num(stock.available) >= required,
        availableQty: num(stock.available),
        totalQty: num(stock.quantity),
        reservedQty: num(stock.reserved),
      });
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        // No stock record yet: nothing on hand in that warehouse
        setAvailabilityCheck({ requiredQty: required, isAvailable: false, availableQty: 0, totalQty: 0, reservedQty: 0 });
        return;
      }
      ToasterService.error("Failed to check availability", getErrorMessage(error, "Please try again."));
    }
  };

  const productStockData = useMemo(
    () => stocks.filter((s) => Number(s.productId) === selectedProductForStock),
    [stocks, selectedProductForStock]
  );

  const productOptions = products.map((p) => ({ id: String(p.id), name: productLabel(p) }));
  const warehouseOptions = warehouses.map((w) => ({ id: String(w.id), name: warehouseLabel(w) }));

  const columns: ColumnDef<StockRecord>[] = [
    {
      key: "productId",
      label: "Product",
      sortable: true,
      render: (stock) => (
        <button
          className="flex items-center gap-2 text-left text-sm text-slate-700 transition-colors hover:text-cyan-600"
          onClick={() => {
            setSelectedProductForStock(Number(stock.productId));
            setShowProductStockModal(true);
          }}
        >
          <CubeIcon className="h-4 w-4 shrink-0 text-slate-400" />
          <span>{productName(stock.productId)}</span>
        </button>
      ),
    },
    {
      key: "warehouse",
      label: "Warehouse",
      sortable: false,
      render: (stock) => (
        <button
          className="flex items-center gap-2 text-sm text-slate-700 transition-colors hover:text-cyan-600"
          onClick={() => stock.warehouse?.id && navigate(`/warehouse?warehouseId=${stock.warehouse.id}`)}
        >
          <BuildingOffice2Icon className="h-4 w-4 text-slate-400" />
          <div className="text-left">
            <p>{warehouseLabel(stock.warehouse)}</p>
            {stock.warehouse?.code && <p className="text-xs text-slate-400">{stock.warehouse.code}</p>}
          </div>
        </button>
      ),
    },
    {
      key: "quantity",
      label: "On Hand",
      sortable: true,
      render: (stock) => (
        <button
          className="text-sm font-semibold text-slate-800 transition-colors hover:text-cyan-600 hover:underline"
          title={t("View stock movements")}
          onClick={() =>
            navigate(`/stock-movement?productId=${stock.productId}&warehouseId=${stock.warehouse?.id ?? ""}`)
          }
        >
          {num(stock.quantity)}
        </button>
      ),
    },
    {
      key: "reserved",
      label: "Reserved",
      sortable: true,
      render: (stock) => {
        const holds = holdsOf(stock);
        const unassigned = unassignedOf(stock, holds);
        const shown = holds.slice(0, 2);
        const tip = [
          ...holds.map((h) => `${h.quantity} for ${h.forWhom} (${h.document})`),
          ...(unassigned > 0 ? [`${unassigned} ${t("reserved without a document")}`] : []),
        ].join("\n");
        return (
          <div className="text-sm" title={tip || undefined}>
            <span className="text-orange-600">{num(stock.reserved)}</span>
            {num(stock.reserved) > 0 && (
              <div className="mt-0.5 space-y-0.5 text-xs leading-tight text-slate-500 dark:text-slate-400">
                {shown.map((h) => (
                  <p key={h.key} className="max-w-[12rem] truncate">
                    {h.quantity} · {h.forWhom !== "—" ? h.forWhom : h.document}
                  </p>
                ))}
                {holds.length > shown.length && (
                  <p className="text-slate-400">+{holds.length - shown.length} {t("more")}</p>
                )}
                {unassigned > 0 && holds.length === 0 && <p>{t("No document")}</p>}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "available",
      label: "Available",
      sortable: true,
      render: (stock) => <span className="text-sm font-semibold text-emerald-700">{num(stock.available)}</span>,
    },
    {
      key: "reorderLevel",
      label: "Reorder Level",
      sortable: true,
      render: (stock) => <span className="text-sm text-slate-600">{stock.reorderLevel ?? "--"}</span>,
    },
    {
      key: "status",
      label: "Status",
      sortable: false,
      render: (stock) => {
        const status = getStockStatus(stock);
        return (
          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>
            {status.icon}
            {status.label}
          </span>
        );
      },
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (stock) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canUpdate && (
            <button
              type="button"
              onClick={() => openReorder(stock)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600"
              title={t("Set reorder level")}
            >
              <AdjustmentsHorizontalIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={t("Inventory Stock")} description="Stock on hand per product and warehouse" />
      <PageBreadcrumb
        pageTitle="Inventory Stock"
        actions={<AddButton onClick={() => navigate("/stock-movement")} label={t("Receive Stock")} />}
      />

      <div className="w-full max-w-none px-0 py-8">
        <div className="mb-[17px] grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard
            label={t("Stock Records")}
            value={stats.records}
            gradient="from-cyan-50 to-blue-50"
            borderColor="border-cyan-100"
            labelColor="text-cyan-600"
            icon={<ArrowsRightLeftIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("On Hand")}
            value={formatNumber(stats.onHand)}
            gradient="from-emerald-50 to-green-50"
            borderColor="border-emerald-100"
            labelColor="text-emerald-600"
            icon={<CubeIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("Reserved")}
            value={formatNumber(stats.reserved)}
            gradient="from-yellow-50 to-orange-50"
            borderColor="border-yellow-100"
            labelColor="text-yellow-700"
            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("Low / Out of Stock")}
            value={stats.lowOrOut}
            gradient="from-red-50 to-rose-50"
            borderColor="border-red-100"
            labelColor="text-red-600"
            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
          />
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("Stock changes through receipts, stock movements, adjustments and sales.")}
            {warehouseFilter && (
              <>
                {" "}Showing {warehouseLabel(warehouses.find((w) => String(w.id) === warehouseFilter))} only —{" "}
                <button className="font-medium text-cyan-600 hover:text-cyan-700" onClick={() => navigate("/inventory")}>
                  {t("show all warehouses")}
                </button>
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <ListingPdfExportButton
              title={t("Inventory Stock")}
              subtitle={t("Stock on hand per product and warehouse")}
              reportLabel="Inventory Stock Report"
              data={visibleStocks}
              fileName="Inventory_Stock"
              disabled={loading}
              columns={[
                { header: "Product", accessor: (row) => productName(row.productId) },
                { header: "Warehouse", accessor: (row) => warehouseLabel(row.warehouse) },
                { header: "On Hand", accessor: (row) => String(num(row.quantity)) },
                { header: "Reserved", accessor: (row) => String(num(row.reserved)) },
                { header: "Available", accessor: (row) => String(num(row.available)) },
                { header: "Reorder Level", accessor: (row) => (row.reorderLevel != null ? String(row.reorderLevel) : "-") },
                { header: "Status", accessor: (row) => getStockStatus(row).label },
              ]}
              metadata={(rows) => [
                { label: "Stock Records", value: rows.length },
                { label: "On Hand", value: rows.reduce((sum, s) => sum + num(s.quantity), 0) },
                { label: "Reserved", value: rows.reduce((sum, s) => sum + num(s.reserved), 0) },
                { label: "Low / Out of Stock", value: rows.filter((s) => getStockStatus(s).key !== "ok").length },
              ]}
            />

            <button
              onClick={() => setShowAvailabilityModal(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 hover:text-cyan-600"
              title={t("Check stock availability for a product in a warehouse")}
            >
              <ClipboardDocumentCheckIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{t("Check Availability")}</span>
            </button>

            <button
              onClick={() => setShowProductStockModal(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 hover:text-purple-600"
              title={t("View stock for a product across all warehouses")}
            >
              <ChartBarIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{t("Product Summary")}</span>
            </button>

            <button
              onClick={() => setLowOnly((value) => !value)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                lowOnly
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-gray-200 bg-white text-gray-700 hover:bg-red-50 hover:text-red-600"
              }`}
              title={t("Show stock that is low or out")}
            >
              <ExclamationTriangleIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{t(lowOnly ? "Show All" : "Low Stock")}</span>
            </button>
          </div>
        </div>

        <CardNotice card={card} rows={visibleStocks} loading={loading} className="mb-3" />
        <ReusableTable
          data={visibleStocks}
          loadError={listError}
          onRetry={fetchStock}
          columns={columns}
          loading={loading}
          pageSize={PAGE_SIZE}
          defaultSortKey="productId"
          defaultSortOrder="asc"
          enableRowDetails={true}
          rowDetailsTitle="Stock Details"
          rowDetailsExtra={(stock) => <ReservedFor holds={holdsOf(stock)} unassigned={unassignedOf(stock, holdsOf(stock))} onOpen={navigate} />}
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <CubeIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="mb-2 text-sm text-gray-500">
                {t(lowOnly ? "Nothing is low or out of stock" : card.on ? "No records found" : "No stock yet")}
              </p>
              {!lowOnly && !card.on && (
                <button
                  type="button"
                  onClick={() => navigate("/stock-movement")}
                  className="text-xs font-medium text-cyan-600 hover:text-cyan-700"
                >
                  {t("Receive stock on the Stock Movement screen")}
                </button>
              )}
            </div>
          }
        />
      </div>

      {/* Reorder level */}
      <PaginatedPopup
        isOpen={!!reorderStock}
        title={t("Reorder Level")}
        subtitle={
          reorderStock
            ? `${productName(reorderStock.productId)} in ${warehouseLabel(reorderStock.warehouse)}: shows as low stock when available falls to this level.`
            : ""
        }
        onClose={() => setReorderStock(null)}
        onSubmit={saveReorder}
        submitLabel={t("Save")}
        submitting={savingReorder}
        maxWidthClassName="max-w-md"
        fields={[
          <FloatingInput
            key="reorderLevel"
            label={t("Reorder level (empty = no alert)")}
            name="reorderLevel"
            type="text"
            inputMode="numeric"
            value={reorderValue}
            onChange={(e) => setReorderValue(e.target.value)}
          />,
        ]}
      />

      {/* Stock Availability Check */}
      <PaginatedPopup
        isOpen={showAvailabilityModal}
        title={t("Check Stock Availability")}
        subtitle={t("Is enough free stock of a product available in a warehouse?")}
        onClose={() => {
          setShowAvailabilityModal(false);
          setAvailabilityCheck(null);
          setAvailabilityForm({ productId: "", warehouseId: "", requiredQty: "" });
        }}
        submitting={false}
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Availability Check",
            fields: [
              <div key="availability" className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <FloatingSelect
                    label={t("Product")}
                    name="productId"
                    value={availabilityForm.productId}
                    onChange={(e) => setAvailabilityForm({ ...availabilityForm, productId: e.target.value })}
                    options={productOptions}
                  />
                  <FloatingSelect
                    label={t("Warehouse")}
                    name="warehouseId"
                    value={availabilityForm.warehouseId}
                    onChange={(e) => setAvailabilityForm({ ...availabilityForm, warehouseId: e.target.value })}
                    options={warehouseOptions}
                  />
                  <FloatingInput
                    label={t("Required Quantity")}
                    name="requiredQty"
                    type="number"
                    value={availabilityForm.requiredQty}
                    onChange={(e) => setAvailabilityForm({ ...availabilityForm, requiredQty: e.target.value })}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAvailabilityCheck}
                  className="w-full rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={!availabilityForm.productId || !availabilityForm.warehouseId || !availabilityForm.requiredQty}
                >
                  {t("Check Availability")}
                </button>

                {availabilityCheck && (
                  <div
                    className={`mt-4 rounded-lg border p-4 ${
                      availabilityCheck.isAvailable ? "border-green-200 bg-green-50" : "border-red-200 bg-red-50"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {availabilityCheck.isAvailable ? (
                        <CheckCircleIcon className="h-6 w-6 flex-shrink-0 text-green-600" />
                      ) : (
                        <XMarkIcon className="h-6 w-6 flex-shrink-0 text-red-600" />
                      )}
                      <div>
                        <p className={`font-semibold ${availabilityCheck.isAvailable ? "text-green-700" : "text-red-700"}`}>
                          {t(availabilityCheck.isAvailable ? "Stock is available" : "Not enough stock")}
                        </p>
                        <div className="mt-2 space-y-1 text-sm">
                          <p>{t("Required:")} <strong>{availabilityCheck.requiredQty}</strong></p>
                          <p>{t("Available:")} <strong>{availabilityCheck.availableQty}</strong></p>
                          <p>{t("On hand:")} <strong>{availabilityCheck.totalQty}</strong></p>
                          <p>{t("Reserved:")} <strong>{availabilityCheck.reservedQty}</strong></p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>,
            ],
          },
        ]}
      />

      {/* Product Stock Summary */}
      <PaginatedPopup
        isOpen={showProductStockModal}
        title={t("Product Stock Summary")}
        subtitle={t("Stock of one product across all warehouses")}
        onClose={() => {
          setShowProductStockModal(false);
          setSelectedProductForStock(null);
        }}
        submitting={false}
        maxWidthClassName="max-w-4xl"
        tabs={[
          {
            label: "Stock Summary",
            fields: [
              <div key="summary" className="space-y-4">
                <FloatingSelect
                  label={t("Select Product")}
                  name="productId"
                  value={String(selectedProductForStock || "")}
                  onChange={(e) => setSelectedProductForStock(Number(e.target.value) || null)}
                  options={productOptions}
                />

                {selectedProductForStock && productStockData.length > 0 && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-lg bg-cyan-50 p-4 text-center dark:bg-cyan-900/20">
                        <p className="text-xs text-gray-500">{t("On Hand")}</p>
                        <p className="text-2xl font-bold text-cyan-600">
                          {productStockData.reduce((sum, s) => sum + num(s.quantity), 0)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-orange-50 p-4 text-center dark:bg-orange-900/20">
                        <p className="text-xs text-gray-500">{t("Reserved")}</p>
                        <p className="text-2xl font-bold text-orange-600">
                          {productStockData.reduce((sum, s) => sum + num(s.reserved), 0)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-green-50 p-4 text-center dark:bg-green-900/20">
                        <p className="text-xs text-gray-500">{t("Available")}</p>
                        <p className="text-2xl font-bold text-green-600">
                          {productStockData.reduce((sum, s) => sum + num(s.available), 0)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-medium text-gray-700">{t("Warehouse breakdown:")}</p>
                      {productStockData.map((stock) => (
                        <div key={stock.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3 dark:bg-gray-800/40">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <BuildingOffice2Icon className="h-4 w-4 text-slate-400" />
                            <span className="text-sm font-medium">{warehouseLabel(stock.warehouse)}</span>
                            {stock.warehouse?.code && (
                              <span className="text-xs text-slate-400">({stock.warehouse.code})</span>
                            )}
                          </div>
                          <div className="flex gap-4 text-sm">
                            <span>{t("On hand:")} <strong>{num(stock.quantity)}</strong></span>
                            <span className="text-orange-600">{t("Reserved:")} <strong>{num(stock.reserved)}</strong></span>
                            <span className="text-green-600">{t("Available:")} <strong>{num(stock.available)}</strong></span>
                          </div>
                        </div>
                        {num(stock.reserved) > 0 && (
                          <div className="mt-2">
                            <ReservedFor holds={holdsOf(stock)} unassigned={unassignedOf(stock, holdsOf(stock))} onOpen={navigate} compact />
                          </div>
                        )}
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {selectedProductForStock && productStockData.length === 0 && (
                  <div className="py-8 text-center text-gray-500">
                    <CubeIcon className="mx-auto mb-2 h-12 w-12 text-gray-300" />
                    <p>{t("This product is not in stock in any warehouse")}</p>
                  </div>
                )}
              </div>,
            ],
          },
        ]}
      />
    </>
  );
};

export default InventoryStockManager;
