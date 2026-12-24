import { Fragment, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money } from "./invoiceShared";
import { FINANCE_API, HINT, TD, TH, type FinancePartner } from "./invoiceFinanceShared";
import { APPLICATION_STATUS as STATUS, BANK_APPLICATION_API, KIND_LABEL, type ApplicationKind, type BankApplication } from "./bankApplicationShared";
import BankApplicationForm from "./BankApplicationForm";
import BankApplicationDetail from "./BankApplicationDetail";
import { tx } from "./bankApplicationText";

type FormState = { application: BankApplication | null; kind: ApplicationKind; orderId?: string; shipmentId?: string };

/**
 * Finance → Bank Applications (LEAD-25 step 3, backlog 10.22): asking a bank for a letter of credit for an order, or for
 * a loan against a shipment. What the bank approves becomes a draft LC or a draft request under Invoice Finance.
 */
export default function BankApplications() {
  const [params, setParams] = useSearchParams();
  const { canCreate, canUpdate, canApprove } = usePermissions("INVOICE");
  const [rows, setRows] = useState<BankApplication[] | null>(null);
  const [banks, setBanks] = useState<FinancePartner[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState<FormState | null>(null);

  const load = useCallback(() => {
    axios.get<BankApplication[]>(BANK_APPLICATION_API).then((r) => setRows(Array.isArray(r.data) ? r.data : [])).catch((err) => {
      setRows((was) => was ?? []);
      ToasterService.error(tx("Bank applications could not be loaded"), apiError(err, ""));
    });
  }, []);
  useEffect(() => {
    load();
    axios.get<FinancePartner[]>(`${FINANCE_API}/partners`).then((r) => setBanks(Array.isArray(r.data) ? r.data : [])).catch(() => setBanks([]));
  }, [load]);

  // ?po= and ?shipment= start one from the order's LC form and from the shipment
  const po = params.get("po");
  const shipment = params.get("shipment");
  useEffect(() => {
    if (!po && !shipment) return;
    if (canCreate) setForm(po ? { application: null, kind: "LC", orderId: po } : { application: null, kind: "LOAN", shipmentId: shipment ?? "" });
    setParams({}, { replace: true });
  }, [po, shipment, canCreate, setParams]);

  const saved = (a: BankApplication) => {
    setForm(null);
    setOpen(a.id);
    load();
  };

  return (
    <>
      <PageMeta title={tx("Bank Applications")} description="Applications to a bank for letters of credit and import loans" />
      <PageBreadcrumb pageTitle="Bank Applications" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
          {tx("Ask a bank for a letter of credit for a purchase order, or for a loan against a shipment. A finance manager approves the application before it leaves the company. What the bank approves becomes a draft letter of credit, or a draft request under Invoice Finance; nothing is booked before that.")}
        </div>

        {form && banks && (
          <BankApplicationForm key={form.application?.id ?? `${form.kind}-${form.orderId ?? ""}-${form.shipmentId ?? ""}`} application={form.application} kind={form.kind}
            orderId={form.orderId} shipmentId={form.shipmentId} banks={banks} onClose={() => setForm(null)} onSaved={saved} />
        )}

        <div className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h2 className={CARD_TITLE}>{tx("Applications")}</h2>
            {canCreate && !form && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm({ application: null, kind: "LC" })}><Plus className="h-4 w-4" /> {tx("Letter of credit")}</button>
                <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm({ application: null, kind: "LOAN" })}><Plus className="h-4 w-4" /> {tx("Import loan")}</button>
              </div>
            )}
          </div>
          <div className="overflow-x-auto [container-type:inline-size]">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr>
                  <th className={TH}>{tx("Application")}</th><th className={TH}>{tx("Status")}</th><th className={TH}>{tx("Bank")}</th><th className={TH}>{tx("Vendor")}</th>
                  <th className={TH}>{tx("Order / shipment")}</th><th className={`${TH} text-end`}>{tx("Amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {rows === null ? <tr><td className={TD} colSpan={6}>{tx("Loading…")}</td></tr>
                  : rows.length === 0 ? <tr><td className={TD} colSpan={6}>{tx("No bank has been asked for anything yet.")}</td></tr>
                    : rows.map((a) => (
                      <Fragment key={a.id}>
                        <tr>
                          <td className={TD}>
                            <button type="button" className="flex items-center gap-1 whitespace-nowrap font-semibold text-cyan-700 hover:underline dark:text-cyan-300" aria-expanded={open === a.id}
                              onClick={() => setOpen(open === a.id ? null : a.id)}>
                              {open === a.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}{a.number}
                            </button>
                            <span className={`block ps-5 ${HINT}`}>{tx(KIND_LABEL[a.kind])}</span>
                          </td>
                          <td className={TD}>
                            <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${STATUS[a.status]?.tone ?? ""}`}>{tx(STATUS[a.status]?.label ?? a.status)}</span>
                            {a.status === "APPROVED" && a.offer?.validUntil && <span className={`mt-1 block ${HINT}`}>{tx("Until {date}", { date: dateLabel(a.offer.validUntil) })}</span>}
                          </td>
                          <td className={`${TD} min-w-32`}>{a.bankName}</td>
                          <td className={`${TD} min-w-32`}>{a.vendorName}</td>
                          <td className={`${TD} whitespace-nowrap`}>{a.shipmentNumber ?? a.poNumber}{a.shipmentNumber && a.poNumber && <span className={`block ${HINT}`}>{a.poNumber}</span>}</td>
                          <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{money(a.amount, a.currency)}</td>
                        </tr>
                        {open === a.id && (
                          <tr><td colSpan={6} className="p-0">
                            <BankApplicationDetail application={a} canChange={canCreate || canUpdate} canApprove={canApprove}
                              onEdit={() => { setForm({ application: a, kind: a.kind }); window.scrollTo({ top: 0, behavior: "smooth" }); }} onChanged={load} />
                          </td></tr>
                        )}
                      </Fragment>
                    ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}