import React, { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  ArrowPathIcon,
  BuildingOfficeIcon,
  ChartBarIcon,
  CheckBadgeIcon,
  CubeIcon,
  ExclamationTriangleIcon,
  PencilSquareIcon,
  TrashIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import DynamicPopup from "../../components/common/Popup";
import PaginatedPopup from "../../components/common/unpopup";
import {
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
} from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { formatAmount, formatMoney, formatNumber } from "../../company/format";

import { t } from "../../i18n/i18n";
import { useDiscardGuard } from "./useDiscardGuard";
import { overLimit } from "./stockRules";
import { inUnit, SHOW_IN, ShowIn, tu } from "../product-catalogue/productUnits";
// ---------- Type Definitions ----------
interface Product {
  id: number;
  productName: string;
  sku?: string;
  // Batch-tracked: its stock is held in batches (Inventory → Batches)
  batchTracking?: boolean;
  // COM-2: the base unit, other units and the usual buying / selling unit (stock figures can be shown in them)
  uom?: string | null;
  units?: { unitCode: string; factor: number }[] | null;
  purchaseUnit?: string | null;
  salesUnit?: string | null;
}

interface Warehouse {
  id: number;
  name: string;
  code?: string;
  locationType?: string;
  active?: boolean;
  createdDate?: string;
  updatedDate?: string;
  createdBy?: string;
  tenantId?: string;
}

interface StockLevel {
  id: number;
  quantity: number;
  reserved: number;
  available: number;
  productId?: number;
  // Weighted-average cost of one unit (from purchase receipts); null until a cost is known
  averageCost?: number | null;
  warehouse?: Warehouse;
  createdDate?: string;
  updatedDate?: string;
  createdBy?: string;
  tenantId?: string;
}

type StockOperation =
  | "add-stock"
  | "reserve"
  | "release";

type StockLevelForm = {
  productId: string;
  warehouseId: string;
  operationType: StockOperation;
  quantity: string;
  // Opening stock only: what one unit cost
  unitCost: string;
};

const API_URL = "/v1/api/inventory";
// Products live in the product catalogue (the purchase service no longer serves them)
const PRODUCT_URL = "/v1/api/common/products";
const PAGE_SIZE = 10;

const PRODUCT_ROUTE = "/purchase-products";
const WAREHOUSE_ROUTE = "/warehouse";

const emptyForm: StockLevelForm = {
  productId: "",
  warehouseId: "",
  operationType: "add-stock",
  quantity: "",
  unitCost: "",
};

/** The most an operation can move: what is free can be reserved, what is reserved can be released. */
const mostOf = (operation: StockOperation, stock: StockLevel): number | null =>
  operation === "reserve" ? Number(stock.available) || 0 : operation === "release" ? Number(stock.reserved) || 0 : null;

const STOCK_OPERATIONS: Record<
  StockOperation,
  { label: string; endpoint: string; successMessage: string }
> = {
  "add-stock": {
    label: "Add Stock",
    endpoint: "add-stock",
    successMessage: "Stock added successfully",
  },
  reserve: {
    label: "Reserve",
    endpoint: "reserve",
    successMessage: "Stock reserved successfully",
  },
  release: {
    label: "Release",
    endpoint: "release",
    successMessage: "Reserved stock released successfully",
  },
};

// ---------- Helpers ----------
function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    return data?.message || data?.detail || data?.error || data?.title || fallback;
  }
  return fallback;
}

function getStockStatus(available: number, quantity: number) {
  if (quantity === 0) {
    return {
      color: "bg-gray-50 text-gray-600 border-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
      label: "No Stock",
      icon: <XCircleIcon className="mr-1 h-3 w-3" />,
    };
  }
  const percentage = (available / quantity) * 100;
  if (percentage <= 20) {
    return {
      color: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900",
      label: "Low Stock",
      icon: <ExclamationTriangleIcon className="mr-1 h-3 w-3" />,
    };
  }
  if (percentage <= 50) {
    return {
      color: "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900",
      label: "Medium Stock",
      icon: <ChartBarIcon className="mr-1 h-3 w-3" />,
    };
  }
  return {
    color: "bg-green-50 text-green-700 border-green-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-900",
    label: "Healthy Stock",
    icon: <CheckBadgeIcon className="mr-1 h-3 w-3" />,
  };
}

function getProductId(stock: StockLevel): number | undefined {
  return stock.productId;
}

function getWarehouseId(stock: StockLevel): number | undefined {
  return stock.warehouse?.id;
}

function getProductName(stock: StockLevel, products: Product[]) {
  const id = getProductId(stock);
  const product = products.find((p) => p.id === id);
  return product ? product.productName : "N/A";
}

function getProductSku(stock: StockLevel, products: Product[]) {
  const id = getProductId(stock);
  const product = products.find((p) => p.id === id);
  return product?.sku || "";
}

function getWarehouseName(stock: StockLevel) {
  return stock.warehouse?.name || "N/A";
}

function getWarehouseCode(stock: StockLevel) {
  return stock.warehouse?.code || "";
}

// ---------- Component ----------
const StockLevelsManager: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const token = localStorage.getItem("accessToken");
  const headers = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : undefined;
  const navigate = useNavigate();

  const [stockLevels, setStockLevels] = useState<StockLevel[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  // COM-2: the unit stock figures are also shown in (remembered on this device)
  const [showIn, setShowIn] = useState<ShowIn>(() => {
    try { return (localStorage.getItem("stock.showIn") as ShowIn) || "BASE"; } catch { return "BASE"; }
  });
  const chooseShowIn = (value: ShowIn) => {
    setShowIn(value);
    try { localStorage.setItem("stock.showIn", value); } catch { /* only a convenience */ }
  };
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [form, setForm] = useState<StockLevelForm>(emptyForm);
  const [showFormModal, setShowFormModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingStock, setDeletingStock] = useState<StockLevel | null>(null);
  const [editingStock, setEditingStock] = useState<StockLevel | null>(null);

  useEffect(() => {
    fetchStockLevels();
    fetchProducts();
    fetchWarehouses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchStockLevels = async () => {
    try {
      setLoading(true);
      const res = await axios.get<StockLevel[]>(`${API_URL}/stock-levels`, { headers });
      const data = Array.isArray(res.data)
        ? res.data
        : (res.data as any)?.content || (res.data as any)?.data || [];
      setStockLevels(data);
      if (data.length === 0) ToasterService.noData("No stock levels found");
    } catch (error) {
      ToasterService.error(
        "Failed to load stock levels",
        getErrorMessage(error, "Please try again.")
      );
      setStockLevels([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await axios.get<Product[]>(PRODUCT_URL, { headers });
      const data = Array.isArray(res.data)
        ? res.data
        : (res.data as any)?.content || (res.data as any)?.data || [];
      setProducts(data);
    } catch (error) {
      ToasterService.error("Failed to load products", getErrorMessage(error, "Please try again."));
    }
  };

  const fetchWarehouses = async () => {
    try {
      const res = await axios.get<Warehouse[]>(`${API_URL}/warehouses`, { headers });
      const data = Array.isArray(res.data)
        ? res.data
        : (res.data as any)?.content || (res.data as any)?.data || [];
      setWarehouses(data);
    } catch (error) {
      ToasterService.error("Failed to load warehouses", getErrorMessage(error, "Please try again."));
    }
  };

  // ---------- Stock operation handlers ----------
  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((current) => ({ ...current, [name]: value } as StockLevelForm));
  };

  const goToProduct = (productId?: number) => {
    if (!productId) return;
    navigate(`${PRODUCT_ROUTE}?productId=${productId}`, { state: { productId } });
  };

  const goToWarehouse = (warehouseId?: number, warehouseName?: string) => {
    if (!warehouseId) return;
    navigate(`${WAREHOUSE_ROUTE}?warehouseId=${warehouseId}`, {
      state: { warehouseId, warehouseName },
    });
  };

  const buildOperationUrl = (
    warehouseId: string,
    productId: string,
    operationType: StockOperation,
    quantity: string
  ) => {
    const endpoint = STOCK_OPERATIONS[operationType].endpoint;
    return `${API_URL}/stock-levels/warehouse/${warehouseId}/product/${productId}/${endpoint}?quantity=${quantity}`;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const quantity = Number(form.quantity) || 0;

    if (!form.productId) {
      ToasterService.error("Required field missing", "Product selection is required.");
      return;
    }
    if (!form.warehouseId) {
      ToasterService.error("Required field missing", "Warehouse selection is required.");
      return;
    }
    if (!form.operationType) {
      ToasterService.error("Required field missing", "Operation type is required.");
      return;
    }
    if (quantity <= 0) {
      ToasterService.error("Invalid quantity", "Quantity must be greater than 0.");
      return;
    }
    const tooMany = editingStock ? overLimit(quantity, mostOf(form.operationType, editingStock)) : null;
    if (tooMany) {
      ToasterService.error("Invalid quantity", tooMany);
      return;
    }
    const unitCost = form.unitCost.trim() === "" ? null : Number(form.unitCost);
    if (!editingStock && unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0)) {
      ToasterService.error("Invalid unit cost", "Enter what one unit cost, or leave it empty.");
      return;
    }

    try {
      setSubmitting(true);

      if (!editingStock) {
        const payload = {
          id: 0,
          createdDate: new Date().toISOString(),
          updatedDate: new Date().toISOString(),
          quantity,
          reserved: 0,
          available: quantity,
          productId: Number(form.productId),
          warehouse: { id: Number(form.warehouseId) },
          // Opening stock at its cost starts the weighted average
          averageCost: unitCost,
        };
        await axios.post(`${API_URL}/stock-levels`, payload, { headers });
        ToasterService.success("Stock level created successfully");
      } else {
        const operationType = form.operationType;
        const url = buildOperationUrl(
          form.warehouseId,
          form.productId,
          operationType,
          String(quantity)
        );
        await axios.put(url, null, { headers });
        ToasterService.success(STOCK_OPERATIONS[operationType].successMessage);
      }

      closeForm();
      fetchStockLevels();
    } catch (error) {
      ToasterService.error(
        editingStock
          ? `Failed to ${STOCK_OPERATIONS[form.operationType].label.toLowerCase()}`
          : "Failed to create stock level",
        getErrorMessage(error, "Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openCreate = () => {
    setEditingStock(null);
    setForm(emptyForm);
    setShowFormModal(true);
  };

  const openEdit = (stock: StockLevel) => {
    setEditingStock(stock);
    setForm({
      productId: String(getProductId(stock) ?? ""),
      warehouseId: String(getWarehouseId(stock) ?? ""),
      operationType: "add-stock",
      quantity: "",
      unitCost: "",
    });
    setShowFormModal(true);
  };

  const closeForm = () => {
    setForm(emptyForm);
    setEditingStock(null);
    setShowFormModal(false);
  };
  const { requestClose, discardDialog } = useDiscardGuard(showFormModal, form, closeForm);

  const confirmDelete = async () => {
    if (!deletingStock) return;

    try {
      await axios.delete(`${API_URL}/stock-levels/${deletingStock.id}`, { headers });
      ToasterService.success("Stock level deleted");
      setStockLevels((current) => current.filter((item) => item.id !== deletingStock.id));
    } catch (error) {
      ToasterService.error(
        "Failed to delete stock level",
        getErrorMessage(error, "Please try again.")
      );
    } finally {
      setDeletingStock(null);
    }
  };

  // ---------- Stats ----------
  const stats = useMemo(
    () => ({
      totalStock: stockLevels.reduce((sum, s) => sum + s.quantity, 0),
      totalAvailable: stockLevels.reduce((sum, s) => sum + s.available, 0),
      totalReserved: stockLevels.reduce((sum, s) => sum + s.reserved, 0),
      lowStockCount: stockLevels.filter((s) => {
        if (s.quantity === 0) return true;
        const percentage = (s.available / s.quantity) * 100;
        return percentage <= 20;
      }).length,
    }),
    [stockLevels]
  );

  const productOptions = useMemo(() => {
    return products.map((product) => ({
      id: String(product.id),
      name: product.productName,
    }));
  }, [products]);

  const warehouseOptions = useMemo(() => {
    return warehouses.map((warehouse) => ({
      id: String(warehouse.id),
      name: warehouse.code ? `${warehouse.name} (${warehouse.code})` : warehouse.name,
    }));
  }, [warehouses]);

  const operationTypeOptions = useMemo(() => {
    return (Object.keys(STOCK_OPERATIONS) as StockOperation[]).map((key) => ({
      id: key,
      name: STOCK_OPERATIONS[key].label,
    }));
  }, []);

  // ---------- Table columns ----------
  // COM-2: a figure (in the base unit) also in the chosen unit, e.g. 53 → 2 CARTON + 5 PCS
  const alsoIn = (stock: StockLevel, quantity: number) => {
    const shown = inUnit(quantity, products.find((p) => p.id === getProductId(stock)), showIn);
    return shown ? <span className="block text-xs font-normal text-slate-500 dark:text-gray-400">{shown}</span> : null;
  };
  const columns: ColumnDef<StockLevel>[] = [
    {
      key: "product",
      label: "Product",
      sortable: true,
      sortValueGetter: (stock) => getProductName(stock, products),
      detailFormatter: (stock) => getProductName(stock, products), // Fixes drawer display
      render: (stock) => {
        const productId = getProductId(stock);
        return (
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-500/10 bg-cyan-50 dark:border-cyan-800 dark:bg-cyan-950/40">
              <CubeIcon className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
            </div>
            <div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToProduct(productId);
                }}
                className="text-left text-sm font-semibold text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
                title={t("View product")}
              >
                {getProductName(stock, products)}
              </button>
              {getProductSku(stock, products) && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {t("SKU:")} {getProductSku(stock, products)}
                </div>
              )}
              {/* Batch-tracked: this stock, batch by batch */}
              {products.find((p) => String(p.id) === String(productId))?.batchTracking && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const params = new URLSearchParams({ productId: String(productId ?? ""), productName: getProductName(stock, products) });
                    const warehouseId = (stock as any).warehouse?.id ?? (stock as any).warehouseId;
                    if (warehouseId != null) params.set("warehouseId", String(warehouseId));
                    navigate(`/batch?${params.toString()}`);
                  }}
                  className="text-xs font-medium text-cyan-600 hover:underline dark:text-cyan-400"
                  title={t("See this stock batch by batch")}
                >
                  {t("By batch →")}
                </button>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "warehouse",
      label: "Warehouse",
      sortable: true,
      sortValueGetter: (stock) => getWarehouseName(stock),
      detailFormatter: (stock) => getWarehouseName(stock), // Fixes drawer display
      render: (stock) => {
        const warehouseId = getWarehouseId(stock);
        const warehouseName = getWarehouseName(stock);
        return (
          <div className="flex items-center gap-2">
            <BuildingOfficeIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            {warehouseId ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToWarehouse(warehouseId, warehouseName);
                }}
                className="text-left text-sm font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
                title={t("View warehouse")}
              >
                {warehouseName}
              </button>
            ) : (
              <span className="text-sm text-slate-700 dark:text-slate-300">{warehouseName}</span>
            )}
          </div>
        );
      },
    },
    {
      key: "quantity",
      label: "Total Qty",
      sortable: true,
      render: (stock) => (
        <span className="text-sm font-medium text-slate-900 dark:text-white">{stock.quantity}{alsoIn(stock, stock.quantity)}</span>
      ),
    },
    {
      key: "reserved",
      label: "Reserved",
      sortable: true,
      render: (stock) => <span className="text-sm text-yellow-600 dark:text-amber-400">{stock.reserved}{alsoIn(stock, stock.reserved)}</span>,
    },
    {
      key: "available",
      label: "Available",
      sortable: true,
      render: (stock) => (
        <span className="text-sm font-bold text-green-600 dark:text-emerald-400">{stock.available}{alsoIn(stock, stock.available)}</span>
      ),
    },
    {
      key: "averageCost",
      label: "Avg Cost",
      sortable: true,
      sortValueGetter: (stock) => Number(stock.averageCost ?? -1),
      detailFormatter: (stock) => (stock.averageCost == null ? "Not known yet" : formatAmount(stock.averageCost)),
      render: (stock) =>
        stock.averageCost == null ? (
          <span className="text-xs text-slate-400" title={t("No purchase cost recorded for this stock yet")}>—</span>
        ) : (
          <span className="text-sm text-slate-700 dark:text-slate-200">{formatAmount(stock.averageCost)}</span>
        ),
    },
    {
      key: "stockValue",
      label: "Value",
      sortable: true,
      sortValueGetter: (stock) => (stock.averageCost == null ? -1 : stock.quantity * Number(stock.averageCost)),
      detailFormatter: (stock) => (stock.averageCost == null ? "—" : formatMoney(stock.quantity * Number(stock.averageCost))),
      render: (stock) =>
        stock.averageCost == null ? (
          <span className="text-xs text-slate-400">—</span>
        ) : (
          <span className="text-sm font-medium text-slate-900 dark:text-white">{formatMoney(stock.quantity * Number(stock.averageCost))}</span>
        ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      sortValueGetter: (stock) => getStockStatus(stock.available, stock.quantity).label,
      detailFormatter: (stock) => getStockStatus(stock.available, stock.quantity).label, // Fixes drawer display
      render: (stock) => {
        const status = getStockStatus(stock.available, stock.quantity);
        return (
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${status.color}`}
          >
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
        <div className="flex justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
          {canUpdate && (<button
            type="button"
            onClick={() => openEdit(stock)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
            title={t("Adjust Stock")}
          >
            <PencilSquareIcon className="h-4 w-4" />
          </button>)}
          {canDelete && (<button
            type="button"
            onClick={() => setDeletingStock(stock)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title={t("Delete")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>)}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta
        title={t("Stock Levels")}
        description="Monitor and manage inventory stock levels"
      />
      <PageBreadcrumb
        pageTitle="Stock Levels"
        actions={<AddButton onClick={openCreate} label={t("Add Stock")} />}
      />

      <div className="w-full max-w-none px-0 py-8">
        <div className="mb-[17px] grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard
            label={t("Total Stock")}
            value={formatNumber(stats.totalStock)}
            icon={<CubeIcon />}
          />
          <StatsCard
            label={t("Available Stock")}
            value={formatNumber(stats.totalAvailable)}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
            icon={<CheckBadgeIcon />}
          />
          <StatsCard
            label={t("Reserved Stock")}
            value={formatNumber(stats.totalReserved)}
            gradient="from-yellow-50 to-amber-50"
            borderColor="border-yellow-100"
            labelColor="text-yellow-700"
            icon={<ChartBarIcon />}
          />
          <StatsCard
            label={t("Low Stock Items")}
            value={stats.lowStockCount}
            gradient="from-red-50 to-rose-50"
            borderColor="border-red-100"
            labelColor="text-red-600"
            icon={<ExclamationTriangleIcon />}
          />
        </div>

        {/* 
          CHANGED: 
          - Removed onRowClick={openView} 
          - Added enableRowDetails={true} and rowDetailsTitle 
          This makes it use the standard right-side drawer like other modules.
        */}
        {products.some((p) => (p.units?.length ?? 0) > 0) && (
          <div className="flex items-center justify-end gap-2 text-sm text-slate-600 dark:text-gray-300">
            <label htmlFor="stock-show-in">{tu("Show in")}</label>
            <select id="stock-show-in" value={showIn} onChange={(e) => chooseShowIn(e.target.value as ShowIn)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white">
              {SHOW_IN.map((o) => <option key={o.id} value={o.id}>{tu(o.label)}</option>)}
            </select>
          </div>
        )}
        <ReusableTable
          data={stockLevels}
          columns={columns}
          loading={loading}
          pageSize={PAGE_SIZE}
          defaultSortKey="available"
          defaultSortOrder="desc"
          enableRowDetails={true}
          rowDetailsTitle="Stock Level Details"
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <CubeIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
              <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">{t("No stock levels found")}</p>
              {canCreate && (<button
                type="button"
                onClick={openCreate}
                className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {t("Add your first stock")}
              </button>)}
            </div>
          }
        />
      </div>

      {/* Stock Operation Modal */}
      {discardDialog}
      <PaginatedPopup
        isOpen={showFormModal}
        title={t(editingStock ? "Adjust Stock" : "Add Stock")}
        subtitle={t(
          editingStock
            ? "Choose an operation and quantity to apply to this stock level"
            : "Select a product, warehouse, and quantity to add to stock"
        )}
        onClose={requestClose}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel={
          submitting
            ? "Processing..."
            : editingStock
            ? STOCK_OPERATIONS[form.operationType].label
            : "Create"
        }
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Details",
            fields: [
              <FloatingSelect
                key="productId"
                label={t("Product")}
                name="productId"
                value={form.productId}
                onChange={handleChange}
                options={productOptions}
                required
                disabled={!!editingStock}
              />,
              <FloatingSelect
                key="warehouseId"
                label={t("Warehouse")}
                name="warehouseId"
                value={form.warehouseId}
                onChange={handleChange}
                options={warehouseOptions}
                required
                disabled={!!editingStock}
              />,
            ],
          },
          {
            label: "Operation",
            fields: editingStock
              ? [
                  <FloatingSelect
                    key="operationType"
                    label={t("Operation Type")}
                    name="operationType"
                    value={form.operationType}
                    onChange={handleChange}
                    options={operationTypeOptions}
                    required
                  />,
                  <FloatingInput
                    key="quantity"
                    label={t("Quantity")}
                    name="quantity"
                    type="number"
                    min={1}
                    value={form.quantity}
                    onChange={handleChange}
                    required
                  />,
                  <p key="operation-hint" className="text-xs text-gray-500 dark:text-slate-400">
                    {form.operationType === "add-stock" &&
                      "Adds quantity to the total stock for this product/warehouse."}
                    {form.operationType === "reserve" &&
                      "Moves quantity from available into reserved (e.g. for a pending order)."}
                    {form.operationType === "release" &&
                      "Moves quantity from reserved back into available (e.g. order cancelled)."}
                    {" "}{t("To take stock out, use Stock Adjustments; sales take it out themselves.")}
                  </p>,
                ]
              : [
                  <FloatingInput
                    key="quantity"
                    label={t("Quantity")}
                    name="quantity"
                    type="number"
                    min={1}
                    value={form.quantity}
                    onChange={handleChange}
                    required
                  />,
                  <FloatingInput
                    key="unitCost"
                    label={t("Unit cost (optional)")}
                    name="unitCost"
                    type="number"
                    min={0}
                    step="any"
                    value={form.unitCost}
                    onChange={handleChange}
                  />,
                  <p key="operation-hint" className="text-xs text-gray-500 dark:text-slate-400">
                    This creates a new stock level record for this product/warehouse
                    with the given quantity as initial stock. The unit cost starts the average cost used to value
                    it; purchase receipts then update it.
                  </p>,
                ],
          },
        ]}
      />

      {/* Delete Confirmation Modal */}
      <DynamicPopup
        isPopupOpen={!!deletingStock}
        setIsPopupOpen={(open: boolean) => {
          if (!open) setDeletingStock(null);
        }}
        icon={<TrashIcon className="h-6 w-6 text-red-600 dark:text-red-400" />}
        iconBg="bg-red-100 dark:bg-red-950/40"
        innerText={t("Delete Stock Level")}
        subText={
          deletingStock
            ? `Are you sure you want to delete the stock level for "${getProductName(
                deletingStock,
                products
              )}" at "${getWarehouseName(deletingStock)}"? ${t("It has {count} on hand.", { count: formatNumber(Number(deletingStock.quantity) || 0) })} This action cannot be undone.`
            : "Are you sure you want to delete this stock level?"
        }
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingStock(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
};

export default StockLevelsManager;