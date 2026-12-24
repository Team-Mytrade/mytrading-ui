import { useEffect, useState } from "react";
import axios from "axios";
import { formatDate, formatMonth } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE } from "./hrmsUi";
import { ENTRY_LABEL, EmployeeLoan, MY_LOANS_API, QUIET, STATUS_CHIP, TYPE_LABEL, loanMoney } from "./loans";

/** My Salary: the employee's own loans and advances, what is still owed and what the next salaries take. Nothing without one. */
export default function MyLoansCard() {
  const [loans, setLoans] = useState<EmployeeLoan[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    // The salary page still works without it
    axios.get<EmployeeLoan[]>(MY_LOANS_API, QUIET).then((r) => setLoans(Array.isArray(r.data) ? r.data : []), () => setLoans([]));
  }, []);

  if (loans.length === 0) return null;
  return (
    <section className={`${CARD} mb-4 p-4`}>
      <h3 className={`${CARD_TITLE} mb-2`}>{t("My loans and advances")}</h3>
      <ul className="divide-y divide-slate-100 dark:divide-gray-800">
        {loans.map((loan) => {
          const money = (amount: number | null) => <span dir="ltr" className="tabular-nums">{loanMoney(amount, loan.currency)}</span>;
          const share = Number(loan.amount) > 0 ? Math.min(100, Math.round((Number(loan.repaid) / Number(loan.amount)) * 100)) : 0;
          return (
            <li key={loan.id} className="py-2 text-xs text-slate-600 dark:text-gray-300">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {t(TYPE_LABEL[loan.type])} · {formatDate(loan.givenOn)}{loan.reason ? ` · ${loan.reason}` : ""}
                </span>
                {loan.status === "ACTIVE"
                  ? <span>{t("Still owed")}: <b className="text-slate-900 dark:text-white">{money(loan.balance)}</b></span>
                  : <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_CHIP[loan.status].className}`}>{t(STATUS_CHIP[loan.status].label)}</span>}
              </div>
              <div className="my-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-gray-800" role="img" aria-label={`${t("Repaid")} ${share}%`}>
                <div className="h-full rounded-full bg-cyan-500" style={{ width: `${share}%` }} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{t("Repaid")} {money(loan.repaid)} {t("of")} {money(loan.amount)}</span>
                {loan.nextMonth && (
                  <span>{t("Next instalment")}: {money(loan.nextAmount)} · {formatMonth(loan.nextMonth)} ({t("last")}: {formatMonth(loan.lastMonth)})</span>
                )}
                <button type="button" aria-expanded={openId === loan.id} onClick={() => setOpenId(openId === loan.id ? null : loan.id)}
                  className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
                  {t(openId === loan.id ? "Hide details" : "Show details")}
                </button>
              </div>
              {openId === loan.id && (
                <table className="mt-2 w-full max-w-md">
                  <tbody>
                    {(loan.entries ?? []).map((entry) => (
                      <tr key={entry.id} className="border-t border-slate-100 dark:border-gray-800">
                        <td className="py-1">{t(ENTRY_LABEL[entry.kind])}{entry.month ? ` · ${formatMonth(entry.month)}` : ""}</td>
                        <td className="py-1">{formatDate(entry.date)}</td>
                        <td className="py-1 text-end">{money(entry.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
