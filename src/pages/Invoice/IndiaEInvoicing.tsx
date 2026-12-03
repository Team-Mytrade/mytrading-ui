import React, { useContext, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { CheckCircleIcon, ShieldCheckIcon, XCircleIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { apiError, dateLabel, todayInput } from "./invoiceShared";
import { INDIA_API, INDIA_STATUS, INDIA_TONE, IndiaDoc, ti } from "./indiaEInvoice";

interface Status {
  connected: boolean;
  mode: string;
  gstin?: string | null;
  startDate?: string | null;
  checks: { name: string; ok: boolean; message: string }[];
  documents: Record<string, number>;
}

/** India's e-invoicing (TAX-4): the company's connection to the invoice registration portal and what isn't finished. */
const IndiaEInvoicing: React.FC = () => {
  const { access } = useContext(AuthContext);
  const admin = hasPermission(access, "INVOICE:ADMIN");
  const [status, setStatus] = useState<Status | null>(null);
  const [docs, setDocs] = useState<IndiaDoc[]>([]);
  const [startDate, setStartDate] = useState(todayInput());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [account, unfinished] = await Promise.all([axios.get<Status>(`${INDIA_API}/account`), axios.get<IndiaDoc[]>(`${INDIA_API}/unfinished`)]);
        setStatus(account.data);
        if (account.data.startDate) setStartDate(account.data.startDate);
        setDocs(Array.isArray(unfinished.data) ? unfinished.data : []);
      } catch (err) {
        ToasterService.error(apiError(err, ti("Could not load India e-invoicing")));
      }
    })();
  }, []);

  const connect = async () => {
    setBusy(true);
    try {
      const res = await axios.post<Status>(`${INDIA_API}/account`, { startDate });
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
                    {status.mode === "mock" ? ti("Mock (local, nothing is sent outside; the IRN is not real)") : status.mode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">GSTIN</dt>
                  <dd className="text-slate-700 dark:text-gray-300">{status.gstin || "—"}</dd>
                </div>
              </dl>
              {admin ? (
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
                      <Link to={`/invoices?invoiceId=${doc.invoiceId}`} className="text-xs font-medium text-cyan-700 hover:underline">{ti("Open invoice")}</Link>
                    </div>
                    {[...doc.problems, ...(doc.response ? [doc.response] : [])].map((text) => <p key={text} className="whitespace-pre-line text-xs text-amber-700">{text}</p>)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
};

export default IndiaEInvoicing;
