// Tax customers deducted from what they paid (TAX-6 step 3, backlog 9.2.4): a tab of TDS on payments. Customer by customer and
// quarter, the TDS on the receipts against the customer's Form 16A and the company's Form 26AS / AIS.
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { t } from "../../i18n/i18n";
import { Period, exportExcel, useCanExport } from "../reports/center/reportKit";
import { apiError, dateLabel, money } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import { FinancialYearSelect, TDS_API, currentFinancialYear, tt } from "./tdsShared";

interface ReceiptRow { receiptId: number; receiptNumber?: string | null; date: string; received: number; tds: number; section?: string | null }
interface QuarterRow {
  customerId: number; quarter: number; books: number; certificateTds?: number | null; statementTds?: number | null; difference?: number | null; status: string;
  tan?: string | null; certificateNo?: string | null; certificateDate?: string | null; checkedOn?: string | null; notes?: string | null; receipts: ReceiptRow[];
}
interface Year { year: number; from: string; to: string; rows: QuarterRow[]; books: number; statementTds: number; notChecked: number; differing: number }
interface Customer { id: number; customerName?: string; customerCode?: string }

const right = { headerClassName: "text-right", className: "text-right" };
const text = "text-sm text-slate-700 dark:text-gray-200";
const button = "h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
const quiet = { skipSessionExpiredHandling: true } as object;
const QUARTER_MONTHS: Record<number, string> = { 1: "April to June", 2: "July to September", 3: "October to December", 4: "January to March" };
const STATUS: Record<string, { label: string; tone: string }> = {
  NOT_CHECKED: { label: "Not checked", tone: "border-slate-200 bg-slate-50 text-slate-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300" },
  MATCHED: { label: "Matches 26AS", tone: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300" },
  SHORT: { label: "26AS shows less", tone: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300" },
  MORE: { label: "26AS shows more", tone: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300" },
};
// Amounts read left to right in Arabic too (a minus stays in front)
const inr = (value?: number | null) => <bdi dir="ltr" className="whitespace-nowrap">{money(value ?? 0, "INR")}</bdi>;
const show = (value?: number | null) => (value == null ? "" : String(value));
const numberOrNull = (value: string) => (value.trim() === "" ? null : Number(value));
const emptyForm = { customerId: "", quarter: "1", tan: "", certificateNo: "", certificateDate: "", certificateTds: "", statementTds: "", checkedOn: "", notes: "" };
type Form = typeof emptyForm & { existing: boolean; books: number; receipts: ReceiptRow[] };

const TdsCustomers: React.FC = () => {
  const { canUpdate } = usePermissions("INVOICE");
  const canExport = useCanExport(["INVOICE"]);
  const [year, setYear] = useState(currentFinancialYear);
  const [listError, setListError] = useState<unknown>(null);
  const [view, setView] = useState<Year | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);

  const load = useCallback(() => {
    setListError(null);
    let stale = false;
    setLoading(true);
    axios.get<Year>(`${TDS_API}/customers`, { params: { year } })
      .then((res) => { if (!stale) setView(res.data && Array.isArray(res.data.rows) ? res.data : null); })
      .catch((err) => { if (!stale) { setListError(err); setView(null); ToasterService.error(apiError(err, tt("Could not load"))); } })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [year]);
  useEffect(() => load(), [load]);
  useEffect(() => {
    axios.get<Customer[]>("/v1/api/common/customers", quiet).then((r) => setCustomers(Array.isArray(r.data) ? r.data : [])).catch(() => setCustomers([]));
  }, []);

  const customerName = (id: number) => {
    const c = customers.find((x) => x.id === id);
    return c ? c.customerName || c.customerCode || `#${id}` : `${t("Customer")} #${id}`;
  };

  const edit = (r: QuarterRow) => setForm({
    existing: true, books: Number(r.books), receipts: r.receipts, customerId: String(r.customerId), quarter: String(r.quarter), tan: r.tan ?? "",
    certificateNo: r.certificateNo ?? "", certificateDate: r.certificateDate ?? "", certificateTds: show(r.certificateTds), statementTds: show(r.statementTds),
    checkedOn: r.checkedOn ?? "", notes: r.notes ?? "",
  });

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    if (!form.customerId) return ToasterService.error(tt("Choose the customer"));
    const tan = form.tan.trim().toUpperCase();
    if (tan && !/^[A-Z]{4}\d{5}[A-Z]$/.test(tan)) return ToasterService.error(tt("A TAN is 4 letters, 5 digits and a letter"));
    setBusy(true);
    try {
      await axios.put(`${TDS_API}/customers/${form.customerId}/${year}/${form.quarter}`, {
        tan: tan || null, certificateNo: form.certificateNo.trim() || null, certificateDate: form.certificateDate || null,
        certificateTds: numberOrNull(form.certificateTds), statementTds: numberOrNull(form.statementTds), checkedOn: form.checkedOn || null, notes: form.notes.trim() || null,
      });
      ToasterService.success(tt("Saved"));
      setForm(null);
      load();
    } catch (err) {
      ToasterService.error(apiError(err, tt("Could not save")));
    } finally {
      setBusy(false);
    }
  };

  const rows = (view?.rows ?? []).map((r) => ({ ...r, id: `${r.customerId}-${r.quarter}`, customerName: customerName(r.customerId) }));
  type R = (typeof rows)[number];
  const period: Period = { preset: "custom", from: view?.from ?? "", to: view?.to ?? "" };
  const excel = () => exportExcel<R>({
    title: "TDS deducted by customers", period, rows,
    columns: [
      { label: "Customer", value: (r) => r.customerName }, { label: "TAN", value: (r) => r.tan }, { label: "Quarter", value: (r) => `Q${r.quarter}` },
      { label: "TDS in the books", value: (r) => Number(r.books) }, { label: "Form 16A", value: (r) => r.certificateNo }, { label: "Form 16A date", value: (r) => r.certificateDate },
      { label: "TDS on Form 16A", value: (r) => (r.certificateTds == null ? "" : Number(r.certificateTds)) },
      { label: "TDS in 26AS", value: (r) => (r.statementTds == null ? "" : Number(r.statementTds)) },
      { label: "Difference", value: (r) => (r.difference == null ? "" : Number(r.difference)) }, { label: "Status", value: (r) => tt(STATUS[r.status]?.label ?? r.status) },
      { label: "Checked on", value: (r) => r.checkedOn }, { label: "Receipts", value: (r) => r.receipts.map((x) => x.receiptNumber).join(", ") }, { label: "Notes", value: (r) => r.notes },
    ],
  });

  const columns: ColumnDef<R>[] = [
    {
      key: "customerName", label: t("Customer"), sortable: true,
      render: (r) => <span className={`${text} font-medium`}>{r.customerName}{r.tan && <span className="block text-xs font-normal text-slate-500" dir="ltr">TAN {r.tan}</span>}</span>,
    },
    { key: "quarter", label: tt("Quarter"), sortable: true, render: (r) => <span className={text}><span dir="ltr">Q{r.quarter}</span><span className="block text-xs text-slate-500">{tt(QUARTER_MONTHS[r.quarter])}</span></span> },
    {
      key: "books", label: tt("TDS in the books"), sortable: true, ...right, sortValueGetter: (r) => Number(r.books),
      render: (r) => <span className={text}>{inr(r.books)}<span className="block text-xs text-slate-500">{r.receipts.length} {tt(r.receipts.length === 1 ? "receipt" : "receipts")}</span></span>,
    },
    {
      key: "certificateTds", label: tt("Form 16A"), ...right,
      render: (r) => <span className={text}>{r.certificateTds == null ? "—" : inr(r.certificateTds)}{r.certificateNo && <span className="block text-xs text-slate-500" dir="ltr">{r.certificateNo}</span>}</span>,
    },
    { key: "statementTds", label: tt("TDS in 26AS"), sortable: true, ...right, render: (r) => <span className={text}>{r.statementTds == null ? "—" : inr(r.statementTds)}</span> },
    {
      key: "difference", label: tt("Difference"), sortable: true, ...right, sortValueGetter: (r) => Number(r.difference ?? 0),
      render: (r) => <span className={`${text} ${Number(r.difference) ? "font-semibold" : ""}`}>{r.difference == null ? "—" : inr(r.difference)}</span>,
    },
    {
      key: "status", label: t("Status"), sortable: true, sortValueGetter: (r) => tt(STATUS[r.status]?.label ?? r.status),
      render: (r) => (
        <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS[r.status]?.tone ?? STATUS.NOT_CHECKED.tone}`}>
          {tt(STATUS[r.status]?.label ?? r.status)}
        </span>
      ),
    },
    ...(canUpdate ? [{
      key: "actions", label: t("Actions"), ...right,
      render: (r: R) => (
        <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600" title={tt("Check against 26AS")} aria-label={tt("Check against 26AS")}
          onClick={() => edit(r)}><PencilSquareIcon className="h-4 w-4" /></button>
      ),
    } as ColumnDef<R>] : []),
  ];

  const differing = (view?.differing ?? 0) > 0;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <FinancialYearSelect year={year} onChange={setYear} />
        <div className="grow" />
        {canUpdate && (
          <button type="button" className={button} onClick={() => setForm({ ...emptyForm, existing: false, books: 0, receipts: [] })}>{tt("Customer missing from the list")}</button>
        )}
        {canExport && rows.length > 0 && <button type="button" className={button} onClick={excel}>{t("Excel")}</button>}
      </div>
      {view && (
        <section className="space-y-1 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-gray-800 dark:bg-[#191919] dark:text-gray-200">
          <p>
            <strong>{dateLabel(view.from)} – {dateLabel(view.to)}</strong> · {tt("TDS in the books")} <strong>{inr(view.books)}</strong> · {tt("TDS in 26AS")}{" "}
            <strong>{inr(view.statementTds)}</strong>
          </p>
          {view.notChecked > 0 && <p className="text-slate-600 dark:text-gray-300">{view.notChecked} {tt(view.notChecked === 1 ? "quarter not checked against 26AS yet" : "quarters not checked against 26AS yet")}</p>}
          {differing && (
            <p className="text-amber-700 dark:text-amber-300">
              {view.differing} {tt(view.differing === 1 ? "quarter differs from 26AS: ask the customer to correct their return, or find the receipt"
                : "quarters differ from 26AS: ask the customer to correct their return, or find the receipt")}
            </p>
          )}
        </section>
      )}
      <ReusableTable data={rows} loadError={listError} onRetry={load} columns={columns} pageSize={10} loading={loading} searchable searchFields={["customerName", "tan", "certificateNo"]}
        emptyState={<p className="py-8 text-center text-sm text-gray-500">{tt("No customer deducted tax this year.")}</p>} />
      <p className="text-xs text-slate-500">
        {tt("Record the tax on the receipt under Payment Receipts. Download Form 26AS or the AIS from the income tax portal each quarter and enter what it shows for each customer. A receipt counts in the quarter of its date.")}
      </p>

      <PaginatedPopup isOpen={Boolean(form)} title={tt("Check against 26AS")} subtitle={form?.existing ? `${customerName(Number(form.customerId))} · Q${form.quarter} · ${year}-${String(year + 1).slice(2)}` : undefined}
        onClose={() => setForm(null)} maxWidthClassName="max-w-2xl" content={form && (
          <form onSubmit={save} className="flex flex-col">
            <div className="max-h-[65dvh] space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="grid gap-3 sm:grid-cols-2">
                {!form.existing && (
                  <>
                    <FloatingSelect1 label={t("Customer")} name="tdsCustomer" required value={form.customerId}
                      options={customers.map((c) => ({ id: String(c.id), name: c.customerName || c.customerCode || `#${c.id}` }))}
                      onChange={(e) => setForm({ ...form, customerId: e.target.value })} />
                    <FloatingSelect1 label={tt("Quarter")} name="tdsQuarter" value={form.quarter} includeEmptyOption={false}
                      options={[1, 2, 3, 4].map((q) => ({ id: String(q), name: `Q${q} · ${tt(QUARTER_MONTHS[q])}` }))}
                      onChange={(e) => setForm({ ...form, quarter: e.target.value })} />
                  </>
                )}
                <FloatingInput label={tt("Customer's TAN")} name="tan" maxLength={10} value={form.tan} onChange={(e) => setForm({ ...form, tan: e.target.value.toUpperCase() })} />
                <FloatingInput label={tt("TDS in 26AS")} name="statementTds" type="number" min={0} step="0.01" value={form.statementTds} onChange={(e) => setForm({ ...form, statementTds: e.target.value })} />
                <FloatingInput label={tt("Form 16A number")} name="certificateNo" maxLength={30} value={form.certificateNo} onChange={(e) => setForm({ ...form, certificateNo: e.target.value })} />
                <FloatingInput label={tt("Form 16A date")} name="certificateDate" type="date" value={form.certificateDate} onChange={(e) => setForm({ ...form, certificateDate: e.target.value })} />
                <FloatingInput label={tt("TDS on Form 16A")} name="certificateTds" type="number" min={0} step="0.01" value={form.certificateTds} onChange={(e) => setForm({ ...form, certificateTds: e.target.value })} />
                <FloatingInput label={tt("Checked on")} name="checkedOn" type="date" value={form.checkedOn} onChange={(e) => setForm({ ...form, checkedOn: e.target.value })} />
                <div className="sm:col-span-2">
                  <FloatingInput label={t("Notes")} name="notes" maxLength={300} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </div>
              </div>
              {form.existing && (
                <div className="rounded-xl border border-slate-200 dark:border-gray-800">
                  <p className="flex justify-between border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-800 dark:border-gray-800 dark:text-gray-100">
                    <span>{tt("TDS in the books")}</span><span>{inr(form.books)}</span>
                  </p>
                  {form.receipts.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-slate-500">{tt("No receipt of this customer in the quarter has tax deducted.")}</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 text-sm dark:divide-gray-800">
                      {form.receipts.map((r) => (
                        <li key={r.receiptId} className="flex flex-wrap justify-between gap-x-4 px-3 py-2 text-slate-700 dark:text-gray-200">
                          <span>{r.receiptNumber} · {dateLabel(r.date)}{r.section ? ` · ${r.section}` : ""}</span>
                          <span>{inr(r.tds)} <span className="text-xs text-slate-500">{tt("of")} {inr(Number(r.received) + Number(r.tds))}</span></span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <p className="text-xs text-slate-500">{tt("Leave everything empty to take the quarter off the list.")}</p>
            </div>
            <DialogFooter onCancel={() => setForm(null)} submitLabel={t("Save")} busy={busy} />
          </form>
        )} />
    </>
  );
};

export default TdsCustomers;
