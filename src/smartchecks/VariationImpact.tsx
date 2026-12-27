import { useEffect, useState } from "react";
import { formatDate, formatMoney } from "../company/format";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

type Flag = "LOSS" | "BELOW_PROJECT" | "TIGHT_BUDGET" | "BEHIND";
interface Answer {
  amount: number; cost: number | null; estimate: number | null; costBasis: "PLANNED" | "PAST_VARIATIONS" | "NONE"; ratio: number | null;
  rate: number | null; rateBasis: "CODE_RATE" | "PROJECT_RATE" | "NO_RATE"; typed: number | null; typedAtRate: number | null;
  profit: number | null; profitPercent: number | null; projectPercentBefore: number | null; projectPercentAfter: number | null;
  extraDays: number | null; paceBasis: "ACTUAL_PACE" | "PLANNED_PACE" | "NONE"; pacePerDay: number | null; newEnd: string | null;
  forecastFinish: string | null; behindDays: number | null; flags: Flag[];
}
interface View { on: boolean; projectId: number; costCode: string | null; answer: Answer | null }

// Numbers kept left to right inside Arabic sentences
const m = (v: number) => `\u2066${formatMoney(v)}\u2069`;
const p = (v: number) => `\u2066${v.toLocaleString(undefined, { maximumFractionDigits: 1 })}%\u2069`;
const d = (v: number) => `\u2066${Math.abs(v).toLocaleString()}\u2069`;

/**
 * Smart check project.variation-impact: the cost, margin and days a variation order would add, from the project's
 * budget, how its costs are running and its pace of work. Shown while a variation is written and to the approver.
 */
export default function VariationImpact({ projectId, amount, costCodeId, costBudget }: {
  projectId: number; amount: number; costCodeId: number | null; costBudget: number | null;
}) {
  // Asked once typing pauses
  const wanted = Number.isFinite(amount) && amount !== 0
    ? `/v1/api/invoice/projects/${projectId}/variation-impact?amount=${amount}${costCodeId ? `&costCodeId=${costCodeId}` : ""}${costCodeId && costBudget !== null && Number.isFinite(costBudget) ? `&costBudget=${costBudget}` : ""}`
    : null;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setUrl(wanted), 600);
    return () => window.clearTimeout(timer);
  }, [wanted]);
  const view = useCheck<View>(url);
  const a = view?.answer;
  if (!view?.on || !a || url !== wanted) return null;

  const warn = (f: Flag) => {
    switch (f) {
      case "LOSS": return st("It would cost more than it brings in: price it again before approving.");
      case "BELOW_PROJECT": return st("Its margin is well below the project's ({before}).", { before: p(a.projectPercentBefore ?? 0) });
      case "TIGHT_BUDGET": return st("The cost budget typed is tight: costs on this project run nearer {estimate}.", { estimate: m(a.estimate ?? 0) });
      case "BEHIND": return st("The project is already running {days} days late at its pace so far (finishing about {date}).", { days: d(a.behindDays ?? 0), date: a.forecastFinish ? formatDate(a.forecastFinish) : "" });
      default: return "";
    }
  };
  const basis = [
    a.costBasis === "PLANNED" ? st("cost from the project's planned cost share") : a.costBasis === "PAST_VARIATIONS" ? st("cost from earlier approved variations") : null,
    a.typed !== null ? st("the cost budget typed") : null,
    a.rateBasis === "CODE_RATE" ? st("adjusted by how {code} is costing so far", { code: view.costCode ?? "" }) : a.rateBasis === "PROJECT_RATE" ? st("adjusted by how the project is costing so far") : null,
    a.paceBasis === "ACTUAL_PACE" ? st("days at the pace claimed so far") : a.paceBasis === "PLANNED_PACE" ? st("days at the planned pace") : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800/50" data-smart-check="variation-impact" data-flags={a.flags.join(" ")}>
      <p className="font-semibold text-slate-800 dark:text-white">{st("What this variation adds")}</p>
      <ul className="mt-1 space-y-0.5 text-slate-700 dark:text-gray-200">
        {a.cost === null
          ? <li>{st("No cost estimate: give the project a cost budget, or approve a variation with a cost budget first.")}</li>
          : (
            <li data-impact="cost">
              {a.amount < 0
                ? st("Leaving it out saves about {cost} of cost and gives up {profit} of margin", { cost: m(-a.cost), profit: m(-(a.profit ?? 0)) })
                : st("Cost about {cost}, leaving {profit}", { cost: m(a.cost), profit: m(a.profit ?? 0) })}
              {a.profitPercent !== null && <> ({p(a.profitPercent)})</>}
              {a.projectPercentBefore !== null && a.projectPercentAfter !== null && <> · {st("project margin {before} → {after}", { before: p(a.projectPercentBefore), after: p(a.projectPercentAfter) })}</>}
            </li>
          )}
        {a.extraDays === null
          ? <li>{st("No time estimate: the project needs start and end dates.")}</li>
          : (
            <li data-impact="days">
              {a.extraDays >= 0 ? st("About {days} more days", { days: d(a.extraDays) }) : st("About {days} days back", { days: d(a.extraDays) })}
              {a.newEnd && <> · {st("end date about {date}", { date: formatDate(a.newEnd) })}</>}
            </li>
          )}
      </ul>
      {a.flags.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-amber-700 dark:text-amber-400">
          {a.flags.map((f) => <li key={f} data-flag={f}>{warn(f)}</li>)}
        </ul>
      )}
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{basis ? `${basis}. ` : ""}{st("An estimate only; nothing is changed here.")}</p>
    </div>
  );
}
