import React, { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { CheckCircleIcon, ShieldCheckIcon, XCircleIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { INDIA_API, INDIA_STATUS, INDIA_TONE, IndiaDoc, IndiaStatus, SELF_INVOICE_API, ti } from "./indiaEInvoice";
import IndiaPortalLogin from "./IndiaPortalLogin";
import SelfInvoiceDialog from "./SelfInvoiceDialog";

/** A vendor bill under reverse charge without its self-invoice (LEAD-20). */
interface NeededBill {
  billId: number;
  billNumber?: string | null;
  billDate: string;
  vendor?: string | null;
  amount: number;
  currency?: string | null;
  supplyType?: string | null;
  lastDay: string;
  late: boolean;
}


/** India's e-invoicing (TAX-4): the company's connection to the invoice registration portal and what isn't finished. */
const IndiaEInvoicing: React.FC = () => {
  const { access } = useContext(AuthContext);
  const admin = hasPermission(access, "INVOICE:ADMIN");
  const [status, setStatus] = useState<IndiaStatus | null>(null);
  const [docs, setDocs] = useState<IndiaDoc[]>([]);
  const [startDate, setStartDate] = useState(todayInput());
  const [busy, setBusy] = useState(false);
  // None at all for a role without the Purchase Invoices page
  const [needed, setNeeded] = useState<NeededBill[] | null>(null);
  const [selfInvoiceFor, setSelfInvoiceFor] = useState<{ id: number; number?: string | null; vendor?: string | null } | null>(null);

  const load = useCallback(async () => {
    try {
      const [account, unfinished, bills] = await Promise.all([axios.get<IndiaStatus>(`${INDIA_API}/account`), axios.get<IndiaDoc[]>(`${INDIA_API}/unfinished`),
        axios.get<NeededBill[]>(`${SELF_INVOICE_API}/needed`).catch((err) => {
          if (err?.response?.status === 403) return { data: null };
          throw err;
        })]);
      setStatus(account.data);
      if (account.data.startDate) setStartDate(account.data.startDate);
      setDocs(Array.isArray(unfinished.data) ? unfinished.data : []);
      setNeeded(Array.isArray(bills.data) ? bills.data : null);
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not load India e-invoicing")));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openSelfInvoice = async (id?: number) => {
    try {
      const { data } = await axios.get<{ billId: number; billNumber?: string | null; supplierName?: string | null }>(`${SELF_INVOICE_API}/${id}`);
      setSelfInvoiceFor({ id: data.billId, number: data.billNumber, vendor: data.supplierName });
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not load the self-invoice")));
    }
  };

  const connect = async () => {
    setBusy(true);
    try {
      const res = await axios.post<IndiaStatus>(`${INDIA_API}/account`, { startDate });
      setStatus(res.data);
      ToasterService.success(ti("Connected to the portal"));
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not connect to the portal")));
    } finally {
      setBusy(false);
    }
  };

  const card = "rounded-xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-[#191919]";
  const heading = "mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-gray-100";
  const gstinOk = status?.checks.find((check) => check.name === "GSTIN")?.ok ?? false;

  return (
    <>
      <PageMeta title={ti("India e-invoicing")} description="India e-invoicing (IRN)" />
      <PageBreadcrumb pageTitle={ti("India e-invoicing")} />
      <div className="w-full max-w-none space-y-4 py-4">
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-gray-800 dark:bg-[#191919] dark:text-gray-300">
          {ti("For GST companies in India: once connected, invoices to registered businesses, exports and SEZ supplies, and their credit notes, are sent to the invoice registration portal when issued, and get their IRN and signed QR code.")}
        </p>

        <section className={card}>
          <div className={heading}><ShieldCheckIcon className="h-5 w-5 text-cyan-600" /> {ti("Invoice registration portal")}</div>
          {!status ? <p className="text-sm text-slate-500">{ti("Loading…")}</p> : (
            <>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-slate-500">{ti("Connection")}</dt>
                  <dd className={`font-medium ${status.connected ? "text-emerald-700" : "text-amber-700"}`}>
                    {ti(status.connected ? "Connected" : "Not connected: no e-invoices are made")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{ti("Provider")}</dt>
                  <dd className="font-medium text-slate-800 dark:text-gray-100">
                    {status.mode === "mock" ? ti("Mock (local, nothing is sent outside; the IRN is not real)")
                      : status.mode === "nic" ? ti("The government's portals (NIC): e-invoices and e-way bills are real") : status.mode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">GSTIN</dt>
                  <dd className="text-slate-700 dark:text-gray-300">{status.gstin || "—"}</dd>
                </div>
              </dl>
              {admin && status.mode === "nic" ? (
                <IndiaPortalLogin status={status} startDate={startDate} setStartDate={setStartDate} ready={gstinOk} onStatus={setStatus} />
              ) : admin ? (
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <div className="w-52">
                    <FloatingInput type="date" label={ti("E-invoices from")} value={startDate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setStartDate(e.target.value)} />
                  </div>
                  <button type="button" onClick={connect} disabled={busy || !gstinOk || !startDate}
                    className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                    {ti(status.connected ? "Save start date" : "Connect")}
                  </button>
                </div>
              ) : <p className="mt-3 text-xs text-slate-500">{ti("Only a finance administrator can connect the portal.")}</p>}
            </>
          )}
        </section>

        {status && (
          <section className={card}>
            <div className={heading}>{ti("Company details for e-invoices")}</div>
            <ul className="space-y-1.5 text-sm">
              {status.checks.map((check) => (
                <li key={check.name} className="flex items-start gap-2">
                  {check.ok ? <CheckCircleIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" /> : <XCircleIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-rose-600" />}
                  <span>
                    <span className="font-medium text-slate-800 dark:text-gray-100">{ti(check.name)}</span>
                    <span className="text-slate-500"> — {check.ok ? check.message : ti(check.message)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {status && (
          <section className={card}>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              {Object.keys(INDIA_STATUS).map((key) => (
                <div key={key} className="rounded-lg border border-slate-100 px-3 py-2 dark:border-gray-800">
                  <dt className="text-xs text-slate-500">{ti(INDIA_STATUS[key])}</dt>
                  <dd className="text-lg font-semibold text-slate-800 dark:text-gray-100">{status.documents[key] ?? 0}</dd>
                </div>
              ))}
            </dl>
            <div className={`${heading} mt-4`}>{ti("Not finished")}</div>
            {docs.length === 0 ? <p className="text-sm text-slate-500">{ti("Nothing is waiting.")}</p> : (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-gray-800">
                {docs.map((doc) => (
                  <li key={doc.id} className="py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {doc.documentNumber} · {doc.documentDate ? dateLabel(doc.documentDate) : "—"} ·{" "}
                        <span className={`font-medium ${INDIA_TONE[doc.status] ?? ""}`}>{ti(INDIA_STATUS[doc.status] ?? doc.status)}</span>
                      </span>
                      {doc.documentType === "SELF_INVOICE" ? (
                        <button type="button" onClick={() => void openSelfInvoice(doc.sourceId)} className="text-xs font-medium text-cyan-700 hover:underline">{ti("Open self-invoice")}</button>
                      ) : <Link to={`/invoices?invoiceId=${doc.invoiceId}`} className="text-xs font-medium text-cyan-700 hover:underline">{ti("Open invoice")}</Link>}
                    </div>
                    {[...doc.problems, ...(doc.response ? [doc.response] : [])].map((text) => <p key={text} className="whitespace-pre-line text-xs text-amber-700">{text}</p>)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {status && needed && (
          <section className={card}>
            <div className={heading}>{ti("Bills that need a self-invoice")}</div>
            <p className="mb-2 text-xs text-slate-500">
              {ti("Under reverse charge you make the invoice when the supplier has no GSTIN, and for a service from abroad. From 1 January 2027 it needs an IRN too.")}
            </p>
            {needed.length === 0 ? <p className="text-sm text-slate-500">{ti("No bill is waiting.")}</p> : (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-gray-800">
                {needed.map((bill) => (
                  <li key={bill.billId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-slate-700 dark:text-gray-300">
                      <span className="font-medium">{bill.billNumber}</span> · {bill.vendor} · {dateLabel(bill.billDate)} · {money(bill.amount, bill.currency)}
                      <span className="block text-xs text-slate-500">
                        {ti(bill.supplyType === "RCMIMP" ? "Service from abroad" : "Supplier without a GSTIN")} ·{" "}
                        <span className={bill.late ? "font-medium text-rose-700" : ""}>{ti(bill.late ? "Last day was" : "Last day")} {dateLabel(bill.lastDay)}</span>
                      </span>
                    </span>
                    <button type="button" onClick={() => setSelfInvoiceFor({ id: bill.billId, number: bill.billNumber, vendor: bill.vendor })}
                      className="text-xs font-medium text-cyan-700 hover:underline">{ti("Make self-invoice")}</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      <SelfInvoiceDialog bill={selfInvoiceFor} onClose={() => setSelfInvoiceFor(null)} onChanged={() => void load()} />
    </>
  );
};

export default IndiaEInvoicing;
