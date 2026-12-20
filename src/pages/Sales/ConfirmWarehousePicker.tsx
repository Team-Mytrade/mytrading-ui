import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useHref } from "react-router-dom";
import { ArrowTopRightOnSquareIcon, CheckCircleIcon, ExclamationTriangleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { t } from "../../i18n/i18n";

/**
 * Confirm Order (phase 1): the warehouses to fulfil a sales order from, each with how much of the order it holds. Only a
 * warehouse with every line in stock can be chosen: inventory reserves an order in one warehouse, all or nothing.
 * Free stock = on hand − reserved, in base units, as confirming reserves it. Consignment stock and customer sites are
 * left out. When the stock can't be read, the active warehouses are offered as before and the reservation decides.
 */

type Covers = "ALL" | "PART" | "NONE";

type LineStock = {
  productId: number;
  productCode?: string;
  productName?: string;
  needed: number;
  free: number;
  shortBy: number;
};

type WarehouseStockOption = {
  warehouseId: number;
  warehouseCode?: string;
  warehouseName?: string;
  covers: Covers;
  linesCovered: number;
  linesTotal: number;
  lines: LineStock[];
};

type AvailabilityView = {
  stockNeeded: boolean;
  known: boolean;
  warehouses: WarehouseStockOption[];
};

export type PickerWarehouse = {
  id: number;
  name?: string;
  code?: string;
  active?: boolean;
  consignmentType?: string | null;
};

type Props = {
  orderId: number;
  headers?: Record<string, string>;
  /** The company's active warehouses (to list those holding none of the order, and when stock can't be read). */
  warehouses: PickerWarehouse[];
  value: string;
  onChange: (warehouseId: string) => void;
  /** Whether the chosen warehouse can take the order (Confirm stays disabled until it can). */
  onReadyChange: (ready: boolean) => void;
};

const qty = (value: number) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 3 });

const productLabel = (line: LineStock) => line.productName || line.productCode || `${t("Product")} #${line.productId}`;

function StockLink({ warehouseId }: { warehouseId: number }) {
  const href = useHref(`/inventory?warehouseId=${warehouseId}`);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-cyan-700 hover:text-cyan-900 hover:underline dark:text-cyan-400"
      title={t("Open this warehouse's stock in a new tab")}
    >
      {t("View stock")}
      <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
    </a>
  );
}

function CoverBadge({ option }: { option: WarehouseStockOption }) {
  if (option.covers === "ALL") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 dark:text-green-400">
        <CheckCircleIcon className="h-4 w-4" />
        {option.linesTotal === 1 ? t("In stock") : t("All {count} lines in stock", { count: option.linesTotal })}
      </span>
    );
  }
  if (option.covers === "PART") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
        <ExclamationTriangleIcon className="h-4 w-4" />
        {t("{covered} of {total} lines in stock", { covered: option.linesCovered, total: option.linesTotal })}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
      <XCircleIcon className="h-4 w-4" />
      {t("No stock for this order")}
    </span>
  );
}

export default function ConfirmWarehousePicker({ orderId, headers, warehouses, value, onChange, onReadyChange }: Props) {
  const [view, setView] = useState<AvailabilityView | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setFailed(false);
    setView(null);
    axios
      .get<AvailabilityView>(`/v1/api/sales/sales-orders/${orderId}/warehouse-availability`, { headers })
      .then((response) => current && setView(response.data))
      .catch(() => current && setFailed(true))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  // Our own warehouses only: a vendor's consignment stock and goods at a customer's site aren't ours to sell
  const ownWarehouses = useMemo(
    () => warehouses.filter((warehouse) => warehouse.active !== false && !warehouse.consignmentType),
    [warehouses]
  );
  const stockKnown = !!view && view.known && !failed;

  // The warehouses holding some of the order (best first), then the rest of ours with none of it
  const options = useMemo<WarehouseStockOption[]>(() => {
    if (!stockKnown || !view) return [];
    const listed = new Set(view.warehouses.map((option) => option.warehouseId));
    const linesTotal = view.warehouses[0]?.linesTotal ?? 0;
    const empty = ownWarehouses
      .filter((warehouse) => !listed.has(warehouse.id))
      .map<WarehouseStockOption>((warehouse) => ({
        warehouseId: warehouse.id,
        warehouseCode: warehouse.code,
        warehouseName: warehouse.name,
        covers: "NONE",
        linesCovered: 0,
        linesTotal,
        lines: [],
      }));
    return [...view.warehouses, ...empty];
  }, [stockKnown, view, ownWarehouses]);

  const fullWarehouses = options.filter((option) => option.covers === "ALL");

  // Exactly one warehouse has everything: chosen for the user
  useEffect(() => {
    if (stockKnown && !value && fullWarehouses.length === 1) {
      onChange(String(fullWarehouses[0].warehouseId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stockKnown, fullWarehouses.length]);

  const chosen = options.find((option) => String(option.warehouseId) === value);
  const ready = loading ? false : stockKnown ? chosen?.covers === "ALL" : !!value;
  useEffect(() => {
    onReadyChange(ready);
  }, [ready, onReadyChange]);

  if (loading) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">{t("Checking stock in each warehouse…")}</p>;
  }

  // Stock couldn't be read: the warehouses as before, the reservation still checks the stock
  if (!stockKnown) {
    return (
      <div className="space-y-2">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {t("Stock by warehouse couldn't be checked just now. Confirming still checks the stock, and is refused if the warehouse is short.")}
        </p>
        <div role="radiogroup" aria-label={t("Warehouse")} className="space-y-1.5">
          {ownWarehouses.map((warehouse) => (
            <label
              key={warehouse.id}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 dark:border-gray-700 dark:hover:bg-gray-800"
            >
              <span className="flex min-w-0 items-center gap-2">
                <input
                  type="radio"
                  name="confirmWarehouse"
                  checked={value === String(warehouse.id)}
                  onChange={() => onChange(String(warehouse.id))}
                />
                <span className="truncate">{warehouse.name || warehouse.code || `${t("Warehouse")} #${warehouse.id}`}</span>
              </span>
              <StockLink warehouseId={warehouse.id} />
            </label>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {fullWarehouses.length === 0 && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {t("No single warehouse has all of this order. Open a warehouse below to see what it is short of; move stock between warehouses or receive more before confirming.")}
        </p>
      )}
      <div role="radiogroup" aria-label={t("Warehouse")} className="max-h-[50vh] space-y-1.5 overflow-y-auto">
        {options.map((option) => {
          const selectable = option.covers === "ALL";
          const selected = value === String(option.warehouseId);
          const open = expanded === option.warehouseId;
          return (
            <div
              key={option.warehouseId}
              className={`rounded-lg border px-3 py-2 ${
                selected
                  ? "border-cyan-400 bg-cyan-50/60 dark:border-cyan-700 dark:bg-cyan-950/30"
                  : "border-slate-200 dark:border-gray-700"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <label className={`flex min-w-0 flex-1 items-start gap-2 ${selectable ? "cursor-pointer" : "cursor-not-allowed"}`}>
                  <input
                    type="radio"
                    name="confirmWarehouse"
                    className="mt-1"
                    checked={selected}
                    disabled={!selectable}
                    onChange={() => onChange(String(option.warehouseId))}
                  />
                  <span className="min-w-0">
                    <span className={`block truncate text-sm font-medium ${selectable ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"}`}>
                      {option.warehouseName || option.warehouseCode || `${t("Warehouse")} #${option.warehouseId}`}
                    </span>
                    <CoverBadge option={option} />
                  </span>
                </label>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <StockLink warehouseId={option.warehouseId} />
                  {option.lines.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? null : option.warehouseId)}
                      className="text-xs text-slate-500 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
                      aria-expanded={open}
                    >
                      {open ? t("Hide lines") : t("Show lines")}
                    </button>
                  )}
                </div>
              </div>
              {open && (
                <table className="mt-2 w-full text-xs">
                  <thead className="text-left text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-1 pr-2 font-medium">{t("Product")}</th>
                      <th className="py-1 pr-2 text-right font-medium">{t("Needed")}</th>
                      <th className="py-1 pr-2 text-right font-medium">{t("Free")}</th>
                      <th className="py-1 text-right font-medium">{t("Short")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {option.lines.map((line) => (
                      <tr key={line.productId} className="border-t border-slate-100 dark:border-gray-800">
                        <td className="max-w-[160px] truncate py-1 pr-2" title={productLabel(line)}>{productLabel(line)}</td>
                        <td className="py-1 pr-2 text-right">{qty(line.needed)}</td>
                        <td className="py-1 pr-2 text-right">{qty(line.free)}</td>
                        <td className={`py-1 text-right ${line.shortBy > 0 ? "font-semibold text-red-600 dark:text-red-400" : "text-slate-400"}`}>
                          {line.shortBy > 0 ? qty(line.shortBy) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-400">{t("Free = on hand − already reserved, in base units.")}</p>
    </div>
  );
}
