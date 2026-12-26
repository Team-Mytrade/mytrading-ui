import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { ArrowDownTrayIcon, ArrowPathIcon, ClipboardDocumentCheckIcon, TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { pageDenied } from "../../access/access";
import { usePermissions } from "../../access/usePermissions";
import { matchScan, useBarcodeScanner } from "../../scan/scan";
import { Notice } from "../../components/phone/PhoneUi";
import { downloadCount, fetchOnHand, fetchProducts, fetchWarehouses, type PackOnHand, type PackProduct, type PackWarehouse, readOnHandPack, readProductsPack, readWarehousesPack } from "../../offline/packs";
import { useSendOnce } from "../../offline/sendOnce";
import { noAnswer, offlineOwner } from "../../offline/store";
import Unsure from "../../offline/Unsure";
import { formatDateTime } from "../../company/format";
import { getSelectedTenant } from "../../access/access";
import { CameraScanButton } from "../../scan/CameraScan";
import { t } from "../../i18n/i18n";
import CountPicks from "../../smartchecks/CountPicks";

type Product = PackProduct;
type OnHand = PackOnHand;

/** One counted product in one unit ("" = the base unit). */
interface Line {
  productId: number;
  unitCode: string;
  quantity: number;
}

/** A count in progress: its lines, and what was on hand when each product was first counted. */
interface Draft {
  warehouseId: string;
  lines: Line[];
  expected: Record<number, number>;
  /** Its last stock movement then, so stock that moved away and back again is noticed. */
  stamp: Record<number, number | null>;
}

interface CountBody {
  warehouseId: number;
  lines: { productId: number; counted: number | null; expected: number | undefined; lastMovement: number | null }[];
}

const INVENTORY = "/v1/api/inventory";
const INPUT = "h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
// Kept on this device until it's posted, so a reload or a closed tab doesn't lose it
const draftKey = (warehouseId: string) => `stockCount:${warehouseId}`;
const emptyDraft = (warehouseId: string): Draft => ({ warehouseId, lines: [], expected: {}, stamp: {} });

const readDraft = (warehouseId: string): Draft => {
  if (!warehouseId) return emptyDraft("");
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey(warehouseId)) ?? "null") as Line[] | Partial<Draft> | null;
    // The first version kept the lines only: without what was on hand then, they have to be counted again
    if (Array.isArray(saved)) return { warehouseId, lines: saved, expected: {}, stamp: {} };
    return { warehouseId, lines: Array.isArray(saved?.lines) ? saved.lines : [], expected: saved?.expected ?? {}, stamp: saved?.stamp ?? {} };
  } catch {
    return emptyDraft(warehouseId);
  }
};

/**
 * Inventory → Stock Count (backlog 9.1.3, step 1): count a warehouse by scanning (a barcode scanner, or the phone's
 * camera) or by typing codes; each scan adds one of the unit scanned (a carton's own barcode adds a carton). Each
 * product is compared with the stock on hand when it was counted. Post differences books every difference at once; if
 * stock has moved since, nothing is posted and those products are counted again. Items tracked by batch or serial are
 * counted per batch on Stock Adjustments. Without a connection (step 4) it works from what was downloaded with Get ready
 * for offline; posting needs the connection, and a count whose answer was lost is sent again without being posted twice.
 */
const StockCount: React.FC = () => {
  const { access, user } = useContext(AuthContext);
  const owner = offlineOwner(access.superAdmin ? getSelectedTenant() : access.tenantId, String(user?.userId || user?.id || ""));
  const { canCreate } = usePermissions();
  // A count posts stock adjustments: a role that may not add those can't post a count (the service refuses it too)
  const canPost = canCreate && !pageDenied(access, "/stock-adjustment", "CREATE");
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<PackWarehouse[]>([]);
  // The connection is gone and the page works from what was downloaded then; undefined: nothing was
  const [offlineFrom, setOfflineFrom] = useState<number | null | undefined>(null);
  // When this warehouse was last downloaded
  const [packAt, setPackAt] = useState<number | null>(null);
  const [downloading, setDownloading] = useState(false);
  // null: not read yet, or it couldn't be; nothing can be compared or posted without it
  const [onHand, setOnHand] = useState<Record<number, OnHand> | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft(""));
  const [code, setCode] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastScanned, setLastScanned] = useState<number | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const { warehouseId, lines, expected, stamp } = draft;

  const sendCount = useCallback(async (body: CountBody & { clientReference: string }) =>
    (await axios.post<{ adjusted: number }>(`${INVENTORY}/stock-adjustments/count`, body, { quiet: true } as object)).data, []);
  const sender = useSendOnce<CountBody, { adjusted: number }>(`stockCount-sent:${owner}:${warehouseId}`, sendCount);

  const loadLists = useCallback(async () => {
    const [productList, warehouseList] = await Promise.allSettled([fetchProducts(), fetchWarehouses()]);
    const failed = [productList, warehouseList].find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    if (failed && noAnswer(failed.reason)) {
      const [savedProducts, savedWarehouses] = await Promise.all([readProductsPack(owner), readWarehousesPack(owner)]);
      setOfflineFrom(savedProducts && savedWarehouses ? savedProducts.at : undefined);
      setProducts(savedProducts?.data ?? []);
      setWarehouses(savedWarehouses?.data ?? []);
      return;
    }
    setOfflineFrom(null);
    if (productList.status === "fulfilled") setProducts(productList.value);
    else ToasterService.error(t("Could not load the products"));
    if (warehouseList.status === "fulfilled") setWarehouses(warehouseList.value);
    else ToasterService.error(t("Could not load the warehouses"));
  }, [owner]);
  useEffect(() => {
    void loadLists();
    // Back in reach: the lists again, so what's new is there too
    const back = () => void loadLists();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [loadLists]);

  // fresh: as the books are now, or not at all (posting); otherwise what was downloaded will do without a connection
  const loadOnHand = useCallback(async (id: string, fresh = false) => {
    if (!id) {
      setOnHand(null);
      return null;
    }
    const pack = await readOnHandPack(owner, Number(id));
    setPackAt(pack?.at ?? null);
    try {
      const rows = Object.fromEntries((await fetchOnHand(Number(id))).map((row) => [row.productId, row])) as Record<number, OnHand>;
      setOnHand(rows);
      setOfflineFrom(null);
      return rows;
    } catch (error) {
      if (!noAnswer(error)) {
        setOnHand(null);
        ToasterService.error(t("Could not load the stock on hand"));
        return null;
      }
      setOfflineFrom(pack?.at);
      if (fresh) {
        ToasterService.error(t("There's no connection. The count is kept on this device: post it when you're connected."));
        return null;
      }
      setOnHand(pack?.data ?? null);
      return pack?.data ?? null;
    }
  }, [owner]);

  const getReady = async () => {
    setDownloading(true);
    try {
      const pack = await downloadCount(owner, Number(warehouseId));
      setOnHand(pack.data);
      setPackAt(pack.at);
      ToasterService.success(t("Ready: this warehouse can be counted without a connection for the next 7 days"));
    } catch (error) {
      ToasterService.error(noAnswer(error) ? t("There's no connection, so nothing could be downloaded") : t("This device couldn't keep the download (a private window, or no space left)"));
    } finally {
      setDownloading(false);
    }
  };

  const chooseWarehouse = (id: string) => {
    setDraft(readDraft(id));
    setOnHand(null);
    void loadOnHand(id);
  };

  useEffect(() => {
    if (!draft.warehouseId) return;
    try {
      if (draft.lines.length) localStorage.setItem(draftKey(draft.warehouseId), JSON.stringify(draft));
      else localStorage.removeItem(draftKey(draft.warehouseId));
    } catch {
      // storage full or off: the count stays on screen only
    }
  }, [draft]);

  const productOf = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])) as Record<number, Product | undefined>, [products]);

  /** The line in whole base units; null when that isn't known or isn't a whole number (it can't be posted). */
  const baseOf = useCallback((line: Line): number | null => {
    const product = productOf[line.productId];
    if (!product) return null;
    const factor = line.unitCode ? Number(product.units?.find((u) => u.unitCode === line.unitCode)?.factor) : 1;
    const pieces = line.quantity * factor;
    return Number.isInteger(pieces) && pieces >= 0 ? pieces : null;
  }, [productOf]);

  // One more of what was scanned (a carton's own barcode adds a carton, its product's barcode a piece)
  const add = (raw: string) => {
    const scanned = raw.trim();
    // What was sent and not answered yet can only be sent again as it was
    if (!scanned || sender.unsure) return;
    if (!warehouseId) return ToasterService.error(t("Choose the warehouse being counted first"));
    if (!onHand) return ToasterService.error(t("The stock on hand isn't loaded yet; try again in a moment"));
    const found = matchScan(products, scanned);
    if (!found) return ToasterService.error(t("No product with the barcode or code {code}", { code: scanned }));
    const { product } = found;
    if (product.batchTracking || product.serialTracking) {
      return ToasterService.error(t("{name} is tracked by batch or serial: count it per batch on Stock Adjustments", { name: product.productName ?? scanned }));
    }
    const unitCode = found.unitCode ?? "";
    const book = onHand[product.id]?.onHand ?? 0;
    setDraft((current) => {
      const index = current.lines.findIndex((l) => l.productId === product.id && l.unitCode === unitCode);
      return {
        ...current,
        lines: index >= 0 ? current.lines.map((l, i) => (i === index ? { ...l, quantity: l.quantity + 1 } : l))
          : [{ productId: product.id, unitCode, quantity: 1 }, ...current.lines],
        // Its first scan: what it's compared with from here on (an earlier count keeps the figure it started from)
        expected: current.lines.some((l) => l.productId === product.id) ? current.expected : { ...current.expected, [product.id]: book },
        stamp: current.lines.some((l) => l.productId === product.id) ? current.stamp : { ...current.stamp, [product.id]: onHand[product.id]?.lastMovement ?? null },
      };
    });
    setLastScanned(product.id);
  };

  useBarcodeScanner(add, !confirming && !sender.unsure, () => {
    const saved = draft;
    return () => setDraft(saved);
  });

  const removeProduct = (productId: number) => setDraft((current) => {
    const kept = { ...current.expected };
    delete kept[productId];
    const stamps = { ...current.stamp };
    delete stamps[productId];
    return { ...current, lines: current.lines.filter((l) => l.productId !== productId), expected: kept, stamp: stamps };
  });

  const removeLine = (index: number) => {
    const { productId } = lines[index];
    if (lines.filter((l) => l.productId === productId).length === 1) removeProduct(productId);
    else setDraft((current) => ({ ...current, lines: current.lines.filter((_, i) => i !== index) }));
  };

  // The same product in two units (pieces and cartons) is one count
  const totalsWith = useCallback((book: Record<number, OnHand> | null) => {
    const byProduct = new Map<number, number | null>();
    lines.forEach((line) => {
      const before = byProduct.has(line.productId) ? byProduct.get(line.productId)! : 0;
      const pieces = baseOf(line);
      byProduct.set(line.productId, before === null || pieces === null ? null : before + pieces);
    });
    return [...byProduct.entries()].map(([productId, counted]) => {
      const now = book ? book[productId]?.onHand ?? 0 : null;
      const then = expected[productId];
      // The same quantity again after moving away and back counts as moved too
      const back = book && stamp[productId] != null && stamp[productId] !== (book[productId]?.lastMovement ?? null);
      return { productId, counted, expected: then, moved: now !== null && (then !== now || !!back), difference: counted === null || then == null ? null : counted - then };
    });
  }, [lines, expected, stamp, baseOf]);
  const totals = useMemo(() => totalsWith(onHand), [totalsWith, onHand]);
  const differences = totals.filter((row) => row.difference);
  const countedIds = useMemo(() => new Set(lines.map((line) => line.productId)), [lines]);
  const ready = !!onHand && totals.length > 0 && totals.every((row) => row.counted !== null && !row.moved);

  // Against the stock as it is at this moment, not as it was when the page was opened
  const review = async () => {
    setBusy(true);
    const now = await loadOnHand(warehouseId, true);
    setBusy(false);
    if (!now) return;
    if (totalsWith(now).some((row) => row.moved)) return ToasterService.error(t("Stock moved while you were counting: count the marked items again"));
    setConfirming(true);
  };

  const post = async () => {
    setBusy(true);
    const result = await sender.submit({
      warehouseId: Number(warehouseId),
      lines: totals.map((row) => ({ productId: row.productId, counted: row.counted, expected: row.expected, lastMovement: stamp[row.productId] ?? null })),
    });
    setConfirming(false);
    setBusy(false);
    posted(result);
  };

  const posted = (result: { adjusted: number } | null) => {
    if (result) {
      ToasterService.success(t("Count posted: {n} difference(s) booked", { n: result.adjusted }));
      setDraft(emptyDraft(warehouseId));
    }
    void loadOnHand(warehouseId);
  };

  const label = (id: number) => {
    const product = productOf[id];
    return product ? `${product.productCode ?? ""} · ${product.productName ?? ""}` : `#${id}`;
  };

  return (
    <>
      <PageMeta title={t("Stock Count")} description="Count a warehouse by scanning, then post the differences" />
      <PageBreadcrumb pageTitle="Stock Count" />

      <div className="w-full max-w-none space-y-4 py-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
            {t("Warehouse")}
            <select className={`${INPUT} mt-1 block min-w-[220px]`} value={warehouseId} onChange={(e) => chooseWarehouse(e.target.value)}>
              <option value="">{t("Choose the warehouse")}</option>
              {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.code} · {w.name}</option>)}
            </select>
          </label>
          <form className="flex flex-1 flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); add(code); setCode(""); codeRef.current?.focus(); }}>
            <label className="min-w-[200px] flex-1 text-xs font-semibold text-slate-600 dark:text-gray-300">
              {t("Scan or type a barcode or product code")}
              <input ref={codeRef} className={`${INPUT} mt-1 block w-full`} value={code} onChange={(e) => setCode(e.target.value)}
                placeholder={t("Scan, or type and press Enter")} disabled={!warehouseId || !!sender.unsure} autoComplete="off" />
            </label>
            <CameraScanButton onScan={add} />
          </form>
          {warehouseId && offlineFrom === null && (
            <button type="button" onClick={() => void getReady()} disabled={downloading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:bg-[#1f1f1f] dark:text-gray-200">
              <ArrowDownTrayIcon className="h-4 w-4" /> {downloading ? t("Downloading…") : t("Get ready for offline")}
            </button>
          )}
        </div>

        {offlineFrom !== null && (
          <Notice tone="amber">
            {offlineFrom === undefined
              ? t("There's no connection, and this wasn't downloaded to this device. Connect, choose the warehouse and click Get ready for offline before you count without one.")
              : t("There's no connection. You're counting against the stock downloaded {when}; post the count when you're connected. What moves meanwhile is counted again.", { when: formatDateTime(new Date(offlineFrom)) })}
          </Notice>
        )}
        {offlineFrom === null && packAt && <p className="text-xs text-slate-500 dark:text-gray-400">{t("Downloaded for offline {when}. Download it again just before you go out of reach.", { when: formatDateTime(new Date(packAt)) })}</p>}
        {sender.problem && !sender.unsure && <Notice tone="red">{sender.problem}</Notice>}
        {sender.unsure && (
          <Unsure what={t("The count of {warehouse}", { warehouse: warehouses.find((w) => String(w.id) === warehouseId)?.name ?? "" })} problem={sender.problem} busy={sender.busy}
            check={t("The count stays on this device. If it was posted after all, the items whose stock changed are marked to count again.")}
            onRetry={async () => posted(await sender.retry())} onForget={() => { sender.forget(); void loadOnHand(warehouseId); }} />
        )}

        <p className="text-xs text-slate-500 dark:text-gray-400">
          {t("Each scan adds one of what was scanned: a carton's own barcode adds a carton. Change a quantity by typing it. The count is kept on this device until it's posted.")}
        </p>

        <CountPicks warehouseId={warehouseId} counted={countedIds} refresh={onHand} />

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-gray-800">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-[#1c1c1c] dark:text-gray-400">
              <tr>
                <th className="px-3 py-2 text-start">{t("Product")}</th>
                <th className="px-3 py-2 text-start">{t("Unit")}</th>
                <th className="px-3 py-2 text-end">{t("Counted")}</th>
                <th className="px-3 py-2 text-end">{t("In base unit")}</th>
                <th className="w-10 px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {lines.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-10 text-center text-slate-400">{t(warehouseId ? "Scan the first item." : "Choose the warehouse being counted.")}</td></tr>
              )}
              {lines.map((line, index) => {
                const product = productOf[line.productId];
                const pieces = baseOf(line);
                return (
                  <tr key={`${line.productId}:${line.unitCode}`} className={lastScanned === line.productId ? "bg-cyan-50/60 dark:bg-cyan-950/20" : ""}>
                    <td className="px-3 py-2 text-slate-800 dark:text-gray-100">{label(line.productId)}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-gray-300">{line.unitCode || product?.uom || t("Base unit")}</td>
                    <td className="px-3 py-2 text-end">
                      <input type="number" min={0} className={`${INPUT} w-24 text-end`} value={line.quantity} aria-label={t("Counted")} disabled={!!sender.unsure}
                        onChange={(e) => {
                          const quantity = Math.max(0, Number(e.target.value) || 0);
                          setDraft((current) => ({ ...current, lines: current.lines.map((l, i) => (i === index ? { ...l, quantity } : l)) }));
                        }} />
                    </td>
                    <td className="px-3 py-2 text-end text-slate-600 dark:text-gray-300">
                      {pieces === null ? <span className="text-red-600">{t(product ? "Not a whole number" : "Not in the product list")}</span> : `${pieces} ${product?.uom ?? ""}`}
                    </td>
                    <td className="px-3 py-2 text-end">
                      <button type="button" disabled={!!sender.unsure} onClick={() => removeLine(index)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={t("Remove line")}>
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
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-[#1c1c1c] dark:text-gray-400">
                <tr>
                  <th className="px-3 py-2 text-start">{t("Product")}</th>
                  <th className="px-3 py-2 text-end">{t("On hand when counted")}</th>
                  <th className="px-3 py-2 text-end">{t("Counted")}</th>
                  <th className="px-3 py-2 text-end">{t("Difference")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {totals.map((row) => (
                  <tr key={row.productId} className={row.moved ? "bg-amber-50 dark:bg-amber-950/20" : ""}>
                    <td className="px-3 py-2 text-slate-800 dark:text-gray-100">
                      {label(row.productId)}
                      {row.moved && (
                        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                          {t("Stock has moved since it was counted")}
                          <button type="button" disabled={!!sender.unsure} onClick={() => removeProduct(row.productId)} className="inline-flex items-center gap-1 font-semibold underline">
                            <ArrowPathIcon className="h-3.5 w-3.5" /> {t("Count it again")}
                          </button>
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-end text-slate-600 dark:text-gray-300">{row.expected ?? "—"}</td>
                    <td className="px-3 py-2 text-end text-slate-600 dark:text-gray-300">{row.counted ?? "—"}</td>
                    <td className={`px-3 py-2 text-end font-semibold ${!row.difference ? "text-slate-400" : row.difference > 0 ? "text-emerald-700" : "text-red-600"}`}>
                      <span dir="ltr">{row.difference == null ? "—" : row.difference > 0 ? `+${row.difference}` : row.difference}</span>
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
          {canPost && !sender.unsure && (
            <button type="button" disabled={!ready || busy} onClick={() => void review()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
              <ClipboardDocumentCheckIcon className="h-4 w-4" /> {t("Post differences")}
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirming}
        title={t("Post the count")}
        message={t("Book {d} difference(s) as physical-count adjustments dated today? Stock on hand becomes what was counted for the {n} item(s) counted.", { d: differences.length, n: totals.length })}
        confirmLabel={t("Post differences")}
        onConfirm={post}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
};

export default StockCount;
