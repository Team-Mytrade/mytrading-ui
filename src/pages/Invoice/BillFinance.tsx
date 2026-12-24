import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { CARD, CARD_TITLE, PRIMARY_BUTTON } from "../Payroll/hrmsUi";
import { dateLabel, money } from "./invoiceShared";
import type { BankAccount } from "./bankShared";
import BillFinanceForm from "./BillFinanceForm";
import BillFinanceDetail from "./BillFinanceDetail";
import { FINANCE_STATUS, HINT, TD, TH, nextRepayment, type BillFinanceRequest, type FinancePartner } from "./invoiceFinanceShared";
import { tx } from "./invoiceFinanceText";

/** Vendor bills and purchase order deposits a finance partner pays now and the company pays back later (LEAD-15 step 2). */
export default function BillFinance({ requests, partners, banks, rights, onAddPartner, onChanged }: {
  requests: BillFinanceRequest[] | null; partners: FinancePartner[] | null; banks: BankAccount[] | null;
  rights: { canCreate: boolean; canUpdate: boolean; canApprove: boolean }; onAddPartner: () => void; onChanged: () => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState<{ request: BillFinanceRequest | null } | null>(null);
  const usable = (partners ?? []).some((p) => p.active);

  return (
    <>
      {form && partners && (
        <BillFinanceForm key={form.request?.id ?? "new"} request={form.request} partners={partners} banks={banks} onClose={() => setForm(null)}
          onSaved={() => { setForm(null); onChanged(); }} />
      )}
      <div className={`${CARD} overflow-hidden`}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
          <h2 className={CARD_TITLE}>{tx("Vendor bills and deposits")}</h2>
          {rights.canCreate && !form && partners && (usable
            ? <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm({ request: null })}><Plus className="h-4 w-4" /> {tx("New request")}</button>
            : rights.canApprove ? <button type="button" className={PRIMARY_BUTTON} onClick={onAddPartner}>{tx("Add a finance partner first.")}</button>
              : <span className={HINT}>{tx("Ask a finance manager to add a finance partner first.")}</span>)}
        </div>
        {/* The opened request is as wide as what is visible, not as the table */}
        <div className="overflow-x-auto [container-type:inline-size]">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{tx("Request")}</th><th className={TH}>{tx("Status")}</th><th className={TH}>{tx("Vendor")}</th><th className={TH}>{tx("Partner")}</th>
                <th className={`${TH} text-end`}>{tx("Paid to the vendor")}</th><th className={`${TH} text-end`}>{tx("To pay back")}</th><th className={TH}>{tx("Next repayment")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {requests === null ? <tr><td className={TD} colSpan={7}>{tx("Loading…")}</td></tr>
                : requests.length === 0 ? <tr><td className={TD} colSpan={7}>{tx("No vendor has been paid by a finance partner yet.")}</td></tr>
                  : requests.map((r) => {
                    const next = nextRepayment(r);
                    return (
                      <Fragment key={r.id}>
                        <tr>
                          <td className={TD}>
                            <button type="button" className="flex items-center gap-1 whitespace-nowrap font-semibold text-cyan-700 hover:underline dark:text-cyan-300" aria-expanded={open === r.id}
                              onClick={() => setOpen(open === r.id ? null : r.id)}>
                              {open === r.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}{r.requestNumber}
                            </button>
                            {r.paidOn && <span className={`block ps-5 ${HINT}`}>{dateLabel(r.paidOn)}</span>}
                          </td>
                          <td className={TD}>
                            <span className={`rounded px-2 py-0.5 text-xs font-semibold ${FINANCE_STATUS[r.status]?.tone ?? ""}`}>{tx(r.status === "FUNDED" ? "Paid" : FINANCE_STATUS[r.status]?.label ?? r.status)}</span>
                            {r.overLimit && <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">{tx("Over the partner's limit")}</span>}
                          </td>
                          <td className={`${TD} min-w-36`}>{r.vendorName}
                            <span className={`block ${HINT}`}>{r.purpose === "DEPOSIT" ? `${tx("Deposit")}${r.poNumber ? ` · ${r.poNumber}` : ""}` : r.bills.map((b) => b.billNumber).join(", ")}</span>
                          </td>
                          <td className={`${TD} min-w-32`}>{r.partnerName}</td>
                          <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{money(Number(r.total) - Number(r.tax), r.currency)}<span className={`block ${HINT}`}>{tx("Fee")} {money(r.feeAmount, r.currency)}</span></td>
                          <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{Number(r.owed) === 0 ? "—" : money(r.owed, r.currency)}</td>
                          <td className={`${TD} whitespace-nowrap`}>
                            {!next ? "—" : <>{dateLabel(next.dueDate)}<span className={`block text-xs ${next.late ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-gray-400"}`}>{next.late ? `${tx("Overdue")} · ` : ""}{money(next.left, r.currency)}</span></>}
                          </td>
                        </tr>
                        {open === r.id && (
                          <tr><td colSpan={7} className="p-0">
                            <BillFinanceDetail request={r} banks={banks} canChange={rights.canCreate || rights.canUpdate} canApprove={rights.canApprove} onEdit={() => setForm({ request: r })} onChanged={onChanged} />
                          </td></tr>
                        )}
                      </Fragment>
                    );
                  })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}