import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { ClipboardDocumentCheckIcon, TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { matchScan, useBarcodeScanner } from "../../scan/scan";
import { CameraScanButton } from "../../scan/CameraScan";
import { t } from "../../i18n/i18n";

interface Unit {
  unitCode: string;
  factor: number;
  barcode?: string | null;
}

interface Product {
  id: number;
  productCode?: string | null;
  productName?: string | null;
  barcode?: string | null;
  uom?: string | null;
  units?: Unit[] | null;
  batchTracking?: boolean | null;
  serialTracking?: boolean | null;
  serviceItem?: boolean | null;
  stockItem?: boolean | null;
  active?: boolean | null;
}

interface Warehouse {
  id: number;
  code?: string;
  name?: string;
  active?: boolean;
  vendorOwned?: boolean;
}

interface OnHand {
  productId: number;
  onHand: number;
  reserved: number;
}

/** One counted product: how many of which unit ("" = the base unit). */
interface Line {
  productId: number;
  unitCode: string;
  quantity: number;
}

interface CountResult {
  lines: { productId: number; onHand: number; counted: number; difference: number; adjustmentId?: number | null }[];
  adjusted: number;
}

const INVENTORY = "/v1/api/inventory";
const INPUT = "h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const todayIso = () => new Date().toISOString().slice(0, 10);
// A count in progress is kept on this device until it's posted, so a reload or a closed tab doesn't lose it
const draftKey = (warehouseId: string) => `stockCount:${warehouseId}`;

const listOf = <T,>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  const page = data as { content?: T[]; data?: T[] } | null;
  return page?.content ?? page?.data ?? [];
};

/**
 * Inventory → Stock Count (backlog 9.1.3, step 1): count a warehouse by scanning (a barcode scanner, or the phone's
 * camera) or by typing codes; each scan adds one of the unit scanned (a carton's own barcode adds a carton). The count
 * is compared with the stock on hand, and Post differences books every difference as a physical-count adjustment at
 * once. Items tracked by batch or serial are counted per batch on Stock Adjustments.
 */
const StockCount: React.FC = () => {
  const { canCreate } = usePermissions();
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [countDate, setCountDate] = useState(todayIso());
  const [onHand, setOnHand] = useState<Record<number, OnHand>>({});
  const [lines, setLines] = useState<Line[]>([]);
  const [code, setCode] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastScanned, setLastScanned] = useState<number | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    axios.get("/v1/api/common/products").then((r) => setProducts(listOf<Product>(r.data).filter((p) => p.active !== false && !p.serviceItem)))
      .catch(() => ToasterService.error(t("Could not load the products")));
    axios.get(`${INVENTORY}/warehouses`).then((r) => setWarehouses(listOf<Warehouse>(r.data).filter((w) => w.active !== false && !w.vendorOwned)))
      .catch(() => ToasterService.error(t("Could not load the warehouses")));
  }, []);

  const loadOnHand = useCallback(async (id: string) => {
    if (!id) return setOnHand({});
    try {
      const { data } = await axios.get<OnHand[]>(`${INVENTORY}/stock-adjustments/count/on-hand`, { params: { warehouseId: id } });
      setOnHand(Object.fromEntries((Array.isArray(data) ? data : []).map((row) => [row.productId, row])));
    } catch {
      ToasterService.error(t("Could not load the stock on hand"));
    }
  }, []);

  // A new warehouse: its stock on hand, and the count left unfinished on this device, if any
  useEffect(() => {
    void loadOnHand(warehouseId);
    try {
      const saved = warehouseId ? localStorage.getItem(draftKey(warehouseId)) : null;
      setLines(saved ? (JSON.parse(saved) as Line[]) : []);
    } catch {
      setLines([]);
    }
  }, [warehouseId, loadOnHand]);

  useEffect(() => {
    if (!warehouseId) return;
    try {
      if (lines.length) localStorage.setItem(draftKey(warehouseId), JSON.stringify(lines));
      else localStorage.removeItem(draftKey(warehouseId));
    } catch {
      // storage full or off: the count stays on screen only
    }
  }, [lines, warehouseId]);

  const productOf = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const factorOf = (product: Product | undefined, unitCode: string) =>
    !unitCode ? 1 : Number(product?.units?.find((u) => u.unitCode === unitCode)?.factor) || 1;
  const baseOf = (line: Line) => Math.round(line.quantity * factorOf(productOf[line.productId], line.unitCode));

  // One more of what was scanned (a carton's own barcode adds a carton, its product's barcode a piece)
  const add = useCallback((raw: string) => {
    const scanned = raw.trim();
    if (!scanned) return;
    if (!warehouseId) return ToasterService.error(t("Choose the warehouse being counted first"));
    const found = matchScan(products, scanned);
    if (!found) return ToasterService.error(t("No product with the barcode or code {code}", { code: scanned }));
    if (found.product.batchTracking || found.product.serialTracking) {
      return ToasterService.error(t("{name} is tracked by batch or serial: count it per batch on Stock Adjustments", { name: found.product.productName ?? scanned }));
    }
    const unitCode = found.unitCode ?? "";
    setLines((current) => {
      const index = current.findIndex((l) => l.productId === found.product.id && l.unitCode === unitCode);
      if (index >= 0) return current.map((l, i) => (i === index ? { ...l, quantity: l.quantity + 1 } : l));
      return [{ productId: found.product.id, unitCode, quantity: 1 }, ...current];
    });
    setLastScanned(found.product.id);
  }, [products, warehouseId]);

  useBarcodeScanner(add, !confirming);

  // The same product in two units (pieces and cartons) is one count
  const totals = useMemo(() => {
    const byProduct = new Map<number, number>();
    lines.forEach((line) => byProduct.set(line.productId, (byProduct.get(line.productId) ?? 0) + baseOf(line)));
    return [...byProduct.entries()].map(([productId, counted]) => {
      const book = onHand[productId]?.onHand ?? 0;
      return { productId, counted, onHand: book, difference: counted - book };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- baseOf reads productOf, already a dependency
  }, [lines, onHand, productOf]);
  const differences = totals.filter((row) => row.difference !== 0);

  const post = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<CountResult>(`${INVENTORY}/stock-adjustments/count`, {
        warehouseId: Number(warehouseId),
        countDate,
        lines: totals.map((row) => ({ productId: row.productId, counted: row.counted })),
      });
      ToasterService.success(t("Count posted: {n} difference(s) booked", { n: data.adjusted }));
      setConfirming(false);
      setLines([]);
      await loadOnHand(warehouseId);
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      ToasterService.error(message || t("Could not post the count"));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const label = (product?: Product) => (product ? `${product.productCode ?? ""} · ${product.productName ?? ""}` : "");

  return (
    <>
      <PageMeta title={t("Stock Count")} description="Count a warehouse by scanning, then post the differences" />
      <PageBreadcrumb pageTitle="Stock Count" />

      <div className="w-full max-w-none space-y-4 py-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
            {t("Warehouse")}
            <select className={`${INPUT} mt-1 block min-w-[220px]`} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              <option value="">{t("Choose the warehouse")}</option>
              {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.code} · {w.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
            {t("Counted on")}
            <input type="date" className={`${INPUT} mt-1 block`} value={countDate} max={todayIso()} onChange={(e) => setCountDate(e.target.value)} />
          </label>
          <form className="flex flex-1 items-end gap-2" onSubmit={(e) => { e.preventDefault(); add(code); setCode(""); codeRef.current?.focus(); }}>
            <label className="flex-1 text-xs font-semibold text-slate-600 dark:text-gray-300">
              {t("Scan or type a barcode or product code")}
              <input ref={codeRef} className={`${INPUT} mt-1 block w-full`} value={code} onChange={(e) => setCode(e.target.value)}
                placeholder={t("Scan, or type and press Enter")} disabled={!warehouseId} autoComplete="off" />
            </label>
            <CameraScanButton onScan={add} />
          </form>
        </div>

        <p className="text-xs text-slate-500 dark:text-gray-400">
          {t("Each scan adds one of what was scanned: a carton's own barcode adds a carton. Change a quantity by typing it. The count is kept on this device until it's posted.")}
        </p>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-gray-800">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-[#1c1c1c] dark:text-gray-400">
              <tr>
                <th className="px-3 py-2 text-left">{t("Product")}</th>
                <th className="px-3 py-2 text-left">{t("Unit")}</th>
                <th className="px-3 py-2 text-right">{t("Counted")}</th>
                <th className="px-3 py-2 text-right">{t("In base unit")}</th>
                <th className="w-10 px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {lines.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-10 text-center text-slate-400">{t(warehouseId ? "Scan the first item." : "Choose the warehouse being counted.")}</td></tr>
              )}
              {lines.map((line, index) => {
                const product = productOf[line.productId];
                return (
                  <tr key={`${line.productId}:${line.unitCode}`} className={lastScanned === line.productId && index === 0 ? "bg-cyan-50/60 dark:bg-cyan-950/20" : ""}>
                    <td className="px-3 py-2 text-slate-800 dark:text-gray-100">{label(product) || `#${line.productId}`}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-gray-300">{line.unitCode || product?.uom || t("Base unit")}</td>
                    <td className="px-3 py-2 text-right">
                      <input type="number" min={0} className={`${INPUT} w-24 text-right`} value={line.quantity}
                        onChange={(e) => setLines((current) => current.map((l, i) => (i === index ? { ...l, quantity: Math.max(0, Number(e.target.value) || 0) } : l)))} />
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600 dark:text-gray-300">{baseOf(line)} {product?.uom ?? ""}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={t("Remove line")}>
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {totals.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-gray-800">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-[#1c1c1c] dark:text-gray-400">
                <tr>
                  <th className="px-3 py-2 text-left">{t("Product")}</th>
                  <th className="px-3 py-2 text-right">{t("On hand")}</th>
                  <th className="px-3 py-2 text-right">{t("Counted")}</th>
                  <th className="px-3 py-2 text-right">{t("Difference")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {totals.map((row) => (
                  <tr key={row.productId}>
                    <td className="px-3 py-2 text-slate-800 dark:text-gray-100">{label(productOf[row.productId]) || `#${row.productId}`}</td>
                    <td className="px-3 py-2 text-right text-slate-600 dark:text-gray-300">{row.onHand}</td>
                    <td className="px-3 py-2 text-right text-slate-600 dark:text-gray-300">{row.counted}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${row.difference === 0 ? "text-slate-400" : row.difference > 0 ? "text-emerald-700" : "text-red-600"}`}>
                      {row.difference > 0 ? `+${row.difference}` : row.difference}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500 dark:text-gray-400">
            {t("{n} item(s) counted, {d} with a difference. Items not scanned are left as they are.", { n: totals.length, d: differences.length })}
          </span>
          {canCreate && (
            <button type="button" disabled={!warehouseId || totals.length === 0 || busy} onClick={() => setConfirming(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
              <ClipboardDocumentCheckIcon className="h-4 w-4" /> {t("Post differences")}
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirming}
        title={t("Post the count")}
        message={t("Book {d} difference(s) as physical-count adjustments dated {date}? Stock on hand becomes what was counted for the {n} item(s) counted.", { d: differences.length, date: countDate, n: totals.length })}
        confirmLabel={t("Post differences")}
        onConfirm={post}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
};

export default StockCount;
