import { formatDate, formatMoney, formatNumber } from "../company/format";
import type { CheckResult } from "../sales/quoteCheckApi";
import { ncw } from "./nextCostWords";
import { useCheck } from "./SmartCheckPanels";

interface Line {
  productId: number; cost: number; low: number | null; high: number | null; freightKnown: boolean; local: boolean;
  reference: string | null; expectedDate: string | null; late: boolean;
}
interface View { on: boolean; lines: Line[] }

// Closer than this to today's cost is the same cost
const SAME = 0.01;

/**
 * Smart check trade.landed-estimate on a quotation: where the next delivery is expected to cost something else than the
 * stock the margin is judged on, and the margin it would leave. Only for people who may see cost (sales decides).
 * check: the form's line check, whose lines (counted from 1) are judged per base unit after every discount.
 */
export default function NextCosts({ check, currency, date, names }: {
  check: CheckResult | null; currency: string | null; date: string | null; names: string[];
}) {
  const ids = check?.costShown ? [...new Set(check.lines.map((l) => l.productId))].sort((a, b) => a - b) : [];
  const query = new URLSearchParams({ productIds: ids.join(",") });
  if (currency) query.set("currencyCode", currency);
  if (date) query.set("date", date);
  const view = useCheck<View>(ids.length > 0 ? `/v1/api/sales/quotations/next-costs?${query}` : null);
  if (!check || !view?.on) return null;
  const money = (v: number) => formatMoney(Number(v), { currency });
  const percent = (v: number) => formatNumber(v, 1);
  const floor = check.marginFloorPercent == null ? null : Number(check.marginFloorPercent);
  const rows = check.lines.flatMap((line) => {
    const next = view.lines.find((n) => n.productId === line.productId);
    const cost = line.unitCost == null ? null : Number(line.unitCost);
    if (!next || (cost != null && (Math.abs(Number(next.cost) - cost) < cost * SAME || money(next.cost) === money(cost)))) return [];
    const price = Number(line.netPrice);
    return [{ line, next, cost, then: price > 0 ? ((price - Number(next.cost)) / price) * 100 : null }];
  });
  if (rows.length === 0) return null;
  const low = (then: number | null) => then != null && (then < 0 || (floor != null && then < floor));
  const warn = rows.some((r) => low(r.then));
  return (
    <div data-smart-check="next-costs"
      className={`mt-2 rounded-lg border px-3 py-2 text-xs ${warn
        ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
        : "border-slate-200 bg-slate-50 text-slate-700 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-300"}`}>
      <p className="font-semibold">{ncw("What the next delivery will cost")}</p>
      <ul className="mt-1 space-y-1.5">
        {rows.map(({ line, next, cost, then }) => (
          <li key={line.line} data-line={line.line}>
            <span className="font-medium">{names[line.line - 1]}</span>{" — "}
            {[
              ncw(next.freightKnown ? "expected at {next}" : "expected at {next} without freight, which isn't known yet", { next: money(next.cost) }),
              next.low != null && next.high != null && Number(next.low) < Number(next.high) && ncw("between {low} and {high}", { low: money(next.low), high: money(next.high) }),
              cost == null ? ncw("nothing costed in stock today") : ncw("today's cost {cost}", { cost: money(cost) }),
            ].filter(Boolean).join(" · ")}
            <span className="opacity-80">
              {next.reference && <> · <bdi>{next.reference}</bdi></>}
              {next.late ? ` · ${ncw("late")}` : next.expectedDate ? ` · ${ncw("due {date}", { date: formatDate(next.expectedDate) })}` : ""}
            </span>
            {then != null && (
              <span className={`block ${low(then) ? "font-semibold" : ""}`}>
                {line.marginPercent == null || cost == null ? ncw("Margin then {then}%.", { then: percent(then) })
                  : ncw("Margin then {then}% instead of {now}%.", { then: percent(then), now: percent(Number(line.marginPercent)) })}
                {then < 0 ? ` ${ncw("That is below cost.")}` : low(then) ? ` ${ncw("That is under the company floor of {floor}%.", { floor: percent(floor as number) })}` : ""}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-1 opacity-80">{ncw("Per base unit, an estimate from your purchase orders and past shipments. It changes no price and asks for no approval.")}</p>
    </div>
  );
}
