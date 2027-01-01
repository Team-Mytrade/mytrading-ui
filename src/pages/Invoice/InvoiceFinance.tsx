import { Fragment, useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money } from "./invoiceShared";
import { useBankAccounts } from "./bankShared";
import FinancePartners from "./FinancePartners";
import BillFinance from "./BillFinance";
import FinanceCosts from "./FinanceCosts";
import FinanceRequestForm from "./FinanceRequestForm";
import FinanceRequestDetail from "./FinanceRequestDetail";
import { FINANCE_API, FINANCE_STATUS as STATUS, HINT, TD, TH, type BillFinanceRequest, type FinancePartner, type FinanceRequest } from "./invoiceFinanceShared";
import { tx } from "./invoiceFinanceText";

// Finance → Invoice Finance (LEAD-15, backlog 10.21): customer invoices a bank or factoring company pays early (step 1), and
// vendor bills and deposits it pays for the company, with what all of it costs (step 2).

type Tab = "requests" | "bills" | "costs" | "partners";
const TABS: { key: Tab; label: string }[] = [
  { key: "requests", label: "Customer invoices" }, { key: "bills", label: "Vendor bills and deposits" }, { key: "costs", label: "Cost and limits" }, { key: "partners", label: "Finance partners" },
];

export default function InvoiceFinance() {
  const rights = usePermissions("INVOICE");
  const { canCreate, canUpdate, canApprove } = rights;
  const banks = useBankAccounts();
  const [tab, setTab] = useState<Tab>("requests");
  const [requests, setRequests] = useState<FinanceRequest[] | null>(null);
  const [bills, setBills] = useState<BillFinanceRequest[] | null>(null);
  const [partners, setPartners] = useState<FinancePartner[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState<{ request: FinanceRequest | null } | null>(null);

  const load = useCallback(() => {
    Promise.all([axios.get<FinanceRequest[]>(`${FINANCE_API}/requests`), axios.get<FinancePartner[]>(`${FINANCE_API}/partners`),
      axios.get<BillFinanceRequest[]>(`${FINANCE_API}/bills/requests`)])
      .then(([r, p, b]) => {
        setBills(Array.isArray(b.data) ? b.data : []);
        setRequests(Array.isArray(r.data) ? r.data : []);
        setPartners(Array.isArray(p.data) ? p.data : []);
      })
      .catch((err) => {
        setRequests((was) => was ?? []);
        setBills((was) => was ?? []);
        setPartners((was) => was ?? []);
        ToasterService.error(tx("Invoice finance could not be loaded"), apiError(err, ""));
      });
  }, []);
  useEffect(load, [load]);

  // By currency: amounts of different currencies aren't added up
  const totals = (key: "owed" | "due") => {
    const by = new Map<string, number>();
    const add = (currency: string, amount: number) => { if (amount !== 0) by.set(currency, (by.get(currency) ?? 0) + amount); };
    (requests ?? []).filter((r) => r.status === "FUNDED").forEach((r) => add(r.currency, Number(r[key])));
    if (key === "owed") (bills ?? []).filter((r) => r.status === "FUNDED").forEach((r) => add(r.currency, Number(r.owed)));
    return [...by].map(([currency, amount]) => money(amount, currency)).join(" + ") || "—";
  };
  const usable = (partners ?? []).some((p) => p.active);

  return (
    <>
      <PageMeta title={tx("Invoice Finance")} description="Customer invoices paid early and vendors paid by a finance partner" />
      <PageBreadcrumb pageTitle="Invoice Finance" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
          {tx("A finance partner (a bank or factoring company) pays your customers' invoices early, or pays a vendor for you and is paid back later, for a fee. Record here what you agreed with it: the money, the fee and what is owed are booked for you. Nothing goes to the partner until a finance manager has approved it.")}
          <div className="mt-2 flex flex-wrap gap-x-8 gap-y-1">
            <span>{tx("Owed to partners")}: <strong>{totals("owed")}</strong></span>
            <span>{tx("Due from partners")}: <strong>{totals("due")}</strong></span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map((k) => (
            <button key={k.key} type="button" role="tab" aria-selected={tab === k.key} onClick={() => setTab(k.key)}
              className={`filter-button rounded-lg px-4 py-2 text-sm font-semibold ${tab === k.key ? "bg-cyan-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50 dark:bg-[#272727] dark:text-gray-300"}`}>
              {tx(k.label)}
            </button>
          ))}
        </div>

        {tab === "partners" ? <FinancePartners partners={partners} banks={banks} canChange={canApprove} onSaved={load} />
          : tab === "bills" ? <BillFinance requests={bills} partners={partners} banks={banks} rights={rights} onAddPartner={() => setTab("partners")} onChanged={load} />
          : tab === "costs" ? <FinanceCosts /> : (
          <>
            {form && partners && (
              <FinanceRequestForm key={form.request?.id ?? "new"} request={form.request} partners={partners} banks={banks} onClose={() => setForm(null)}
                onSaved={() => { setForm(null); load(); }} />
            )}
            <div className={`${CARD} overflow-hidden`}>
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
                <h2 className={CARD_TITLE}>{tx("Customer invoices")}</h2>
                {canCreate && !form && partners && (usable
                  ? <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm({ request: null })}><Plus className="h-4 w-4" /> {tx("New request")}</button>
                  : canApprove ? <button type="button" className={PRIMARY_BUTTON} onClick={() => setTab("partners")}>{tx("Add a finance partner first.")}</button>
                    : <span className={HINT}>{tx("Ask a finance manager to add a finance partner first.")}</span>)}
              </div>
              {/* The opened request is as wide as what is visible, not as the table */}
              <div className="overflow-x-auto [container-type:inline-size]">
                <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                  <thead className="bg-slate-50 dark:bg-[#222222]">
                    <tr>
                      <th className={TH}>{tx("Request")}</th><th className={TH}>{tx("Status")}</th><th className={TH}>{tx("Partner")}</th><th className={`${TH} text-end`}>{tx("Invoices")}</th>
                      <th className={`${TH} text-end`}>{tx("Advance")}</th><th className={`${TH} text-end`}>{tx("Owed to partner")}</th><th className={`${TH} text-end`}>{tx("Due from partner")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                    {requests === null ? <tr><td className={TD} colSpan={7}>{tx("Loading…")}</td></tr>
                      : requests.length === 0 ? <tr><td className={TD} colSpan={7}>{tx("No invoices have been financed yet.")}</td></tr>
                        : requests.map((r) => (
                          <Fragment key={r.id}>
                            <tr>
                              <td className={TD}>
                                <button type="button" className="flex items-center gap-1 whitespace-nowrap font-semibold text-cyan-700 hover:underline dark:text-cyan-300" aria-expanded={open === r.id}
                                  onClick={() => setOpen(open === r.id ? null : r.id)}>
                                  {open === r.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}{r.requestNumber}
                                </button>
                                {r.fundedOn && <span className={`block ps-5 ${HINT}`}>{dateLabel(r.fundedOn)}</span>}
                              </td>
                              <td className={TD}>
                                <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS[r.status]?.tone ?? ""}`}>{tx(STATUS[r.status]?.label ?? r.status)}</span>
                                {r.overLimit && <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">{tx("Over the partner's limit")}</span>}
                              </td>
                              <td className={`${TD} min-w-36`}>{r.partnerName}<span className={`block ${HINT}`}>{tx(r.recourse ? "With recourse" : "Without recourse")} · {tx(r.partnerCollects ? "Partner collects" : "You collect")}</span></td>
                              <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{money(r.total, r.currency)}<span className={`block ${HINT}`}>{r.invoices.length}</span></td>
                              <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{money(r.advanceAmount, r.currency)}<span className={`block ${HINT}`}>{tx("Fee")} {money(r.feeAmount, r.currency)}</span></td>
                              <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{Number(r.owed) === 0 ? "—" : money(r.owed, r.currency)}</td>
                              <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{Number(r.due) === 0 ? "—" : money(r.due, r.currency)}</td>
                            </tr>
                            {open === r.id && (
                              <tr><td colSpan={7} className="p-0">
                                <FinanceRequestDetail request={r} banks={banks} canChange={canCreate || canUpdate} canApprove={canApprove} onEdit={() => setForm({ request: r })} onChanged={load} />
                              </td></tr>
                            )}
                          </Fragment>
                        ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
