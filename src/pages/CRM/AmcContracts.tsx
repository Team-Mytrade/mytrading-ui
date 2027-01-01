import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { useNavigate, useSearchParams } from "react-router-dom";
import { TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { useUserDirectory, userOptions } from "../../access/useUserDirectory";
import { formatDate, formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import RenewalRisk from "../../smartchecks/RenewalRisk";
import { apiError, fieldErrorOf } from "./crmShared";
import { useMyUsername } from "./crmOwnership";
import { askConfirm } from "../../Services/dialogs";

// CRM → Maintenance contracts (backlog 8.6.4 step 3): annual maintenance contracts (AMC) for a customer's serials and
// products, or everything of theirs. Tickets on them are marked AMC; preventive visits open tickets by themselves; the
// owner is reminded 30 days before the end. Never deleted: cancelled. Renewing makes the next period.

const API = "/v1/api/crm/amc-contracts";
const CUSTOMERS_API = "/v1/api/common/customers";
const PRODUCTS_API = "/v1/api/common/products";

const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

const STATES: Record<string, { label: string; tone: string }> = {
  UPCOMING: { label: "Not started", tone: "bg-gray-100 text-gray-600" },
  ACTIVE: { label: "Active", tone: "bg-emerald-50 text-emerald-700" },
  EXPIRING: { label: "Ending soon", tone: "bg-amber-50 text-amber-700" },
  EXPIRED: { label: "Ended", tone: "bg-gray-100 text-gray-600" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-50 text-rose-700" },
};
const COVERAGE: Record<string, string> = { PARTS_AND_LABOUR: "Parts and labour", LABOUR_ONLY: "Labour only" };
const TICKET_STATUS: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", WAITING: "Waiting on customer", RESOLVED: "Resolved", CLOSED: "Closed" };

interface Contract {
  id: number; contractNumber: string; customerId?: number; customerName?: string; name: string; startDate: string; endDate: string; state: string;
  coverage: string; visitsPerYear: number; nextVisitOn?: string | null; contractValue?: number | null; owner?: string | null; ownerName?: string | null;
  note?: string | null; renewedFromId?: number | null; renewedById?: number | null; itemCount: number; ticketCount: number;
}
interface Item { id?: number; productId?: number | null; productName?: string | null; serialNumber?: string | null }
interface TicketLine { id: number; ticketNumber: string; subject: string; category: string; status: string; createdDate?: string }
interface Detail { contract: Contract; items: Item[]; tickets: TicketLine[]; canSeeValue: boolean }
interface Customer { id: number; customerName?: string }
interface Product { id: number; productName: string; active?: boolean }
interface Draft {
  id?: number; customerId: string; name: string; startDate: string; endDate: string; coverage: string; visitsPerYear: string; contractValue: string;
  owner: string; note: string; items: { productId: string; serialNumber: string }[];
}

const StatePill = ({ state }: { state: string }) => {
  const s = STATES[state] ?? STATES.ACTIVE;
  return <span data-amc-state={state} className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{t(s.label)}</span>;
};
const money = (v?: number | null) => (v == null ? "—" : Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 }));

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

const today = () => new Date().toISOString().slice(0, 10);
const yearLater = (d: string) => {
  const x = new Date(d + "T00:00:00");
  x.setFullYear(x.getFullYear() + 1);
  x.setDate(x.getDate() - 1);
  return x.toISOString().slice(0, 10);
};
const blankDraft = (owner: string): Draft => {
  const s = today();
  return { customerId: "", name: "", startDate: s, endDate: yearLater(s), coverage: "PARTS_AND_LABOUR", visitsPerYear: "4", contractValue: "", owner, note: "", items: [] };
};
const draftOf = (d: Detail): Draft => ({
  id: d.contract.id, customerId: d.contract.customerId ? String(d.contract.customerId) : "", name: d.contract.name, startDate: d.contract.startDate,
  endDate: d.contract.endDate, coverage: d.contract.coverage, visitsPerYear: String(d.contract.visitsPerYear),
  contractValue: d.contract.contractValue == null ? "" : String(d.contract.contractValue), owner: d.contract.owner ?? "", note: d.contract.note ?? "",
  items: d.items.map((i) => ({ productId: i.productId ? String(i.productId) : "", serialNumber: i.serialNumber ?? "" })),
});

function Editor({ draft, canSeeValue, customers, products, saving, onChange, onCancel, onSave }: {
  draft: Draft; canSeeValue: boolean; customers: Customer[]; products: Product[]; saving: boolean; onChange: (d: Draft) => void; onCancel: () => void; onSave: () => void;
}) {
  const { users } = useUserDirectory();
  const set = (p: Partial<Draft>) => onChange({ ...draft, ...p });
  const setItem = (i: number, p: Partial<Draft["items"][number]>) => set({ items: draft.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <Modal title={t(draft.id ? "Edit maintenance contract" : "New maintenance contract")} onClose={onCancel}
      footer={<>
        <button type="button" className={BUTTON} onClick={onCancel}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY} disabled={saving} onClick={onSave} data-amc-save>{t(saving ? "Saving…" : "Save")}</button>
      </>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>{t("Customer")}</span>
          <select className={INPUT} value={draft.customerId} disabled={!!draft.id} onChange={(e) => set({ customerId: e.target.value })} data-amc-customer>
            <option value="">{t("Choose…")}</option>
            {customers.map((c) => <option key={c.id} value={String(c.id)}>{c.customerName}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{t("Contract name")}</span>
          <input className={INPUT} maxLength={200} value={draft.name} placeholder={t("e.g. Air conditioners, head office")} onChange={(e) => set({ name: e.target.value })} data-amc-name />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Starts")}</span>
          <input type="date" className={INPUT} value={draft.startDate} onChange={(e) => set({ startDate: e.target.value, ...(draft.id ? {} : { endDate: e.target.value ? yearLater(e.target.value) : draft.endDate }) })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Ends")}</span>
          <input type="date" className={INPUT} value={draft.endDate} onChange={(e) => set({ endDate: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Covers")}</span>
          <select className={INPUT} value={draft.coverage} onChange={(e) => set({ coverage: e.target.value })}>
            {Object.entries(COVERAGE).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{t("Preventive visits a year")}</span>
          <input type="number" min={0} max={12} className={INPUT} value={draft.visitsPerYear} onChange={(e) => set({ visitsPerYear: e.target.value })} />
        </label>
        {canSeeValue && (
          <label className="block">
            <span className={LABEL}>{t("Contract value")}</span>
            <input type="number" min={0} step="0.01" className={INPUT} value={draft.contractValue} onChange={(e) => set({ contractValue: e.target.value })} />
          </label>
        )}
        <label className="block">
          <span className={LABEL}>{t("Looked after by")}</span>
          <select className={INPUT} value={draft.owner} onChange={(e) => set({ owner: e.target.value })}>
            {userOptions(users, draft.owner).map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
          </select>
        </label>
      </div>
      <div>
        <span className={LABEL}>{t("What it covers")}</span>
        <p className="mb-2 text-xs text-slate-500">{t("Add serial numbers, or products (every unit the customer has). With nothing listed, it covers everything of the customer's.")}</p>
        {draft.items.map((it, i) => (
          <div key={i} className="mb-2 flex flex-wrap items-center gap-2" data-amc-item>
            <select aria-label={t("Product")} className={`${INPUT} sm:w-64`} value={it.productId} onChange={(e) => setItem(i, { productId: e.target.value })}>
              <option value="">{t("Any product")}</option>
              {products.map((p) => <option key={p.id} value={String(p.id)}>{p.productName}</option>)}
            </select>
            <input aria-label={t("Serial number")} placeholder={t("Serial number")} maxLength={100} className={`${INPUT} sm:w-56`} value={it.serialNumber}
              onChange={(e) => setItem(i, { serialNumber: e.target.value })} />
            <button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => set({ items: draft.items.filter((_, j) => j !== i) })}>
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button type="button" className="h-8 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200"
          onClick={() => set({ items: [...draft.items, { productId: "", serialNumber: "" }] })} data-amc-add-item>
          {t("Add an item")}
        </button>
      </div>
      <label className="block">
        <span className={LABEL}>{t("Note")}</span>
        <textarea className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white" rows={2} maxLength={1000}
          value={draft.note} onChange={(e) => set({ note: e.target.value })} />
      </label>
    </Modal>
  );
}

function DetailView({ detail, canUpdate, canCreate, onClose, onEdit, onChanged, onOpen }: {
  detail: Detail; canUpdate: boolean; canCreate: boolean; onClose: () => void; onEdit: () => void; onChanged: (d: Detail) => void; onOpen: (id: number) => void;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const c = detail.contract;
  const act = async (path: string, ok: string, failed: string, question: string) => {
    if (!await askConfirm(t(question))) return;
    try {
      setBusy(true);
      const res = await axios.post<Detail>(`${API}/${c.id}/${path}`);
      ToasterService.success(t(ok));
      onChanged(res.data);
    } catch (err) {
      ToasterService.error(t(apiError(err, failed)));
    } finally {
      setBusy(false);
    }
  };
  const row = (name: string, value?: React.ReactNode) => (
    <div><dt className="text-xs text-slate-500">{t(name)}</dt><dd className="text-sm text-gray-800 dark:text-gray-100">{value || "—"}</dd></div>
  );
  const live = c.state !== "CANCELLED";
  return (
    <Modal title={`${c.contractNumber} · ${c.name}`} onClose={onClose}
      footer={<>
        {canUpdate && live && <button type="button" className={BUTTON} disabled={busy} onClick={() => act("cancel", "Contract cancelled", "The contract could not be cancelled", "Cancel this contract? Its tickets keep their link; no more visits open.")}>{t("Cancel contract")}</button>}
        {canCreate && live && !c.renewedById && <button type="button" className={BUTTON} disabled={busy} data-amc-renew onClick={() => act("renew", "Renewed for the next period", "The contract could not be renewed", "Renew for the next period, from the day after this one ends, with the same items?")}>{t("Renew")}</button>}
        {canUpdate && live && <button type="button" className={PRIMARY} onClick={onEdit}>{t("Edit")}</button>}
      </>}>
      <div className="flex flex-wrap items-center gap-2">
        <StatePill state={c.state} />
        <span className="text-xs text-slate-500">{t(COVERAGE[c.coverage] ?? c.coverage)}</span>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {row("Customer", c.customerName)}
        {row("Period", `${formatDate(c.startDate)} – ${formatDate(c.endDate)}`)}
        {row("Looked after by", c.ownerName || c.owner)}
        {row("Preventive visits a year", String(c.visitsPerYear))}
        {row("Next visit", c.nextVisitOn ? formatDate(c.nextVisitOn) : null)}
        {detail.canSeeValue && row("Contract value", money(c.contractValue))}
        {c.renewedFromId && row("Renews", <button type="button" className="text-cyan-700 hover:underline" onClick={() => onOpen(c.renewedFromId!)}>{t("the previous contract")}</button>)}
        {c.renewedById && row("Renewed by", <button type="button" className="text-cyan-700 hover:underline" onClick={() => onOpen(c.renewedById!)}>{t("the next contract")}</button>)}
      </dl>
      {c.note && <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-200">{c.note}</p>}
      <div>
        <h4 className="mb-1 text-xs font-semibold text-slate-600">{t("What it covers")}</h4>
        {detail.items.length === 0 ? <p className="text-sm text-slate-600">{t("Everything of the customer's")}</p> : (
          <ul className="list-disc ps-5 text-sm text-gray-800 dark:text-gray-100" data-amc-items>
            {detail.items.map((i) => <li key={i.id}>{[i.productName || (i.serialNumber ? "" : t("Any product")), i.serialNumber ? `${t("Serial number")} ${i.serialNumber}` : ""].filter(Boolean).join(" · ")}</li>)}
          </ul>
        )}
      </div>
      <div>
        <h4 className="mb-1 text-xs font-semibold text-slate-600">{t("Tickets under this contract")} ({detail.tickets.length})</h4>
        {detail.tickets.length === 0 ? <p className="text-sm text-slate-500">{t("None yet.")}</p> : (
          <table className="w-full text-sm" data-amc-tickets>
            <tbody>
              {detail.tickets.map((tk) => (
                <tr key={tk.id} className="cursor-pointer border-t border-gray-100 hover:bg-gray-50 dark:border-gray-800" onClick={() => navigate(`/tickets?show=${tk.id}`)}>
                  <td className="py-1.5 pe-2 font-medium text-cyan-700">{tk.ticketNumber}</td>
                  <td className="py-1.5 pe-2">{tk.subject}</td>
                  <td className="py-1.5 pe-2 text-xs text-slate-600">{t(TICKET_STATUS[tk.status] ?? tk.status)}</td>
                  <td className="py-1.5 text-xs text-slate-500">{formatDateTime(tk.createdDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Modal>
  );
}

export default function AmcContracts() {
  const { canCreate, canUpdate } = usePermissions();
  const [params, setParams] = useSearchParams();
  const [listError, setListError] = useState<unknown>(null);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [canSeeValue, setCanSeeValue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [open, setOpen] = useState<Detail | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("LIVE");
  const me = useMyUsername();

  const load = useCallback(async () => {
    setListError(null);
    try {
      const res = await axios.get<{ contracts: Contract[]; canSeeValue: boolean }>(API);
      setContracts(res.data.contracts ?? []);
      setCanSeeValue(!!res.data.canSeeValue);
    } catch (err) {
      setListError(err);
      ToasterService.error(t(apiError(err, "The contracts could not be loaded")));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    axios.get<Customer[]>(CUSTOMERS_API).then((r) => setCustomers(Array.isArray(r.data) ? r.data : [])).catch(() => undefined);
    axios.get<Product[]>(PRODUCTS_API).then((r) => setProducts((Array.isArray(r.data) ? r.data : []).filter((p) => p.active !== false))).catch(() => undefined);
  }, [load]);

  const openContract = useCallback(async (id: number) => {
    try {
      const res = await axios.get<Detail>(`${API}/${id}`);
      setOpen(res.data);
    } catch (err) {
      ToasterService.error(t(apiError(err, "The contract could not be opened")));
    }
  }, []);
  // ?open=<id> from the reminder
  useEffect(() => {
    const id = Number(params.get("open"));
    if (id) {
      openContract(id);
      params.delete("open");
      setParams(params, { replace: true });
    }
  }, [params, setParams, openContract]);

  const save = async () => {
    if (!draft) return;
    const body = {
      customerId: draft.customerId ? Number(draft.customerId) : null, name: draft.name, startDate: draft.startDate || null, endDate: draft.endDate || null,
      coverage: draft.coverage, visitsPerYear: draft.visitsPerYear === "" ? 0 : Number(draft.visitsPerYear),
      contractValue: canSeeValue && draft.contractValue !== "" ? Number(draft.contractValue) : null, owner: draft.owner, note: draft.note,
      items: draft.items.filter((i) => i.productId || i.serialNumber.trim()).map((i) => ({
        productId: i.productId ? Number(i.productId) : null, productName: products.find((p) => String(p.id) === i.productId)?.productName ?? null,
        serialNumber: i.serialNumber.trim() || null,
      })),
    };
    try {
      setSaving(true);
      const res = draft.id ? await axios.put<Detail>(`${API}/${draft.id}`, body) : await axios.post<Detail>(API, body);
      ToasterService.success(t(draft.id ? "Contract saved" : "Contract made"));
      setDraft(null);
      setOpen(res.data);
      load();
    } catch (err) {
      const message = apiError(err, "The contract could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setSaving(false);
    }
  };

  const shown = useMemo(() => contracts.filter((c) => filter === "ALL" || (filter === "LIVE" ? ["UPCOMING", "ACTIVE", "EXPIRING"].includes(c.state) : c.state === filter)),
    [contracts, filter]);
  const ending = contracts.filter((c) => c.state === "EXPIRING" && !c.renewedById).length;

  const columns: ColumnDef<Contract>[] = [
    { key: "contractNumber", label: t("Contract"), sortable: true },
    { key: "customerName", label: t("Customer"), sortable: true },
    { key: "name", label: t("Name"), sortable: true },
    { key: "endDate", label: t("Period"), sortable: true, render: (r) => `${formatDate(r.startDate)} – ${formatDate(r.endDate)}` },
    { key: "state", label: t("Status"), sortable: true, render: (r) => <span className="inline-flex flex-wrap gap-1"><StatePill state={r.state} />{r.renewedById && <span className="text-xs text-slate-500">{t("Renewed")}</span>}</span> },
    { key: "nextVisitOn", label: t("Next visit"), sortable: true, render: (r) => (r.nextVisitOn ? formatDate(r.nextVisitOn) : "—") },
    { key: "ticketCount", label: t("Tickets"), sortable: true },
    ...(canSeeValue ? [{ key: "contractValue", label: t("Contract value"), sortable: true, render: (r: Contract) => money(r.contractValue) } as ColumnDef<Contract>] : []),
  ];

  return (
    <>
      <PageMeta title={t("Maintenance contracts")} description="Annual maintenance contracts for customers' products" />
      <PageBreadcrumb pageTitle="Maintenance contracts"
        actions={canCreate ? <AddButton label={t("New contract")} onClick={() => setDraft(blankDraft(me))} /> : undefined} />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            {["LIVE", "EXPIRING", "EXPIRED", "CANCELLED", "ALL"].map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)}
                className={`filter-button h-8 rounded-lg px-3 text-xs font-medium ${filter === f ? "bg-cyan-600 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"}`}>
                {f === "LIVE" ? t("In force") : f === "ALL" ? t("All") : t(STATES[f].label)}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            {ending > 0 && <span className="text-xs font-semibold text-amber-700" data-amc-ending>{t("{count} ending within 30 days", { count: String(ending) })}</span>}
          </div>
        </div>
        {!loading && <RenewalRisk version={contracts} onOpen={openContract} />}
        <ReusableTable data={shown} loadError={listError} onRetry={load} columns={columns} pageSize={10} defaultSortKey="endDate" defaultSortOrder="asc" loading={loading}
          searchFields={["contractNumber", "customerName", "name"]} onRowClick={(r) => openContract(r.id)}
          emptyState={<div className="py-12 text-center text-sm text-slate-500">{t("No maintenance contracts here.")}</div>} />
      </div>
      {open && !draft && (
        <DetailView detail={open} canCreate={canCreate} canUpdate={canUpdate} onClose={() => setOpen(null)} onEdit={() => setDraft(draftOf(open))}
          onChanged={(d) => { setOpen(d); load(); }} onOpen={openContract} />
      )}
      {draft && <Editor draft={draft} canSeeValue={canSeeValue} customers={customers} products={products} saving={saving} onChange={setDraft} onCancel={() => setDraft(null)} onSave={save} />}
    </>
  );
}
