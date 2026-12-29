import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, lazy, ReactNode, Suspense, useState } from "react";
import { formatDate, formatMoney, formatMonth } from "../company/format";
import { FoldBox, NOTE, WARN } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Projects → a project's Costs tab: its money in and out by month, so far and expected (smart check project.cash-curve). */

// The chart library only when somebody opens the box
const Chart = lazy(() => import("./ProjectCashCurveChart"));

type Kind = "CLAIM" | "MILESTONE" | "WORK" | "RETENTION" | "BILL" | "SUBCONTRACT" | "RETENTION_PAID" | "COST" | "HOURS" | "STOCK" | "BOOKED";
interface Part { date: string; kind: Kind; reference: string | null; name: string | null; amount: number; done: boolean }
export interface CurveMonth { month: string; in: number; inAhead: number; out: number; outAhead: number; balance: number; parts: Part[] }
interface Curve {
  received: number; paid: number; now: number; expectedIn: number; expectedOut: number; end: number; lowest: number; lowestMonth: string | null;
  coversFrom: string | null; undatedIn: number; undatedOut: number; months: CurveMonth[]; flags: string[];
}
interface View {
  on: boolean; currency: string; today: string; creditDays: number; usualDelay: number | null; doubtful: number; limited: boolean; curve: Curve | null;
}

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const IN: Kind[] = ["CLAIM", "MILESTONE", "WORK", "RETENTION"];
const CLAIM: Record<string, string> = { ADVANCE: "Advance {n}", PROGRESS: "Progress claim {n}", RETENTION: "Retention release {n}" };
const FLAG: Record<string, string> = {
  NO_END: "Work or cost is left, but the project has no end date, so it has no month here. Enter the end date, or dates on the milestones.",
  END_FROM_MILESTONES: "The project has no end date; its last milestone's date is used.",
  END_PASSED: "The end date is past, so all that is left is taken as done today. Enter a new end date.",
  NO_CONTRACT: "There is no contract value or bill of quantities, so no more money in is expected.",
  NO_BUDGET: "No cost code has a budget, so no cost is expected beyond what is agreed with subcontractors.",
  ON_HOLD: "The project is on hold. What is left is shown as if work went on from today.",
  MILESTONES_LATE: "Some milestones are past their date and not done; they are taken as claimed today.",
  MILESTONES_UNDATED: "Some milestones have no date; they are taken at the end of the project.",
  RETENTION_UNDATED: "There is no date for the money the customer keeps back. Enter it in the billing terms.",
  RETENTION_PAID_UNDATED: "A subcontract has no date for the money kept back. Enter it on the subcontract.",
};

export default function ProjectCashCurve({ projectId }: { projectId: number }) {
  const view = useCheck<View>(`/v1/api/invoice/projects/${projectId}/cash-curve`);
  const [open, setOpen] = useState<string | null>(null);
  const c = view?.curve;
  if (!view?.on || !c || (c.months.length === 0 && !c.undatedIn && !c.undatedOut)) return null;
  const { currency } = view;
  // Inside an Arabic sentence an amount keeps its own direction, and its minus stays with it
  const amount = (v: number) => `\u2066${formatMoney(v, currency).replace("-", "-\u2060")}\u2069`;
  const money = (v: number) => <bdi dir="ltr" className="tabular-nums">{formatMoney(v, currency)}</bdi>;

  // Without a single dated amount the zeros say nothing about the project
  const summary = c.months.length === 0 ? st("No amount in it has a month yet") : [
    c.lowest < 0
      ? c.lowestMonth
        ? st("Needs up to {a} of the company's money, at the end of {m}", { a: amount(-c.lowest), m: formatMonth(c.lowestMonth) })
        : st("{a} of the company's money is in it now, the most from here on", { a: amount(-c.lowest) })
      : st("Its own money is enough from now on, never below {a}", { a: amount(c.lowest) }),
    c.lowest < 0 && c.end >= 0 && c.coversFrom && st("covered from {m}", { m: formatMonth(c.coversFrom) }),
    st("ends at {a}", { a: amount(c.end) }),
    (c.undatedIn !== 0 || c.undatedOut !== 0) && st("some amounts have no month"),
  ].filter(Boolean).join(" · ");

  const name = (p: Part): ReactNode => {
    const n = p.reference ?? "";
    switch (p.kind) {
      case "CLAIM": return st(CLAIM[p.name ?? ""] ?? "Claim {n}", { n });
      case "MILESTONE": return <>{st("Milestone {n}", { n })} · <bdi>{p.name}</bdi></>;
      case "WORK": return st("Rest of the contract, evenly over the time left");
      case "RETENTION": return st("Money the customer kept back");
      case "BILL": return <>{st("Bill")} <bdi>{n}</bdi>{p.name && <> · <bdi>{p.name}</bdi></>}</>;
      case "SUBCONTRACT": return <>{st("Subcontract {n}, not billed yet", { n })} · <bdi>{p.name}</bdi></>;
      case "RETENTION_PAID": return <>{st("Money kept back, subcontract {n}", { n })} · <bdi>{p.name}</bdi></>;
      case "COST": return st("Other cost still expected");
      case "HOURS": return st("Hours charged");
      case "STOCK": return st("Stock used");
      default: return st("Other costs booked");
    }
  };

  const figures: [string, number][] = [["Received so far", c.received], ["Paid so far", c.paid], ["Balance now", c.now], ["Still to come in", c.expectedIn],
    ["Still to go out", c.expectedOut], ["At the end", c.end]];
  const both = (done: number, ahead: number) => (
    <>
      {done || ahead ? money(done + ahead) : "—"}
      {done !== 0 && ahead !== 0 && <span className="block text-[11px] text-slate-500 dark:text-gray-400">{st("of it expected")} {money(ahead)}</span>}
    </>
  );
  const moved = c.months.filter((m) => m.parts.length > 0);
  const now = view.today.slice(0, 7);

  return (
    <FoldBox name="cash-curve" title={st("Cash curve")} summary={summary} warn={c.lowest < 0 || c.months.length === 0}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 xl:grid-cols-6">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-500 dark:text-gray-400">{st(label)}</dt>
            <dd className={`text-sm font-semibold ${value < 0 ? "text-red-600 dark:text-red-400" : "text-slate-800 dark:text-white"}`}>{money(value)}</dd>
          </div>
        ))}
      </dl>
      {c.months.length > 0 && (
        <Suspense fallback={<div className="mt-3 h-72" />}>
          <Chart months={c.months} today={view.today} currency={currency} lowest={c.lowest} lowestMonth={c.lowestMonth} />
        </Suspense>
      )}
      <ul className="mt-2 space-y-1">
        {c.flags.filter((f) => FLAG[f]).map((f) => <li key={f} className={WARN}>{st(FLAG[f])}</li>)}
        {c.undatedIn !== 0 && <li className={WARN}>{st("Without a month, so not in the curve: {a} still to come in.", { a: amount(c.undatedIn) })}</li>}
        {c.undatedOut !== 0 && <li className={WARN}>{st("Without a month, so not in the curve: {a} still to go out.", { a: amount(c.undatedOut) })}</li>}
        {view.doubtful > 0 && <li className={WARN}>{st("Invoices more than 90 days overdue are not counted: {a}.", { a: amount(view.doubtful) })}</li>}
        {view.limited && <li className={WARN}>{st("You see your branches only: money of other branches is missing here, and cost they booked shows as still expected.")}</li>}
      </ul>
      {moved.length > 0 && (
        <div className="mt-2 overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead>
              <tr>
                <th className={TH}>{st("Month")}</th>
                <th className={`${TH} text-end`}>{st("Money in")}</th>
                <th className={`${TH} text-end`}>{st("Money out")}</th>
                <th className={`${TH} text-end`}>{st("Balance at the end")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {moved.map((m) => (
                <Fragment key={m.month}>
                  <tr>
                    <td className={TD}>
                      <button type="button" className="inline-flex items-center gap-1 whitespace-nowrap font-medium" aria-expanded={open === m.month} onClick={() => setOpen(open === m.month ? null : m.month)}>
                        {open === m.month ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />}
                        {formatMonth(m.month)}
                        {m.month === now && <span className="font-normal text-slate-500 dark:text-gray-400">({st("this month")})</span>}
                        {m.month > now && <span className="font-normal text-slate-500 dark:text-gray-400">({st("expected")})</span>}
                      </button>
                    </td>
                    <td className={`${TD} text-end`}>{both(m.in, m.inAhead)}</td>
                    <td className={`${TD} text-end`}>{both(m.out, m.outAhead)}</td>
                    <td className={`${TD} text-end font-medium`}><span className={m.balance < 0 ? "text-red-600 dark:text-red-400" : ""}>{money(m.balance)}</span></td>
                  </tr>
                  {open === m.month && m.parts.map((p, i) => (
                    <tr key={i} className="bg-slate-50 dark:bg-[#222222]">
                      <td className={TD}>
                        <div className="ps-5">
                          {name(p)}
                          <span className="block text-[11px] text-slate-500 dark:text-gray-400">{formatDate(p.date)}{!p.done && ` · ${st("expected")}`}</span>
                        </div>
                      </td>
                      <td className={`${TD} text-end`}>{IN.includes(p.kind) ? money(p.amount) : ""}</td>
                      <td className={`${TD} text-end`}>{IN.includes(p.kind) ? "" : money(p.amount)}</td>
                      <td className={TD} />
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={`${NOTE} mt-2`}>
        {view.usualDelay == null ? st("Claims are taken as paid {d} days after their day (the credit days of the billing terms).", { d: view.creditDays })
          : st("Claims are taken as paid {d} days after their day: the credit days of the billing terms and {u} days this customer usually pays late.", { d: view.creditDays + view.usualDelay, u: view.usualDelay })}
        {" "}{st("Bills count when they are paid, else on their due date. Hours, stock and other costs without a bill count on the day they were booked.")}
      </p>
      <p className={`${NOTE} mt-1`}>{st("Before VAT / GST. A forecast, not a figure in the books: it changes nothing.")}</p>
    </FoldBox>
  );
}
