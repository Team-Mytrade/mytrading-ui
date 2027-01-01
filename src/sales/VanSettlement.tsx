import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { XMarkIcon } from "@heroicons/react/24/outline";
import ReusableTable, { ColumnDef } from "../components/common/Table";
import { AddButton } from "../components/common/AddButton";
import { ToasterService } from "../Services/ToasterService";
import { formatDate, formatDateTime, formatMoney } from "../company/format";
import { t } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import { vanMessage } from "./vanText";
import { askConfirm } from "../Services/dialogs";

// Sales → Van Sales → End of day (backlog 8.7.2 step 3): count the van against inventory's figures, then settle —
// the differences post as stock adjustments in the van, what was counted goes home on an unload sheet (unless it stays
// in the van) and the van's shift closes with the cash handed in. Plus the day's route summary per van.

const API = "/v1/api/sales/vans";
const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

interface VanLite { id: number; code: string; name: string; active: boolean }
interface ProductLite { id: number; productName: string; productCode?: string; active?: boolean }
interface Line { id: number; productId: number; productCode?: string | null; productName?: string | null; expected: number; counted: number | null; difference: number; adjusted: boolean; error?: string | null }
interface Settlement {
  id: number; settlementNumber: string; vanId: number; vanCode?: string; vanName?: string; settleDate: string; status: string; keepInVan: boolean;
  countedCash?: number | null; shiftId?: number | null; expectedCash?: number | null; cashDifference?: number | null; unloadId?: number | null;
  unloadNumber?: string | null; unloadStatus?: string | null; note?: string | null; error?: string | null; countedAt?: string | null; countedBy?: string | null;
  settledAt?: string | null; settledBy?: string | null; shortQuantity: number; overQuantity: number; lines: Line[];
}
interface Summary {
  vanCode: string; vanName: string; day: string; saleCount: number; salesTotal: number; cashSales: number; cardSales: number; accountSales: number; unitsSold: number;
  collectedCash: number; collectedCheque: number; collectedCard: number; collectionsPending: number; customers: number; loaded: number; unloaded: number;
  shortQuantity: number; overQuantity: number; expectedCash?: number | null; countedCash?: number | null; cashDifference?: number | null; currencyCode?: string | null;
  settlements: string[];
}
interface Draft { counts: Record<number, string>; keepInVan: boolean; countedCash: string; note: string; addProduct: string }

const STATUS: Record<string, { label: string; tone: string }> = {
  COUNTING: { label: "Counting", tone: "bg-amber-50 text-amber-700" },
  SETTLED: { label: "Settled", tone: "bg-emerald-50 text-emerald-700" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-50 text-rose-700" },
};
// The page says itself what happened: no generic "Saved successfully" (AuthContext)
const QUIET = { quiet: true } as object;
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

function Figure({ label, value, tone, name }: { label: string; value: React.ReactNode; tone?: string; name: string }) {
  return (
    <div className="rounded-lg border border-gray-100 p-3 dark:border-gray-800" data-day={name}>
      <div className="text-xs text-slate-500 dark:text-gray-400">{t(label)}</div>
      <div className={`mt-1 text-base font-semibold ${tone ?? "text-gray-900 dark:text-white"}`} dir="ltr">{value}</div>
    </div>
  );
}

export default function VanSettlementTab({ vans, products, canCreate, initialVan }: { vans: VanLite[]; products: ProductLite[]; canCreate: boolean; initialVan?: string }) {
  const activeVans = useMemo(() => vans.filter((v) => v.active), [vans]);
  const [vanId, setVanId] = useState(() => initialVan ?? (activeVans.length === 1 ? String(activeVans[0].id) : ""));
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState<Summary | null>(null);
  const [listError, setListError] = useState<unknown>(null);
  const [list, setList] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<Settlement | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!vanId && activeVans.length === 1) setVanId(String(activeVans[0].id));
  }, [activeVans, vanId]);

  const reload = useCallback(async () => {
    setListError(null);
    if (!vanId) { setList([]); setSummary(null); return; }
    setLoading(true);
    try {
      const [s, d] = await Promise.all([
        axios.get(`${API}/settlements`, { params: { vanId } }),
        axios.get(`${API}/${vanId}/day`, { params: { date: day } }),
      ]);
      setList(asArray<Settlement>(s.data));
      setSummary(d.data as Summary);
    } catch (err) {
      setListError(err);
      ToasterService.error(t(apiError(err, "The van's day could not be loaded")));
    } finally {
      setLoading(false);
    }
  }, [vanId, day]);
  useEffect(() => { reload(); }, [reload]);

  const show = (s: Settlement) => {
    setOpen(s);
    setDraft(s.status === "COUNTING" ? {
      counts: Object.fromEntries(s.lines.map((l) => [l.productId, l.counted == null ? "" : String(l.counted)])),
      keepInVan: s.keepInVan, countedCash: s.countedCash == null ? "" : String(s.countedCash), note: s.note ?? "", addProduct: "",
    } : null);
  };
  const openOne = async (id: number) => {
    try {
      show((await axios.get(`${API}/settlements/${id}`)).data as Settlement);
    } catch (err) {
      ToasterService.error(t(apiError(err, "The count could not be opened")));
    }
  };
  const start = async () => {
    setBusy(true);
    try {
      show((await axios.post(`${API}/${vanId}/settlements`, undefined, QUIET)).data as Settlement);
      reload();
    } catch (err) {
      ToasterService.error(vanMessage(apiError(err, "The count could not be started")));
    } finally {
      setBusy(false);
    }
  };

  const body = () => ({
    lines: Object.entries(draft!.counts).map(([productId, v]) => ({ productId: Number(productId), counted: v === "" ? null : Number(v) })),
    keepInVan: draft!.keepInVan,
    countedCash: draft!.countedCash === "" ? null : Number(draft!.countedCash),
    note: draft!.note,
  });
  const run = async (what: "save" | "settle" | "recount" | "cancel") => {
    if (!open || !draft) return;
    if (what === "cancel" && !await askConfirm(t("Cancel this count? Nothing has been posted from it."))) return;
    if (what === "settle" && !await askConfirm(t(draft.keepInVan
      ? "Settle the van? Differences post as stock adjustments and the shift closes with the cash entered."
      : "Settle the van? Differences post as stock adjustments, what was counted goes home and the shift closes with the cash entered."))) return;
    setBusy(true);
    try {
      let next: Settlement;
      if (what === "cancel") next = (await axios.post(`${API}/settlements/${open.id}/cancel`, undefined, QUIET)).data;
      else if (what === "recount") next = (await axios.post(`${API}/settlements/${open.id}/recount`, undefined, QUIET)).data;
      else {
        next = (await axios.put(`${API}/settlements/${open.id}`, body(), QUIET)).data;
        if (what === "settle") next = (await axios.post(`${API}/settlements/${open.id}/settle`, undefined, QUIET)).data;
      }
      if (what === "settle") {
        if (next.status === "SETTLED") ToasterService.success(t("Van settled"));
        else ToasterService.error(vanMessage(next.error ?? "The van could not be settled"));
      } else if (what === "save") ToasterService.success(t("Count saved"));
      else if (what === "recount") ToasterService.success(t("Figures taken again"));
      show(next);
      reload();
    } catch (err) {
      ToasterService.error(vanMessage(apiError(err, "The count could not be saved")));
    } finally {
      setBusy(false);
    }
  };

  const productLabel = (l: { productId: number; productCode?: string | null; productName?: string | null }) =>
    `${l.productCode ?? ""}${l.productCode && l.productName ? " · " : ""}${l.productName ?? (l.productCode ? "" : `#${l.productId}`)}`;
  const money = (value?: number | null) => value == null ? "—" : formatMoney(value, { currency: summary?.currencyCode });
  const columns: ColumnDef<Settlement>[] = [
    { key: "settlementNumber", label: t("Settlement"), sortable: true },
    { key: "settleDate", label: t("Date"), sortable: true, render: (r) => formatDate(r.settleDate) },
    { key: "status", label: t("Status"), render: (r) => { const s = STATUS[r.status] ?? STATUS.COUNTING; return <span data-settle-status={r.status} className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{t(s.label)}</span>; } },
    { key: "shortQuantity", label: t("Short"), sortable: true },
    { key: "overQuantity", label: t("Over"), sortable: true },
    { key: "cashDifference", label: t("Cash difference"), render: (r) => <span dir="ltr">{money(r.cashDifference)}</span> },
    { key: "unloadNumber", label: t("Unload sheet"), render: (r) => r.unloadNumber ? <span dir="ltr">{r.unloadNumber}</span> : r.keepInVan ? t("Kept in the van") : "—" },
  ];

  const lines = open?.lines ?? [];
  const extra = draft ? Object.keys(draft.counts).map(Number).filter((p) => !lines.some((l) => l.productId === p)) : [];
  const addable = products.filter((p) => p.active !== false && !lines.some((l) => l.productId === p.id) && !extra.includes(p.id));
  const editing = open?.status === "COUNTING" && !!draft && canCreate;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className={LABEL} htmlFor="settle-van">{t("Van")}</label>
            <select id="settle-van" className={`${INPUT} w-56`} value={vanId} onChange={(e) => setVanId(e.target.value)} data-settle-van>
              <option value="">{t("Choose the van")}</option>
              {activeVans.map((v) => <option key={v.id} value={v.id}>{v.code} · {v.name}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="settle-day">{t("Day")}</label>
            <input id="settle-day" type="date" className={`${INPUT} w-44`} value={day} onChange={(e) => setDay(e.target.value)} data-settle-day />
          </div>
        </div>
        {canCreate && vanId && <AddButton short={false} label={t("Count the van")} onClick={start} />}
      </div>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {t("At the end of the day: count what is left in the van, then settle. Shortages post as stock adjustments, what was counted goes home on an unload sheet and the van's shift closes with the cash handed in.")}
      </p>

      {summary && (
        <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-800" data-route-summary>
          <h4 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">{t("Route summary")} · {summary.vanCode} · {formatDate(summary.day)}</h4>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            <Figure name="sales" label="Sales" value={`${summary.saleCount} · ${money(summary.salesTotal)}`} />
            <Figure name="cash" label="Cash sales" value={money(summary.cashSales)} />
            <Figure name="card" label="Card sales" value={money(summary.cardSales)} />
            <Figure name="account" label="Sold on account" value={money(summary.accountSales)} />
            <Figure name="collected" label="Collected" value={`${money(Number(summary.collectedCash) + Number(summary.collectedCheque) + Number(summary.collectedCard))}`} />
            <Figure name="customers" label="Customers" value={summary.customers} />
            <Figure name="loaded" label="Loaded" value={summary.loaded} />
            <Figure name="sold" label="Units sold" value={summary.unitsSold} />
            <Figure name="unloaded" label="Back home" value={summary.unloaded} />
            <Figure name="short" label="Short" value={summary.shortQuantity} tone={summary.shortQuantity > 0 ? "text-rose-600" : undefined} />
            <Figure name="expected" label="Cash expected" value={money(summary.expectedCash)} />
            <Figure name="difference" label="Cash difference" value={money(summary.cashDifference)}
              tone={summary.cashDifference != null && Number(summary.cashDifference) !== 0 ? (Number(summary.cashDifference) < 0 ? "text-rose-600" : "text-amber-600") : undefined} />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-gray-400" dir="auto">
            {t("Collected in cash {cash}, by cheque {cheque}, by card {card}", { cash: money(summary.collectedCash), cheque: money(summary.collectedCheque), card: money(summary.collectedCard) })}
            {summary.collectionsPending > 0 && <> · <span className="text-amber-700">{t("{count} not in finance yet", { count: summary.collectionsPending })}</span></>}
            {summary.overQuantity > 0 && <> · {t("Over")} {summary.overQuantity}</>}
          </p>
        </div>
      )}

      <ReusableTable data={list} loadError={listError} onRetry={reload} columns={columns} pageSize={10} defaultSortKey="settlementNumber" defaultSortOrder="desc" loading={loading}
        searchFields={["settlementNumber", "unloadNumber"]} onRowClick={(r) => openOne(r.id)}
        emptyState={<div className="py-12 text-center text-sm text-slate-500">{t(vanId ? "No counts yet." : "Choose the van")}</div>} />

      {open && (
        <Modal title={`${open.settlementNumber} · ${open.vanCode ?? ""}`} onClose={() => { setOpen(null); setDraft(null); }}
          footer={editing ? <>
            <button type="button" className={BUTTON} disabled={busy} onClick={() => run("cancel")} data-settle-cancel>{t("Cancel count")}</button>
            <button type="button" className={BUTTON} disabled={busy} onClick={() => run("recount")} data-settle-recount>{t("Take the figures again")}</button>
            <button type="button" className={BUTTON} disabled={busy} onClick={() => run("save")} data-settle-save>{t("Save count")}</button>
            <button type="button" className={PRIMARY} disabled={busy || Object.values(draft!.counts).some((v) => v === "")} onClick={() => run("settle")} data-settle-go>
              {t(busy ? "Working..." : "Settle")}
            </button>
          </> : <button type="button" className={BUTTON} onClick={() => setOpen(null)}>{t("Close")}</button>}>
          {open.error && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800" data-settle-error>{vanMessage(open.error)}</p>}
          {open.status === "SETTLED" && (
            <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" data-settle-done>
              {t("Settled by {who} on {when}", { who: open.settledBy ?? "", when: open.settledAt ? formatDateTime(open.settledAt) : "" })}
            </p>
          )}
          <div className="overflow-x-auto rounded-lg border border-gray-100 dark:border-gray-800">
            <table className="w-full min-w-[32rem] text-sm tabular-nums">
              <thead className="bg-gray-50 text-xs text-slate-500 dark:bg-gray-800 dark:text-gray-400">
                <tr>
                  <th className="p-2 text-start">{t("Product")}</th>
                  <th className="w-28 p-2 text-right">{t("Should be in the van")}</th>
                  <th className="w-28 p-2 text-right">{t("Counted")}</th>
                  <th className="w-28 p-2 text-right">{t("Difference")}</th>
                </tr>
              </thead>
              <tbody>
                {[...lines, ...extra.map((p) => ({ id: -p, productId: p, productCode: products.find((x) => x.id === p)?.productCode, productName: products.find((x) => x.id === p)?.productName,
                  expected: 0, counted: null, difference: 0, adjusted: false, error: null } as Line))].map((l) => {
                  const typed = draft?.counts[l.productId];
                  const counted = editing ? (typed === "" || typed == null ? null : Number(typed)) : l.counted;
                  const diff = counted == null ? null : counted - l.expected;
                  return (
                    <tr key={l.id} className="border-t border-gray-100 dark:border-gray-800" data-settle-line={l.productId}>
                      <td className="p-2">
                        <div>{productLabel(l)}</div>
                        {l.error && <div className="text-xs text-rose-600" data-line-error>{vanMessage(l.error)}</div>}
                        {l.adjusted && l.difference !== 0 && <div className="text-xs text-emerald-700">{t("Difference posted")}</div>}
                      </td>
                      <td className="p-2 text-right" dir="ltr">{l.expected}</td>
                      <td className="p-2 text-right">
                        {editing ? (
                          <input type="number" min={0} step={1} inputMode="numeric" aria-label={t("Counted")} className={`${INPUT} !w-24 text-right`} dir="ltr"
                            disabled={l.adjusted && l.difference !== 0} value={typed ?? ""}
                            onChange={(e) => setDraft({ ...draft!, counts: { ...draft!.counts, [l.productId]: e.target.value.replace(/[^\d]/g, "") } })} />
                        ) : <span dir="ltr">{l.counted ?? "—"}</span>}
                      </td>
                      <td className={`p-2 text-right font-medium ${diff == null || diff === 0 ? "" : diff < 0 ? "text-rose-600" : "text-amber-600"}`} dir="ltr">
                        {diff == null ? "—" : diff > 0 ? `+${diff}` : diff}
                      </td>
                    </tr>
                  );
                })}
                {lines.length === 0 && extra.length === 0 && (
                  <tr><td colSpan={4} className="p-4 text-center text-sm text-slate-500">{t("The van is empty by inventory's figures.")}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {editing && (
            <>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[16rem] flex-1">
                  <label className={LABEL} htmlFor="settle-add">{t("Found something not on the list?")}</label>
                  <select id="settle-add" className={INPUT} value={draft!.addProduct} onChange={(e) => setDraft({ ...draft!, addProduct: e.target.value })}>
                    <option value="">{t("Choose a product")}</option>
                    {addable.map((p) => <option key={p.id} value={p.id}>{p.productCode ? `${p.productCode} · ` : ""}{p.productName}</option>)}
                  </select>
                </div>
                <button type="button" className={BUTTON} disabled={!draft!.addProduct}
                  onClick={() => setDraft({ ...draft!, counts: { ...draft!.counts, [Number(draft!.addProduct)]: "" }, addProduct: "" })}>{t("Add")}</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={LABEL} htmlFor="settle-cash">{t("Cash handed in")}</label>
                  <input id="settle-cash" type="number" min={0} step="0.01" className={INPUT} dir="ltr" value={draft!.countedCash}
                    onChange={(e) => setDraft({ ...draft!, countedCash: e.target.value })} data-settle-cash />
                  <p className="mt-1 text-xs text-slate-500">{t("All the cash in the van: the float, cash sales and cash collected. It closes the van's shift.")}</p>
                </div>
                <div>
                  <label className={LABEL} htmlFor="settle-note">{t("Note")}</label>
                  <input id="settle-note" className={INPUT} maxLength={500} value={draft!.note} onChange={(e) => setDraft({ ...draft!, note: e.target.value })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                <input type="checkbox" checked={draft!.keepInVan} onChange={(e) => setDraft({ ...draft!, keepInVan: e.target.checked })} data-settle-keep />
                {t("Keep the stock in the van for tomorrow (nothing goes home)")}
              </label>
            </>
          )}
          {!editing && (
            <div className="grid gap-2 text-sm sm:grid-cols-3">
              <div><span className="text-slate-500">{t("Cash expected")}: </span><span dir="ltr">{money(open.expectedCash)}</span></div>
              <div><span className="text-slate-500">{t("Cash handed in")}: </span><span dir="ltr">{money(open.countedCash)}</span></div>
              <div><span className="text-slate-500">{t("Cash difference")}: </span><span dir="ltr">{money(open.cashDifference)}</span></div>
              <div><span className="text-slate-500">{t("Unload sheet")}: </span>{open.unloadNumber ? <span dir="ltr">{open.unloadNumber}</span> : open.keepInVan ? t("Kept in the van") : "—"}</div>
              {open.note && <div className="sm:col-span-2"><span className="text-slate-500">{t("Note")}: </span>{open.note}</div>}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
