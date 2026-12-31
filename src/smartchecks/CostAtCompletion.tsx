import { formatMoney } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Projects → a project's Costs tab: its forecast final cost by cost code (smart check project.cost-at-completion). */

interface Code {
  id: number; code: string; name: string; budget: number; spent: number; committed: number; forecast: number; variance: number;
  rate: number | null; method: "TREND" | "BUDGET" | "ACTUAL"; flag: "OVER" | "UNDER" | "NO_BUDGET" | null;
}
interface View {
  on: boolean; contract: number | null; progress: number | null; progressSource: "CLAIMS" | "TIME" | "NONE"; budget: number; spent: number;
  committed: number; forecast: number; variance: number; budgetProfit: number | null; forecastProfit: number | null; over: number; codes: Code[];
}

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 align-top text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const money = (v: number | null | undefined) => (v == null ? "—" : formatMoney(v));
const signed = (v: number) => (v > 0 ? `+${formatMoney(v)}` : formatMoney(v));

const SOURCE: Record<View["progressSource"], string> = {
  CLAIMS: "Work done {p}%, from the latest progress claim.",
  TIME: "Work done taken as {p}%, the share of the planned time gone. A progress claim gives a better figure.",
  NONE: "Work done is unknown (no progress claim and no start and end dates), so each cost code is expected to cost its budget.",
};
const FLAG: Record<NonNullable<Code["flag"]>, string> = { OVER: "over budget", UNDER: "under budget", NO_BUDGET: "no budget" };
const METHOD: Record<Code["method"], string> = {
  TREND: "the rest of its budget at its cost so far",
  BUDGET: "its budget (too early for a trend)",
  ACTUAL: "what it cost (closed)",
};

export default function CostAtCompletion({ projectId }: { projectId: number }) {
  const view = useCheck<View>(`/v1/api/invoice/projects/${projectId}/cost-at-completion`);
  if (!view?.on || view.codes.length === 0) return null;
  const p = view.progress == null ? null : Math.round(view.progress * 100);
  const summary = st("Forecast {f} against a budget of {b} ({v})", { f: money(view.forecast), b: money(view.budget), v: signed(view.variance) })
    + (view.forecastProfit != null ? ` · ${st("profit {p}", { p: money(view.forecastProfit) })}` : "");
  return (
    <FoldBox name="cost-at-completion" title={st("Cost at completion")} summary={summary} warn={view.variance > 0}>
      <p className={NOTE}>{st(SOURCE[view.progressSource], { p: p ?? 0 })}</p>
      <p className={NOTE}>
        {st("Spent {s}, agreed with subcontractors and not billed {c}.", { s: money(view.spent), c: money(view.committed) })}
        {view.budgetProfit != null && ` ${st("Profit at budget {b}, as forecast {f}.", { b: money(view.budgetProfit), f: money(view.forecastProfit) })}`}
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead>
            <tr>
              <th className={TH}>{st("Cost code")}</th>
              <th className={`${TH} text-end`}>{st("Budget")}</th>
              <th className={`${TH} text-end`}>{st("Spent")}</th>
              <th className={`${TH} text-end`}>{st("Committed")}</th>
              <th className={`${TH} text-end`}>{st("Forecast")}</th>
              <th className={`${TH} text-end`}>{st("Difference")}</th>
              <th className={TH}>{st("How")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {view.codes.map((c) => (
              <tr key={c.id} data-flag={c.flag ?? undefined}>
                <td className={TD}><bdi>{c.code}</bdi> · <bdi>{c.name}</bdi></td>
                <td className={`${TD} text-end`}>{money(c.budget)}</td>
                <td className={`${TD} text-end`}>{money(c.spent)}</td>
                <td className={`${TD} text-end`}>{money(c.committed)}</td>
                <td className={`${TD} text-end font-medium`}>{money(c.forecast)}</td>
                <td className={`${CELL} text-end ${c.flag === "OVER" || c.flag === "NO_BUDGET" ? "font-semibold text-red-600 dark:text-red-400" : c.flag === "UNDER" ? "text-emerald-700 dark:text-emerald-400" : PLAIN}`}>
                  {signed(c.variance)}{c.flag && <span className="ms-1">({st(FLAG[c.flag])})</span>}
                </td>
                <td className={TD}>{st(METHOD[c.method])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={`${NOTE} mt-2`}>{st("A forecast, not a figure in the books: it changes nothing. Costs not yet posted or agreed are not in it.")}</p>
    </FoldBox>
  );
}
