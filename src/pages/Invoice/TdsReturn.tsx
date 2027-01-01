// The data of India's quarterly TDS return 26Q (TAX-6 step 2, backlog 9.2.4): a tab of TDS on payments.
import React, { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { usePermissions } from "../../access/usePermissions";
import { t } from "../../i18n/i18n";
import { Period, exportExcel, useCanExport } from "../reports/center/reportKit";
import { apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import { FinancialYearSelect, TCS_API, TDS_API, currentFinancialYear, tt } from "./tdsShared";

interface Row {
  section: string; head: string; vendorName?: string | null; pan?: string | null; date: string; amount: number; rate: number; tax: number; depositedOn?: string | null;
  bsrCode?: string | null; challanNo?: string | null; challanId?: number | null; remark?: string | null; certificateNo?: string | null;
}
interface Quarter {
  year: number; quarter: number; from: string; to: string; due: string; tan?: string | null; rows: Row[]; amount: number; tax: number; deposited: number; lateFee: number;
  challans: { id: number; date: string; bsrCode?: string | null; challanNo?: string | null; tax: number; interest: number; fee: number; used: number }[];
  issues: string[]; filedOn?: string | null; token?: string | null; changed: boolean;
}

const right = { headerClassName: "text-right", className: "text-right" };
const text = "text-sm text-slate-700 dark:text-gray-200";
const button = "h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
const currentQuarter = () => Math.floor(((Number(todayInput().slice(5, 7)) + 8) % 12) / 3) + 1;

/** collected: 27EQ, of the tax collected on sales (TCS). */
const TdsReturn: React.FC<{ collected?: boolean }> = ({ collected }) => {
  const api = collected ? TCS_API : TDS_API;
  const form = collected ? "27EQ" : "26Q";
  const { access } = useContext(AuthContext);
  const canAdmin = hasPermission(access, "INVOICE:ADMIN");
  const { canUpdate, canDelete } = usePermissions("INVOICE");
  const canExport = useCanExport(["INVOICE"]);
  const [year, setYear] = useState(currentFinancialYear);
  const [quarter, setQuarter] = useState(currentQuarter);
  const [listError, setListError] = useState<unknown>(null);
  const [view, setView] = useState<Quarter | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filing, setFiling] = useState<{ filedOn: string; token: string } | null>(null);
  const [tan, setTan] = useState<string | null>(null);
  const [notFiled, setNotFiled] = useState(false);

  const load = useCallback(() => {
    setListError(null);
    let stale = false;
    setLoading(true);
    axios.get<Quarter>(`${api}/returns/${year}/${quarter}`)
      .then((res) => { if (!stale) setView(res.data && Array.isArray(res.data.rows) ? res.data : null); })
      .catch((err) => { if (!stale) { setListError(err); setView(null); ToasterService.error(apiError(err, tt("Could not load"))); } })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [year, quarter, api]);
  useEffect(() => load(), [load]);

  const send = async (request: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    try {
      await request();
      ToasterService.success(tt("Saved"));
      done();
      load();
    } catch (err) {
      ToasterService.error(apiError(err, tt("Could not save")));
    } finally {
      setBusy(false);
    }
  };

  const period: Period = { preset: "custom", from: view?.from ?? "", to: view?.to ?? "" };
  const excel = () => {
    if (!view) return;
    exportExcel<Row>({
      title: `${form} ${collected ? "buyers" : "deductees"}`, period, rows: view.rows, details: [{ label: "TAN", value: view.tan ?? "" }],
      columns: [
        { label: "Challan BSR code", value: (r) => r.bsrCode }, { label: "Challan date", value: (r) => r.depositedOn }, { label: "Challan number", value: (r) => r.challanNo },
        { label: "Section", value: (r) => r.section }, { label: "Head", value: (r) => r.head }, { label: "Deductee code", value: (r) => (r.head === "0020" ? "1" : "2") },
        { label: "PAN", value: (r) => r.pan ?? "PANNOTAVBL" }, { label: "Name", value: (r) => r.vendorName },
        { label: "Date of payment", value: (r) => r.date }, { label: "Amount paid", value: (r) => Number(r.amount) }, { label: "Rate %", value: (r) => Number(r.rate) },
        { label: "Tax deducted", value: (r) => Number(r.tax) }, { label: "Tax deposited", value: (r) => (r.challanId ? Number(r.tax) : 0) },
        { label: "Reason code", value: (r) => r.remark }, { label: "Certificate", value: (r) => r.certificateNo },
      ],
    });
  };
  const challanExcel = () => {
    if (!view) return;
    exportExcel<Quarter["challans"][number]>({
      title: `${form} challans`, period, rows: view.challans, details: [{ label: "TAN", value: view.tan ?? "" }],
      columns: [
        { label: "BSR code", value: (r) => r.bsrCode }, { label: "Date", value: (r) => r.date }, { label: "Challan number", value: (r) => r.challanNo },
        { label: "Tax", value: (r) => Number(r.tax) }, { label: "Interest", value: (r) => Number(r.interest) }, { label: "Fee", value: (r) => Number(r.fee) },
        { label: "Used in this quarter", value: (r) => Number(r.used) },
      ],
    });
  };

  const rows = (view?.rows ?? []).map((r, id) => ({ ...r, id }));
  type R = (typeof rows)[number];
  const columns: ColumnDef<R>[] = [
    { key: "vendorName", label: t(collected ? "Customer" : "Vendor"), sortable: true, render: (r) => <span className={text}>{r.vendorName ?? "—"}<span className={`block text-xs ${r.pan ? "text-slate-500" : "text-amber-700"}`} dir="ltr">{r.pan ?? tt("No PAN")}</span></span> },
    { key: "section", label: tt("Section"), sortable: true, render: (r) => <span className={text}>{r.section}{r.remark && <span className="block text-xs text-slate-500">{tt(r.remark === "A" ? "Lower rate (A)" : "No PAN (C)")}</span>}</span> },
    { key: "date", label: t("Date"), sortable: true, render: (r) => <span className={text}>{dateLabel(r.date)}</span> },
    { key: "amount", label: tt("Taxed amount"), ...right, render: (r) => <span className={text}>{money(r.amount, "INR")}</span> },
    { key: "rate", label: tt("Rate"), ...right, render: (r) => <span className={text}>{Number(r.rate)}%</span> },
    { key: "tax", label: tt("Tax"), ...right, render: (r) => <span className={`${text} font-semibold`}>{money(r.tax, "INR")}</span> },
    {
      key: "challanNo", label: tt("Challan"),
      render: (r) => r.challanId
        ? <span className={text}>{dateLabel(r.depositedOn ?? undefined)}<span className="block text-xs text-slate-500" dir="ltr">{r.bsrCode && r.challanNo ? `${r.bsrCode} / ${r.challanNo}` : tt("No details yet")}</span></span>
        : <span className="text-sm text-amber-700">{Number(r.tax) > 0 ? tt("Not deposited") : "—"}</span>,
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <FinancialYearSelect year={year} onChange={setYear} />
        {[1, 2, 3, 4].map((q) => (
          <button key={q} type="button" aria-pressed={quarter === q} onClick={() => setQuarter(q)}
            className={`filter-button h-9 rounded-lg border px-3 text-sm font-medium ${quarter === q ? "border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-300 dark:hover:bg-gray-800"}`}>
            <span dir="ltr">Q{q}</span>
          </button>
        ))}
        <div className="grow" />
        {canExport && rows.length > 0 && <button type="button" className={button} onClick={excel}>{tt(collected ? "Buyers to Excel" : "Deductees to Excel")}</button>}
        {canExport && (view?.challans.length ?? 0) > 0 && <button type="button" className={button} onClick={challanExcel}>{tt("Challans to Excel")}</button>}
      </div>
      {view && (
        <section className="space-y-1 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-gray-800 dark:bg-[#191919] dark:text-gray-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>
              <strong>{dateLabel(view.from)} – {dateLabel(view.to)}</strong> · {tt("Due by")} {dateLabel(view.due)} · TAN <span dir="ltr">{view.tan ?? "—"}</span>
              {canAdmin && <button type="button" className="ms-2 text-xs text-cyan-700 underline" onClick={() => setTan(view.tan ?? "")}>{t("Edit")}</button>}
            </p>
            {view.filedOn
              ? <p className="text-green-700">{tt("Filed on")} {dateLabel(view.filedOn)}{view.token ? ` · ${view.token}` : ""}
                {canDelete && <button type="button" className="ms-2 text-xs text-slate-500 underline" onClick={() => setNotFiled(true)}>{tt("Not filed")}</button>}</p>
              : canUpdate && rows.length > 0 && view.to < todayInput() && <button type="button" className={button} onClick={() => setFiling({ filedOn: todayInput(), token: "" })}>{tt("Mark as filed")}</button>}
          </div>
          <p>{tt(collected ? "Tax collected" : "Tax deducted")} <strong>{money(view.tax, "INR")}</strong> · {tt("Deposited")} <strong>{money(view.deposited, "INR")}</strong></p>
          {view.changed && <p className="text-amber-700">{tt("It changed after it was filed: file a correction.")}</p>}
          {Number(view.lateFee) > 0 && rows.length > 0 && <p className="text-amber-700">{tt("Fee for filing late")}: {money(view.lateFee, "INR")}</p>}
          {view.issues.map((issue) => <p key={issue} className="text-amber-700">{tt(issue)}</p>)}
        </section>
      )}
      <ReusableTable data={rows} loadError={listError} onRetry={load} columns={columns} pageSize={10} loading={loading} searchable searchFields={["vendorName", "pan", "section"]}
        emptyState={<p className="py-8 text-center text-sm text-gray-500">{tt(collected ? "Nothing was collected in this period." : "Nothing was deducted in this period.")}</p>} />
      <p className="text-xs text-slate-500">{tt("Enter these in the government's return utility (RPU): it makes the file to upload. Pending and skipped payments aren't in it.")}</p>

      <PaginatedPopup isOpen={Boolean(filing)} title={tt("Mark as filed")} onClose={() => setFiling(null)} maxWidthClassName="max-w-lg" content={filing && (
        <form className="flex flex-col" onSubmit={(e) => { e.preventDefault(); void send(() => axios.put(`${api}/returns/${year}/${quarter}`, { filedOn: filing.filedOn || null, token: filing.token.trim() || null }), () => setFiling(null)); }}>
          <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
            <FloatingInput label={tt("Filed on")} name="filedOn" type="date" required value={filing.filedOn} onChange={(e) => setFiling({ ...filing, filedOn: e.target.value })} />
            <FloatingInput label={tt("Token number")} name="token" value={filing.token} onChange={(e) => setFiling({ ...filing, token: e.target.value })} />
          </div>
          <DialogFooter onCancel={() => setFiling(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />
      <PaginatedPopup isOpen={tan !== null} title="TAN" onClose={() => setTan(null)} maxWidthClassName="max-w-md" content={tan !== null && (
        <form className="flex flex-col" onSubmit={(e) => { e.preventDefault(); void send(() => axios.put(`${api}/settings`, { tan: tan.trim() || null }), () => setTan(null)); }}>
          <div className="px-4 py-4 sm:px-5"><FloatingInput label={tt("Tax deduction account number (TAN)")} name="tan" value={tan} onChange={(e) => setTan(e.target.value.toUpperCase())} /></div>
          <DialogFooter onCancel={() => setTan(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />
      <ConfirmDialog isOpen={notFiled} title={tt("Not filed")} message={tt("The quarter is no longer marked as filed.")} confirmLabel={tt("Not filed")} variant="warning"
        onCancel={() => setNotFiled(false)} onConfirm={() => void send(() => axios.delete(`${api}/returns/${year}/${quarter}`), () => setNotFiled(false))} />
    </>
  );
};

export default TdsReturn;
