import { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { apiError } from "../../utils/apiError";
import { companyCurrency, formatMoney, formatMonth, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { formatDays, freeDays, LeaveBalance, leaveTypeLabel, fetchLeaveBalances } from "../Attendance/attendanceApi";
import { CARD, CARD_TITLE } from "./hrmsUi";
import { EmployeeLoan, MY_LOANS_API, TYPE_LABEL, loanMoney } from "./loans";
import type { YtdStatementData } from "./YtdStatement";

// The signed-in person's own leave, pay and loans, beside an answer about the policies (hr.policy-questions). Read here
// with their own sign-in: nothing on these cards was sent to the AI.

export type OwnRecord = "LEAVE" | "PAY" | "LOANS" | "HOLIDAYS";

const LINK = "text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400";
const TH = "pb-1 text-end font-medium";
const NUMBER = "py-1 text-end tabular-nums";

function useOwn<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    load().then((d) => live && setData(d), (e) => live && setError(apiError(e, t("This couldn't be loaded"))));
    return () => {
      live = false;
    };
    // Loaded once: the card is made anew for each answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { data, error };
}

function Shell({ title, to, link, loading, error, children }: { title: string; to: string; link: string; loading: boolean; error: string | null; children?: React.ReactNode }) {
  return (
    <section className={`${CARD} p-4`} data-own-record>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className={CARD_TITLE}>{t(title)}</h3>
        <Link to={to} className={LINK}>{t(link)}</Link>
      </div>
      {error ? <p className="text-sm text-slate-500 dark:text-gray-400">{error}</p> : loading ? <p className="text-sm text-slate-400">{t("Loading...")}</p> : children}
    </section>
  );
}

function Leave({ employeeId }: { employeeId: number }) {
  const { data, error } = useOwn<LeaveBalance[]>(() => fetchLeaveBalances(employeeId));
  return (
    <Shell title="Your leave" to="/att_selfService" link="Open My Attendance" loading={!data} error={error}>
      {data?.length === 0 ? <p className="text-sm text-slate-500 dark:text-gray-400">{t("No leave balances yet.")}</p> : (
        <table className="w-full text-sm text-slate-700 dark:text-gray-200">
          <thead className="text-xs text-slate-500 dark:text-gray-400">
            <tr><th className="pb-1 text-start font-medium">{t("Leave type")}</th><th className={TH}>{t("Used")}</th><th className={TH}>{t("Waiting for approval")}</th><th className={TH}>{t("Free to book")}</th></tr>
          </thead>
          <tbody>
            {data?.map((b) => (
              <tr key={b.id} className="border-t border-slate-100 dark:border-gray-800">
                <td className="py-1">{t(leaveTypeLabel(b.leaveType))}</td>
                <td className={NUMBER}>{formatDays(b.usedLeaves)}</td>
                <td className={NUMBER}>{formatDays(b.pendingApprovalLeaves)}</td>
                <td className={`${NUMBER} font-semibold`}>{formatDays(freeDays(b))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Shell>
  );
}

// This year's statement, or the one before when no month of this year is paid yet
const loadPay = async () => {
  const get = (fy?: string) => axios.get<YtdStatementData>("/v1/api/payroll/statements/ytd/me", { params: { ...(fy ? { fy } : {}), companyCurrency: companyCurrency() } }).then((r) => r.data);
  const now = await get();
  if (paidMonths(now).length > 0) return now;
  const years = [...(now.financialYears ?? [])].sort();
  const before = years[years.indexOf(now.financialYear) - 1];
  return before ? get(before) : now;
};
const paidMonths = (d: YtdStatementData) => (d.months ?? [])
  .filter((m) => (m.status === "PAID" || m.status === "OLD_SYSTEM") && m.month <= todayIso().slice(0, 7) && d.netPay?.months?.[m.month] != null)
  .map((m) => m.month).sort().slice(-2);

function Pay() {
  const { data, error } = useOwn(loadPay);
  const months = data ? paidMonths(data) : [];
  const money = (n: number | undefined) => formatMoney(n ?? 0, data?.currency ?? undefined);
  const lines = data ? data.groups.filter((g) => g.key !== "EMPLOYER").flatMap((g) => g.lines.map((l) => ({ ...l, less: g.key === "DEDUCTIONS" })))
    .filter((l) => months.some((m) => Number(l.months[m] ?? 0) !== 0)) : [];
  const changed = (l: { months: Record<string, number> }) => months.length === 2 && Number(l.months[months[0]] ?? 0) !== Number(l.months[months[1]] ?? 0);
  return (
    <Shell title="Your last pay" to="/mySalary" link="Open My Salary" loading={!data} error={error}>
      {months.length === 0 ? <p className="text-sm text-slate-500 dark:text-gray-400">{t("No month is paid yet.")}</p> : (
        <>
          <table className="w-full text-sm text-slate-700 dark:text-gray-200">
            <thead className="text-xs text-slate-500 dark:text-gray-400">
              <tr><th className="pb-1 text-start font-medium">{t("Pay line")}</th>{months.map((m) => <th key={m} className={TH}>{formatMonth(m)}</th>)}</tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={`${l.less}-${l.name}`} className={`border-t border-slate-100 dark:border-gray-800 ${changed(l) ? "bg-amber-50 dark:bg-amber-950/20" : ""}`}>
                  <td className="py-1">{l.name}</td>
                  {months.map((m) => <td key={m} className={NUMBER}><bdi dir="ltr">{l.less && Number(l.months[m] ?? 0) !== 0 ? "− " : ""}{money(l.months[m])}</bdi></td>)}
                </tr>
              ))}
              <tr className="border-t border-slate-200 font-semibold dark:border-gray-700">
                <td className="py-1">{t("Net pay")}</td>
                {months.map((m) => <td key={m} className={NUMBER}><bdi dir="ltr">{money(data?.netPay.months[m])}</bdi></td>)}
              </tr>
            </tbody>
          </table>
          {lines.some(changed) && <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">{t("The shaded lines differ between the two months.")}</p>}
        </>
      )}
    </Shell>
  );
}

function Loans() {
  const { data, error } = useOwn<EmployeeLoan[]>(() => axios.get<EmployeeLoan[]>(MY_LOANS_API).then((r) => (Array.isArray(r.data) ? r.data : [])));
  const open = data?.filter((l) => l.status === "ACTIVE") ?? [];
  return (
    <Shell title="Your loans and advances" to="/mySalary" link="Open My Salary" loading={!data} error={error}>
      {open.length === 0 ? <p className="text-sm text-slate-500 dark:text-gray-400">{t("You owe nothing on loans or advances.")}</p> : (
        <ul className="space-y-1 text-sm text-slate-700 dark:text-gray-200">
          {open.map((l) => (
            <li key={l.id} className="flex flex-wrap justify-between gap-x-4">
              <span>{t(TYPE_LABEL[l.type])}: <bdi dir="ltr">{loanMoney(l.balance, l.currency)}</bdi> {t("still owed")}</span>
              {l.nextMonth && l.nextAmount != null && <span className="text-slate-500 dark:text-gray-400"><bdi dir="ltr">{loanMoney(l.nextAmount, l.currency)}</bdi> · {formatMonth(l.nextMonth)}</span>}
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}

export default function MyOwnRecords({ records, employeeId, attendance }: { records: OwnRecord[]; employeeId: number; attendance: boolean }) {
  if (!employeeId) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {records.includes("LEAVE") && attendance && <Leave employeeId={employeeId} />}
      {records.includes("PAY") && <Pay />}
      {records.includes("LOANS") && <Loans />}
      {records.includes("HOLIDAYS") && attendance && (
        <Shell title="Holidays" to="/att_holidayCalendar" link="Open the holiday calendar" loading={false} error={null}>
          <p className="text-sm text-slate-500 dark:text-gray-400">{t("The company's holidays are on the holiday calendar.")}</p>
        </Shell>
      )}
    </div>
  );
}