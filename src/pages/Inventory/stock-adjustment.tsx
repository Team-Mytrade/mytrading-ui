import React, { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  ArrowDownIcon,
  ArrowPathIcon,
  ArrowUpIcon,
  ChartBarIcon,
  ClipboardDocumentCheckIcon,
  EyeIcon,
} from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import PaginatedPopup from "../../components/common/unpopup";
import {
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
} from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { todayIso } from "../../utils/localDate";
import { usePermissions } from "../../access/usePermissions";
import { formatNumber, formatDate, formatDateTime } from "../../company/format";

import { t } from "../../i18n/i18n";
import { useDiscardGuard } from "./useDiscardGuard";
import { tu } from "../product-catalogue/productUnits";
import { quantityProblem } from "../Purchase/lineNumbers";
import { codeName, futureDate, overLimit, stockAt, stockText, type StockRow } from "./stockRules";
// ========================== ENUM OPTION TYPE ==========================
interface EnumOption {
  id: string;
  name: string;
}

// ========================== DATA MODELS ==========================
interface Product {
  id: number;
  productName: string;
  productCode?: string;
  currentStock?: number;
  // COM-2: the base unit stock is kept in, and the other units (CARTON of 24) a count can be entered in
  uom?: string | null;
  units?: { unitCode: string; factor: number }[] | null;
}

interface Warehouse {
  id: number;
  createdDate?: string;
  updatedDate?: string;
  createdBy?: string;
  tenantId?: string;
  name: string;
  code?: string;
  active?: boolean;
  locationType?: "MAIN" | "SUB" | "STORE";
  location?: string;
  stockLevels?: any[];
  batches?: any[];
  serialNumbers?: any[];
  stockMovements?: any[];
  stockAdjustments?: any[];
  stockEntries?: any[];
}

interface Batch {
  id: number;
  createdDate?: string;
  updatedDate?: string;
  createdBy?: string;
  tenantId?: string;
  batchNumber: string;
  manufacturingDate?: string;
  productId?: number;
  warehouse?: Warehouse | null;
  inspections?: any[];
  expiryDate?: string;
  quantity?: number;
}

interface SerialNumber {
  id: number;
  createdDate?: string;
  updatedDate?: string;
  createdBy?: string;
  tenantId?: string;
  serial: string;
  warrantyStart?: string;
  warrantyEnd?: string;
  batchId?: number;
  productId?: number;
  productNumber?: string;
  warehouse?: Warehouse | null;
  batch?: Batch | null;
  inspections?: any[];
  status?: "AVAILABLE" | "SOLD" | "DAMAGED";
  // The serial numbers list names it so
  currentStatus?: string | null;
}

enum AdjustmentType {
  POSITIVE = "POSITIVE",
  NEGATIVE = "NEGATIVE",
}

interface StockAdjustment {
  id: number;
  createdDate?: string;
  updatedDate?: string;
  createdBy?: string;
  tenantId?: string;
  adjustmentDate: string;
  reason: string;
  quantity: number;
  // COM-2: entered as unitQuantity of unitCode (2 CARTON); quantity is then the base units (48)
  unitCode?: string | null;
  unitQuantity?: number | null;
  adjustmentType: AdjustmentType;
  productId?: number;
  product?: Product;
  warehouse?: Warehouse;
  batch?: Batch;
  serialNumber?: SerialNumber;
}

type StockAdjustmentForm = {
  adjustmentDate: string;
  reason: string;
  quantity: string;
  // COM-2: the unit the quantity is in ("" = the base unit)
  unitCode: string;
  adjustmentType: AdjustmentType;
  productId: string;
  warehouseId: string;
  batchId: string;
  serialNumberId: string;
};

const API_URL = "/v1/api/inventory";
// Products live in the product catalogue (the purchase service no longer serves them)
const PRODUCT_URL = "/v1/api/common";
const PAGE_SIZE = 10;

const PRODUCT_ROUTE = "/purchase-products";
const WAREHOUSE_ROUTE = "/warehouse";
const BATCH_ROUTE = "/batch";

const emptyForm: StockAdjustmentForm = {
  adjustmentDate: todayIso(),
  reason: "",
  quantity: "",
  unitCode: "",
  adjustmentType: AdjustmentType.POSITIVE,
  productId: "",
  warehouseId: "",
  batchId: "",
  serialNumberId: "",
};

// ========================== HELPERS ==========================
function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    return data?.message || data?.detail || data?.error || data?.title || fallback;
  }
  return fallback;
}

// Dark-mode-aware badges
function getTypeBadge(type: AdjustmentType) {
  if (type === "POSITIVE") {
    return "bg-green-50 text-green-700 border-green-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-800";
  }
  return "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border-red-800";
}

function getTypeIcon(type: AdjustmentType) {
  if (type === "POSITIVE") {
    return <ArrowUpIcon className="mr-1 h-3 w-3" />;
  }
  return <ArrowDownIcon className="mr-1 h-3 w-3" />;
}

function getBatchWarehouseId(batch?: Batch | null) {
  return Number(batch?.warehouse && typeof batch.warehouse !== "string" ? batch.warehouse.id : 0);
}

function getSerialBatchId(serial?: SerialNumber | null) {
  return Number(serial?.batch?.id ?? serial?.batchId ?? 0);
}

const serialStatus = (serial?: SerialNumber | null) => String(serial?.currentStatus ?? serial?.status ?? "").toUpperCase();

function getSerialWarehouseId(serial?: SerialNumber | null) {
  return Number(
    serial?.warehouse && typeof serial.warehouse !== "string" ? serial.warehouse.id : 0
  );
}

// ========================== ENUM NORMALIZATION ==========================
function normalizeEnumOptions(raw: any, fallback: EnumOption[]): EnumOption[] {
  const list = Array.isArray(raw) ? raw : raw?.content || raw?.data || raw?.result || [];
  if (!Array.isArray(list) || list.length === 0) return fallback;

  const options: EnumOption[] = list
    .map((item: any): EnumOption | null => {
      if (typeof item === "string") {
        return { id: item.toUpperCase(), name: item };
      }
      if (item && typeof item === "object") {
        const id = item.id ?? item.value ?? item.code ?? item.key ?? item.name;
        const name = item.name ?? item.label ?? item.description ?? item.value ?? id;
        if (id == null) return null;
        return { id: String(id).toUpperCase(), name: String(name ?? id) };
      }
      return null;
    })
    .filter((option): option is EnumOption => option !== null);

  return options.length > 0 ? options : fallback;
}

// ========================== MAIN COMPONENT ==========================
const StockAdjustmentManager: React.FC = () => {
  const { canCreate } = usePermissions();
  const token = localStorage.getItem("accessToken");
  const headers = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : undefined;
  const navigate = useNavigate();

  // ---------- State ----------
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [serialNumbers, setSerialNumbers] = useState<SerialNumber[]>([]);
  // null while unknown: the server then decides alone
  const [stockLevels, setStockLevels] = useState<StockRow[] | null>(null);
  // Where each batch has stock: a transfer can leave one batch in two warehouses
  const [batchStock, setBatchStock] = useState<{ batchId?: number; warehouseId?: number; quantity?: number | null }[]>([]);
  const [filteredBatches, setFilteredBatches] = useState<Batch[]>([]);
  const [filteredSerialNumbers, setFilteredSerialNumbers] = useState<SerialNumber[]>([]);
  const [form, setForm] = useState<StockAdjustmentForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [viewingAdjustment, setViewingAdjustment] = useState<StockAdjustment | null>(null);
  const [showViewModal, setShowViewModal] = useState(false);

  const [adjustmentTypeOptions, setAdjustmentTypeOptions] = useState<EnumOption[]>([
    { id: "POSITIVE", name: "Stock In" },
    { id: "NEGATIVE", name: "Stock Out" },
  ]);

  const [reasonOptions, setReasonOptions] = useState<EnumOption[]>([]);

  useEffect(() => {
    fetchAllData();
    fetchAdjustmentTypeOptions();
    fetchReasonOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAllData = async () => {
    try {
      setLoading(true);
      await Promise.all([
        fetchAdjustments(),
        fetchProducts(),
        fetchWarehouses(),
        fetchBatches(),
        fetchSerialNumbers(),
        fetchStock(),
      ]);
    } catch (error) {
      ToasterService.error("Failed to load data", getErrorMessage(error, "Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const unwrapList = (resData: any): any[] => {
    let raw = resData;
    if (typeof raw === "string") {
      try {
        raw = JSON.parse(raw);
      } catch {
        return [];
      }
    }
    if (Array.isArray(raw)) return raw;
    if (raw?.content && Array.isArray(raw.content)) return raw.content;
    if (raw?.data && Array.isArray(raw.data)) return raw.data;
    if (raw?.items && Array.isArray(raw.items)) return raw.items;
    return [];
  };

  const fetchAdjustments = async () => {
    try {
      const res = await axios.get(`${API_URL}/stock-adjustments`, { headers });
      const data = unwrapList(res.data);
      setAdjustments(data);
      if (data.length === 0) ToasterService.noData("No stock adjustments found");
    } catch (error) {
      ToasterService.error(
        "Failed to load stock adjustments",
        getErrorMessage(error, "Please try again.")
      );
      setAdjustments([]);
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await axios.get(`${PRODUCT_URL}/products`, { headers });
      setProducts(unwrapList(res.data));
    } catch (error) {
      ToasterService.error("Failed to load products", getErrorMessage(error, "Please try again."));
    }
  };

  const fetchWarehouses = async () => {
    try {
      const res = await axios.get(`${API_URL}/warehouses`, { headers });
      setWarehouses(unwrapList(res.data));
    } catch (error) {
      ToasterService.error("Failed to load warehouses", getErrorMessage(error, "Please try again."));
    }
  };

  const fetchBatches = async () => {
    try {
      const res = await axios.get(`${API_URL}/batches`, { headers });
      setBatches(unwrapList(res.data));
    } catch (error) {
      ToasterService.error("Failed to load batches", getErrorMessage(error, "Please try again."));
    }
  };

  const fetchSerialNumbers = async () => {
    try {
      const res = await axios.get(`${API_URL}/serial-numbers`, { headers });
      setSerialNumbers(unwrapList(res.data));
    } catch (error) {
      ToasterService.error("Failed to load serial numbers", getErrorMessage(error, "Please try again."));
    }
  };

  const fetchStock = async () => {
    const [levels, perBatch] = await Promise.allSettled([
      axios.get(`${API_URL}/stock-levels`, { headers }),
      axios.get(`${API_URL}/batches/stock-details`, { headers }),
    ]);
    setStockLevels(levels.status === "fulfilled" ? unwrapList(levels.value.data) : null);
    setBatchStock(perBatch.status === "fulfilled" ? unwrapList(perBatch.value.data) : []);
  };

  const fetchAdjustmentTypeOptions = async () => {
    try {
      const res = await axios.get(`${API_URL}/enums?type=ADJUSTMENT_TYPE`, { headers });
      const normalized = normalizeEnumOptions(res.data, [
        { id: "POSITIVE", name: "Stock In" },
        { id: "NEGATIVE", name: "Stock Out" },
      ]);
      setAdjustmentTypeOptions(normalized);
    } catch (error) {
      console.error("Failed to load adjustment type enums, using defaults", error);
      setAdjustmentTypeOptions([
        { id: "POSITIVE", name: "Stock In" },
        { id: "NEGATIVE", name: "Stock Out" },
      ]);
    }
  };

  const fetchReasonOptions = async () => {
    try {
      const res = await axios.get(`${API_URL}/enums?type=STOCKADJUSTMENT_REASON`, { headers });
      const normalized = normalizeEnumOptions(res.data, []);
      setReasonOptions(normalized);
      if (normalized.length === 0) {
        ToasterService.warning("No adjustment reasons found in the system.");
      }
    } catch (error) {
      console.error("Failed to load adjustment reason enums", error);
      setReasonOptions([]);
      ToasterService.error(
        "Failed to load adjustment reasons",
        "Please refresh or contact support."
      );
    }
  };

  // ---------- Display helpers ----------
  const getReasonLabel = (reasonId?: string | null) => {
    if (!reasonId) return "-";
    const found = reasonOptions.find((opt) => opt.id === reasonId);
    return codeName(found ? found.name : reasonId);
  };

  const getTypeLabel = (typeId?: string | null) => {
    if (!typeId) return "-";
    const found = adjustmentTypeOptions.find((opt) => opt.id === typeId);
    return codeName(found ? found.name : typeId);
  };

  const getProductDisplayName = (adjustment: StockAdjustment) => {
    const productId = adjustment.productId ?? adjustment.product?.id;
    const product = products.find((p) => p.id === productId);
    if (product) {
      return product.productCode
        ? `${product.productName} (${product.productCode})`
        : product.productName;
    }
    return adjustment.product?.productName || "N/A";
  };

  const goToProduct = (productId?: number) => {
    if (!productId) return;
    navigate(`${PRODUCT_ROUTE}?productId=${productId}`, { state: { productId } });
  };

  const goToWarehouse = (warehouse?: Warehouse) => {
    if (!warehouse?.id) return;
    navigate(
      `${WAREHOUSE_ROUTE}?warehouseId=${warehouse.id}&warehouseName=${encodeURIComponent(
        warehouse.name || ""
      )}`,
      { state: { warehouseId: warehouse.id, warehouseName: warehouse.name } }
    );
  };

  const goToBatch = (batch?: Batch) => {
    if (!batch?.id) return;
    navigate(
      `${BATCH_ROUTE}?batchId=${batch.id}&batchName=${encodeURIComponent(
        batch.batchNumber || ""
      )}`,
      { state: { batchId: batch.id, batchNumber: batch.batchNumber } }
    );
  };

  // ---------- Form handlers ----------
  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setForm((current) => ({
      ...current,
      [name]: value,
      // A serial number is one piece
      ...(name === "serialNumberId" && value ? { quantity: "1", unitCode: "" } : {}),
      // An inactive warehouse is offered only for taking stock out
      ...(name === "adjustmentType" ? { warehouseId: "", batchId: "", serialNumberId: "" } : {}),
    }));
  };

  // Batch and serial number are optional: a product without batches is adjusted without one
  const serialsOfProduct = (productId: string) =>
    serialNumbers.filter((sn) => sn.productId === Number(productId));

  const handleProductChange = (productId: string) => {
    setForm((prev) => ({ ...prev, productId, unitCode: "", batchId: "", serialNumberId: "" }));
    if (productId) {
      const filtered = batches.filter((b) => b.productId === Number(productId));
      setFilteredBatches(filtered);
      setFilteredSerialNumbers(serialsOfProduct(productId));
    } else {
      setFilteredBatches([]);
      setFilteredSerialNumbers([]);
    }
  };

  const handleWarehouseChange = (warehouseId: string) => {
    setForm((prev) => ({ ...prev, warehouseId, batchId: "", serialNumberId: "" }));

    if (!form.productId) {
      setFilteredBatches([]);
      setFilteredSerialNumbers([]);
      return;
    }

    const filtered = batches.filter((batch) => batch.productId === Number(form.productId));
    setFilteredBatches(filtered);
    setFilteredSerialNumbers(serialsOfProduct(form.productId));
  };

  const handleBatchChange = (batchId: string) => {
    setForm((prev) => ({ ...prev, batchId, serialNumberId: "" }));
    if (batchId) {
      const filtered = serialNumbers.filter((sn) => {
        const matchesBatch = getSerialBatchId(sn) === Number(batchId);
        const matchesProduct = !form.productId || sn.productId === Number(form.productId);
        return matchesBatch && matchesProduct;
      });
      setFilteredSerialNumbers(filtered);
    } else {
      setFilteredSerialNumbers(form.productId ? serialsOfProduct(form.productId) : []);
    }
  };

  // ---------- CRUD ----------
  const buildPayload = () => {
    const selectedWarehouse = warehouses.find((item) => item.id === Number(form.warehouseId));
    const selectedBatch =
      filteredBatches.find((item) => item.id === Number(form.batchId)) ||
      batches.find((item) => item.id === Number(form.batchId));
    const selectedSerial =
      filteredSerialNumbers.find((item) => item.id === Number(form.serialNumberId)) ||
      serialNumbers.find((item) => item.id === Number(form.serialNumberId));

    const payload: Record<string, any> = {
      adjustmentDate: form.adjustmentDate,
      reason: form.reason,
      quantity: Number(form.quantity) * unitSize,
      // In another unit the server turns it into base units (and keeps how it was counted)
      unitCode: form.unitCode || null,
      unitQuantity: form.unitCode ? Number(form.quantity) : null,
      adjustmentType: form.adjustmentType,
      productId: Number(form.productId),
      warehouse: selectedWarehouse ? { id: selectedWarehouse.id } : null,
      batch: selectedBatch ? { id: selectedBatch.id } : null,
      serialNumber: selectedSerial ? { id: selectedSerial.id } : null,
    };

    if (editingId) {
      payload.id = editingId;
    }

    return payload;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const quantity = Number(form.quantity);

    if (!form.productId) {
      ToasterService.error("Required field missing", "Product selection is required.");
      return;
    }
    if (!form.warehouseId) {
      ToasterService.error("Required field missing", "Warehouse selection is required.");
      return;
    }
    if (!quantity || quantity <= 0) {
      ToasterService.error("Invalid quantity", "Quantity must be greater than 0.");
      return;
    }
    const quantityWrong = quantityProblem(quantity * unitSize, formProduct?.uom || "PIECES");
    if (quantityWrong) {
      ToasterService.error("Invalid quantity", quantityWrong);
      return;
    }
    if (form.serialNumberId && quantity * unitSize !== 1) {
      ToasterService.error("Invalid quantity", t("A serial number is one piece: the quantity must be 1."));
      return;
    }
    const tooMany = takingOut ? overLimit(quantity * unitSize, stockHere?.onHand) : null;
    if (tooMany) {
      ToasterService.error("Invalid quantity", tooMany);
      return;
    }
    const dateWrong = futureDate(form.adjustmentDate);
    if (dateWrong) {
      ToasterService.error("Invalid date", dateWrong);
      return;
    }
    if (!form.reason) {
      ToasterService.error(
        "Required field missing",
        "Please select a reason for the adjustment."
      );
      return;
    }

    try {
      setSubmitting(true);
      const payload = buildPayload();

      if (editingId) {
        await axios.put(`${API_URL}/stock-adjustments/${editingId}`, payload, { headers });
        ToasterService.success("Stock adjustment updated");
      } else {
        await axios.post(`${API_URL}/stock-adjustments`, payload, { headers });
        ToasterService.success("Stock adjustment created");
      }

      closeForm();
      fetchAdjustments();
      fetchStock();
      fetchSerialNumbers();
    } catch (error) {
      ToasterService.error(
        "Failed to save stock adjustment",
        getErrorMessage(error, "Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      adjustmentDate: todayIso(),
    });
    setFilteredBatches([]);
    setFilteredSerialNumbers([]);
    setShowFormModal(true);
  };

  const openView = (adjustment: StockAdjustment) => {
    setViewingAdjustment(adjustment);
    setShowViewModal(true);
  };

  const closeForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFilteredBatches([]);
    setFilteredSerialNumbers([]);
    setShowFormModal(false);
  };
  const { requestClose, discardDialog } = useDiscardGuard(showFormModal, form, closeForm);

  // ---------- Computed data ----------
  const stats = useMemo(
    () => ({
      total: adjustments.length,
      positive: adjustments.filter((a) => a.adjustmentType === AdjustmentType.POSITIVE).length,
      negative: adjustments.filter((a) => a.adjustmentType === AdjustmentType.NEGATIVE).length,
      totalAdded: adjustments
        .filter((a) => a.adjustmentType === AdjustmentType.POSITIVE)
        .reduce((sum, a) => sum + a.quantity, 0),
      totalRemoved: adjustments
        .filter((a) => a.adjustmentType === AdjustmentType.NEGATIVE)
        .reduce((sum, a) => sum + a.quantity, 0),
    }),
    [adjustments]
  );

  const netChange = stats.totalAdded - stats.totalRemoved;

  // COM-2: the chosen product's units, and the size of the one the quantity is in
  const formProduct = products.find((p) => String(p.id) === form.productId);
  const unitChoices = formProduct?.units ?? [];
  const unitSize = Number(unitChoices.find((u) => u.unitCode === form.unitCode)?.factor ?? 1);
  const unitOptions = [...unitChoices.map((u) => ({ id: u.unitCode, name: `${u.unitCode} (${tu("{count} each", { count: Number(u.factor) })})` }))];

  const takingOut = form.adjustmentType === AdjustmentType.NEGATIVE;
  const stockHere = stockAt(stockLevels, form.productId, form.warehouseId);

  const productOptions = useMemo(() => {
    return products.map((product) => ({
      id: String(product.id),
      name: product.productCode
        ? `${product.productName} (${product.productCode})`
        : product.productName,
    }));
  }, [products]);

  const warehouseOptions = useMemo(() => {
    // An inactive warehouse takes no stock in, but what is left there can be written off
    return warehouses.filter((warehouse) => warehouse.active !== false || takingOut).map((warehouse) => {
      const name = warehouse.code ? `${warehouse.name} (${warehouse.code})` : warehouse.name;
      return { id: String(warehouse.id), name: warehouse.active === false ? `${name} · ${t("Inactive")}` : name };
    });
  }, [warehouses, takingOut]);

  const batchOptions = useMemo(() => {
    const selectedWarehouseId = Number(form.warehouseId || 0);
    const isHere = (batch: Batch) => !selectedWarehouseId || !getBatchWarehouseId(batch)
      || getBatchWarehouseId(batch) === selectedWarehouseId
      || batchStock.some((row) => row.batchId === batch.id && row.warehouseId === selectedWarehouseId && Number(row.quantity) > 0);
    return filteredBatches.filter(isHere).map((batch) => {

      let label = batch.batchNumber;
      if (batch.expiryDate) {
        label += ` (Exp: ${formatDate(batch.expiryDate)})`;
      }

      return { id: String(batch.id), name: label };
    });
  }, [filteredBatches, form.warehouseId, batchStock]);

  const serialOptions = useMemo(() => {
    const selectedWarehouseId = Number(form.warehouseId || 0);
    return filteredSerialNumbers
      .filter((serial) => serialStatus(serial) !== "SOLD")
      .filter((serial) => !selectedWarehouseId || !getSerialWarehouseId(serial) || getSerialWarehouseId(serial) === selectedWarehouseId)
      .map((serial) => ({
        id: String(serial.id),
        name: serialStatus(serial) ? `${serial.serial} (${codeName(serialStatus(serial))})` : serial.serial,
      }));
  }, [filteredSerialNumbers, form.warehouseId]);

  const typeOptions = adjustmentTypeOptions.map((option) => ({ ...option, name: codeName(option.name) }));

  // ======================== ROW DETAILS RENDERER ========================
  const renderAdjustmentDetails = (adjustment: StockAdjustment) => {
    const createdAt = adjustment.createdDate
      ? formatDateTime(adjustment.createdDate)
      : "--";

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

    const productId = adjustment.productId ?? adjustment.product?.id;

    return (
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Adjustment ID")}>#{adjustment.id}</Field>
        <Field label={t("Date")}>
          {formatDate(adjustment.adjustmentDate)}
        </Field>

        <Field label={t("Type")} full>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${getTypeBadge(
              adjustment.adjustmentType
            )}`}
          >
            {getTypeIcon(adjustment.adjustmentType)}
            {getTypeLabel(adjustment.adjustmentType)}
          </span>
        </Field>

        <Field label={t("Product")} full>
          {productId ? (
            <button
              type="button"
              onClick={() => goToProduct(productId)}
              className="text-left text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            >
              {getProductDisplayName(adjustment)}
            </button>
          ) : (
            <span>{getProductDisplayName(adjustment)}</span>
          )}
        </Field>

        <Field label={t("Quantity")}>
          <span
            className={
              adjustment.adjustmentType === "POSITIVE"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }
          >
            {adjustment.adjustmentType === "POSITIVE" ? "+" : "-"}
            {adjustment.quantity}
            {adjustment.unitCode ? ` (${adjustment.unitQuantity} ${adjustment.unitCode})` : ""}
          </span>
        </Field>
        <Field label={t("Reason")}>{getReasonLabel(adjustment.reason)}</Field>

        <Field label={t("Warehouse")}>
          {adjustment.warehouse?.id ? (
            <button
              type="button"
              onClick={() => goToWarehouse(adjustment.warehouse)}
              className="text-left text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            >
              {adjustment.warehouse.name || "N/A"}
            </button>
          ) : (
            <span>{t("N/A")}</span>
          )}
        </Field>
        <Field label={t("Batch")}>
          {adjustment.batch?.id ? (
            <button
              type="button"
              onClick={() => goToBatch(adjustment.batch)}
              className="text-left text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            >
              {adjustment.batch.batchNumber || "N/A"}
            </button>
          ) : (
            <span>{t("N/A")}</span>
          )}
        </Field>

        <Field label={t("Serial Number")} full>
          {adjustment.serialNumber?.serial
            ? `${adjustment.serialNumber.serial}${
                adjustment.serialNumber.status
                  ? ` (${adjustment.serialNumber.status})`
                  : ""
              }`
            : "N/A"}
        </Field>

        {adjustment.createdBy && (
          <Field label={t("Created By")}>{adjustment.createdBy}</Field>
        )}
        <Field label={t("Created At")}>{createdAt}</Field>
      </div>
    );
  };

  // ---------- Table columns ----------
  const columns: ColumnDef<StockAdjustment>[] = [
    {
      key: "adjustmentDate",
      label: "Date",
      sortable: true,
      sortValueGetter: (adjustment) => new Date(adjustment.adjustmentDate).getTime(),
      render: (adjustment) => (
        <p className="text-sm font-medium text-gray-900 dark:text-slate-200">
          {formatDate(adjustment.adjustmentDate)}
        </p>
      ),
    },
    {
      key: "product",
      label: "Product",
      sortable: true,
      sortValueGetter: (adjustment) => getProductDisplayName(adjustment),
      render: (adjustment) => {
        const productId = adjustment.productId ?? adjustment.product?.id;
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goToProduct(productId);
            }}
            className="text-left text-sm font-medium text-cyan-600 hover:text-cyan-700 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            title={t("View product")}
          >
            {getProductDisplayName(adjustment)}
          </button>
        );
      },
    },
    {
      key: "warehouse",
      label: "Warehouse",
      sortable: true,
      sortValueGetter: (adjustment) => adjustment.warehouse?.name || "",
      render: (adjustment) =>
        adjustment.warehouse?.id ? (
          <div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goToWarehouse(adjustment.warehouse);
              }}
              className="text-left text-sm font-medium text-cyan-600 hover:text-cyan-700 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
              title={t("View warehouse")}
            >
              {adjustment.warehouse.name}
            </button>
            {adjustment.warehouse.code && (
              <p className="text-xs text-gray-500 dark:text-slate-400">
                {adjustment.warehouse.code}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-gray-900 dark:text-slate-200">{t("N/A")}</p>
        ),
    },
    {
      key: "batch",
      label: "Batch",
      sortable: true,
      sortValueGetter: (adjustment) => adjustment.batch?.batchNumber || "",
      render: (adjustment) =>
        adjustment.batch?.id ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goToBatch(adjustment.batch);
            }}
            className="text-left text-sm font-medium text-cyan-600 hover:text-cyan-700 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            title={t("View batch")}
          >
            {adjustment.batch.batchNumber}
          </button>
        ) : (
          <span className="text-sm text-gray-900 dark:text-slate-200">{t("N/A")}</span>
        ),
    },
    {
      key: "adjustmentType",
      label: "Type",
      sortable: true,
      sortValueGetter: (adjustment) => getTypeLabel(adjustment.adjustmentType),
      render: (adjustment) => (
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${getTypeBadge(
            adjustment.adjustmentType
          )}`}
        >
          {getTypeIcon(adjustment.adjustmentType)}
          {getTypeLabel(adjustment.adjustmentType)}
        </span>
      ),
    },
    {
      key: "quantity",
      label: "Quantity",
      sortable: true,
      render: (adjustment) => (
        <span
          className={`text-sm font-semibold ${
            adjustment.adjustmentType === "POSITIVE"
              ? "text-green-600 dark:text-emerald-400"
              : "text-red-600 dark:text-red-400"
          }`}
        >
          {adjustment.adjustmentType === "POSITIVE" ? "+" : "-"}
          {adjustment.quantity}
          {adjustment.unitCode ? <span className="ms-1 text-xs font-normal text-slate-500">({adjustment.unitQuantity} {adjustment.unitCode})</span> : null}
        </span>
      ),
    },
    {
      key: "reason",
      label: "Reason",
      sortable: true,
      sortValueGetter: (adjustment) => getReasonLabel(adjustment.reason),
      render: (adjustment) => (
        <p className="line-clamp-2 text-sm text-gray-700 dark:text-slate-300">
          {getReasonLabel(adjustment.reason)}
        </p>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (adjustment) => (
        <div className="flex justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => openView(adjustment)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-blue-50 hover:text-blue-600 dark:text-slate-500 dark:hover:bg-blue-950/40 dark:hover:text-blue-400"
            title={t("View Details")}
          >
            <EyeIcon className="h-4 w-4" />
          </button>
          {/* Adjustments are posted to stock: no edit or delete, post an adjustment the other way instead */}
        </div>
      ),
    },
  ];

  // ========================== RENDER ==========================
  return (
    <>
      <PageMeta title={t("Stock Adjustment")} description="Manage inventory stock adjustments" />
      <PageBreadcrumb
        pageTitle="Stock Adjustment"
        actions={<AddButton onClick={openCreate} label={t("Add Adjustment")} />}
      />

      <div className="w-full max-w-none px-0 py-8">
        <div className="mb-[17px] grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard
            label={t("Total Adjustments")}
            value={stats.total}
            icon={<ClipboardDocumentCheckIcon />}
          />
          <StatsCard
            label={t("Stock In")}
            value={stats.positive}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
            icon={<ArrowUpIcon />}
          />
          <StatsCard
            label={t("Stock Out")}
            value={stats.negative}
            gradient="from-red-50 to-rose-50"
            borderColor="border-red-100"
            labelColor="text-red-600"
            icon={<ArrowDownIcon />}
          />
          <StatsCard
            label={t("Net Change")}
            value={`${netChange >= 0 ? "+" : ""}${formatNumber(netChange)}`}
            gradient="from-amber-50 to-orange-50"
            borderColor="border-amber-100"
            labelColor="text-amber-600"
            icon={<ChartBarIcon />}
          />
        </div>

        {/* ✅ Row click now EXPANDS inline details; the eye icon opens the modal */}
        <ReusableTable
          data={adjustments}
          columns={columns}
          loading={loading}
          pageSize={PAGE_SIZE}
          defaultSortKey="adjustmentDate"
          defaultSortOrder="desc"
          enableRowDetails={true}
          rowDetailsTitle="Adjustment Details"
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <ClipboardDocumentCheckIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
              <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">
                {t("No stock adjustments found")}
              </p>
              {canCreate && (<button
                type="button"
                onClick={openCreate}
                className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {t("Create your first adjustment")}
              </button>)}
            </div>
          }
        />
      </div>

      {/* ---------- Form Modal ---------- */}
      {discardDialog}
      <PaginatedPopup
        isOpen={showFormModal}
        title={t(editingId ? "Edit Stock Adjustment" : "Add Stock Adjustment")}
        subtitle={t("Enter stock adjustment details")}
        onClose={requestClose}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel={t(editingId ? "Update Adjustment" : "Create Adjustment")}
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Details",
            fields: [
              <FloatingInput
                key="adjustmentDate"
                label={t("Adjustment Date")}
                name="adjustmentDate"
                type="date"
                value={form.adjustmentDate}
                onChange={handleChange}
                required
              />,
              <FloatingSelect
                key="adjustmentType"
                label={t("Adjustment Type")}
                name="adjustmentType"
                value={form.adjustmentType}
                onChange={handleChange}
                options={typeOptions}
                required
              />,
              <FloatingSelect
                key="productId"
                label={t("Product")}
                name="productId"
                value={form.productId}
                onChange={(e) => handleProductChange(e.target.value)}
                options={productOptions}
                required
              />,
              <FloatingSelect
                key="warehouseId"
                label={t("Warehouse")}
                name="warehouseId"
                value={form.warehouseId}
                onChange={(e) => handleWarehouseChange(e.target.value)}
                options={warehouseOptions}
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
                disabled={!!form.serialNumberId}
                error={takingOut ? overLimit(Number(form.quantity) * unitSize, stockHere?.onHand) ?? undefined : undefined}
                required
              />,
              ...(stockHere ? [
                <p key="stock-here" className="text-xs text-gray-500 dark:text-slate-400">{stockText(stockHere)}</p>,
              ] : []),
              ...(unitChoices.length > 0 ? [
                <FloatingSelect
                  key="unitCode"
                  label={tu("Unit")}
                  name="unitCode"
                  value={form.unitCode}
                  onChange={handleChange}
                  options={unitOptions}
                  emptyOptionLabel={formProduct?.uom ?? tu("Base unit")}
                />,
              ] : []),
            ],
          },
          {
            label: "Additional",
            fields: [
              <FloatingSelect
                key="batchId"
                label={t("Batch (optional)")}
                name="batchId"
                value={form.batchId}
                onChange={(e) => handleBatchChange(e.target.value)}
                options={batchOptions}
                disabled={!form.productId}
              />,
              <FloatingSelect
                key="serialNumberId"
                label={t("Serial Number (optional, quantity 1)")}
                name="serialNumberId"
                value={form.serialNumberId}
                onChange={handleChange}
                options={serialOptions}
                disabled={!form.productId}
              />,
              <FloatingSelect
                key="reason"
                label={t("Reason")}
                name="reason"
                value={form.reason}
                onChange={handleChange}
                options={reasonOptions}
                required
              />,
            ],
          },
        ]}
      />

      {/* ---------- View Modal — kept for the eye button; reuses the same renderer ---------- */}
      <PaginatedPopup
        isOpen={showViewModal && !!viewingAdjustment}
        title={t("Adjustment Details")}
        subtitle={
          viewingAdjustment
            ? `Adjustment #${viewingAdjustment.id}`
            : "Stock adjustment details"
        }
        onClose={() => {
          setShowViewModal(false);
          setViewingAdjustment(null);
        }}
        submitting={false}
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Details",
            fields: [
              viewingAdjustment && (
                <div key="view-content" className="md:col-span-2">
                  {renderAdjustmentDetails(viewingAdjustment)}
                </div>
              ),
            ],
          },
        ]}
      />
    </>
  );
};

export default StockAdjustmentManager;