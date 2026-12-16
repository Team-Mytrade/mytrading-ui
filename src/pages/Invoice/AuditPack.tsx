import { useState } from "react";
import axios from "axios";
import { CheckCircle2, Download, FileSpreadsheet } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { INVOICE_API, apiError, dateLabel, saveBlob } from "./invoiceShared";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { periodFor, type PeriodPreset } from "../../company/periods";
import { t } from "../../i18n/i18n";

const INPUT =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

const PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: "last-month", label: "Last month" },
  { value: "last-quarter", label: "Last quarter" },
  { value: "last-year", label: "Last year" },
  { value: "this-year", label: "This year" },
];

/** What the workbook holds, sheet by sheet (LEAD-22 step 1). */
const SHEETS: { name: string; meaning: string }[] = [
  { name: "Cover", meaning: "Company, tax number, period, who prepared it and when, how far the books are locked, totals" },
  { name: "General ledger", meaning: "Every journal line of the period with its entry, source document and account" },
  { name: "Trial balance", meaning: "Opening, period and closing debit and credit of every account" },
  { name: "Sales invoices", meaning: "Issued invoices with VAT, payment status and their e-invoice status (ZATCA, UAE or India)" },
  { name: "Credit notes", meaning: "Credit notes with their invoice, reason, VAT and e-invoice status" },
  { name: "Purchase bills", meaning: "Vendor bills with taxable value, input VAT and reverse charge" },
  { name: "VAT return", meaning: "The return's boxes for each VAT period in the range" },
];

/** A failed blob request carries its error as a blob: read the message out of it. */
const blobError = async (err: any, fallback: string) => {
  const data = err?.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text());
      return apiError({ response: { ...err.response, data: body } }, fallback);
    } catch {
      return fallback;
    }
  }
  return apiError(err, fallback);
};

/**
 * Audit-ready pack (LEAD-22): for an FTA / ZATCA audit or the external auditor, the period's books and documents in
 * one workbook, so nobody exports a dozen reports by hand.
 */
export default function AuditPack() {
  const start = periodFor("last-quarter");
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ from: string; to: string; counts: [string, number][] } | null>(null);

  const pick = (preset: PeriodPreset) => {
    const p = periodFor(preset);
    setFrom(p.from);
    setTo(p.to);
  };

  const download = async () => {
    setBusy(true);
    try {
      const res = await axios.get(`${INVOICE_API}/audit-pack`, { params: { from, to }, responseType: "blob" });
      saveBlob(res.data, `audit-pack-${from}-to-${to}.xlsx`);
      const header = String(res.headers["x-audit-pack-counts"] ?? "");
      const counts = header.split(";").filter(Boolean).map((part) => {
        const [name, value] = part.split("=");
        return [name, Number(value)] as [string, number];
      });
      setMade({ from, to, counts });
      ToasterService.success(t("Audit pack downloaded"));
    } catch (err) {
      ToasterService.error(await blobError(err, "Could not make the audit pack"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageMeta title={t("Audit Pack")} description="The period's books and documents in one workbook for the auditor" />
      <PageBreadcrumb pageTitle="Audit Pack" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} space-y-3 p-4`}>
          <div>
            <h2 className={CARD_TITLE}>{t("Audit-ready pack")}</h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t("For a tax audit or your auditor: the period's ledger, trial balance, invoices, credit notes, bills and VAT workings in one Excel workbook.")}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
              {t("From")}
              <input type="date" className={`${INPUT} mt-1 block`} value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
              {t("To")}
              <input type="date" className={`${INPUT} mt-1 block`} value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            {PRESETS.map((p) => (
              <button key={p.value} type="button" className={SECONDARY_BUTTON} onClick={() => pick(p.value)}>{t(p.label)}</button>
            ))}
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !from || !to} onClick={() => void download()}>
              <Download className="h-4 w-4" /> {busy ? t("Preparing…") : t("Download the pack")}
            </button>
          </div>
          <p className="text-xs text-slate-500">{t("At most a year at a time. Lock the period first so the figures can't change after you send them.")}</p>
        </div>

        {made && (
          <div className={`${CARD} p-4`} data-made>
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {t("Pack for {from} to {to} downloaded", { from: dateLabel(made.from), to: dateLabel(made.to) })}
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {made.counts.map(([name, value]) => (
                <div key={name} className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-gray-800">
                  <div className="text-slate-500">{t(name)}</div>
                  <div className="text-base font-semibold text-slate-800 dark:text-white">{value}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className={`${CARD} p-4`}>
          <h3 className={CARD_TITLE}>{t("What is in it")}</h3>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
            {SHEETS.map((sheet) => (
              <li key={sheet.name} className="flex items-start gap-3 py-2">
                <FileSpreadsheet className="mt-0.5 h-4 w-4 text-emerald-600" />
                <div>
                  <div className="text-sm font-semibold text-slate-800 dark:text-white">{t(sheet.name)}</div>
                  <div className="text-xs text-slate-500 dark:text-gray-400">{t(sheet.meaning)}</div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">{t("Drafts are left out; cancelled documents are listed with their status. Each download is kept in the audit log.")}</p>
        </div>
      </div>
    </>
  );
}
