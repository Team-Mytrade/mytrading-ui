import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Overtime & Absence: departments where the risk of people leaving is rising, never named people (smart check hr.team-attrition). */

type Risk = "HIGH" | "WATCH" | "STEADY";
interface Team { department: string; people: number; resignations: number; resignRate: number | null; resignRising: boolean;
  overtimeBefore: number | null; overtimeNow: number | null; overtimeRising: boolean; absenceBefore: number | null; absenceNow: number | null;
  absenceRising: boolean; payChange: number | null; payBehind: boolean; signals: number; risk: Risk }
interface Result { latestMonth: string | null; recentMonths: string[]; companyResignRate: number | null; companyPayChange: number | null;
  teams: Team[]; hiddenTeams: number }
interface View { on: boolean; result: Result | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const NUM_CELL = `${CELL} text-end tabular-nums`;
const NUM = `${NUM_CELL} ${PLAIN}`;
const WORD: Record<Risk, string> = { HIGH: "High", WATCH: "Watch", STEADY: "Stable" };
const TONE: Record<Risk, string> = {
  HIGH: "text-rose-700 dark:text-rose-400", WATCH: "text-amber-700 dark:text-amber-400", STEADY: "text-emerald-700 dark:text-emerald-400",
};
const RISE = "font-semibold text-rose-700 dark:text-rose-400";
const n = (v: number | null, digits = 1) => (v == null ? "—" : Number(v).toLocaleString(undefined, { maximumFractionDigits: digits }));
// Kept left to right inside an Arabic sentence
const pair = (a: string, b: string) => `\u2066${a} → ${b}\u2069`;

export default function TeamAttrition() {
  const view = useCheck<View>("/v1/api/payroll/reports/team-attrition");
  if (!view?.on || !view.result) return null;
  const r = view.result;
  const flagged = r.teams.filter((t) => t.risk !== "STEADY").length;
  const summary = r.teams.length === 0
    ? st("No team of 5 or more people with payroll months yet")
    : st("{n} of {all} teams with rising leaving risk", { n: flagged, all: r.teams.length });
  return (
    <div className="mb-4">
      <FoldBox name="team-attrition" title={st("Team leaving risk")} summary={summary} warn={flagged > 0}>
        {r.teams.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs" data-team-attrition>
              <thead>
                <tr>
                  <th className={TH}>{st("Team")}</th>
                  <th className={`${TH} text-end`}>{st("People")}</th>
                  <th className={`${TH} text-end`}>{st("Resigned, 6 months")}</th>
                  <th className={`${TH} text-end`}>{st("Overtime share of pay")}</th>
                  <th className={`${TH} text-end`}>{st("Sick and unpaid days a person")}</th>
                  <th className={`${TH} text-end`}>{st("Pay change, 12 months")}</th>
                  <th className={TH}>{st("Risk")}</th>
                </tr>
              </thead>
              <tbody>
                {r.teams.map((t) => (
                  <tr key={t.department} className="border-t border-slate-100 dark:border-gray-800">
                    <td className={TD}><bdi>{t.department || st("No department")}</bdi></td>
                    <td className={NUM}>{t.people}</td>
                    <td className={`${NUM_CELL} ${t.resignRising ? RISE : PLAIN}`}>
                      {t.resignations}{t.resignations > 0 && <span className="block text-slate-500">{st("{rate}% a year", { rate: n(t.resignRate) })}</span>}
                    </td>
                    <td className={`${NUM_CELL} ${t.overtimeRising ? RISE : PLAIN}`}>{pair(`${n(t.overtimeBefore)}%`, `${n(t.overtimeNow)}%`)}</td>
                    <td className={`${NUM_CELL} ${t.absenceRising ? RISE : PLAIN}`}>{pair(n(t.absenceBefore), n(t.absenceNow))}</td>
                    <td className={`${NUM_CELL} ${t.payBehind ? RISE : PLAIN}`}>{t.payChange == null ? "—" : `${n(t.payChange)}%`}</td>
                    <td className={`${CELL} ${TONE[t.risk]}`}>{st(WORD[t.risk])}{t.signals > 0 && <span className="block text-slate-500">{st("{n} of 4 signs", { n: t.signals })}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={`${NOTE} mt-2`}>
          {r.latestMonth && st("Now = {from} to {to}; before = the 9 payroll months ahead of them.", { from: `\u2068${r.recentMonths[0]}\u2069`, to: `\u2068${r.latestMonth}\u2069` })}{" "}
          {st("Company: {rate}% resign a year; typical pay change {pay}%.", { rate: n(r.companyResignRate), pay: n(r.companyPayChange) })}{" "}
          {r.hiddenTeams > 0 && st("{n} teams under 5 people aren't shown, so nobody can be picked out.", { n: r.hiddenTeams })}{" "}
          {st("A sign (in red): resignations at 1.5× the company's rate (2 or more); overtime at 1.25× before and 5% of pay or more; sick and unpaid days at 1.5× before and half a day or more; pay rising 3 points or more behind the company's typical rise. Three or more signs: high; two: watch. A person's team is the department on their latest payslip; only approved payroll months count. It names nobody and changes nothing.")}
        </p>
      </FoldBox>
    </div>
  );
}
