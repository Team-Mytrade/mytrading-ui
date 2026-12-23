import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { CARD, CARD_TITLE } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money } from "./invoiceShared";
import { FINANCE_API, HINT, INPUT, LABEL, TD, TH } from "./invoiceFinanceShared";
import { tx } from "./invoiceFinanceText";

interface PartnerCost {
  partnerId: number; partnerName: string; limit: number | null; used: number; free: number | null; overdue: number; dueSoon: number; nextDue: string | null;
  requests: number; amount: number; fees: number; yearlyRate: number | null;
}
interface RequestCost { id: number; requestNumber: string; purpose: string; partnerName: string; paidOn: string; status: string; amount: number; fees: number; days: number | null; yearlyRate: number | null }
interface Costs { from: string; to: string; currency: string; amount: number; fees: number; yearlyRate: number | null; partners: PartnerCost[]; requests: RequestCost[] }

const rate = (value: number | null) => (value === null ? "—" : `${Number(value)} %`);
const NUMBER = `${TD} whitespace-nowrap text-end tabular-nums`;

/** What finance partners cost, as a yearly rate, and how much of their limits is used (LEAD-15 step 2). */
export default function FinanceCosts() {
  const [period, setPeriod] = useState({ from: "", to: "" });
  const [costs, setCosts] = useState<Costs | null>(null);

  const load = useCallback(() => {
    axios.get<Costs>(`${FINANCE_API}/costs`, { params: { ...(period.from ? { from: period.from } : {}), ...(period.to ? { to: period.to } : {}) } })
      .then((r) => setCosts(r.data && Array.isArray(r.data.partners) ? r.data : null))
      .catch((err) => ToasterService.error(tx("Invoice finance could not be loaded"), apiError(err, "")));
  }, [period]);
  useEffect(load, [load]);
  const cash = (value: number) => money(value, costs?.currency);

  if (!costs) return <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>{tx("Loading…")}</div>;
  return (
    <>
      <div className={`${CARD} overflow-hidden`}>
        <div className="border-b border-slate-100 px-4 py-3 dark:border-gray-800">
          <h2 className={CARD_TITLE}>{tx("Limits and what is due")}</h2>
          <p className={HINT}>{tx("As of today, in {currency}. Repayments are those of vendor bills and deposits.", { currency: costs.currency })}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
              <th className={TH}>{tx("Partner")}</th><th className={`${TH} text-end`}>{tx("Limit")}</th><th className={`${TH} text-end`}>{tx("Used")}</th><th className={`${TH} text-end`}>{tx("Free")}</th>
              <th className={`${TH} text-end`}>{tx("Overdue")}</th><th className={`${TH} text-end`}>{tx("Due in 30 days")}</th><th className={TH}>{tx("Next repayment")}</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {costs.partners.length === 0 ? <tr><td className={TD} colSpan={7}>{tx("No finance partners yet.")}</td></tr> : costs.partners.map((p) => (
                <tr key={p.partnerId}>
                  <td className={`${TD} min-w-36 font-semibold`}>{p.partnerName}</td>
                  <td className={NUMBER}>{p.limit === null ? "—" : cash(p.limit)}</td><td className={NUMBER}>{cash(p.used)}</td>
                  <td className={`${NUMBER} ${Number(p.free) < 0 ? "!text-rose-600 dark:!text-rose-400" : ""}`}>{p.free === null ? "—" : cash(p.free)}</td>
                  <td className={`${NUMBER} ${Number(p.overdue) > 0 ? "!text-rose-600 dark:!text-rose-400" : ""}`}>{Number(p.overdue) === 0 ? "—" : cash(p.overdue)}</td>
                  <td className={NUMBER}>{Number(p.dueSoon) === 0 ? "—" : cash(p.dueSoon)}</td><td className={`${TD} whitespace-nowrap`}>{p.nextDue ? dateLabel(p.nextDue) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`${CARD} overflow-hidden`}>
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
          <div>
            <h2 className={CARD_TITLE}>{tx("What it cost")}</h2>
            <p className={HINT}>{tx("Requests paid from {from} to {to}.", { from: dateLabel(costs.from), to: dateLabel(costs.to) })}</p>
            <p className="mt-1 text-sm text-slate-700 dark:text-gray-200">{tx("Money received or paid for you")}: <strong>{cash(costs.amount)}</strong> · {tx("Fees")}: <strong>{cash(costs.fees)}</strong> · {tx("Yearly rate")}: <strong>{rate(costs.yearlyRate)}</strong></p>
          </div>
          <div className="flex gap-2">
            <label><span className={LABEL}>{tx("From")}</span><input type="date" className={INPUT} value={period.from || costs.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} /></label>
            <label><span className={LABEL}>{tx("To")}</span><input type="date" className={INPUT} value={period.to || costs.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} /></label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
              <th className={TH}>{tx("Request")}</th><th className={TH}>{tx("Partner")}</th><th className={TH}>{tx("Date")}</th><th className={`${TH} text-end`}>{tx("Amount")}</th>
              <th className={`${TH} text-end`}>{tx("Fees")}</th><th className={`${TH} text-end`}>{tx("Days")}</th><th className={`${TH} text-end`}>{tx("Yearly rate")}</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {costs.requests.length === 0 ? <tr><td className={TD} colSpan={7}>{tx("Nothing was financed in this period.")}</td></tr> : (<>
                {costs.requests.map((r) => (
                  <tr key={r.id}>
                    <td className={`${TD} whitespace-nowrap font-semibold`}>{r.requestNumber}<span className={`block font-normal ${HINT}`}>{tx(r.purpose === "INVOICES" ? "Customer invoices" : r.purpose === "BILLS" ? "Vendor bills" : "Deposit")}</span></td>
                    <td className={`${TD} min-w-32`}>{r.partnerName}</td><td className={`${TD} whitespace-nowrap`}>{dateLabel(r.paidOn)}</td>
                    <td className={NUMBER}>{cash(r.amount)}</td><td className={NUMBER}>{cash(r.fees)}</td><td className={NUMBER}>{r.days ?? "—"}</td><td className={`${NUMBER} font-semibold`}>{rate(r.yearlyRate)}</td>
                  </tr>
                ))}
                {costs.partners.length > 1 && costs.partners.filter((p) => p.requests > 0).map((p) => (
                  <tr key={`total-${p.partnerId}`} className="bg-slate-50 dark:bg-[#222222]">
                    <td className={`${TD} font-semibold`} colSpan={3}>{tx("Total")} · {p.partnerName}</td>
                    <td className={NUMBER}>{cash(p.amount)}</td><td className={NUMBER}>{cash(p.fees)}</td><td className={NUMBER} /><td className={`${NUMBER} font-semibold`}>{rate(p.yearlyRate)}</td>
                  </tr>
                ))}
              </>)}
            </tbody>
          </table>
        </div>
        <p className={`px-4 py-3 ${HINT}`}>{tx("Yearly rate: the fees on the money that is out, for as long as it is out, as if for a whole year. Days still to come count as planned.")}</p>
      </div>
    </>
  );
}