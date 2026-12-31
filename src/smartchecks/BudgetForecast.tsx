import { formatMoney } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Budgets: where each running budget's expense accounts are likely to end the year (smart check budget.rolling-forecast). */

type Method = "SEASON" | "RUN_RATE" | "PLAN";
type Status = "OVER" | "UNDER" | "NO_PLAN" | "ON_PLAN";
interface Line { accountId: number; accountCode: string | null; accountName: string; method: Method; ratio: number | null; yearPlan: number; actualToDate: number;
  rest: number; yearEnd: number; variance: number; status: Status }
interface Result { fromMonth: string; toMonth: string; monthsLeft: number; yearPlan: number; actualToDate: number; rest: number; yearEnd: number; variance: number;
  minimum: number; season: number; runRate: number; plan: number; onPlan: number; lines: Line[]; more: number }
interface Forecast { budgetId: number; name: string; costCentreCode: string | null; costCentreName: string | null; result: Result }
interface View { on: boolean; asOf: string | null; budgets: Forecast[] }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 align-top text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const NUM = `${TD} text-end tabular-nums`;
const TONE: Record<Status, string> = {
  OVER: "text-rose-700 dark:text-rose-400", NO_PLAN: "text-amber-700 dark:text-amber-300", UNDER: "text-emerald-700 dark:text-emerald-400", ON_PLAN: "",
};

export default function BudgetForecast() {
  const view = useCheck<View>("/v1/api/invoice/budgets/forecast");
  if (!view?.on || view.budgets.length === 0) return null;
  const money = (v: number) => formatMoney(v);
  const over = view.budgets.filter((b) => b.result.variance > b.result.minimum).length;
  const summary = over === 0 ? st("{n} running budgets look set to end the year within plan.", { n: view.budgets.length })
    : st("{over} of {n} running budgets look set to end the year over plan", { over, n: view.budgets.length });
  const method = (l: Line) => l.method === "SEASON" ? st("Last year's season × {r}", { r: l.ratio ?? 1 })
    : l.method === "RUN_RATE" ? st("Last 3 months' pace") : st("The plan (no month closed yet)");
  const status = (s: Status) => s === "OVER" ? st("Over plan") : s === "UNDER" ? st("Under plan") : s === "NO_PLAN" ? st("No plan") : st("On plan");
  return (
    <div className="mb-4">
      <FoldBox name="budget-forecast" title={st("Year-end forecast")} summary={summary} warn={over > 0}>
        {view.budgets.map((b) => {
          const r = b.result;
          return (
            <div key={b.budgetId} className="mt-3 first:mt-0" data-budget-forecast>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">
                <bdi>{b.name}</bdi> · <bdi>{b.costCentreName ? `${b.costCentreCode ?? ""} ${b.costCentreName}`.trim() : st("Whole company")}</bdi>
              </h3>
              <p className={NOTE}>
                {st("Plan {plan}, spent {actual}, {rest} likely in the {m} months left: year end near {end} ({diff}).", {
                  plan: money(r.yearPlan), actual: money(r.actualToDate), rest: money(r.rest), m: r.monthsLeft, end: money(r.yearEnd),
                  diff: `${r.variance >= 0 ? "+" : ""}${money(r.variance)}`,
                })}
              </p>
              {r.lines.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr>
                        <th className={TH}>{st("Account")}</th>
                        <th className={`${TH} text-end`}>{st("Year plan")}</th>
                        <th className={`${TH} text-end`}>{st("Spent so far")}</th>
                        <th className={`${TH} text-end`}>{st("Still to come")}</th>
                        <th className={`${TH} text-end`}>{st("Year end")}</th>
                        <th className={`${TH} text-end`}>{st("Against plan")}</th>
                        <th className={TH}>{st("Based on")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.lines.map((l) => (
                        <tr key={l.accountId} className="border-t border-slate-100 dark:border-gray-800">
                          <td className={TD}><bdi>{l.accountCode ? `${l.accountCode} ` : ""}{l.accountName}</bdi></td>
                          <td className={NUM}>{money(l.yearPlan)}</td>
                          <td className={NUM}>{money(l.actualToDate)}</td>
                          <td className={NUM}>{money(l.rest)}</td>
                          <td className={`${NUM} font-semibold`}>{money(l.yearEnd)}</td>
                          <td className={`${CELL} text-end tabular-nums ${TONE[l.status] || PLAIN}`}>{l.variance >= 0 ? "+" : ""}{money(l.variance)}<div className={NOTE}>{status(l.status)}</div></td>
                          <td className={TD}>{method(l)}</td>
                        </tr>
                      ))}
                      {r.more > 0 && <tr><td className={NOTE} colSpan={7}>{st("and {n} more", { n: r.more })}</td></tr>}
                    </tbody>
                  </table>
                </div>
              ) : <p className={NOTE}>{st("Every account looks set to end within plan.")}</p>}
              {r.onPlan > 0 && r.lines.length > 0 && <p className={NOTE}>{st("{n} more accounts look set to end within plan.", { n: r.onPlan })}</p>}
            </div>
          );
        })}
        <p className={`${NOTE} mt-2`}>
          {st("Expense accounts only. Still to come: with postings a year earlier in at least 6 of the months gone, each month left is last year's same month × this year's spend ÷ last year's for the months gone (kept between 0.5 and 2); else the average of the last 3 months; in a budget's first month, the plan. This month counts its expected whole less what is posted. Over or under: more than 5% of the year's plan and the minimum. Open orders not yet billed aren't counted. It changes nothing.")}
        </p>
      </FoldBox>
    </div>
  );
}
