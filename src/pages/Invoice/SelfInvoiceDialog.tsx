// The invoice a company in India makes itself for a bill under reverse charge (LEAD-20, backlog 10.7).
import React, { FormEvent, useCallback, useEffect, useState } from "react";
import axios from "axios";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput, FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { apiError, dateLabel, money, saveBlob, todayInput } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import { INDIA_API, INDIA_STATUS, INDIA_TONE, SELF_INVOICE_API, ti } from "./indiaEInvoice";

interface Line {
  description?: string | null;
  service: boolean;
  code?: string | null;
  quantity?: number | null;
  unit?: string | null;
  amount?: number | null;
  rate?: number | null;
}

interface Draft {
  date: string;
  supplierName?: string | null;
  foreign: boolean;
  supplierState?: string | null;
  address?: string | null;
  city?: string | null;
  postalCode?: string | null;
  taxable: number;
  tax?: number | null;
  currency?: string | null;
  lines: Line[];
}

interface SelfInvoice {
  id: number;
  number: string;
  date: string;
  status: string;
  address?: string | null;
  city?: string | null;
  postalCode?: string | null;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  lines: Line[];
  cancelReason?: string | null;
  einvoice?: { id: number; status: string; irn?: string | null; ackNo?: string | null; ackDate?: string | null; response?: string | null } | null;
}

/** supplyType: none when the bill needs no self-invoice. */
interface ForBill {
  supplyType?: string | null;
  lastDay?: string | null;
  connected: boolean;
  draft?: Draft | null;
  made: SelfInvoice[];
}

interface LineForm {
  description: string;
  service: boolean;
  code: string;
  quantity: string;
  unit: string;
  amount: string;
  rate: string;
}

interface Form {
  date: string;
  address: string;
  city: string;
  postalCode: string;
  lines: LineForm[];
}

interface Props {
  bill: { id: number; number?: string | null; vendor?: string | null } | null;
  onClose: () => void;
  onChanged?: () => void;
}

const text = (value?: string | number | null) => (value == null ? "" : String(value));
const lineForm = (line: Line): LineForm => ({
  description: text(line.description), service: line.service, code: text(line.code), quantity: text(line.quantity ?? 1), unit: text(line.unit),
  amount: text(line.amount), rate: text(line.rate),
});
const formOf = (from: { date: string; address?: string | null; city?: string | null; postalCode?: string | null; lines: Line[] }): Form => ({
  date: from.date, address: text(from.address), city: text(from.city), postalCode: text(from.postalCode), lines: from.lines.map(lineForm),
});

const SelfInvoiceDialog: React.FC<Props> = ({ bill, onClose, onChanged }) => {
  const { canCreate, canUpdate, canExport } = usePermissions("INVOICE");
  const [data, setData] = useState<ForBill | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  // The one being corrected; none while a new one is made
  const [correcting, setCorrecting] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState<{ id: number; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const billId = bill?.id;

  const load = useCallback(async (id: number) => {
    const res = await axios.get<ForBill>(SELF_INVOICE_API, { params: { billId: id } });
    const active = res.data.made.some((s) => s.status === "ISSUED");
    setData(res.data);
    setCorrecting(null);
    setCancelling(null);
    setForm(res.data.supplyType && res.data.draft && !active ? formOf(res.data.draft) : null);
  }, []);

  useEffect(() => {
    setData(null);
    setForm(null);
    if (billId == null) return;
    load(billId).catch((err) => ToasterService.error(apiError(err, ti("Could not load the self-invoice"))));
  }, [billId, load]);

  const act = async (call: () => Promise<{ data: SelfInvoice }>, done: string) => {
    if (billId == null) return;
    setBusy(true);
    try {
      const { data: saved } = await call();
      const status = saved.einvoice?.status;
      if (status === "REJECTED") ToasterService.error(ti("Rejected by the portal"));
      else ToasterService.success(status === "GENERATED" ? `${saved.number}: ${ti("IRN received")}` : `${saved.number}: ${ti(done)}`);
      await load(billId);
      onChanged?.();
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not save the self-invoice")));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form || billId == null) return;
    const body = {
      date: form.date || null,
      address: form.address,
      city: form.city,
      postalCode: form.postalCode,
      lines: form.lines.map((line) => ({
        description: line.description, service: data?.draft?.foreign ? true : line.service, code: line.code, unit: line.unit || null,
        quantity: line.quantity === "" ? null : Number(line.quantity), amount: line.amount === "" ? null : Number(line.amount),
        rate: line.rate === "" ? null : Number(line.rate),
      })),
    };
    void (correcting == null
      ? act(() => axios.post(SELF_INVOICE_API, body, { params: { billId } }), "Self-invoice made")
      : act(() => axios.put(`${SELF_INVOICE_API}/${correcting}`, body), "Self-invoice corrected"));
  };

  const sendNow = async (einvoiceId: number, self: SelfInvoice) =>
    act(async () => {
      await axios.post(`${INDIA_API}/${einvoiceId}/send`);
      return axios.get<SelfInvoice>(`${SELF_INVOICE_API}/${self.id}`);
    }, "Waiting for the portal");

  const download = async (self: SelfInvoice, kind: "pdf" | "json") => {
    try {
      const url = kind === "pdf" ? `${SELF_INVOICE_API}/${self.id}/pdf` : `${INDIA_API}/${self.einvoice?.id}/json`;
      const file = await axios.get(url, { responseType: "blob" });
      saveBlob(file.data, `${self.number}.${kind}`);
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not download the self-invoice")));
    }
  };

  const setLine = (index: number, change: Partial<LineForm>) =>
    setForm((f) => f && { ...f, lines: f.lines.map((line, i) => (i === index ? { ...line, ...change } : line)) });
  const draft = data?.draft;
  const sum = form?.lines.reduce((total, line) => total + Number(line.amount || 0), 0) ?? 0;
  const gst = form?.lines.reduce((total, line) => total + (Number(line.amount || 0) * Number(line.rate || 0)) / 100, 0) ?? 0;
  const off = draft != null && (Math.abs(sum - Number(draft.taxable)) > 0.01 || Math.abs(gst - Number(draft.tax ?? 0)) > 1);
  const link = "text-xs font-medium text-cyan-700 hover:underline disabled:opacity-50";

  return (
    <PaginatedPopup
      isOpen={bill != null}
      title={[ti("Self-invoice"), bill?.number, bill?.vendor].filter(Boolean).join(" · ")}
      subtitle={ti("For a bill under reverse charge from a supplier without a GSTIN, or for a service from abroad, you make the invoice and register it.")}
      onClose={onClose}
      maxWidthClassName="max-w-3xl"
      content={
        <form onSubmit={submit} className="flex flex-col">
          <div className="space-y-4 px-4 py-4 text-sm text-slate-700 dark:text-gray-300 sm:px-5">
            {!data && <p className="text-slate-500">{ti("Loading…")}</p>}
            {data && !data.supplyType && data.made.length === 0 && (
              <p>{ti("This bill needs no self-invoice: that is for reverse charge from a supplier without a GSTIN, or for a service from abroad.")}</p>
            )}

            {data && data.made.length > 0 && (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-gray-800 dark:border-gray-800">
                {data.made.map((self) => {
                  const e = self.einvoice;
                  const live = self.status === "ISSUED";
                  const status = !live ? "CANCELLED" : e?.status;
                  return (
                    <li key={self.id} className="space-y-1 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <span className="font-semibold">{self.number}</span> · {dateLabel(self.date)} · {money(self.total, "INR")} ·{" "}
                          <span className={`font-medium ${INDIA_TONE[status ?? ""] ?? "text-slate-500"}`}>{ti(status ? INDIA_STATUS[status] ?? status : "No IRN")}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-3">
                          {canExport && <button type="button" className={link} onClick={() => void download(self, "pdf")}>PDF</button>}
                          {canExport && e && <button type="button" className={link} onClick={() => void download(self, "json")}>JSON</button>}
                          {live && canCreate && e?.status === "READY" && (
                            <button type="button" className={link} disabled={busy} onClick={() => void sendNow(e.id, self)}>{ti("Send now")}</button>
                          )}
                          {live && canCreate && !e && data.connected && (
                            <button type="button" className={link} disabled={busy}
                              onClick={() => void act(() => axios.post(`${SELF_INVOICE_API}/${self.id}/register`), "Waiting for the portal")}>{ti("Get the IRN")}</button>
                          )}
                          {live && canUpdate && (!e || e.status === "REJECTED") && correcting !== self.id && (
                            <button type="button" className={link} disabled={busy} onClick={() => { setCorrecting(self.id); setForm(formOf(self)); }}>{ti("Correct")}</button>
                          )}
                          {live && canCreate && cancelling?.id !== self.id && (
                            <button type="button" className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50" disabled={busy}
                              onClick={() => setCancelling({ id: self.id, reason: "" })}>{ti("Cancel self-invoice")}</button>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {ti("Taxable value")} {money(self.taxable, "INR")} · {Number(self.igst) !== 0 ? `IGST ${money(self.igst, "INR")}`
                          : `CGST ${money(self.cgst, "INR")} · SGST ${money(self.sgst, "INR")}`}
                      </p>
                      {e?.irn && (
                        <p className="text-xs text-slate-500">
                          <span className="break-all" dir="ltr">IRN {e.irn}</span>
                          <span className="block">{ti("Ack No")} <span dir="ltr">{e.ackNo} · {e.ackDate?.replace("T", " ").slice(0, 16)}</span></span>
                        </p>
                      )}
                      {live && e?.response && <p className={`whitespace-pre-line text-xs ${e.status === "REJECTED" ? "text-rose-700" : "text-amber-700"}`}>{e.response}</p>}
                      {!live && self.cancelReason && <p className="text-xs text-slate-500">{self.cancelReason}</p>}
                      {cancelling?.id === self.id && (
                        <div className="flex flex-wrap items-end gap-2 pt-1">
                          <div className="min-w-56 flex-1">
                            <FloatingInput label={ti("Why is it cancelled?")} maxLength={100} value={cancelling.reason}
                              onChange={(event: React.ChangeEvent<HTMLInputElement>) => setCancelling({ id: self.id, reason: event.target.value })} />
                          </div>
                          <button type="button" disabled={busy || !cancelling.reason.trim()}
                            className="rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                            onClick={() => void act(() => axios.post(`${SELF_INVOICE_API}/${self.id}/cancel`, { reason: cancelling.reason }), "Cancelled")}>
                            {ti("Cancel self-invoice")}
                          </button>
                          <button type="button" className={link} onClick={() => setCancelling(null)}>{ti("Keep it")}</button>
                          {e?.irn && <p className="w-full text-xs text-slate-500">{ti("Its IRN is cancelled too, which the portal allows for 24 hours. The number isn't used again.")}</p>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {data && form && draft && (
              <>
                {!data.connected && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {ti("The company isn't connected to the portal, so this gets no IRN yet. You can get it later.")}
                  </p>
                )}
                <p>
                  <span className="font-semibold">{draft.supplierName}</span>
                  {draft.supplierState && ` · ${draft.supplierState}`}
                  {data.lastDay && correcting == null && <span className="text-slate-500"> · {ti("Last day")}: {dateLabel(data.lastDay)}</span>}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FloatingInput label={ti("Supplier's address")} required value={form.address}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, address: event.target.value })} />
                  <FloatingInput label={ti("City")} required value={form.city}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, city: event.target.value })} />
                  {!draft.foreign && (
                    <FloatingInput label={ti("PIN code")} required inputMode="numeric" value={form.postalCode}
                      onChange={(event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, postalCode: event.target.value })} />
                  )}
                  <FloatingInput type="date" label={ti("Self-invoice date")} required max={todayInput()} value={form.date}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, date: event.target.value })} />
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{ti("What was bought")}</div>
                  {form.lines.map((line, index) => (
                    <div key={index} className="grid gap-3 rounded-lg border border-slate-200 p-3 dark:border-gray-800 sm:grid-cols-6">
                      <div className="sm:col-span-4">
                        <FloatingInput label={ti("Description")} required maxLength={300} value={line.description}
                          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setLine(index, { description: event.target.value })} />
                      </div>
                      <div className="sm:col-span-2">
                        {draft.foreign ? <FloatingInput label={ti("Goods or service")} value={ti("Service")} disabled onChange={() => undefined} /> : (
                          <FloatingSelect label={ti("Goods or service")} name={`service-${index}`} value={line.service ? "S" : "G"}
                            options={[{ id: "S", name: ti("Service") }, { id: "G", name: ti("Goods") }]}
                            onChange={(event) => setLine(index, { service: event.target.value === "S" })} />
                        )}
                      </div>
                      <FloatingInput label={line.service || draft.foreign ? "SAC" : "HSN"} required inputMode="numeric" value={line.code}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setLine(index, { code: event.target.value })} />
                      <FloatingInput label={ti("Quantity")} type="number" min="0" step="any" value={line.quantity}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setLine(index, { quantity: event.target.value })} />
                      <FloatingInput label={ti("Unit")} value={line.unit}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setLine(index, { unit: event.target.value })} />
                      <div className="sm:col-span-2">
                        <FloatingInput label={`${ti("Amount without GST")} (${draft.currency || "INR"})`} type="number" min="0" step="any" required value={line.amount}
                          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setLine(index, { amount: event.target.value })} />
                      </div>
                      <FloatingInput label={`${ti("GST rate")} %`} type="number" min="0" step="any" required value={line.rate}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setLine(index, { rate: event.target.value })} />
                      {form.lines.length > 1 && (
                        <button type="button" title={ti("Remove line")} aria-label={ti("Remove line")} onClick={() => setForm({ ...form, lines: form.lines.filter((_, i) => i !== index) })}
                          className="justify-self-start rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 sm:col-span-6">
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" className={`inline-flex items-center gap-1 ${link}`}
                      onClick={() => setForm({ ...form, lines: [...form.lines, { ...lineForm({ service: form.lines[0]?.service ?? true }), amount: "", rate: "" }] })}>
                      <PlusIcon className="h-4 w-4" /> {ti("Add line")}
                    </button>
                    <span className={`text-xs ${off ? "text-amber-700" : "text-slate-500"}`}>
                      {ti("Lines")}: {money(sum, draft.currency)} + GST {money(gst, draft.currency)} · {ti("Bill")}: {money(draft.taxable, draft.currency)} + GST {money(draft.tax ?? 0, draft.currency)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
          {form && (correcting == null ? canCreate : canUpdate) ? (
            <DialogFooter onCancel={onClose} submitLabel={ti(correcting == null ? "Make self-invoice" : "Save and send again")} busy={busy} />
          ) : (
            <div className="flex justify-end border-t border-gray-100 px-4 py-3 sm:px-5">
              <button type="button" onClick={onClose} className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                {ti("Close")}
              </button>
            </div>
          )}
        </form>
      }
    />
  );
};

export default SelfInvoiceDialog;
