import { formatMoney } from "../company/format";
import { branchLabel, useBranches } from "../company/branchesApi";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Sales Targets: where this month's sales will end against each target, and what is needed a day (smart check sales.target-forecast). */

type Status = "REACHED" | "LIKELY" | "CLOSE" | "UNLIKELY" | "NO_TARGET";
interface Person { salesPersonId: number; name: string | null; target: number; actual: number; forecast: number; percentOfTarget: number | null; neededPerDay: number; status: Status }
interface Branch { branchId: number | null; actual: number; forecast: number }
interface Total { target: number; actual: number; forecast: number; percentOfTarget: number | null; neededPerDay: number; status: Status }
interface Forecast { month: string; today: string; daysLeft: number; sellingDaysLeft: number; learnedWeekdays: boolean; closedDays: string[];
  people: Person[]; branches: Branch[]; total: Total }
interface View { on: boolean; targetsUnavailable: boolean; forecast: Forecast | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const NUM = `${TD} text-end tabular-nums`;
const WORD: Record<Status, string> = { REACHED: "Reached", LIKELY: "On course", CLOSE: "Close", UNLIKELY: "Short", NO_TARGET: "No target" };
const TONE: Record<Status, string> = {
  REACHED: "text-emerald-700 dark:text-emerald-400", LIKELY: "text-emerald-700 dark:text-emerald-400",
  CLOSE: "text-amber-700 dark:text-amber-400", UNLIKELY: "text-rose-700 dark:text-rose-400", NO_TARGET: "text-slate-500",
};
const DAY: Record<string, string> = { MONDAY: "Monday", TUESDAY: "Tuesday", WEDNESDAY: "Wednesday", THURSDAY: "Thursday", FRIDAY: "Friday", SATURDAY: "Saturday", SUNDAY: "Sunday" };

export default function TargetForecast() {
  const view = useCheck<View>("/v1/api/invoice/reports/sales/target-forecast");
  const { branches } = useBranches();
  if (!view?.on || !view.forecast) return null;
  const f = view.forecast;
  const money = (v: number) => formatMoney(Number(v));
  const pct = (v: number | null) => (v == null ? "—" : `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`);
  const short = f.people.filter((p) => p.status === "UNLIKELY").length;
  const summary = f.people.length === 0
    ? st("No revenue targets for this month; forecast by branch only.")
    : st("Month-end forecast {forecast} against targets of {target} ({pct}); {short} of {n} people short", {
      forecast: money(f.total.forecast), target: money(f.total.target), pct: pct(f.total.percentOfTarget), short, n: f.people.length });
  return (
    <div className="mb-4">
      <FoldBox name="target-forecast" title={st("Month-end forecast against target")} summary={summary} warn={short > 0}>
        {view.targetsUnavailable && <p className={`${NOTE} mb-2`}>{st("The targets couldn't be read just now; try again shortly.")}</p>}
        {f.people.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs" data-target-forecast>
              <thead>
                <tr>
                  <th className={TH}>{st("Sales person")}</th>
                  <th className={`${TH} text-end`}>{st("Target")}</th>
                  <th className={`${TH} text-end`}>{st("Sold so far")}</th>
                  <th className={`${TH} text-end`}>{st("Month-end forecast")}</th>
                  <th className={`${TH} text-end`}>{st("Of target")}</th>
                  <th className={`${TH} text-end`}>{st("Needed a day")}</th>
                  <th className={TH}>{st("Outlook")}</th>
                </tr>
              </thead>
              <tbody>
                {[...f.people, null].map((p) => {
                  const row = p ?? { ...f.total, name: st("All targets"), salesPersonId: 0 };
                  return (
                    <tr key={row.salesPersonId} className={`border-t border-slate-100 dark:border-gray-800 ${p ? "" : "font-semibold"}`}>
                      <td className={TD}><bdi>{row.name ?? `#${row.salesPersonId}`}</bdi></td>
                      <td className={NUM}>{money(row.target)}</td>
                      <td className={NUM}>{money(row.actual)}</td>
                      <td className={NUM}>{money(row.forecast)}</td>
                      <td className={NUM}>{pct(row.percentOfTarget)}</td>
                      <td className={NUM}>{row.neededPerDay > 0 ? money(row.neededPerDay) : "—"}</td>
                      <td className={`${CELL} ${TONE[row.status]}`}>{st(WORD[row.status])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {f.branches.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-xs" data-branch-forecast>
              <thead>
                <tr>
                  <th className={TH}>{st("Branch")}</th>
                  <th className={`${TH} text-end`}>{st("Sold so far")}</th>
                  <th className={`${TH} text-end`}>{st("Month-end forecast")}</th>
                </tr>
              </thead>
              <tbody>
                {f.branches.map((b) => (
                  <tr key={b.branchId ?? "none"} className="border-t border-slate-100 dark:border-gray-800">
                    <td className={TD}><bdi>{b.branchId == null ? st("No branch") : branchLabel(branches, b.branchId)}</bdi></td>
                    <td className={NUM}>{money(b.actual)}</td>
                    <td className={NUM}>{money(b.forecast)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={`${NOTE} mt-2`}>
          {st("{days} days left, {selling} of them selling days.", { days: f.daysLeft, selling: f.sellingDaysLeft })}{" "}
          {f.learnedWeekdays
            ? (f.closedDays.length > 0
              ? st("Busy days are learned from the last 13 weeks' sales; closed: {days}.", { days: f.closedDays.map((d) => st(DAY[d] ?? d)).join(st(", ")) })
              : st("Busy days are learned from the last 13 weeks' sales."))
            : st("Too few days with sales in the last 13 weeks to learn the busy days, so every day counts the same.")}{" "}
          {st("The forecast blends this month's pace with the last 13 weeks', the past counting most early in the month. Sales are invoices net of tax less credit notes, as on the Sales Register; targets come from this page.")}
        </p>
      </FoldBox>
    </div>
  );
}
