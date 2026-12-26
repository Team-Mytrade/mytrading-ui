import { formatMoney } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Stock Aging: what to do with slow and dead stock (smart check inventory.slow-stock). Suggests only. */

interface Action { kind: "TRANSFER" | "RETURN" | "DISCOUNT"; quantity: number; from: string | null; to: string | null; reference: string | null; percent: number | null; months: number | null }
interface Advice { productId: number; code: string | null; name: string | null; slowQuantity: number; slowValue: number; daysSinceSale: number | null; dead: boolean; yearlyCost: number | null; actions: Action[] }
interface View { on: boolean; rate: number | null; slowAfterDays: number; coverDays: number; slowValue: number | null; yearlyCost: number | null; products: number; more: number; items: Advice[] }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";

function say(a: Action): string {
  if (a.kind === "TRANSFER") return st("Move {q} from {from} to {to}", { q: a.quantity, from: a.from ?? "", to: a.to ?? "" });
  if (a.kind === "RETURN") return st("Return {q} to the vendor against {ref}", { q: a.quantity, ref: a.reference ?? "" });
  return a.percent != null
    ? st("Sell {q} at about {p}% off (otherwise about {m} months to sell)", { q: a.quantity, p: a.percent, m: a.months ?? 0 })
    : st("Sell {q} at a discount (set a holding cost rate to size it)", { q: a.quantity });
}

export default function SlowStock() {
  const view = useCheck<View>("/v1/api/inventory/reports/slow-stock-actions");
  if (!view?.on) return null;
  if (view.items.length === 0) {
    return <FoldBox name="slow-stock" title={st("What to do with slow stock")} summary={st("No slow stock.")}><span /></FoldBox>;
  }
  const summary = st("{n} products with slow stock worth {v}", { n: view.products, v: formatMoney(view.slowValue ?? 0) })
    + (view.yearlyCost != null ? ` · ${st("keeping it costs {c} a year", { c: formatMoney(view.yearlyCost) })}` : "");
  return (
    <FoldBox name="slow-stock" title={st("What to do with slow stock")} summary={summary} warn>
      <div className="overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead>
            <tr>
              <th className={TH}>{st("Product")}</th>
              <th className={`${TH} text-end`}>{st("Slow")}</th>
              <th className={`${TH} text-end`}>{st("Value")}</th>
              <th className={TH}>{st("Last sold")}</th>
              <th className={TH}>{st("Suggested")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {view.items.map((i) => (
              <tr key={i.productId} data-product={i.code ?? i.productId}>
                <td className={TD}><bdi>{i.code ?? `#${i.productId}`}</bdi>{i.name && <> · <bdi>{i.name}</bdi></>}</td>
                <td className={`${TD} text-end`}>{i.slowQuantity}</td>
                <td className={`${TD} text-end`}>{formatMoney(i.slowValue)}</td>
                <td className={TD}>
                  {i.daysSinceSale == null ? st("never") : st("{d} days ago", { d: i.daysSinceSale })}
                  {i.dead && <span className="ms-1 font-semibold text-red-600 dark:text-red-400">({st("dead")})</span>}
                </td>
                <td className={TD}>
                  <ul className="space-y-0.5">{i.actions.map((a, n) => <li key={n} data-action={a.kind}>{say(a)}</li>)}</ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {view.more > 0 && <p className={`${NOTE} mt-1`}>{st("{n} more products with less slow stock are left out.", { n: view.more })}</p>}
      <p className={`${NOTE} mt-2`}>
        {st("In this order: move it to a warehouse that sells it and runs short, return what was bought in the last 120 days and not sold since, and discount the rest by about what keeping it would cost. Dead stock (no sale in a year) gets at least 25% off. Nothing is moved, priced or returned for you.")}
      </p>
    </FoldBox>
  );
}
