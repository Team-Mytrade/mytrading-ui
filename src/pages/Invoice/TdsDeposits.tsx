// India's deducted tax paid to the government (TAX-6 step 2, backlog 9.2.4): the Deposits tab of TDS on payments.
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowUturnLeftIcon, PencilSquareIcon } from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { t } from "../../i18n/i18n";
import BankAccountField from "./BankAccountField";
import { defaultBankAccountId, useBankAccounts } from "./bankShared";
import { apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import { FinancialYearSelect, TCS_API, TDS_API, currentFinancialYear, tt } from "./tdsShared";

interface OpenRow {
  id: number; date: string; vendorName?: string | null; pan?: string | null; section: string; head: string; reference?: string | null; tax: number; due: string; interest: number;
}
interface Deposit {
  id: number; date: string; tax: number; interest: number; fee: number; total: number; unused: number; bsrCode?: string | null; challanNo?: string | null;
  bankAccount?: string | null; reference?: string | null; journalNumber?: string | null; undoneOn?: string | null; undoneReason?: string | null; entries: OpenRow[];
}
interface Form {
  id: number | null; date: string; tax: number; interest: string; fee: string; bsrCode: string; challanNo: string; bankAccountId: string; reference: string; rows: OpenRow[]; chosen: number[];
}

const right = { headerClassName: "text-right", className: "text-right" };
const text = "text-sm text-slate-700 dark:text-gray-200";
const sum = (rows: OpenRow[], of: (row: OpenRow) => number) => rows.reduce((total, row) => total + Number(of(row) || 0), 0);

/** collected: the tax collected on sales (TCS) instead. */
const TdsDeposits: React.FC<{ collected?: boolean }> = ({ collected }) => {
  const api = collected ? TCS_API : TDS_API;
  const entriesLabel = collected ? "Collections" : "Deductions";
  const { canCreate, canUpdate, canDelete } = usePermissions("INVOICE");
  const [year, setYear] = useState(currentFinancialYear);
  const [open, setOpen] = useState<OpenRow[]>([]);
  const [listError, setListError] = useState<unknown>(null);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [undoing, setUndoing] = useState<{ deposit: Deposit; reason: string } | null>(null);
  const bankAccounts = useBankAccounts();

  const load = useCallback(async () => {
    setListError(null);
    setLoading(true);
    try {
      const [openRes, depositRes] = await Promise.all([axios.get<OpenRow[]>(`${api}/deposits/open`), axios.get<Deposit[]>(`${api}/deposits`, { params: { year } })]);
      setOpen(Array.isArray(openRes.data) ? openRes.data : []);
      setDeposits(Array.isArray(depositRes.data) ? depositRes.data : []);
    } catch (err) {
      setListError(err);
      ToasterService.error(apiError(err, tt("Could not load")));
    } finally {
      setLoading(false);
    }
  }, [year, api]);
  useEffect(() => { void load(); }, [load]);

  const start = () => setForm({
    id: null, date: todayInput(), tax: 0, interest: "", fee: "", bsrCode: "", challanNo: "", bankAccountId: defaultBankAccountId(bankAccounts ?? [], "BANK_TRANSFER"), reference: "",
    rows: open, chosen: open.filter((r) => r.due === open[0]?.due).map((r) => r.id),
  });
  const change = (d: Deposit) => setForm({
    id: d.id, date: d.date, tax: Number(d.tax), interest: "", fee: "", bsrCode: d.bsrCode ?? "", challanNo: d.challanNo ?? "", bankAccountId: "", reference: d.reference ?? "",
    rows: [...d.entries, ...open.filter((r) => r.date <= d.date)], chosen: d.entries.map((r) => r.id),
  });

  // The interest depends on the day it is paid
  const formDate = form && form.id === null ? form.date : null;
  useEffect(() => {
    if (!formDate) return;
    let stale = false;
    axios.get<OpenRow[]>(`${api}/deposits/open`, { params: { on: formDate } })
      .then((res) => { if (!stale && Array.isArray(res.data)) setForm((f) => f && f.id === null ? { ...f, rows: res.data } : f); })
      .catch(() => undefined);
    return () => { stale = true; };
  }, [formDate, api]);

  const chosen = form ? form.rows.filter((r) => form.chosen.includes(r.id)) : [];
  const chosenTax = sum(chosen, (r) => r.tax);
  const interestOwed = sum(chosen, (r) => r.interest);

  const send = async (request: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    try {
      await request();
      ToasterService.success(tt("Saved"));
      done();
      await load();
    } catch (err) {
      ToasterService.error(apiError(err, tt("Could not save")));
    } finally {
      setBusy(false);
    }
  };
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    if (form.id === null && chosen.length === 0) return ToasterService.error(tt("Choose the deductions it pays"));
    const body = { entryIds: chosen.map((r) => r.id), bsrCode: form.bsrCode.trim() || null, challanNo: form.challanNo.trim() || null, reference: form.reference.trim() || null };
    return send(() => (form.id !== null ? axios.put(`${api}/deposits/${form.id}`, body) : axios.post(`${api}/deposits`, {
      ...body, date: form.date || null, interest: form.interest ? Number(form.interest) : null, fee: form.fee ? Number(form.fee) : null,
      bankAccountId: form.bankAccountId ? Number(form.bankAccountId) : null,
    })), () => setForm(null));
  };
  const undo = (event: React.FormEvent) => {
    event.preventDefault();
    if (undoing) void send(() => axios.post(`${api}/deposits/${undoing.deposit.id}/undo`, { reason: undoing.reason }), () => setUndoing(null));
  };

  const months = [...new Set(open.map((r) => r.due))].sort().map((due) => ({ due, rows: open.filter((r) => r.due === due) }));
  const columns: ColumnDef<Deposit>[] = [
    {
      key: "date", label: tt("Paid on"), sortable: true,
      render: (r) => <span className={text}>{dateLabel(r.date)}{r.undoneOn && <span className="block text-xs text-amber-700">{tt("Taken back")}: {r.undoneReason}</span>}</span>,
    },
    {
      key: "challanNo", label: tt("Challan"),
      render: (r) => <span className={r.bsrCode && r.challanNo ? text : "text-sm text-amber-700"} dir="ltr">{r.bsrCode && r.challanNo ? `${r.bsrCode} / ${r.challanNo}` : tt("No details yet")}</span>,
    },
    { key: "bankAccount", label: tt("From account"), render: (r) => <span className={text}>{r.bankAccount ?? "—"}{r.journalNumber && <span className="block text-xs text-slate-500">{r.journalNumber}</span>}</span> },
    {
      key: "tax", label: tt("Tax"), sortable: true, ...right, sortValueGetter: (r) => Number(r.tax),
      render: (r) => (
        <span className={text}>
          {money(r.tax, "INR")}
          <span className="block text-xs text-slate-500">{r.entries.length} {tt(entriesLabel)}</span>
          {Number(r.unused) > 0 && <span className="block text-xs text-amber-700">{tt("Unused")} {money(r.unused, "INR")}</span>}
        </span>
      ),
    },
    { key: "interest", label: tt("Interest and fee"), ...right, render: (r) => <span className={text}>{money(Number(r.interest) + Number(r.fee), "INR")}</span> },
    { key: "total", label: tt("Paid"), ...right, render: (r) => <span className={`${text} font-semibold ${r.undoneOn ? "line-through" : ""}`}>{money(r.total, "INR")}</span> },
    ...(canUpdate || canDelete ? [{
      key: "actions", label: t("Actions"), ...right,
      render: (r: Deposit) => r.undoneOn ? null : (
        <div className="flex justify-end gap-0.5">
          {canUpdate && <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600" title={t("Edit")} aria-label={t("Edit")} onClick={() => change(r)}><PencilSquareIcon className="h-4 w-4" /></button>}
          {canDelete && <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title={tt("Take back")} aria-label={tt("Take back")}
            onClick={() => setUndoing({ deposit: r, reason: "" })}><ArrowUturnLeftIcon className="h-4 w-4" /></button>}
        </div>
      ),
    } as ColumnDef<Deposit>] : []),
  ];

  return (
    <>
      <section className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-gray-800 dark:bg-[#191919] dark:text-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{tt("To deposit")}: {money(sum(open, (r) => r.tax), "INR")}</p>
          {canCreate && open.length > 0 && <AddButton onClick={start} label={tt("Record deposit")} />}
        </div>
        {months.length === 0 && <p className="pt-1 text-xs text-slate-500">{tt("Nothing is waiting to be deposited.")}</p>}
        {months.map(({ due, rows }) => (
          <p key={due} className="flex flex-wrap justify-between gap-x-4 pt-1">
            <span className={due < todayInput() ? "text-red-600" : ""}>{tt("Due by")} {dateLabel(due)} · {rows.length} {tt(entriesLabel)}</span><span>{money(sum(rows, (r) => r.tax), "INR")}</span>
          </p>
        ))}
      </section>
      <FinancialYearSelect year={year} onChange={setYear} />
      <ReusableTable data={deposits} loadError={listError} onRetry={load} columns={columns} pageSize={10} loading={loading} emptyState={<p className="py-8 text-center text-sm text-gray-500">{tt("No deposits in this year.")}</p>} />

      <PaginatedPopup isOpen={Boolean(form)} title={form?.id === null ? tt("Record deposit") : tt("Deposit")} onClose={() => setForm(null)} maxWidthClassName="max-w-3xl" content={form && (
        <form onSubmit={save} className="flex flex-col">
          <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
            <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:col-span-2 dark:border-gray-700">
              {form.rows.map((r) => (
                <label key={r.id} className={`flex items-start gap-2 py-1 ${text}`}>
                  <input type="checkbox" className="mt-1" checked={form.chosen.includes(r.id)}
                    onChange={(e) => setForm({ ...form, chosen: e.target.checked ? [...form.chosen, r.id] : form.chosen.filter((id) => id !== r.id) })} />
                  <span className="grow">{dateLabel(r.date)} · {r.vendorName} · {r.section}<span className="block text-xs text-slate-500">{tt("Head")} {r.head} · {tt("Due by")} {dateLabel(r.due)}</span></span>
                  <span>{money(r.tax, "INR")}</span>
                </label>
              ))}
            </div>
            <p className={`sm:col-span-2 ${text}`}>
              {tt("Tax")} <strong>{money(chosenTax, "INR")}</strong>
              {form.id === null ? <> · {tt("Paid")} <strong>{money(chosenTax + Number(form.interest || 0) + Number(form.fee || 0), "INR")}</strong></> : <> {tt("of")} {money(form.tax, "INR")}</>}
            </p>
            {form.id === null && (
              <>
                <FloatingInput label={tt("Paid on")} name="date" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                <BankAccountField accounts={bankAccounts} label={tt("From account")} value={form.bankAccountId} onChange={(bankAccountId) => setForm({ ...form, bankAccountId })} />
                <div>
                  <FloatingInput label={tt("Interest")} name="interest" type="number" value={form.interest} onChange={(e) => setForm({ ...form, interest: e.target.value })} />
                  {interestOwed > 0 && (
                    <button type="button" className="mt-1 text-xs text-amber-700 underline" onClick={() => setForm({ ...form, interest: String(interestOwed) })}>
                      {tt("Late: use the interest of")} {money(interestOwed, "INR")}
                    </button>
                  )}
                </div>
                <FloatingInput label={tt("Fee")} name="fee" type="number" value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} />
              </>
            )}
            <FloatingInput label={tt("BSR code (7 digits)")} name="bsrCode" value={form.bsrCode} onChange={(e) => setForm({ ...form, bsrCode: e.target.value })} />
            <FloatingInput label={tt("Challan number (5 digits)")} name="challanNo" value={form.challanNo} onChange={(e) => setForm({ ...form, challanNo: e.target.value })} />
            <FloatingInput label={t("Reference")} name="reference" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </div>
          <DialogFooter onCancel={() => setForm(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />

      <PaginatedPopup isOpen={Boolean(undoing)} title={tt("Take back the deposit")} onClose={() => setUndoing(null)} maxWidthClassName="max-w-lg" content={undoing && (
        <form onSubmit={undo} className="flex flex-col">
          <div className="space-y-3 px-4 py-4 sm:px-5">
            <p className={text}>{tt("The books are put back and its deductions are owed again.")}</p>
            <FloatingInput label={tt("Why?")} name="reason" required value={undoing.reason} onChange={(e) => setUndoing({ ...undoing, reason: e.target.value })} />
          </div>
          <DialogFooter onCancel={() => setUndoing(null)} submitLabel={tt("Take back")} busy={busy} />
        </form>
      )} />
    </>
  );
};

export default TdsDeposits;
