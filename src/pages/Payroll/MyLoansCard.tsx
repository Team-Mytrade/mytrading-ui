import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatMonth } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE, TOOL_BUTTON } from "./hrmsUi";
import AskForLoanDialog from "./AskForLoanDialog";
import { RequestTerms } from "./LoanDialogs";
import {
  ENTRY_LABEL, EmployeeLoan, LoanRequest, MY_LOANS_API, MY_LOAN_REQUESTS_API, MyLoanRequests, QUIET, REQUEST_CHIP, STATUS_CHIP, TYPE_LABEL, loanMoney,
} from "./loans";

const NOTHING: MyLoanRequests = { canAskFor: [], limits: null, requests: [] };

/**
 * My Salary: the employee's own loans and advances, what is still owed and what the next salaries take; and what they
 * asked for, where the company takes requests. Nothing without any of it.
 */
export default function MyLoansCard() {
  const [loans, setLoans] = useState<EmployeeLoan[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [asked, setAsked] = useState(NOTHING);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    // The salary page still works without them
    axios.get<EmployeeLoan[]>(MY_LOANS_API, QUIET).then((r) => setLoans(Array.isArray(r.data) ? r.data : []), () => setLoans([]));
    axios.get<MyLoanRequests>(MY_LOAN_REQUESTS_API, QUIET).then((r) => setAsked(r.data?.canAskFor ? r.data : NOTHING), () => setAsked(NOTHING));
  }, []);
  useEffect(load, [load]);

  const takeBack = async (request: LoanRequest) => {
    setBusy(true);
    try {
      await axios.post(`${MY_LOAN_REQUESTS_API}/${request.id}/withdraw`, null, QUIET);
      ToasterService.success(t("Request taken back"));
    } catch (e) {
      ToasterService.error(apiError(e, "The request was not taken back"));
    } finally {
      setBusy(false);
      load();
    }
  };

  // An approved request is shown as the loan it became
  const requests = asked.requests.filter((request) => request.status !== "APPROVED");
  const waiting = requests.some((request) => request.status === "WAITING");
  const canAsk = asked.canAskFor.length > 0 && asked.limits != null;
  if (loans.length === 0 && requests.length === 0 && !canAsk) return null;
  return (
    <section className={`${CARD} mb-4 p-4`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className={CARD_TITLE}>{t("My loans and advances")}</h3>
        {canAsk && !waiting && (
          <button type="button" className={TOOL_BUTTON} onClick={() => setAsking(true)}>
            {t(asked.canAskFor.length > 1 ? "Ask for a loan or advance" : asked.canAskFor[0] === "LOAN" ? "Ask for a loan" : "Ask for a salary advance")}
          </button>
        )}
      </div>
      {loans.length === 0 && requests.length === 0 && <p className="text-xs text-slate-500 dark:text-gray-400">{t("You have no loan or salary advance.")}</p>}
      {requests.length > 0 && (
        <ul className="divide-y divide-slate-100 dark:divide-gray-800">
          {requests.map((request) => (
            <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs text-slate-600 dark:text-gray-300">
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">{t("Asked for")}: {t(TYPE_LABEL[request.type])} · {formatDate(request.askedOn)}</span>
                <p><RequestTerms request={request} /></p>
                {request.answer && <p>{t("HR's answer")}: {request.answer}</p>}
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${REQUEST_CHIP[request.status].className}`}>{t(REQUEST_CHIP[request.status].label)}</span>
                {request.status === "WAITING" && <button type="button" className={TOOL_BUTTON} disabled={busy} onClick={() => takeBack(request)}>{t("Take back")}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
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
      {asking && asked.limits && (
        <AskForLoanDialog types={asked.canAskFor} limits={asked.limits} onClose={() => setAsking(false)} onAsked={() => { setAsking(false); load(); }} />
      )}
    </section>
  );
}
