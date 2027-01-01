import { RowAction } from "../../components/common/RowAction";
import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
<<<<<<< Updated upstream
import { TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
=======
import { ArrowPathIcon, TrashIcon } from "@heroicons/react/24/outline";
>>>>>>> Stashed changes
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import Dragger from "../../components/common/Dragger";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { useConfirmDialog } from "../../hooks/useConfirmDialog";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { hasPermission } from "../../access/access";
import { AuthContext } from "../../context/AuthContext";
import { formatDate, formatDateTime, formatMoney } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { vanMessage } from "../../sales/vanText";
import VanSettlementTab from "../../sales/VanSettlement";
import VanLoadPlan from "../../smartchecks/VanLoadPlan";

// Sales → Van Sales (backlog 8.7.2 step 1): vans (a POS till whose warehouse is the van, the home warehouse it loads
// from, its sales person) and load sheets, posted as warehouse transfers line by line. Step 2: money collected on the
// road against the customer's open invoices (finance makes the receipt; cash counts in the van's shift). Step 3: the
// End of day tab (count, settle, route summary) in sales/VanSettlement.tsx.

const API = "/v1/api/sales/vans";
const TILLS_API = "/v1/api/sales/pos/tills";
const WAREHOUSES_API = "/v1/api/inventory/warehouses";
const PEOPLE_API = "/v1/api/sales/sales-persons";
const PRODUCTS_API = "/v1/api/common/products";

const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

interface Van {
  id: number; code: string; name: string; tillId: number; tillCode?: string; tillName?: string; vanWarehouseId?: number | null;
  homeWarehouseId: number; salesPersonId?: number | null; salesPersonName?: string | null; vehicleNumber?: string | null; active: boolean;
}
interface LoadLine { id?: number; productId: number; productCode?: string; productName?: string; quantity: number; posted?: boolean; error?: string | null }
interface Load {
  id: number; loadNumber: string; vanId: number; vanCode?: string; vanName?: string; kind: string; loadDate: string; status: string;
  fromWarehouseId: number; toWarehouseId: number; note?: string | null; loadedAt?: string | null; loadedBy?: string | null;
  lineCount: number; quantity: number; postedLines: number; lines: LoadLine[];
}
interface StockLine { productId: number; quantity: number; available: number }
interface Till { id: number; code: string; name: string; warehouseId: number }
interface Warehouse { id: number; code?: string; name?: string }
interface Person { id: number; name: string }
interface Product { id: number; productName: string; productCode?: string; active?: boolean }
interface Customer { id: number; customerName?: string; name?: string; customerCode?: string }
interface OpenInvoice { id: number; invoiceNumber: string; invoiceDate?: string | null; dueDate?: string | null; grandTotal: number; balance: number; currencyCode: string; status: string }
interface Collection {
  id: number; collectionNumber: string; vanId: number; shiftId: number; customerId: number; customerName?: string | null; amount: number; currencyCode: string;
  method: string; chequeNumber?: string | null; chequeDate?: string | null; status: string; receiptNumber?: string | null; allocated?: string | null;
  error?: string | null; collectedAt: string; collectedBy?: string | null;
}
interface CollectDraft { customerId: string; amount: string; method: string; invoiceId: string; chequeNumber: string; chequeDate: string; chequeBank: string; note: string }
const METHODS: Record<string, string> = { CASH: "Cash", CHEQUE: "Cheque", CARD: "Card" };
const COLLECTIONS_API = `${API}/collections`;
const CUSTOMERS_API = "/v1/api/common/customers";

const STATUS: Record<string, { label: string; tone: string }> = {
  DRAFT: { label: "Draft", tone: "bg-gray-100 text-gray-700" },
  LOADED: { label: "Loaded", tone: "bg-emerald-50 text-emerald-700" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-50 text-rose-700" },
};
const Pill = ({ load }: { load: Load }) => {
  const part = load.status === "DRAFT" && load.postedLines > 0;
  const s = part ? { label: "Partly loaded", tone: "bg-amber-50 text-amber-700" } : STATUS[load.status] ?? STATUS.DRAFT;
  return <span data-load-status={part ? "PART" : load.status} className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{t(s.label)}</span>;
};
const asArray = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl dark:bg-gray-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

interface VanDraft { id?: number; code: string; name: string; tillId: string; homeWarehouseId: string; salesPersonId: string; vehicleNumber: string; active: boolean }
interface LoadDraft { id?: number; vanId: string; loadDate: string; note: string; lines: { productId: string; quantity: string }[] }

export default function VanSales() {
  const { confirm, confirmState, handleConfirm, handleCancel } = useConfirmDialog();
  const { canCreate, canUpdate } = usePermissions();
  const { access } = useContext(AuthContext);
  const isAdmin = hasPermission(access, "SALES:ADMIN");
  const [params] = useSearchParams();
  const [tab, setTab] = useState<"loads" | "vans" | "collections" | "settle">(() => {
    const asked = params.get("tab");
    return asked === "collections" || asked === "settle" ? asked : "loads";
  });
  const [collectVan, setCollectVan] = useState(() => params.get("van") ?? "");
  const [listError, setListError] = useState<unknown>(null);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [collectDraft, setCollectDraft] = useState<CollectDraft | null>(null);
  const [owed, setOwed] = useState<OpenInvoice[] | null>(null);
  const [vans, setVans] = useState<Van[]>([]);
  const [loadsError, setLoadsError] = useState<unknown>(null);
  const [loads, setLoads] = useState<Load[]>([]);
  const [loading, setLoading] = useState(true);
  const [tills, setTills] = useState<Till[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [vanDraft, setVanDraft] = useState<VanDraft | null>(null);
  const [loadDraft, setLoadDraft] = useState<LoadDraft | null>(null);
  const [openLoad, setOpenLoad] = useState<Load | null>(null);
  const [openVan, setOpenVan] = useState<{ van: Van; stock: StockLine[] | null; unavailable: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadsError(null);
    try {
      const [v, l] = await Promise.all([axios.get<Van[]>(API), axios.get<Load[]>(`${API}/loads`)]);
      setVans(asArray<Van>(v.data));
      setLoads(asArray<Load>(l.data));
    } catch (err) {
      setLoadsError(err);
      ToasterService.error(t(apiError(err, "Van sales could not be loaded")));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    axios.get(TILLS_API).then((r) => setTills(asArray<Till>(r.data))).catch(() => undefined);
    axios.get(WAREHOUSES_API).then((r) => setWarehouses(asArray<Warehouse>(r.data))).catch(() => undefined);
    axios.get(PEOPLE_API).then((r) => setPeople(asArray<Person>(r.data))).catch(() => undefined);
    axios.get(PRODUCTS_API).then((r) => setProducts(asArray<Product>(r.data).filter((p) => p.active !== false))).catch(() => undefined);
    axios.get(CUSTOMERS_API).then((r) => setCustomers(asArray<Customer>(r.data))).catch(() => undefined);
  }, [load]);

  const loadCollections = useCallback(async (vanId: string) => {
    setListError(null);
    if (!vanId) { setCollections([]); return; }
    setCollectionsLoading(true);
    try {
      setCollections(asArray<Collection>((await axios.get(COLLECTIONS_API, { params: { vanId } })).data));
    } catch (err) {
      setListError(err);
      ToasterService.error(t(apiError(err, "The collections could not be loaded")));
    } finally {
      setCollectionsLoading(false);
    }
  }, []);
  useEffect(() => {
    if (tab === "collections") loadCollections(collectVan);
  }, [tab, collectVan, loadCollections]);
  // One van: chosen for you
  useEffect(() => {
    const active = vans.filter((v) => v.active);
    if (!collectVan && active.length === 1) setCollectVan(String(active[0].id));
  }, [vans, collectVan]);

  // What the chosen customer owes on open invoices, in the van's currency
  const chosenCustomer = collectDraft?.customerId ?? "";
  useEffect(() => {
    setOwed(null);
    if (!chosenCustomer || !collectVan) return;
    let live = true;
    axios.get<OpenInvoice[]>(`${API}/${collectVan}/open-invoices`, { params: { customerId: chosenCustomer } })
      .then((r) => { if (live) setOwed(asArray<OpenInvoice>(r.data)); })
      .catch((err) => { if (live) { setOwed([]); ToasterService.error(t(apiError(err, "What the customer owes couldn't be loaded"))); } });
    return () => { live = false; };
  }, [chosenCustomer, collectVan]);

  const collect = async () => {
    if (!collectDraft) return;
    try {
      setBusy(true);
      const res = await axios.post<Collection>(COLLECTIONS_API, {
        vanId: Number(collectVan), customerId: collectDraft.customerId ? Number(collectDraft.customerId) : null,
        amount: collectDraft.amount === "" ? null : Number(collectDraft.amount), method: collectDraft.method,
        invoiceId: collectDraft.invoiceId ? Number(collectDraft.invoiceId) : null, chequeNumber: collectDraft.chequeNumber,
        chequeDate: collectDraft.chequeDate || null, chequeBank: collectDraft.chequeBank, note: collectDraft.note,
      });
      if (res.data.status === "RECORDED") ToasterService.success(t("Payment collected: receipt {number}", { number: res.data.receiptNumber ?? "" }));
      else ToasterService.error(t("Payment kept, but finance doesn't have it yet: send it again later"));
      setCollectDraft(null);
      loadCollections(collectVan);
    } catch (err) {
      ToasterService.error(vanMessage(apiError(err, "The payment could not be collected")));
    } finally {
      setBusy(false);
    }
  };

  const sendAgain = async (c: Collection) => {
    try {
      setBusy(true);
      const res = await axios.post<Collection>(`${COLLECTIONS_API}/${c.id}/send`);
      if (res.data.status === "RECORDED") ToasterService.success(t("Payment collected: receipt {number}", { number: res.data.receiptNumber ?? "" }));
      else ToasterService.error(t(res.data.error ?? "Finance couldn't record it; send it again"));
      loadCollections(collectVan);
    } catch (err) {
      ToasterService.error(t(apiError(err, "Finance couldn't record it; send it again")));
    } finally {
      setBusy(false);
    }
  };

  const warehouseName = useCallback((id?: number | null) => {
    if (id == null) return "—";
    const w = warehouses.find((x) => x.id === id);
    return w ? (w.name || w.code || `#${id}`) : `#${id}`;
  }, [warehouses]);
  const productName = useCallback((id: number) => products.find((p) => p.id === id)?.productName ?? `#${id}`, [products]);

  const sameWarehouse = vanDraft?.homeWarehouseId && tills.find((x) => x.id === Number(vanDraft.tillId))?.warehouseId === Number(vanDraft.homeWarehouseId);
  const warehouseWarning = t("Choose a different warehouse under Loads from. A van cannot load from its own till’s warehouse.");

  const saveVan = async () => {
    if (!vanDraft) return;
    const body = {
      code: vanDraft.code, name: vanDraft.name, tillId: vanDraft.tillId ? Number(vanDraft.tillId) : null,
      homeWarehouseId: vanDraft.homeWarehouseId ? Number(vanDraft.homeWarehouseId) : null,
      salesPersonId: vanDraft.salesPersonId ? Number(vanDraft.salesPersonId) : null, vehicleNumber: vanDraft.vehicleNumber, active: vanDraft.active,
    };
    try {
      setBusy(true);
      if (vanDraft.id) await axios.put(`${API}/${vanDraft.id}`, body); else await axios.post(API, body);
      ToasterService.success(t("Van saved"));
      setVanDraft(null);
      load();
    } catch (err) {
      const message = apiError(err, "The van could not be saved");
      ToasterService.error(message.startsWith("The van loads from another warehouse") ? warehouseWarning : t(message));
    } finally {
      setBusy(false);
    }
  };

  const saveLoad = async () => {
    if (!loadDraft) return;
    const body = {
      vanId: loadDraft.vanId ? Number(loadDraft.vanId) : null, loadDate: loadDraft.loadDate || null, note: loadDraft.note,
      lines: loadDraft.lines.filter((l) => l.productId).map((l) => ({ productId: Number(l.productId), quantity: l.quantity === "" ? 0 : Number(l.quantity) })),
    };
    try {
      setBusy(true);
      const res = loadDraft.id ? await axios.put<Load>(`${API}/loads/${loadDraft.id}`, body) : await axios.post<Load>(`${API}/loads`, body);
      ToasterService.success(t("Load sheet saved"));
      setLoadDraft(null);
      setOpenLoad(res.data);
      load();
    } catch (err) {
      ToasterService.error(t(apiError(err, "The load sheet could not be saved")));
    } finally {
      setBusy(false);
    }
  };

  const openLoadSheet = async (id: number) => {
    try {
      setOpenLoad((await axios.get<Load>(`${API}/loads/${id}`)).data);
    } catch (err) {
      ToasterService.error(t(apiError(err, "The load sheet could not be opened")));
    }
  };

  const act = async (path: string, ok: string, failed: string, question?: string) => {
    if (!openLoad) return;
    if (question && !(await confirm({ title: openLoad.loadNumber, message: t(question), variant: path === "load" ? "info" : "warning" }))) return;
    try {
      setBusy(true);
      const res = await axios.post<Load>(`${API}/loads/${openLoad.id}/${path}`);
      setOpenLoad(res.data);
      if (path === "load" && res.data.status !== "LOADED") ToasterService.error(t("Some lines couldn't be moved: see why on each line, then load again"));
      else ToasterService.success(t(ok));
      load();
    } catch (err) {
      ToasterService.error(t(apiError(err, failed)));
    } finally {
      setBusy(false);
    }
  };

  const showVan = async (van: Van) => {
    setOpenVan({ van, stock: null, unavailable: false });
    try {
      const r = await axios.get<{ lines: StockLine[]; unavailable: boolean }>(`${API}/${van.id}/stock`);
      setOpenVan({ van, stock: asArray<StockLine>(r.data.lines), unavailable: !!r.data.unavailable });
    } catch {
      setOpenVan({ van, stock: [], unavailable: true });
    }
  };

  const loadColumns: ColumnDef<Load>[] = [
    { key: "loadNumber", label: t("Load sheet"), sortable: true },
    { key: "vanCode", label: t("Van"), sortable: true, render: (r) => `${r.vanCode ?? ""} ${r.vanName ? "· " + r.vanName : ""}` },
    { key: "kind", label: t("Kind"), render: (r) => t(r.kind === "UNLOAD" ? "Unload" : "Load") },
    { key: "loadDate", label: t("Date"), sortable: true, render: (r) => formatDate(r.loadDate) },
    { key: "status", label: t("Status"), sortable: true, render: (r) => <Pill load={r} /> },
    { key: "lineCount", label: t("Products"), sortable: true },
    { key: "quantity", label: t("Quantity"), sortable: true },
  ];
  const vanColumns: ColumnDef<Van>[] = [
    { key: "code", label: t("Van"), sortable: true },
    { key: "name", label: t("Name"), sortable: true },
    { key: "tillCode", label: t("Till"), sortable: true },
    { key: "homeWarehouseId", label: t("Loads from"), render: (r) => warehouseName(r.homeWarehouseId) },
    { key: "vanWarehouseId", label: t("Van stock in"), render: (r) => warehouseName(r.vanWarehouseId) },
    { key: "salesPersonName", label: t("Sales person"), sortable: true, render: (r) => r.salesPersonName || "—" },
    { key: "vehicleNumber", label: t("Vehicle"), render: (r) => r.vehicleNumber || "—" },
    { key: "active", label: t("Status"), render: (r) => (r.active ? t("Active") : t("Inactive")) },
  ];
  const collectionColumns: ColumnDef<Collection>[] = [
    { key: "collectionNumber", label: t("Collection"), sortable: true },
    { key: "collectedAt", label: t("When"), sortable: true, render: (r) => formatDateTime(r.collectedAt) },
    { key: "customerName", label: t("Customer"), sortable: true, render: (r) => r.customerName || `#${r.customerId}` },
    { key: "amount", label: t("Amount"), sortable: true, render: (r) => <span dir="ltr">{formatMoney(r.amount, r.currencyCode)}</span> },
    { key: "method", label: t("Method"), render: (r) => t(METHODS[r.method] ?? r.method) + (r.chequeNumber ? ` · ${r.chequeNumber}` : "") },
    {
      key: "status", label: t("Status"), render: (r) => r.status === "RECORDED" ? (
        <span data-collection-status="RECORDED" className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">{t("Receipt")} <span dir="ltr" className="ms-1">{r.receiptNumber}</span></span>
      ) : (
        <span className="flex flex-wrap items-center gap-2" data-collection-status="PENDING">
          <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700" title={r.error ? t(r.error) : undefined}>{t("Not in finance yet")}</span>
          {canCreate && <RowAction icon={ArrowPathIcon} tone="next" label={t("Send again")} disabled={busy} onClick={() => sendAgain(r)} />}
        </span>
      ),
    },
    { key: "allocated", label: t("Paid invoices"), render: (r) => r.allocated ? <span dir="ltr">{r.allocated}</span> : "—" },
  ];
  const activeVans = useMemo(() => vans.filter((v) => v.active), [vans]);
  const owedTotal = owed ? owed.reduce((s, i) => s + Number(i.balance), 0) : 0;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageMeta title={t("Van Sales")} description="Vans, load sheets and route selling" />
      <PageBreadcrumb pageTitle="Van Sales" actions={
        tab === "loads" && canCreate && activeVans.length > 0 ? (
          <AddButton label={t("New load sheet")} onClick={() => setLoadDraft({ vanId: activeVans.length === 1 ? String(activeVans[0].id) : "", loadDate: today, note: "", lines: [{ productId: "", quantity: "" }] })} />
        ) : tab === "vans" && isAdmin ? (
          <AddButton label={t("New van")} onClick={() => setVanDraft({ code: "", name: "", tillId: "", homeWarehouseId: "", salesPersonId: "", vehicleNumber: "", active: true })} />
        ) : undefined
      } />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="sales-tabs flex flex-wrap gap-1">
            {(["loads", "vans", "collections", "settle"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setTab(k)} data-van-tab={k}
                className={`filter-button h-8 rounded-lg px-3 text-xs font-medium ${tab === k ? "bg-cyan-600 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"}`}>
                {t(k === "loads" ? "Load sheets" : k === "vans" ? "Vans" : k === "collections" ? "Collections" : "End of day")}
              </button>
            ))}
          </div>
          {tab === "collections" && (
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label={t("Van")} className={`${INPUT} w-56`} value={collectVan} onChange={(e) => setCollectVan(e.target.value)} data-collect-van>
                <option value="">{t("Choose the van")}</option>
                {activeVans.map((v) => <option key={v.id} value={v.id}>{v.code} · {v.name}</option>)}
              </select>
              {canCreate && collectVan && (
                <AddButton short={false} label={t("Collect a payment")} onClick={() => setCollectDraft({ customerId: "", amount: "", method: "CASH", invoiceId: "", chequeNumber: "", chequeDate: "", chequeBank: "", note: "" })} />
              )}
            </div>
          )}
        </div>
        {tab === "loads" && !loading && vans.length === 0 && (
          <p className="rounded-lg bg-cyan-50 p-3 text-sm text-cyan-800" data-van-empty>
            {t("No vans yet. Set up a till under Point of Sale with the van's own warehouse, then add the van on the Vans tab.")}
          </p>
        )}
        {tab === "settle" ? (
          <VanSettlementTab vans={vans} products={products} canCreate={canCreate} initialVan={params.get("tab") === "settle" ? params.get("van") ?? undefined : undefined} />
        ) : tab === "collections" ? (
          <>
            <p className="text-xs text-slate-500 dark:text-gray-400">{t("Money taken from customers on the road, against their open invoices. Cash counts in the van's shift; finance makes the receipt.")}</p>
            <ReusableTable data={collections} loadError={listError} onRetry={() => loadCollections(collectVan)} columns={collectionColumns} pageSize={10} defaultSortKey="collectionNumber" defaultSortOrder="desc" loading={collectionsLoading}
              searchFields={["collectionNumber", "customerName", "receiptNumber"]}
              emptyState={<div className="py-12 text-center text-sm text-slate-500">{t(collectVan ? "No collections yet." : "Choose the van")}</div>} />
          </>
        ) : tab === "loads" ? (
          <ReusableTable data={loads} loadError={loadsError} onRetry={load} columns={loadColumns} pageSize={10} defaultSortKey="loadNumber" defaultSortOrder="desc" loading={loading}
            searchFields={["loadNumber", "vanCode", "vanName"]} onRowClick={(r) => openLoadSheet(r.id)}
            emptyState={<div className="py-12 text-center text-sm text-slate-500">{t("No load sheets yet.")}</div>} />
        ) : (
          <ReusableTable data={vans} loadError={loadsError} onRetry={load} columns={vanColumns} pageSize={10} defaultSortKey="code" defaultSortOrder="asc" loading={loading}
            searchFields={["code", "name", "salesPersonName", "vehicleNumber"]} onRowClick={(r) => showVan(r)}
            emptyState={<div className="py-12 text-center text-sm text-slate-500">{t("No vans yet.")}</div>} />
        )}
      </div>

      {collectDraft && (
        <Modal title={t("Collect a payment")} onClose={() => setCollectDraft(null)}
          footer={<>
            <button type="button" className={BUTTON} onClick={() => setCollectDraft(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY} disabled={busy || !collectDraft.customerId || !(Number(collectDraft.amount) > 0)} onClick={collect} data-collect-save>{t(busy ? "Working..." : "Collect")}</button>
          </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={LABEL} htmlFor="collect-customer">{t("Customer")}</label>
              <select id="collect-customer" className={INPUT} value={collectDraft.customerId} onChange={(e) => setCollectDraft({ ...collectDraft, customerId: e.target.value, invoiceId: "" })}>
                <option value="">{t("Choose the customer")}</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.customerName ?? c.name ?? `#${c.id}`}</option>)}
              </select>
            </div>
            {collectDraft.customerId && (
              <div className="sm:col-span-2" data-owed>
                {owed == null ? <p className="text-sm text-slate-500">{t("Loading...")}</p> : owed.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">{t("This customer has no open invoices to pay.")}</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead><tr className="text-start text-xs text-slate-500"><th className="py-1 text-start">{t("Invoice")}</th><th className="text-start">{t("Due")}</th><th className="text-end">{t("Still owed")}</th></tr></thead>
                    <tbody>
                      {owed.map((i) => (
                        <tr key={i.id} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="py-1"><span dir="ltr">{i.invoiceNumber}</span></td>
                          <td>{i.dueDate ? formatDate(i.dueDate) : "—"}</td>
                          <td className="text-end" dir="ltr">{formatMoney(i.balance, i.currencyCode)}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-gray-200 font-semibold dark:border-gray-700"><td className="py-1" colSpan={2}>{t("Total owed")}</td><td className="text-end" dir="ltr">{formatMoney(owedTotal, owed[0]?.currencyCode)}</td></tr>
                    </tbody>
                  </table>
                )}
              </div>
            )}
            <div>
              <label className={LABEL} htmlFor="collect-amount">{t("Amount")} {owed?.[0]?.currencyCode}</label>
              <input id="collect-amount" type="number" min="0" step="any" className={INPUT} value={collectDraft.amount} onChange={(e) => setCollectDraft({ ...collectDraft, amount: e.target.value })} />
              {owed && owed.length > 0 && <button type="button" className="mt-1 text-xs text-cyan-700 underline" onClick={() => setCollectDraft({ ...collectDraft, amount: String(Math.round(owedTotal * 1000) / 1000) })}>{t("All of it")}</button>}
            </div>
            <div>
              <label className={LABEL} htmlFor="collect-method">{t("Method")}</label>
              <select id="collect-method" className={INPUT} value={collectDraft.method} onChange={(e) => setCollectDraft({ ...collectDraft, method: e.target.value })}>
                {Object.entries(METHODS).map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
              </select>
            </div>
            {owed && owed.length > 1 && (
              <div className="sm:col-span-2">
                <label className={LABEL} htmlFor="collect-invoice">{t("Pay first")}</label>
                <select id="collect-invoice" className={INPUT} value={collectDraft.invoiceId} onChange={(e) => setCollectDraft({ ...collectDraft, invoiceId: e.target.value })}>
                  <option value="">{t("The oldest invoice")}</option>
                  {owed.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber}</option>)}
                </select>
              </div>
            )}
            {collectDraft.method === "CHEQUE" && (
              <>
                <div><label className={LABEL} htmlFor="collect-cheque">{t("Cheque number")}</label><input id="collect-cheque" className={INPUT} maxLength={60} value={collectDraft.chequeNumber} onChange={(e) => setCollectDraft({ ...collectDraft, chequeNumber: e.target.value })} /></div>
                <div><label className={LABEL} htmlFor="collect-cheque-date">{t("Cheque date")}</label><input id="collect-cheque-date" type="date" className={INPUT} value={collectDraft.chequeDate} onChange={(e) => setCollectDraft({ ...collectDraft, chequeDate: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className={LABEL} htmlFor="collect-bank">{t("Bank")}</label><input id="collect-bank" className={INPUT} maxLength={100} value={collectDraft.chequeBank} onChange={(e) => setCollectDraft({ ...collectDraft, chequeBank: e.target.value })} /></div>
              </>
            )}
            <div className="sm:col-span-2"><label className={LABEL} htmlFor="collect-note">{t("Note")}</label><input id="collect-note" className={INPUT} maxLength={500} value={collectDraft.note} onChange={(e) => setCollectDraft({ ...collectDraft, note: e.target.value })} /></div>
          </div>
        </Modal>
      )}

      {openVan && (
        <Modal title={`${openVan.van.code} · ${openVan.van.name}`} onClose={() => setOpenVan(null)}
          footer={isAdmin ? <button type="button" className={PRIMARY} onClick={() => {
            const v = openVan.van;
            setOpenVan(null);
            setVanDraft({ id: v.id, code: v.code, name: v.name, tillId: String(v.tillId), homeWarehouseId: String(v.homeWarehouseId),
              salesPersonId: v.salesPersonId ? String(v.salesPersonId) : "", vehicleNumber: v.vehicleNumber ?? "", active: v.active });
          }}>{t("Edit")}</button> : undefined}>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-sm">
            <div><dt className="text-xs text-slate-500">{t("Till")}</dt><dd>{openVan.van.tillCode} · {openVan.van.tillName}</dd></div>
            <div><dt className="text-xs text-slate-500">{t("Loads from")}</dt><dd>{warehouseName(openVan.van.homeWarehouseId)}</dd></div>
            <div><dt className="text-xs text-slate-500">{t("Sales person")}</dt><dd>{openVan.van.salesPersonName || "—"}</dd></div>
          </dl>
          <div>
            <h4 className="mb-1 text-xs font-semibold text-slate-600">{t("In the van now")}</h4>
            {openVan.stock === null ? <p className="text-sm text-slate-500">{t("Loading…")}</p>
              : openVan.unavailable ? <p className="text-sm text-amber-700">{t("The van's stock couldn't be read from inventory.")}</p>
              : openVan.stock.length === 0 ? <p className="text-sm text-slate-500">{t("The van is empty.")}</p> : (
                <table className="w-full text-sm" data-van-stock>
                  <thead><tr className="text-xs text-slate-500"><th className="py-1 text-start">{t("Product")}</th><th className="py-1 text-end">{t("Quantity")}</th><th className="py-1 text-end">{t("Available")}</th></tr></thead>
                  <tbody>{openVan.stock.map((s) => (
                    <tr key={s.productId} className="border-t border-gray-100 dark:border-gray-800"><td className="py-1">{productName(s.productId)}</td><td className="py-1 text-end">{s.quantity}</td><td className="py-1 text-end">{s.available}</td></tr>
                  ))}</tbody>
                </table>
              )}
          </div>
        </Modal>
      )}

      {openLoad && !loadDraft && (
        <Modal title={`${openLoad.loadNumber} · ${openLoad.vanCode ?? ""}`} onClose={() => setOpenLoad(null)}
          footer={openLoad.status === "DRAFT" ? <>
            {canUpdate && openLoad.postedLines === 0 && <button type="button" className={BUTTON} disabled={busy}
              onClick={() => act("cancel", "Load sheet cancelled", "The load sheet could not be cancelled", "Cancel this load sheet? Nothing has been moved yet.")}>{t("Cancel load sheet")}</button>}
            {canUpdate && openLoad.postedLines === 0 && <button type="button" className={BUTTON} onClick={() => setLoadDraft({
              id: openLoad.id, vanId: String(openLoad.vanId), loadDate: openLoad.loadDate, note: openLoad.note ?? "",
              lines: openLoad.lines.map((l) => ({ productId: String(l.productId), quantity: String(l.quantity) })) })}>{t("Edit")}</button>}
            {canUpdate && openLoad.postedLines > 0 && <button type="button" className={BUTTON} disabled={busy} data-load-drop
              onClick={() => act("drop-rest", "Loaded without the lines that didn't move", "The load sheet could not be closed",
                "Close this sheet with what has moved, and drop the lines that didn't?")}>{t("Drop what didn't move")}</button>}
            {canCreate && <button type="button" className={PRIMARY} disabled={busy} data-load-post
              onClick={() => act("load", "Loaded into the van", "The van could not be loaded", openLoad.postedLines > 0 ? undefined : "Move these goods from the home warehouse into the van now?")}>
              {t(busy ? "Loading…" : openLoad.postedLines > 0 ? "Load the rest" : "Load the van")}</button>}
          </> : undefined}>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <ConfirmDialog {...confirmState} onConfirm={handleConfirm} onCancel={handleCancel} />
            <Pill load={openLoad} />
            <span>{formatDate(openLoad.loadDate)}</span>
            <span className="text-slate-600">{warehouseName(openLoad.fromWarehouseId)} → {warehouseName(openLoad.toWarehouseId)}</span>
            {openLoad.loadedAt && <span className="text-xs text-slate-500">{t("Loaded {when} by {who}", { when: formatDateTime(openLoad.loadedAt), who: openLoad.loadedBy ?? "" })}</span>}
          </div>
          {openLoad.note && <p className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">{openLoad.note}</p>}
          <table className="w-full text-sm" data-load-lines>
            <thead><tr className="text-xs text-slate-500"><th className="py-1 text-start">{t("Product")}</th><th className="py-1 text-end">{t("Quantity")}</th><th className="py-1 text-start ps-4">{t("Moved")}</th></tr></thead>
            <tbody>{openLoad.lines.map((l) => (
              <tr key={l.id} className="border-t border-gray-100 dark:border-gray-800">
                <td className="py-1.5">{l.productName || productName(l.productId)}{l.productCode ? <span className="ms-2 text-xs text-slate-500" dir="ltr">{l.productCode}</span> : null}</td>
                <td className="py-1.5 text-end">{l.quantity}</td>
                <td className="py-1.5 ps-4 text-xs">{l.posted ? <span className="text-emerald-700">✓ {t("Moved")}</span>
                  : l.error ? <span className="text-rose-700" data-line-error>{/^Stock level not found\.?$/i.test(l.error)
                    ? t("No stock at {warehouse} (0 available)", { warehouse: warehouseName(openLoad.fromWarehouseId) })
                    : t(l.error)}</span> : <span className="text-slate-500">{t("Not yet")}</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </Modal>
      )}

      {loadDraft && (
        <Modal title={t(loadDraft.id ? "Edit load sheet" : "New load sheet")} onClose={() => setLoadDraft(null)}
          footer={<><button type="button" className={BUTTON} onClick={() => setLoadDraft(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY} disabled={busy} onClick={saveLoad} data-load-save>{t(busy ? "Saving…" : "Save")}</button></>}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block"><span className={LABEL}>{t("Van")}</span>
              <select className={INPUT} value={loadDraft.vanId} disabled={!!loadDraft.id} onChange={(e) => setLoadDraft({ ...loadDraft, vanId: e.target.value })} data-load-van>
                <option value="">{t("Choose…")}</option>
                {activeVans.map((v) => <option key={v.id} value={String(v.id)}>{v.code} · {v.name}</option>)}
              </select></label>
            <label className="block"><span className={LABEL}>{t("Date")}</span>
              <input type="date" className={INPUT} value={loadDraft.loadDate} onChange={(e) => setLoadDraft({ ...loadDraft, loadDate: e.target.value })} /></label>
          </div>
          <VanLoadPlan vanId={loadDraft.vanId} date={loadDraft.loadDate} lines={loadDraft.lines} productName={productName}
            drafts={loads.filter((l) => l.kind !== "UNLOAD" && l.status === "DRAFT" && String(l.vanId) === loadDraft.vanId && l.id !== loadDraft.id).map((l) => l.loadNumber)}
            onUse={(lines) => setLoadDraft((d) => (d ? { ...d, lines } : d))} />
          <div>
            <span className={LABEL}>{t("Products to load")}</span>
            {loadDraft.lines.map((l, i) => (
              <div key={i} className="mb-2 flex flex-wrap items-center gap-2" data-load-line>
                <select aria-label={t("Product")} className={`${INPUT} sm:w-80`} value={l.productId}
                  onChange={(e) => setLoadDraft({ ...loadDraft, lines: loadDraft.lines.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)) })}>
                  <option value="">{t("Choose…")}</option>
                  {products.map((p) => <option key={p.id} value={String(p.id)}>{p.productName}</option>)}
                </select>
                <input aria-label={t("Quantity")} type="number" min={1} step={1} placeholder={t("Quantity")} className={`${INPUT} sm:w-32`} value={l.quantity}
                  onChange={(e) => setLoadDraft({ ...loadDraft, lines: loadDraft.lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)) })} />
                <button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600"
                  onClick={() => setLoadDraft({ ...loadDraft, lines: loadDraft.lines.filter((_, j) => j !== i) })}><TrashIcon className="h-4 w-4" /></button>
              </div>
            ))}
            <button type="button" className="h-8 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200"
              onClick={() => setLoadDraft({ ...loadDraft, lines: [...loadDraft.lines, { productId: "", quantity: "" }] })}>{t("Add a product")}</button>
          </div>
          <label className="block"><span className={LABEL}>{t("Note")}</span>
            <textarea className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white" rows={2} maxLength={500}
              value={loadDraft.note} onChange={(e) => setLoadDraft({ ...loadDraft, note: e.target.value })} /></label>
        </Modal>
      )}

      {vanDraft && (
        <Dragger isOpen title={vanDraft.id ? "Edit van" : "New van"} onClose={() => setVanDraft(null)}
          onSubmit={(event) => { event.preventDefault(); void saveVan(); }} submitLabel="Save" submitting={busy}>
          <p className="mb-4 text-xs text-slate-500">{t("A van sells through a Point of Sale till whose warehouse is the van. Set that till up first, then choose it here.")}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block"><span className={LABEL}>{t("Code")}</span>
              <input className={INPUT} maxLength={30} value={vanDraft.code} onChange={(e) => setVanDraft({ ...vanDraft, code: e.target.value })} data-van-code /></label>
            <label className="block"><span className={LABEL}>{t("Name")}</span>
              <input className={INPUT} maxLength={150} value={vanDraft.name} onChange={(e) => setVanDraft({ ...vanDraft, name: e.target.value })} data-van-name /></label>
            <label className="block"><span className={LABEL}>{t("Till")}</span>
              <select className={INPUT} value={vanDraft.tillId} onChange={(e) => setVanDraft({ ...vanDraft, tillId: e.target.value })} data-van-till>
                <option value="">{t("Choose…")}</option>
                {tills.map((x) => <option key={x.id} value={String(x.id)}>{x.code} · {x.name} ({warehouseName(x.warehouseId)})</option>)}
              </select></label>
            <label className="block"><span className={LABEL}>{t("Loads from")}</span>
              <select className={INPUT} value={vanDraft.homeWarehouseId} onChange={(e) => setVanDraft({ ...vanDraft, homeWarehouseId: e.target.value })} data-van-home aria-invalid={!!sameWarehouse}>
                <option value="">{t("Choose…")}</option>
                {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.name || w.code}</option>)}
              </select>
              {sameWarehouse && <span role="alert" className="mt-1 block text-xs text-rose-600 dark:text-rose-400">{warehouseWarning}</span>}
            </label>
            <label className="block"><span className={LABEL}>{t("Sales person")}</span>
              <select className={INPUT} value={vanDraft.salesPersonId} onChange={(e) => setVanDraft({ ...vanDraft, salesPersonId: e.target.value })}>
                <option value="">{t("Nobody yet")}</option>
                {people.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
              </select></label>
            <label className="block"><span className={LABEL}>{t("Vehicle number")}</span>
              <input className={INPUT} maxLength={30} value={vanDraft.vehicleNumber} onChange={(e) => setVanDraft({ ...vanDraft, vehicleNumber: e.target.value })} /></label>
          </div>
          <label className="my-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={vanDraft.active} onChange={(e) => setVanDraft({ ...vanDraft, active: e.target.checked })} />{t("Active")}</label>
        </Dragger>
      )}
    </>
  );
}
