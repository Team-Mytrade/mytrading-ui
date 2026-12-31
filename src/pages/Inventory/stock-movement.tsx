import React, { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  ArrowRightIcon,
  ArrowsRightLeftIcon,
  CalendarIcon,
  ClipboardDocumentListIcon,
  CubeIcon,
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
import { quantityProblem } from "../Purchase/lineNumbers";
import { codeName, futureDate, overLimit, stockAt, stockText } from "./stockRules";
// ======================== ENUM TYPE ========================
interface EnumOption {
  id: string;
  name: string;
}

// ======================== DATA MODELS ========================
type Product = {
  id: number;
  productId?: number;
  name?: string;
  productName?: string;
  productCode?: string;
  code?: string;
  uom?: string | null;
};

type Warehouse = {
  id: number;
  name?: string;
  code?: string;
  locationType?: string;
  active?: boolean;
};

// Which warehouses a movement type uses (the server applies the same rule). Types not listed here
// (stock adjustment/correction) are posted on the Stock Adjustment screen.
const INBOUND_TYPES = ["GRN", "PURCHASE_RECEIPT", "RETURN", "CUSTOMER_RETURN"];
const OUTBOUND_TYPES = ["ISSUE", "SALES_ISSUE", "SUPPLIER_RETURN", "DAMAGE"];
const TRANSFER_TYPES = ["TRANSFER", "WAREHOUSE_TRANSFER"];

// These may take stock that is held for an order: a sale ships it, and goods can break wherever they are
const TAKES_RESERVED = ["SALES_ISSUE", "DAMAGE"];

const movementDirection = (type: string): "in" | "out" | "transfer" | null =>
  INBOUND_TYPES.includes(type) ? "in"
    : OUTBOUND_TYPES.includes(type) ? "out"
    : TRANSFER_TYPES.includes(type) ? "transfer"
    : null;

type Batch = {
  id: number;
  batchNumber: string;
  manufacturingDate?: string;
  expiryDate?: string;
  productId?: number;
  warehouse?: string;
};

type SerialNumber = {
  id: number;
  serial?: string;
  productId?: number;
  productNumber?: string;
  warehouse?: { id: number; name?: string } | string | null;
  currentStatus?: string;
  batch?: Batch | string;
};

type StockLevel = {
  id: number;
  productId?: number;
  warehouse?: Warehouse | string;
  quantity?: number;
  reserved?: number;
  available?: number;
};

type StockMovement = {
  id: number;
  createdDate?: string;
  updatedDate?: string;
  createdBy?: string;
  tenantId?: string;
  movementDate: string;
  movementType: string;
  quantity: number;
  fromLocation: string;
  toLocation: string;
  reference: string;
  productId?: number;
  product?: Product;
  warehouse?: Warehouse | string;
  batch?: Batch | string | null;
  serialNumber?: SerialNumber | string | null;
  costCentreId?: number | null;
};

type MovementForm = {
  movementDate: string;
  movementType: string;
  quantity: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  reference: string;
  productId: string;
  batchId: string;
  serialNumberId: string;
  costCentreId: string;
};

type CostCentre = { id: number; code: string; name: string; active?: boolean };

const COST_CENTRES_API_URL = "/v1/api/invoice/cost-centres";
// Types that can be for a project or department (PRJ-3)
const COST_CENTRE_TYPES = ["ISSUE", "RETURN"];

const API_URL = "/v1/api/inventory/stock-movements";
const ENUMS_API_URL = "/v1/api/inventory/enums";
// Products live in the product catalogue (the purchase service no longer serves them)
const PRODUCTS_API_URL = "/v1/api/common/products";
const WAREHOUSES_API_URL = "/v1/api/inventory/warehouses";
const BATCHES_API_URL = "/v1/api/inventory/batches";
const SERIALS_API_URL = "/v1/api/inventory/serial-numbers";
const STOCK_LEVELS_API_URL = "/v1/api/inventory/stock-levels";
const PAGE_SIZE = 10;
const MOVEMENT_TYPE_ENUM = "MOVEMENT_TYPE";

const PRODUCT_ROUTE = "/purchase-products";

const emptyForm: MovementForm = {
  movementDate: todayIso(),
  movementType: "",
  quantity: "",
  fromWarehouseId: "",
  toWarehouseId: "",
  reference: "",
  productId: "",
  batchId: "",
  serialNumberId: "",
  costCentreId: "",
};

// Dark-mode-aware badge palette
const BADGE_PALETTE = [
  "bg-green-50 text-green-700 border-green-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-800",
  "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border-red-800",
  "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-800",
  "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800",
  "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/40 dark:text-purple-300 dark:border-purple-800",
  "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-800",
  "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-900/40 dark:text-teal-300 dark:border-teal-800",
  "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-800",
];

function getMovementTypeBadge(type?: string | null) {
  if (!type)
    return "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  let hash = 0;
  for (let i = 0; i < type.length; i++) {
    hash = (hash * 31 + type.charCodeAt(i)) >>> 0;
  }
  return BADGE_PALETTE[hash % BADGE_PALETTE.length];
}

function toNumber(value: string | number | undefined | null) {
  return Number(value || 0);
}

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    return data?.message || data?.detail || data?.error || data?.title || fallback;
  }
  return fallback;
}

function getProductName(product?: Product | null): string {
  if (!product) return "";
  return product.productName || product.name || "";
}

function getWarehouseValue(
  warehouse?: Warehouse | string | null,
  warehouses: Warehouse[] = []
) {
  if (!warehouse) return "";
  if (typeof warehouse === "string") return warehouse;
  if (warehouse.code || warehouse.name) return warehouse.code || warehouse.name || "";
  const match = warehouses.find((w) => w.id === warehouse.id);
  if (match) return match.code || match.name || String(match.id);
  return warehouse.id != null ? `Warehouse #${warehouse.id}` : "";
}

function getBatchValue(batch?: Batch | string | null, batches: Batch[] = []) {
  if (!batch) return "";
  if (typeof batch === "string") return batch;
  if (batch.batchNumber) return batch.batchNumber;
  const match = batches.find((b) => b.id === batch.id);
  if (match) return match.batchNumber || `Batch #${match.id}`;
  return batch.id != null ? `Batch #${batch.id}` : "";
}

function getSerialValue(
  serialNumber?: SerialNumber | string | null,
  serialNumbers: SerialNumber[] = []
) {
  if (!serialNumber) return "";
  if (typeof serialNumber === "string") return serialNumber;
  if (serialNumber.serial) return serialNumber.serial;
  const match = serialNumbers.find((s) => s.id === serialNumber.id);
  if (match) return match.serial || `Serial #${match.id}`;
  return serialNumber.id != null ? `Serial #${serialNumber.id}` : "";
}

function resolveWarehouseId(
  value: Warehouse | string | null | undefined,
  warehouses: Warehouse[]
): string {
  if (!value) return "";
  if (typeof value !== "string") return value.id != null ? String(value.id) : "";
  const match = warehouses.find((w) => w.code === value || w.name === value);
  return match?.id != null ? String(match.id) : "";
}

function normalizeEnumOptions(raw: any): EnumOption[] {
  const list = Array.isArray(raw) ? raw : raw?.content || raw?.data || raw?.result || [];
  if (!Array.isArray(list)) return [];

  return list
    .map((item: any): EnumOption | null => {
      if (typeof item === "string") {
        return { id: item, name: item };
      }
      if (item && typeof item === "object") {
        const id = item.id ?? item.value ?? item.code ?? item.key ?? item.name;
        const name = item.name ?? item.label ?? item.description ?? item.value ?? id;
        if (id == null) return null;
        return { id: String(id), name: String(name ?? id) };
      }
      return null;
    })
    .filter((option): option is EnumOption => option !== null);
}

function getMovementTypeLabel(type: string | undefined | null, options: EnumOption[]) {
  if (!type) return "-";
  const match = options.find((option) => option.id === type);
  return codeName(match?.name || type);
}

// ======================== MAIN COMPONENT ========================
const StockMovementsManager: React.FC = () => {
  const { canCreate } = usePermissions();
  const token = localStorage.getItem("accessToken");
  const headers = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : undefined;
  const navigate = useNavigate();

  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [serialNumbers, setSerialNumbers] = useState<SerialNumber[]>([]);
  const [stockLevels, setStockLevels] = useState<StockLevel[]>([]);
  const [stockKnown, setStockKnown] = useState(false);
  const [movementTypeOptions, setMovementTypeOptions] = useState<EnumOption[]>([]);
  const [lookupsLoaded, setLookupsLoaded] = useState(false);
  const [form, setForm] = useState<MovementForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [viewingMovement, setViewingMovement] = useState<StockMovement | null>(null);
  const [showViewModal, setShowViewModal] = useState(false);

  useEffect(() => {
    fetchStockMovements();
    fetchLookups();
    fetchMovementTypeOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchStockMovements = async () => {
    try {
      setLoading(true);
      const res = await axios.get<StockMovement[]>(API_URL, { headers });
      const data = Array.isArray(res.data)
        ? res.data
        : (res.data as any)?.content || (res.data as any)?.data || [];
      setStockMovements(data);
      if (data.length === 0) ToasterService.noData("No stock movements found");
    } catch (error) {
      ToasterService.error(
        "Failed to load stock movements",
        getErrorMessage(error, "Please try again.")
      );
      setStockMovements([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchLookups = async () => {
    try {
      const [productsRes, warehousesRes, batchesRes, serialsRes, stockLevelsRes] =
        await Promise.all([
          axios.get<Product[]>(PRODUCTS_API_URL, { headers }),
          axios.get<Warehouse[]>(WAREHOUSES_API_URL, { headers }),
          axios.get<Batch[]>(BATCHES_API_URL, { headers }),
          axios.get<SerialNumber[]>(SERIALS_API_URL, { headers }),
          axios.get<StockLevel[]>(STOCK_LEVELS_API_URL, { headers }),
        ]);

      setProducts(
        Array.isArray(productsRes.data)
          ? productsRes.data
          : (productsRes.data as any)?.content || (productsRes.data as any)?.data || []
      );
      setWarehouses(
        Array.isArray(warehousesRes.data)
          ? warehousesRes.data
          : (warehousesRes.data as any)?.content || (warehousesRes.data as any)?.data || []
      );
      setBatches(
        Array.isArray(batchesRes.data)
          ? batchesRes.data
          : (batchesRes.data as any)?.content || (batchesRes.data as any)?.data || []
      );
      setSerialNumbers(
        Array.isArray(serialsRes.data)
          ? serialsRes.data
          : (serialsRes.data as any)?.content || (serialsRes.data as any)?.data || []
      );
      setStockLevels(
        Array.isArray(stockLevelsRes.data)
          ? stockLevelsRes.data
          : (stockLevelsRes.data as any)?.content || (stockLevelsRes.data as any)?.data || []
      );
      setStockKnown(true);
    } catch (error) {
      ToasterService.error(
        "Failed to load lookup data",
        getErrorMessage(error, "Please try again.")
      );
    } finally {
      setLookupsLoaded(true);
    }
  };

  // Finance's cost centres and project cost codes; people without the Invoice View right don't choose one
  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  useEffect(() => {
    axios
      .get<CostCentre[]>(COST_CENTRES_API_URL, { skipSessionExpiredHandling: true } as object)
      .then((res) => setCostCentres(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCostCentres([]));
  }, []);

  const fetchMovementTypeOptions = async () => {
    try {
      const res = await axios.get(ENUMS_API_URL, {
        headers,
        params: { type: MOVEMENT_TYPE_ENUM },
      });
      const options = normalizeEnumOptions(res.data);
      if (options.length === 0) {
        ToasterService.error(
          "Movement Type options unavailable",
          "No values returned for MOVEMENT_TYPE enum."
        );
      }
      setMovementTypeOptions(options);
    } catch (error) {
      ToasterService.error(
        "Failed to load Movement Type options",
        getErrorMessage(error, "Please try again.")
      );
      setMovementTypeOptions([]);
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((current) => {
      const next = { ...current, [name]: value };
      if (name === "productId" && value !== current.productId) {
        next.batchId = "";
        next.serialNumberId = "";
        next.fromWarehouseId = "";
        next.toWarehouseId = "";
      }
      // The serial numbers offered depend on these
      if (name === "movementType" || name === "fromWarehouseId") {
        next.serialNumberId = "";
      }
      // A serial number is one piece
      if (name === "serialNumberId" && value) next.quantity = "1";
      return next;
    });
  };

  const buildPayload = () => {
    const fromWarehouse = warehouses.find((w) => String(w.id) === form.fromWarehouseId);
    const toWarehouse = warehouses.find((w) => String(w.id) === form.toWarehouseId);

    // Warehouses go by id; only the side(s) the movement type uses are sent
    const payload: Record<string, unknown> = {
      movementDate: form.movementDate,
      movementType: form.movementType,
      quantity: toNumber(form.quantity),
      fromLocation: needsFrom && fromWarehouse ? String(fromWarehouse.id) : "",
      toLocation: needsTo && toWarehouse ? String(toWarehouse.id) : "",
      reference: form.reference,
      productId: toNumber(form.productId),
    };

    if (editingId) {
      payload.id = editingId;
    }

    if (form.costCentreId && COST_CENTRE_TYPES.includes(form.movementType)) {
      payload.costCentreId = toNumber(form.costCentreId);
    }
    if (form.batchId) {
      payload.batch = { id: toNumber(form.batchId) };
    }
    if (form.serialNumberId) {
      payload.serialNumber = { id: toNumber(form.serialNumberId) };
    }

    return payload;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const quantity = toNumber(form.quantity);
    if (quantity <= 0) {
      ToasterService.error("Invalid quantity", "Quantity must be greater than 0.");
      return;
    }
    if (!form.movementDate) {
      ToasterService.error("Required field missing", "Movement date is required.");
      return;
    }
    if (!form.movementType) {
      ToasterService.error("Required field missing", "Movement type is required.");
      return;
    }
    if ((needsFrom && !form.fromWarehouseId) || (needsTo && !form.toWarehouseId)) {
      ToasterService.error(
        "Required field missing",
        direction === "transfer"
          ? "Choose the warehouse the stock leaves and the one receiving it."
          : needsFrom
            ? "Choose the warehouse the stock leaves."
            : "Choose the warehouse receiving the stock."
      );
      return;
    }
    if (direction === "transfer" && form.fromWarehouseId === form.toWarehouseId) {
      ToasterService.error("Same warehouse", "A transfer needs two different warehouses.");
      return;
    }
    if (!form.productId) {
      ToasterService.error("Required field missing", "Product selection is required.");
      return;
    }

    const product = products.find((p) => String(p.id ?? p.productId) === form.productId);
    const problem = quantityProblem(quantity, product?.uom || "PIECES")
      ?? (form.serialNumberId && quantity !== 1 ? t("A serial number is one piece: the quantity must be 1.") : null)
      ?? overLimit(quantity, mostOut);
    if (problem) {
      ToasterService.error("Invalid quantity", problem);
      return;
    }
    const dateWrong = futureDate(form.movementDate);
    if (dateWrong) {
      ToasterService.error("Invalid date", dateWrong);
      return;
    }

    try {
      setSubmitting(true);
      const payload = buildPayload();

      if (editingId) {
        await axios.put(`${API_URL}/${editingId}`, payload, { headers });
        ToasterService.success("Stock movement updated");
      } else {
        await axios.post(API_URL, payload, { headers });
        ToasterService.success("Stock movement created");
      }

      closeForm();
      fetchStockMovements();
      fetchLookups();
    } catch (error) {
      ToasterService.error(
        "Failed to save stock movement",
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
      movementDate: todayIso(),
    });
    setShowFormModal(true);
  };

  const openView = (movement: StockMovement) => {
    setViewingMovement(movement);
    setShowViewModal(true);
  };

  const closeForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowFormModal(false);
  };
  const { requestClose, discardDialog } = useDiscardGuard(showFormModal, form, closeForm);

  const stats = useMemo(() => {
    const transferOptionIds = new Set(
      movementTypeOptions
        .filter((option) => /transfer/i.test(option.name) || /transfer/i.test(option.id))
        .map((option) => option.id)
    );

    return {
      total: stockMovements.length,
      totalQuantity: stockMovements.reduce((sum, sm) => sum + (Number(sm.quantity) || 0), 0),
      transfers: stockMovements.filter((sm) => transferOptionIds.has(sm.movementType)).length,
      uniqueProducts: new Set(
        stockMovements.map((sm) => sm.productId || sm.product?.id).filter(Boolean)
      ).size,
    };
  }, [stockMovements, movementTypeOptions]);

  const productIdsWithStockLevel = useMemo(() => {
    const set = new Set<string>();
    stockLevels.forEach((level) => {
      if (level.productId != null) set.add(String(level.productId));
    });
    return set;
  }, [stockLevels]);

  const direction = movementDirection(form.movementType);
  const needsFrom = direction === "out" || direction === "transfer";
  const needsTo = direction === "in" || direction === "transfer";
  const stockHere = needsFrom && stockKnown ? stockAt(stockLevels, form.productId, form.fromWarehouseId) : null;
  const mostOut = stockHere && (TAKES_RESERVED.includes(form.movementType) ? stockHere.onHand : stockHere.available);

  const productOptions = useMemo(() => {
    // Receipts can bring in any product; issues and transfers need stock to exist
    const filtered = products.filter((product) => {
      const id = product.id ?? product.productId;
      return id != null && (direction === "in" || productIdsWithStockLevel.has(String(id)));
    });

    const currentId = form.productId;
    const alreadyIncluded = filtered.some((p) => String(p.id ?? p.productId) === currentId);
    const extra =
      !alreadyIncluded && currentId
        ? products.filter((p) => String(p.id ?? p.productId) === currentId)
        : [];

    return [...filtered, ...extra].map((product) => {
      const id = product.id ?? product.productId;
      return {
        id: id != null ? String(id) : "",
        name: getProductName(product) || `Product #${id ?? "?"}`,
      };
    });
  }, [products, productIdsWithStockLevel, form.productId, direction]);

  const warehouseIdsByProduct = useMemo(() => {
    const map = new Map<string, Set<string>>();
    stockLevels.forEach((level) => {
      if (level.productId == null) return;
      const pid = String(level.productId);
      const wid = resolveWarehouseId(level.warehouse, warehouses);
      if (!wid) return;
      if (!map.has(pid)) map.set(pid, new Set());
      map.get(pid)!.add(wid);
    });
    return map;
  }, [stockLevels, warehouses]);

  const formatWarehouseLabel = (warehouse: Warehouse) => {
    const namePart = warehouse.name || `Warehouse #${warehouse.id}`;
    const codePart = warehouse.code ? ` (${warehouse.code})` : "";
    const typePart = warehouse.locationType ? ` — ${warehouse.locationType}` : "";
    return `${namePart}${codePart}${typePart}`;
  };

  const buildWarehouseOptions = (selectedId: string) => {
    const productId = form.productId;
    const allowedIds = productId ? warehouseIdsByProduct.get(productId) : undefined;
    const hasRestriction = !!allowedIds && allowedIds.size > 0;

    const list = hasRestriction
      ? warehouses.filter((w) => allowedIds!.has(String(w.id)))
      : warehouses;

    const alreadyIncluded = list.some((w) => String(w.id) === selectedId);
    const extra =
      !alreadyIncluded && selectedId
        ? warehouses.filter((w) => String(w.id) === selectedId)
        : [];

    return [...list, ...extra].map((warehouse) => ({
      id: String(warehouse.id),
      name: formatWarehouseLabel(warehouse),
    }));
  };

  const fromWarehouseOptions = useMemo(
    () => buildWarehouseOptions(form.fromWarehouseId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [warehouses, warehouseIdsByProduct, form.productId, form.fromWarehouseId]
  );

  // Stock can be received into any active warehouse, even one that never held the product
  const toWarehouseOptions = useMemo(
    () =>
      warehouses
        .filter((w) => w.active !== false || String(w.id) === form.toWarehouseId)
        .map((warehouse) => ({ id: String(warehouse.id), name: formatWarehouseLabel(warehouse) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [warehouses, form.toWarehouseId]
  );

  const productHasNoStockLevelAnywhere =
    !!form.productId && !warehouseIdsByProduct.get(form.productId)?.size;

  const batchOptions = useMemo(() => {
    const selectedProductId = toNumber(form.productId);
    return batches
      .filter((batch) => !selectedProductId || batch.productId === selectedProductId)
      .map((batch) => ({
        id: String(batch.id),
        name: batch.batchNumber,
      }));
  }, [batches, form.productId]);

  const serialOptions = useMemo(() => {
    const selectedProductId = toNumber(form.productId);
    return serialNumbers
      .filter((serial) => !selectedProductId || serial.productId === selectedProductId)
      // Leaving a warehouse: only the units in stock there
      .filter((serial) => !needsFrom || (serial.currentStatus === "AVAILABLE"
        && (!form.fromWarehouseId || (typeof serial.warehouse === "object" && String(serial.warehouse?.id) === form.fromWarehouseId))))
      .map((serial) => ({
        id: String(serial.id),
        name: serial.serial || `Serial #${serial.id}`,
      }));
  }, [serialNumbers, form.productId, form.fromWarehouseId, needsFrom]);

  const getProductDisplayName = (movement: StockMovement) => {
    const productId = movement.productId ?? movement.product?.id;
    const product = products.find((p) => p.id === productId || p.productId === productId);
    const name = getProductName(product) || getProductName(movement.product);
    return name || "N/A";
  };

  const goToProduct = (productId?: number) => {
    if (!productId) return;
    navigate(`${PRODUCT_ROUTE}?productId=${productId}`, { state: { productId } });
  };

  // ── Shared details renderer — used by both row expand AND the modal ──
  const renderMovementDetails = (movement: StockMovement) => {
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

    const productId = movement.productId ?? movement.product?.id;

    return (
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Movement ID")}>#{movement.id}</Field>
        <Field label={t("Date")}>
          {formatDate(movement.movementDate)}
        </Field>

        <Field label={t("Type")} full>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${getMovementTypeBadge(
              movement.movementType
            )}`}
          >
            <ArrowsRightLeftIcon className="h-3.5 w-3.5 opacity-80" />
            {getMovementTypeLabel(movement.movementType, movementTypeOptions)}
          </span>
        </Field>

        <Field label={t("Product")} full>
          {productId ? (
            <button
              type="button"
              onClick={() => goToProduct(productId)}
              className="text-left text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            >
              {getProductDisplayName(movement)}
            </button>
          ) : (
            <span>{getProductDisplayName(movement)}</span>
          )}
        </Field>

        <Field label={t("Quantity")}>{movement.quantity}</Field>
        <Field label={t("Reference")}>{movement.reference || "N/A"}</Field>

        <Field label={t("From Location")}>{movement.fromLocation || "N/A"}</Field>
        <Field label={t("To Location")}>{movement.toLocation || "N/A"}</Field>

        <Field label={t("Warehouse")}>
          {getWarehouseValue(movement.warehouse, warehouses) || "N/A"}
        </Field>
        <Field label={t("Batch")}>
          {getBatchValue(movement.batch, batches) || "N/A"}
        </Field>

        <Field label={t("Serial Number")} full>
          {getSerialValue(movement.serialNumber, serialNumbers) || "N/A"}
        </Field>

        {movement.costCentreId && (
          <Field label={t("Project or cost centre")} full>
            {(() => {
              const c = costCentres.find((x) => x.id === movement.costCentreId);
              return c ? `${c.code} · ${c.name}` : `#${movement.costCentreId}`;
            })()}
          </Field>
        )}

        {movement.createdBy && (
          <Field label={t("Created By")}>{movement.createdBy}</Field>
        )}
        {movement.createdDate && (
          <Field label={t("Created At")}>
            {formatDateTime(movement.createdDate)}
          </Field>
        )}
      </div>
    );
  };

  const columns: ColumnDef<StockMovement>[] = [
    {
      key: "movementDate",
      label: "Date",
      sortable: true,
      sortValueGetter: (movement) => new Date(movement.movementDate).getTime(),
      render: (movement) => (
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {formatDate(movement.movementDate)}
          </span>
        </div>
      ),
    },
    {
      key: "movementType",
      label: "Type",
      sortable: true,
      sortValueGetter: (movement) =>
        getMovementTypeLabel(movement.movementType, movementTypeOptions),
      render: (movement) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${getMovementTypeBadge(
            movement.movementType
          )}`}
        >
          <ArrowsRightLeftIcon className="h-3.5 w-3.5 opacity-80" />
          {getMovementTypeLabel(movement.movementType, movementTypeOptions)}
        </span>
      ),
    },
    {
      key: "product",
      label: "Product Name",
      sortable: true,
      sortValueGetter: (movement) => getProductDisplayName(movement),
      render: (movement) => {
        const productId = movement.productId ?? movement.product?.id;
        return (
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-500/10 bg-gradient-to-br from-cyan-500/10 to-blue-500/10 shadow-sm dark:border-cyan-800">
              <CubeIcon className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            </div>
            <div className="min-w-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToProduct(productId);
                }}
                className="truncate text-left text-sm font-semibold text-cyan-600 hover:text-cyan-700 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
                title={t("View product")}
              >
                {getProductDisplayName(movement)}
              </button>
            </div>
          </div>
        );
      },
    },
    {
      key: "quantity",
      label: "Qty",
      sortable: true,
      render: (movement) => (
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          {movement.quantity}
        </span>
      ),
    },
    {
      key: "route",
      label: "Movement",
      sortable: false,
      render: (movement) => (
        <div className="flex min-w-0 items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <span className="truncate font-medium" title={movement.fromLocation}>
            {movement.fromLocation || "N/A"}
          </span>
          <ArrowRightIcon className="h-4 w-4 flex-shrink-0 text-slate-400 dark:text-slate-500" />
          <span className="truncate font-medium" title={movement.toLocation}>
            {movement.toLocation || "N/A"}
          </span>
        </div>
      ),
    },
    {
      key: "reference",
      label: "Reference",
      sortable: true,
      render: (movement) => (
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <ClipboardDocumentListIcon className="h-4 w-4 flex-shrink-0 text-slate-400 dark:text-slate-500" />
          <span className="truncate font-medium" title={movement.reference}>
            {movement.reference || "--"}
          </span>
        </div>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (movement) => (
        <div className="flex justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => openView(movement)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-blue-50 hover:text-blue-600 dark:text-slate-500 dark:hover:bg-blue-950/40 dark:hover:text-blue-400"
            title={t("View Details")}
          >
            <EyeIcon className="h-4 w-4" />
          </button>
          {/* Movements are posted to stock and kept as history: no edit or delete, post a correcting movement */}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={t("Stock Movements")} description="Track and manage inventory stock movements" />
      <PageBreadcrumb
        pageTitle="Stock Movements"
        actions={<AddButton onClick={openCreate} label={t("Add Stock Movement")} />}
      />

      <div className="w-full max-w-none space-y-6 px-0 py-8">
        <div className="mb-[17px] grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard
            label={t("Total Movements")}
            value={stats.total}
            gradient="from-slate-50 to-gray-50"
            borderColor="border-slate-100"
            labelColor="text-slate-600"
            icon={<ArrowsRightLeftIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("Total Quantity")}
            value={formatNumber(stats.totalQuantity)}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
            icon={<CubeIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("Transfers")}
            value={stats.transfers}
            gradient="from-blue-50 to-indigo-50"
            borderColor="border-blue-100"
            labelColor="text-blue-600"
            icon={<ArrowRightIcon className="h-5 w-5" />}
          />
          <StatsCard
            label={t("Products Moved")}
            value={stats.uniqueProducts}
            gradient="from-orange-50 to-yellow-50"
            borderColor="border-orange-100"
            labelColor="text-orange-600"
            icon={<ClipboardDocumentListIcon className="h-5 w-5" />}
          />
        </div>

        {/* ✅ Row click now EXPANDS inline details (like other pages).
             The eye icon in Actions still opens the modal. */}
        <ReusableTable
          data={stockMovements}
          columns={columns}
          loading={loading}
          pageSize={PAGE_SIZE}
          defaultSortKey="movementDate"
          defaultSortOrder="desc"
          enableRowDetails={true}
          rowDetailsTitle="Movement Details"
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <ArrowsRightLeftIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
              <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">
                {t("No stock movements found")}
              </p>
              {canCreate && (<button
                type="button"
                onClick={openCreate}
                className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {t("Create your first stock movement")}
              </button>)}
            </div>
          }
        />
      </div>

      {/* Form Modal */}
      {discardDialog}
      <PaginatedPopup
        isOpen={showFormModal}
        title={t(editingId ? "Edit Stock Movement" : "Add Stock Movement")}
        subtitle={t("Enter stock movement details")}
        onClose={requestClose}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel={t(editingId ? "Update Movement" : "Create Movement")}
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Details",
            fields: [
              <FloatingInput
                key="movementDate"
                label={t("Movement Date")}
                name="movementDate"
                type="date"
                value={form.movementDate}
                onChange={handleChange}
                required
              />,
              <FloatingSelect
                key="movementType"
                label={t("Movement Type")}
                name="movementType"
                value={form.movementType}
                onChange={handleChange}
                options={movementTypeOptions.filter((option) => movementDirection(option.id) !== null)
                  .map((option) => ({ ...option, name: codeName(option.name) }))}
                required
              />,
              <FloatingSelect
                key="productId"
                label={t("Product")}
                name="productId"
                value={form.productId}
                onChange={handleChange}
                options={productOptions}
                required
              />,
              direction !== "in" && (
                <p
                  key="product-hint"
                  className="text-xs text-gray-500 dark:text-slate-400"
                >
                  {t("Only products that are in stock are shown for issues and transfers. Receive a product first to move it.")}
                </p>
              ),
              <FloatingInput
                key="quantity"
                label={t("Quantity")}
                name="quantity"
                type="number"
                min={1}
                value={form.quantity}
                onChange={handleChange}
                disabled={!!form.serialNumberId}
                error={overLimit(toNumber(form.quantity), mostOut) ?? undefined}
                required
              />,
              needsFrom && (
                <FloatingSelect
                  key="fromWarehouseId"
                  label={t("From Warehouse")}
                  name="fromWarehouseId"
                  value={form.fromWarehouseId}
                  onChange={handleChange}
                  options={fromWarehouseOptions}
                  required
                />
              ),
              stockHere && (
                <p key="stock-here" className="text-xs text-gray-500 dark:text-slate-400">{stockText(stockHere)}</p>
              ),
              COST_CENTRE_TYPES.includes(form.movementType) && costCentres.length > 0 && (
                <FloatingSelect
                  key="costCentreId"
                  label={t("Project or cost centre")}
                  name="costCentreId"
                  value={form.costCentreId}
                  onChange={handleChange}
                  options={costCentres
                    .filter((c) => c.active !== false)
                    .map((c) => ({ id: String(c.id), name: `${c.code} · ${c.name}` }))}
                />
              ),
              needsTo && (
                <FloatingSelect
                  key="toWarehouseId"
                  label={t("To Warehouse")}
                  name="toWarehouseId"
                  value={form.toWarehouseId}
                  onChange={handleChange}
                  options={toWarehouseOptions}
                  required
                />
              ),
              direction !== "in" && productHasNoStockLevelAnywhere && (
                <p
                  key="no-stock-warning"
                  className="text-xs text-amber-600 dark:text-amber-400"
                >
                  {t("⚠ This product has no stock level at any warehouse yet, so every warehouse is shown. Creating this movement may fail — set up a stock level for this product first.")}
                </p>
              ),
            ].filter(Boolean),
          },
          {
            label: "Additional",
            fields: [
              <FloatingInput
                key="reference"
                label={t("Reference")}
                name="reference"
                value={form.reference}
                onChange={handleChange}
              />,
              <FloatingSelect
                key="batchId"
                label={t("Batch")}
                name="batchId"
                value={form.batchId}
                onChange={handleChange}
                options={batchOptions}
                disabled={!form.productId}
              />,
              <FloatingSelect
                key="serialNumberId"
                label={t("Serial Number")}
                name="serialNumberId"
                value={form.serialNumberId}
                onChange={handleChange}
                options={serialOptions}
                disabled={!form.productId}
              />,
            ],
          },
        ]}
      />

      {/* View Details Modal — kept for the eye button; reuses the same renderer */}
      <PaginatedPopup
        isOpen={showViewModal && !!viewingMovement}
        title={t("Movement Details")}
        subtitle={
          viewingMovement ? `Stock movement #${viewingMovement.id}` : "Stock movement"
        }
        onClose={() => {
          setShowViewModal(false);
          setViewingMovement(null);
        }}
        submitting={false}
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Details",
            fields: [
              viewingMovement && (
                <div key="view-content" className="md:col-span-2">
                  {renderMovementDetails(viewingMovement)}
                </div>
              ),
            ],
          },
        ]}
      />
    </>
  );
};

export default StockMovementsManager;