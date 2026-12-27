import { formatDate, formatMoney } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** CRM → Deals: value likely won this month and quarter, with each rep's slippage (smart check crm.pipeline-forecast). */

type PeriodKey = "THIS_MONTH" | "NEXT_MONTH" | "THIS_QUARTER" | "NEXT_QUARTER";
type Basis = "OWN" | "COMPANY" | "NONE";
interface Period { key: PeriodKey; start: string; end: string; wonSoFar: number; weighted: number; weightedAsEntered: number; fullValue: number; deals: number }
interface Owner { owner: string | null; name: string | null; slipDays: number; basis: Basis; pastWon: number; wonThisMonth: number; thisMonth: number;
  wonThisQuarter: number; thisQuarter: number; openDeals: number }
interface Moved { id: number; name: string; ownerName: string | null; expected: string; likely: string; value: number; chance: number }
interface Result { today: string; companySlip: number; companyWon: number; periods: Period[]; owners: Owner[]; moved: Moved[]; movedMore: number;
  noDate: number; noDateWeighted: number; unconverted: number }
interface View { on: boolean; allowed: boolean; currency: string | null; ratesUnavailable: boolean; result: Result | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const NUM = `${TD} text-end tabular-nums`;

const PERIOD: Record<PeriodKey, string> = {
  THIS_MONTH: "This month", NEXT_MONTH: "Next month", THIS_QUARTER: "This quarter", NEXT_QUARTER: "Next quarter",
};

export default function PipelineForecast() {
  const view = useCheck<View>("/v1/api/crm/pipelines/forecast");
  if (!view?.on || !view.allowed || !view.result) return null;
  const r = view.result;
  const money = (v: number) => formatMoney(v, view.currency ?? undefined);
  const month = r.periods.find((p) => p.key === "THIS_MONTH");
  const quarter = r.periods.find((p) => p.key === "THIS_QUARTER");
  const summary = st("Likely won this month {m}, this quarter {q}", { m: money(month ? month.wonSoFar + month.weighted : 0), q: money(quarter ? quarter.wonSoFar + quarter.weighted : 0) });
  const slip = (o: Owner) => o.basis === "OWN" ? st("{d} days (from {n} won deals)", { d: o.slipDays, n: o.pastWon })
    : o.basis === "COMPANY" ? st("{d} days (everyone's)", { d: o.slipDays }) : st("none known");
  return (
    <FoldBox name="pipeline-forecast" title={st("Pipeline forecast")} summary={summary} warn={r.moved.length > 0}>
      {view.ratesUnavailable && <p className={`${NOTE} mb-2`}>{st("Finance couldn't be reached for the company's currency and exchange rates, so only deals without a currency are counted; try again shortly.")}</p>}
      <div className="overflow-x-auto">
        <table className="min-w-full text-xs" data-pipeline-forecast>
          <thead>
            <tr>
              <th className={TH}>{st("Period")}</th>
              <th className={`${TH} text-end`}>{st("Won so far")}</th>
              <th className={`${TH} text-end`}>{st("Likely from open deals")}</th>
              <th className={`${TH} text-end`}>{st("Likely total")}</th>
              <th className={`${TH} text-end`}>{st("By the dates entered")}</th>
              <th className={`${TH} text-end`}>{st("If all were won")}</th>
            </tr>
          </thead>
          <tbody>
            {r.periods.map((p) => (
              <tr key={p.key} className="border-t border-slate-100 dark:border-gray-800">
                <td className={TD}>
                  {st(PERIOD[p.key])}
                  <div className={NOTE}>{formatDate(p.start)} – {formatDate(p.end)}</div>
                </td>
                <td className={NUM}>{money(p.wonSoFar)}</td>
                <td className={NUM}>{money(p.weighted)}<div className={NOTE}>{st("{n} deals", { n: p.deals })}</div></td>
                <td className={`${NUM} font-semibold`}>{money(p.wonSoFar + p.weighted)}</td>
                <td className={NUM}>{money(p.wonSoFar + p.weightedAsEntered)}</td>
                <td className={NUM}>{money(p.wonSoFar + p.fullValue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {r.owners.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{st("By owner")}</h3>
          <table className="min-w-full text-xs" data-forecast-owners>
            <thead>
              <tr>
                <th className={TH}>{st("Owner")}</th>
                <th className={TH}>{st("Usually won late by")}</th>
                <th className={`${TH} text-end`}>{st("This month")}</th>
                <th className={`${TH} text-end`}>{st("This quarter")}</th>
                <th className={`${TH} text-end`}>{st("Open deals")}</th>
              </tr>
            </thead>
            <tbody>
              {r.owners.map((o) => (
                <tr key={o.owner ?? "none"} className="border-t border-slate-100 dark:border-gray-800">
                  <td className={TD}><bdi>{o.name ?? o.owner ?? st("No owner")}</bdi></td>
                  <td className={TD}>{slip(o)}</td>
                  <td className={NUM}>{money(o.wonThisMonth + o.thisMonth)}</td>
                  <td className={NUM}>{money(o.wonThisQuarter + o.thisQuarter)}</td>
                  <td className={NUM}>{o.openDeals}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {r.moved.length > 0 && (
        <div className="mt-3" data-forecast-moved>
          <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{st("Expected this month, likely later")}</h3>
          <ul className="mt-1 space-y-0.5">
            {r.moved.map((m) => (
              <li key={m.id} className="text-xs text-slate-700 dark:text-gray-200">
                <bdi>{m.name}</bdi>{m.ownerName && <> · <bdi>{m.ownerName}</bdi></>}{" "}
                <span className={NOTE}>{st("{v} at {c}%, entered {e}, likely {l}", { v: money(m.value), c: m.chance, e: formatDate(m.expected), l: formatDate(m.likely) })}</span>
              </li>
            ))}
            {r.movedMore > 0 && <li className={NOTE}>{st("and {n} more", { n: r.movedMore })}</li>}
          </ul>
        </div>
      )}

      <p className={`${NOTE} mt-2`}>
        {r.noDate > 0 && <>{st("{n} open deals have no expected close date ({v} likely), so they are in no period.", { n: r.noDate, v: money(r.noDateWeighted) })}{" "}</>}
        {r.unconverted > 0 && <>{st("{n} open deals are in a currency with no exchange rate, so they are left out.", { n: r.unconverted })}{" "}</>}
        {st("Each open deal counts its value × the win chance learned for its stage. A rep's usual lateness is the middle of how many days after the expected close date their deals were won in the last two years (5 won deals or more; else everyone's, from 10). A deal is likely won on its expected date plus that, and no sooner than today. It changes no deal.")}
      </p>
    </FoldBox>
  );
}
