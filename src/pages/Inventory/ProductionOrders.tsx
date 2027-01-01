// Production orders: components issued over time, goods received in parts, scrap and what is short (INV-4 step 2, backlog 9.3.7).
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowUturnLeftIcon, EyeIcon } from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDate, formatMoney } from "../../company/format";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { DialogFooter } from "../Invoice/invoiceUi";
import { Elsewhere, OrderEvent, OrderRow, OrderStatus, OrderView, PRODUCTION_API, Recipe, Shortage, ta } from "./assemblyShared";

interface Props { recipes: Recipe[]; warehouses: { id: number; name?: string }[] }
interface OrderForm { id: number | null; started: boolean; recipeId: string; productName: string; warehouseId: string; quantity: string; dueOn: string; notes: string }
interface IssueForm { date: string; quantities: Record<number, string>; serials: Record<number, string>; clientReference: string }
interface ReceiptForm { date: string; quantity: string; scrapped: string; labourCost: string; otherCost: string; batchNumber: string; expiryDate: string; serials: string; issueNeeded: boolean; clientReference: string }

const ORDERS = `${PRODUCTION_API}/orders`;
const text = "text-sm text-slate-700 dark:text-gray-200";
const muted = "text-xs text-slate-500 dark:text-gray-400";
const right = { headerClassName: "text-right", className: "text-right" };
const field = "h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
const area = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-700 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
const th = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const button = "h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
const STATUS: Record<OrderStatus, string> = { PLANNED: "Planned", STARTED: "Started", DONE: "Done", CANCELLED: "Cancelled" };
const money = (v: number | null | undefined) => (v == null ? "—" : formatMoney(v, { currency: companyCurrency() }));
const numbers = (s: string | undefined) => (s ?? "").split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const reference = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const elsewhere = (list: Elsewhere[]) => list.map((e) => `${e.warehouseName} (${e.free})`).join(", ");
const isOpen = (o: OrderRow) => o.status === "PLANNED" || o.status === "STARTED";

const ProductionOrders: React.FC<Props> = ({ recipes, warehouses }) => {
  const { canCreate, canUpdate, canDelete } = usePermissions("INVENTORY");
  const [listError, setListError] = useState<unknown>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [shortages, setShortages] = useState<Shortage[]>([]);
  const [showShort, setShowShort] = useState(false);
  const [order, setOrder] = useState<OrderView | null>(null);
  const [form, setForm] = useState<OrderForm | null>(null);
  const [issue, setIssue] = useState<IssueForm | null>(null);
  const [receipt, setReceipt] = useState<ReceiptForm | null>(null);
  const [reason, setReason] = useState<{ event: OrderEvent | null; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setListError(null);
    try {
      const [o, s] = await Promise.all([axios.get(ORDERS), axios.get(`${ORDERS}/shortages`)]);
      setOrders(Array.isArray(o.data) ? o.data : []);
      setShortages(Array.isArray(s.data) ? s.data : []);
    } catch (err) {
      setListError(err);
      ToasterService.error(ta("Could not load"), apiError(err, ""));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const open = async (id: number) => {
    try {
      setOrder((await axios.get<OrderView>(`${ORDERS}/${id}`)).data);
    } catch (err) {
      ToasterService.error(ta("Could not load"), apiError(err, ""));
    }
  };
  const send = async (request: () => Promise<{ data: OrderView }>, done: () => void, message: string) => {
    setBusy(true);
    try {
      const res = await request();
      setOrder(res.data);
      ToasterService.success(ta(message));
      done();
      await load();
    } catch (err) {
      ToasterService.error(ta("Could not save"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    if (!form.recipeId || !form.warehouseId) return ToasterService.error(ta("Choose the recipe and the warehouse"));
    const body = { recipeId: Number(form.recipeId), warehouseId: Number(form.warehouseId), quantity: Number(form.quantity), dueOn: form.dueOn || null, notes: form.notes.trim() || null };
    void send(() => (form.id ? axios.put(`${ORDERS}/${form.id}`, body) : axios.post(ORDERS, body)), () => setForm(null), "Saved");
  };
  const postIssue = (event: React.FormEvent) => {
    event.preventDefault();
    if (!order || !issue) return;
    const lines = order.components.map((c) => ({ productId: c.productId, quantity: Number(issue.quantities[c.productId] || 0), serialNumbers: numbers(issue.serials[c.productId]) }));
    void send(() => axios.post(`${ORDERS}/${order.order.id}/issues`, { date: issue.date || null, lines, clientReference: issue.clientReference }), () => setIssue(null), "Posted");
  };
  const postReceipt = (event: React.FormEvent) => {
    event.preventDefault();
    if (!order || !receipt) return;
    void send(() => axios.post(`${ORDERS}/${order.order.id}/receipts`, {
      date: receipt.date || null, quantity: Number(receipt.quantity || 0), scrapped: Number(receipt.scrapped || 0), labourCost: receipt.labourCost === "" ? null : Number(receipt.labourCost),
      otherCost: receipt.otherCost === "" ? null : Number(receipt.otherCost), batchNumber: receipt.batchNumber.trim() || null, expiryDate: receipt.expiryDate || null,
      serialNumbers: numbers(receipt.serials), issueNeeded: receipt.issueNeeded, clientReference: receipt.clientReference,
    }), () => setReceipt(null), "Posted");
  };
  const postReason = (event: React.FormEvent) => {
    event.preventDefault();
    if (!order || !reason) return;
    const id = order.order.id;
    void send(() => (reason.event ? axios.post(`${ORDERS}/${id}/events/${reason.event.id}/undo`, { reason: reason.text }) : axios.put(`${ORDERS}/${id}/close`, { reason: reason.text })),
      () => setReason(null), "Saved");
  };

  const statusLabel = (o: OrderRow) => ta(STATUS[o.status]);
  const columns: ColumnDef<OrderRow>[] = [
    { key: "number", label: ta("Number"), sortable: true, render: (o) => <span className={`${text} font-medium`}>{o.number}</span> },
    { key: "productName", label: ta("Product"), sortable: true, render: (o) => <span className={text}>{o.productName}</span> },
    { key: "warehouseName", label: ta("Warehouse"), sortable: true, render: (o) => <span className={text}>{o.warehouseName}</span> },
    { key: "made", label: ta("Made of planned"), ...right, render: (o) => <span className={text}>{o.made} / {o.quantity}{o.scrapped > 0 && <span className={`block ${muted}`}>{ta("Scrapped")} {o.scrapped}</span>}</span> },
    { key: "dueOn", label: ta("Due"), sortable: true, render: (o) => <span className={o.late ? "text-sm font-semibold text-red-600" : text}>{o.dueOn ? formatDate(o.dueOn) : "—"}</span> },
    { key: "wipCost", label: ta("In production"), ...right, render: (o) => <span className={text}>{money(o.wipCost)}</span> },
    { key: "status", label: t("Status"), filterValueGetter: statusLabel, render: (o) => <span className={text}>{statusLabel(o)}{o.isShort && <span className="block text-xs font-medium text-amber-700">{ta("Components short")}</span>}</span> },
    { key: "actions", label: t("Actions"), ...right, render: (o) => <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600" title={ta("Details")} aria-label={ta("Details")} onClick={() => void open(o.id)}><EyeIcon className="h-4 w-4" /></button> },
  ];
  const figure = (label: string, value: React.ReactNode) => <div><p className={muted}>{ta(label)}</p><p className={`${text} font-semibold`}>{value}</p></div>;
  const costRow = (label: string, planned: number | null | undefined, actual: number) => (
    <tr className="border-t border-slate-100 dark:border-gray-800">
      <td className={`p-2 ${text}`}>{ta(label)}</td><td className={`p-2 text-end ${text}`}>{money(planned)}</td><td className={`p-2 text-end ${text}`}>{money(actual)}</td>
      <td className={`p-2 text-end text-sm ${planned != null && actual > planned ? "font-semibold text-amber-700" : "text-slate-700 dark:text-gray-200"}`}>{planned == null ? "—" : money(actual - planned)}</td>
    </tr>
  );
  const o = order?.order;
  const left = o ? o.quantity - o.made - o.scrapped : 0;
  const made = order ? (o!.made + o!.scrapped) / o!.quantity : 0;
  const labourFor = (planned: number) => (o && receipt ? String(Math.round((planned * Number(receipt.quantity || 0) * 1000) / o.quantity) / 1000) : "");
  const touched = Boolean(order && (o!.made > 0 || o!.scrapped > 0 || order.components.some((c) => c.issued > 0)));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {shortages.length > 0
          ? <button type="button" className="h-9 rounded-lg border border-amber-300 bg-amber-50 px-3 text-sm font-medium text-amber-800" onClick={() => setShowShort(true)}>{ta("Components short")}: {shortages.length}</button>
          : <span />}
        {canCreate && recipes.length > 0 && <AddButton label={ta("New order")} onClick={() => setForm({ id: null, started: false, recipeId: "", productName: "", warehouseId: warehouses.length === 1 ? String(warehouses[0].id) : "", quantity: "1", dueOn: "", notes: "" })} />}
      </div>
      <ReusableTable data={orders} loadError={listError} onRetry={load} columns={columns} pageSize={10} searchable searchFields={["number", "productName"]}
        emptyState={<p className="py-8 text-center text-sm text-gray-500">{ta(recipes.length ? "No production orders yet." : "No recipes yet. Add one to make a product from its components.")}</p>} />

      <PaginatedPopup isOpen={Boolean(order) && !form && !issue && !receipt && !reason} title={o ? `${o.number} · ${statusLabel(o)}` : ""} onClose={() => setOrder(null)} maxWidthClassName="max-w-4xl" content={order && o && (
        <div className="space-y-4 px-4 py-4 sm:px-5">
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-3 lg:grid-cols-6 dark:border-gray-800">
            {figure("Product", o.productName)}
            {figure("Warehouse", o.warehouseName)}
            {figure("Made of planned", `${o.made} / ${o.quantity}`)}
            {figure("Scrapped", o.scrapped)}
            {figure("Due", o.dueOn ? formatDate(o.dueOn) : "—")}
            {figure("In production", money(o.wipCost))}
          </div>
          {isOpen(o) && (
            <div className="flex flex-wrap gap-2">
              {canUpdate && o.status === "PLANNED" && <button type="button" className={button} disabled={busy} onClick={() => void send(() => axios.put(`${ORDERS}/${o.id}/start`), () => undefined, "Saved")}>{ta("Start")}</button>}
              {canCreate && <button type="button" className={button} onClick={() => setIssue({ date: today(), serials: {}, clientReference: reference(), quantities: Object.fromEntries(order.components.map((c) => [c.productId, String(c.serialTracked ? 0 : Math.max(0, Math.min(c.remaining, c.free)))])) })}>{ta("Issue components")}</button>}
              {canCreate && <button type="button" className={button} onClick={() => setReceipt({ date: today(), quantity: String(left), scrapped: "0", labourCost: "", otherCost: "", batchNumber: "", expiryDate: "", serials: "", issueNeeded: !order.components.some((c) => c.serialTracked), clientReference: reference() })}>{ta("Record made")}</button>}
              {canUpdate && <button type="button" className={button} onClick={() => setForm({ id: o.id, started: o.status !== "PLANNED", recipeId: String(order.recipeId), productName: o.productName, warehouseId: String(o.warehouseId), quantity: String(o.quantity), dueOn: o.dueOn ?? "", notes: order.notes ?? "" })}>{t("Edit")}</button>}
              {canUpdate && <button type="button" className={button} onClick={() => setReason({ event: null, text: "" })}>{ta(touched ? "Close short" : "Cancel order")}</button>}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={th}>{ta("Component")}</th><th className={th}>{ta("Planned")}</th><th className={th}>{ta("Issued")}</th>{isOpen(o) && <><th className={th}>{ta("Still needed")}</th><th className={th}>{ta("Free")}</th><th className={th}>{ta("Short by")}</th></>}<th className={th}>{ta("Issued cost")}</th></tr></thead>
              <tbody>{order.components.map((c) => (
                <tr key={c.productId} className="border-t border-slate-100 align-top dark:border-gray-800">
                  <td className={`p-2 ${text}`}>{c.productName}{c.elsewhere.length > 0 && <span className={`block ${muted}`}>{ta("Free elsewhere")}: {elsewhere(c.elsewhere)}</span>}</td>
                  <td className={`p-2 ${text}`}>{c.planned}</td>
                  <td className={`p-2 text-sm ${c.issued > c.planned ? "font-semibold text-amber-700" : "text-slate-700 dark:text-gray-200"}`}>{c.issued}</td>
                  {isOpen(o) && <><td className={`p-2 ${text}`}>{c.remaining}</td><td className={`p-2 ${text}`}>{c.free}</td><td className={`p-2 text-sm ${c.shortBy > 0 ? "font-semibold text-red-600" : "text-slate-400"}`}>{c.shortBy || "—"}</td></>}
                  <td className={`p-2 ${text}`}>{money(c.issuedCost)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={th}>{ta("Order cost")}</th><th className={`${th} text-end`}>{ta("Planned")}</th><th className={`${th} text-end`}>{ta("Actual")}</th><th className={`${th} text-end`}>{ta("Difference")}</th></tr></thead>
              <tbody>
                {costRow("Material cost", order.plannedMaterial, order.actualMaterial)}
                {costRow("Labour cost", order.plannedLabour, order.actualLabour)}
                {costRow("Other cost", order.plannedOther, order.actualOther)}
                {costRow("Total cost", order.plannedMaterial == null ? null : order.plannedMaterial + order.plannedLabour + order.plannedOther, order.actualMaterial + order.actualLabour + order.actualOther)}
              </tbody>
            </table>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {figure("Into goods", money(order.goodsCost))}
              {figure("Cost of one", o.made ? money(order.goodsCost / o.made) : "—")}
              {figure("Scrap", money(order.scrapCost))}
              {figure("Written off at close", money(order.writtenOff))}
            </div>
            {isOpen(o) && made > 0 && <p className={`mt-1 ${muted}`}>{ta("Planned is for the whole order, actual is what was booked so far.")}</p>}
          </div>
          {order.events.length > 0 && (
            <div className="space-y-2">
              {order.events.map((e) => (
                <div key={e.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-gray-800">
                  <div>
                    <p className={`${text} font-medium`}>{ta(e.kind === "ISSUE" ? "Components issued" : "Made")} · {e.number} · {formatDate(e.date)}</p>
                    <p className={muted}>{e.kind === "ISSUE"
                      ? `${e.lines.map((l) => `${l.quantity} × ${l.productName}`).join(", ")} · ${money(e.materialCost)}`
                      : [`${ta("Made")} ${e.quantity}`, e.scrapQuantity ? `${ta("Scrapped")} ${e.scrapQuantity} (${money(e.scrapCost)})` : "", e.unitCost != null ? `${ta("Cost of one")} ${money(e.unitCost)}` : "", e.batchNumber ?? "", e.serialNumbers.join(", ")].filter(Boolean).join(" · ")}</p>
                    {e.undoneOn && <p className="text-xs text-amber-700">{ta("Undone")} · {formatDate(e.undoneOn)} · {e.undoneBy} · {e.undoReason}</p>}
                  </div>
                  {canDelete && !e.undoneOn && !order.closeReason && <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title={ta("Undo")} aria-label={ta("Undo")} onClick={() => setReason({ event: e, text: "" })}><ArrowUturnLeftIcon className="h-4 w-4" /></button>}
                </div>
              ))}
            </div>
          )}
          {order.notes && <p className={text}>{order.notes}</p>}
          {order.closeReason && <p className="text-sm text-amber-700">{statusLabel(o)} · {order.closeReason}</p>}
        </div>
      )} />

      <PaginatedPopup isOpen={showShort} title={ta("Components short")} onClose={() => setShowShort(false)} maxWidthClassName="max-w-4xl" content={showShort && (
        <div className="space-y-2 overflow-x-auto px-4 py-4 sm:px-5">
          <p className={muted}>{ta("What all open orders together still need, against what is free in their warehouse.")}</p>
          <table className="w-full">
            <thead><tr><th className={th}>{ta("Component")}</th><th className={th}>{ta("Warehouse")}</th><th className={th}>{ta("Still needed")}</th><th className={th}>{ta("Free")}</th><th className={th}>{ta("Short by")}</th><th className={th}>{ta("Free elsewhere")}</th><th className={th}>{ta("Orders")}</th></tr></thead>
            <tbody>{shortages.map((s) => (
              <tr key={`${s.warehouseId}-${s.productId}`} className="border-t border-slate-100 dark:border-gray-800">
                <td className={`p-2 ${text}`}>{s.productName}</td><td className={`p-2 ${text}`}>{s.warehouseName}</td><td className={`p-2 ${text}`}>{s.needed}</td><td className={`p-2 ${text}`}>{s.free}</td>
                <td className="p-2 text-sm font-semibold text-red-600">{s.shortBy}</td><td className={`p-2 ${text}`}>{elsewhere(s.elsewhere) || "—"}</td><td className={`p-2 ${muted}`}>{s.orders.join(", ")}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )} />

      <PaginatedPopup isOpen={Boolean(form)} title={ta(form?.id ? "Change order" : "New order")} onClose={() => setForm(null)} maxWidthClassName="max-w-xl" content={form && (
        <form onSubmit={save} className="flex flex-col">
          <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
            {form.started
              ? <FloatingInput label={ta("Product")} name="orderProduct" disabled value={form.productName} onChange={() => undefined} />
              : <FloatingSelect1 label={ta("Product")} name="orderProduct" required value={form.recipeId} options={recipes.map((r) => ({ id: String(r.id), name: r.productName }))} onChange={(e) => setForm({ ...form, recipeId: e.target.value })} />}
            {!form.started && <FloatingSelect1 label={ta("Warehouse")} name="orderWarehouse" required value={form.warehouseId} options={warehouses.map((w) => ({ id: String(w.id), name: w.name ?? String(w.id) }))} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })} />}
            <FloatingInput label={ta("Quantity")} name="orderQuantity" type="number" required disabled={form.started} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <FloatingInput label={ta("Due")} name="orderDue" type="date" value={form.dueOn} onChange={(e) => setForm({ ...form, dueOn: e.target.value })} />
            <FloatingInput label={ta("Notes")} name="orderNotes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <DialogFooter onCancel={() => setForm(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />

      <PaginatedPopup isOpen={Boolean(issue)} title={o ? `${ta("Issue components")} · ${o.number}` : ""} onClose={() => setIssue(null)} maxWidthClassName="max-w-2xl" content={issue && order && (
        <form onSubmit={postIssue} className="flex flex-col">
          <div className="space-y-3 px-4 py-4 sm:px-5">
            <div className="max-w-48"><FloatingInput label={ta("Date")} name="issueDate" type="date" required value={issue.date} onChange={(e) => setIssue({ ...issue, date: e.target.value })} /></div>
            <table className="w-full">
              <thead><tr><th className={th}>{ta("Component")}</th><th className={th}>{ta("Still needed")}</th><th className={th}>{ta("Free")}</th><th className={`${th} w-28`}>{ta("Issue")}</th></tr></thead>
              <tbody>{order.components.map((c) => (
                <tr key={c.productId} className="border-t border-slate-100 align-top dark:border-gray-800">
                  <td className={`p-2 ${text}`}>{c.productName}
                    {c.serialTracked && <textarea aria-label={ta("Serial numbers, one a line")} placeholder={ta("Serial numbers, one a line")} rows={2} className={`mt-1 ${area}`} value={issue.serials[c.productId] ?? ""}
                      onChange={(e) => setIssue({ ...issue, serials: { ...issue.serials, [c.productId]: e.target.value }, quantities: { ...issue.quantities, [c.productId]: String(numbers(e.target.value).length) } })} />}
                  </td>
                  <td className={`p-2 ${text}`}>{c.remaining}</td>
                  <td className={`p-2 ${text}`}>{c.free}</td>
                  <td className="p-1"><input aria-label={`${ta("Issue")} ${c.productName}`} type="number" min="0" className={field} value={issue.quantities[c.productId] ?? ""} onChange={(e) => setIssue({ ...issue, quantities: { ...issue.quantities, [c.productId]: e.target.value } })} /></td>
                </tr>
              ))}</tbody>
            </table>
            <p className={muted}>{ta("Batch components are used first-expiring first.")}</p>
          </div>
          <DialogFooter onCancel={() => setIssue(null)} submitLabel={ta("Post")} busy={busy} />
        </form>
      )} />

      <PaginatedPopup isOpen={Boolean(receipt)} title={o ? `${ta("Record made")} · ${o.number}` : ""} onClose={() => setReceipt(null)} maxWidthClassName="max-w-2xl" content={receipt && order && (
        <form onSubmit={postReceipt} className="flex flex-col">
          <div className="space-y-3 px-4 py-4 sm:px-5">
            <p className={muted}>{ta("Left to make")}: {left}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <FloatingInput label={ta("Made")} name="receiptMade" type="number" required value={receipt.quantity} onChange={(e) => setReceipt({ ...receipt, quantity: e.target.value })} />
              <FloatingInput label={ta("Scrapped")} name="receiptScrapped" type="number" value={receipt.scrapped} onChange={(e) => setReceipt({ ...receipt, scrapped: e.target.value })} />
              <FloatingInput label={ta("Date")} name="receiptDate" type="date" required value={receipt.date} onChange={(e) => setReceipt({ ...receipt, date: e.target.value })} />
              <FloatingInput label={ta("Labour cost")} name="receiptLabour" type="number" value={receipt.labourCost === "" ? labourFor(order.plannedLabour) : receipt.labourCost} onChange={(e) => setReceipt({ ...receipt, labourCost: e.target.value })} />
              <FloatingInput label={ta("Other cost")} name="receiptOther" type="number" value={receipt.otherCost === "" ? labourFor(order.plannedOther) : receipt.otherCost} onChange={(e) => setReceipt({ ...receipt, otherCost: e.target.value })} />
              {order.batchTracked && <FloatingInput label={`${ta("Batch number")} (${ta("Empty = the order number")})`} name="receiptBatch" value={receipt.batchNumber} onChange={(e) => setReceipt({ ...receipt, batchNumber: e.target.value })} />}
              {order.batchTracked && <FloatingInput label={ta("Expiry date")} name="receiptExpiry" type="date" required={order.expiryTracked && Number(receipt.quantity) > 0} value={receipt.expiryDate} onChange={(e) => setReceipt({ ...receipt, expiryDate: e.target.value })} />}
            </div>
            {order.serialTracked && <label className="block"><span className={muted}>{ta("Serial numbers of what is made")}</span>
              <textarea rows={3} className={area} placeholder={ta("Serial numbers, one a line")} value={receipt.serials} onChange={(e) => setReceipt({ ...receipt, serials: e.target.value })} /></label>}
            <label className={`flex items-center gap-2 ${text}`}><input type="checkbox" checked={receipt.issueNeeded} onChange={(e) => setReceipt({ ...receipt, issueNeeded: e.target.checked })} />{ta("First issue what the recipe still needs for these units")}</label>
            <p className={muted}>{ta("Scrapped units take their share of the components; it is booked as a loss.")}</p>
          </div>
          <DialogFooter onCancel={() => setReceipt(null)} submitLabel={ta("Post")} busy={busy} />
        </form>
      )} />

      <PaginatedPopup isOpen={Boolean(reason)} title={reason && o ? `${ta(reason.event ? "Undo" : touched ? "Close short" : "Cancel order")} ${reason.event?.number ?? o.number}` : ""} onClose={() => setReason(null)} maxWidthClassName="max-w-lg" content={reason && o && (
        <form className="flex flex-col" onSubmit={postReason}>
          <div className="space-y-3 px-4 py-4 sm:px-5">
            <p className={text}>{ta(reason.event ? (reason.event.kind === "ISSUE" ? "The components go back into stock, at today's date." : "What was made leaves stock and its cost goes back into the order, at today's date.")
              : touched ? "Nothing more can be posted to it or undone. What is left in production is written off as a loss; undo issues first to bring components back." : "Nothing was issued or made yet.")}</p>
            {!reason.event && o.wipCost > 0 && <p className="text-sm font-semibold text-amber-700">{ta("Written off at close")}: {money(o.wipCost)}</p>}
            <FloatingInput label={ta("Reason")} name="orderReason" required value={reason.text} onChange={(e) => setReason({ ...reason, text: e.target.value })} />
          </div>
          <DialogFooter onCancel={() => setReason(null)} submitLabel={ta(reason.event ? "Undo" : touched ? "Close short" : "Cancel order")} busy={busy} />
        </form>
      )} />
    </>
  );
};

export default ProductionOrders;
