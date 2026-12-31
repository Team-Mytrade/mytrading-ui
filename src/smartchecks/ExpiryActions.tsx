import { Link } from "react-router-dom";
import { formatMoney } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import ExpiryBuyers from "./ExpiryBuyers";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Near Expiry: what to do with batches that won't sell before they expire (smart check inventory.expiry-actions). Suggests only. */

interface Action { kind: "TRANSFER" | "RETURN" | "DISCOUNT" | "WRITE_OFF"; quantity: number; toId: number | null; to: string | null; reference: string | null; supplier: string | null; percent: number | null }
interface Advice {
  productId: number; code: string | null; name: string | null; batchNumber: string; warehouseId: number; warehouse: string | null; expiry: string;
  daysLeft: number; quantity: number; reserved: number; perDay: number; needPerDay: number | null; atRisk: number; valueAtRisk: number; actions: Action[];
}
interface View { on: boolean; withinDays: number; atRiskUnits: number; atRiskValue: number | null; more: number; items: Advice[] }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const LINK = "ms-1 text-cyan-700 hover:underline dark:text-cyan-400";

function Say({ a, from }: { a: Action; from: string }) {
  if (a.kind === "TRANSFER") return <>{st("Move {q} from {from} to {to}", { q: a.quantity, from, to: a.to ?? "" })}</>;
  if (a.kind === "RETURN") {
    return (
      <>
        {a.supplier
          ? st("Return {q} to {vendor} against {ref}", { q: a.quantity, vendor: a.supplier, ref: a.reference ?? "" })
          : st("Return {q} to the vendor against {ref}", { q: a.quantity, ref: a.reference ?? "" })}{" "}
        <Link to="/purchase-service/returns" className={LINK}>{st("Purchase Returns")}</Link>
      </>
    );
  }
  if (a.kind === "WRITE_OFF") {
    return <>{st("Write off {q}: expired and too old to return", { q: a.quantity })}{" "}<Link to="/stock-adjustment" className={LINK}>{st("Stock Adjustment")}</Link></>;
  }
  return <>{st("Sell {q} at about {p}% off before it expires", { q: a.quantity, p: a.percent ?? 0 })}</>;
}

export default function ExpiryActions({ days, warehouseId }: { days: number; warehouseId: string }) {
  const view = useCheck<View>(`/v1/api/inventory/reports/near-expiry/actions?days=${days}${warehouseId ? `&warehouseId=${warehouseId}` : ""}`);
  if (!view?.on) return null;
  if (view.items.length === 0) {
    return <FoldBox name="expiry-actions" title={st("What to do before it expires")} summary={st("Every batch here should sell before it expires.")}><span /></FoldBox>;
  }
  const summary = st("{n} batches won't sell in time: {u} units worth {v}", { n: view.items.length + view.more, u: view.atRiskUnits, v: formatMoney(view.atRiskValue ?? 0) });
  return (
    <FoldBox name="expiry-actions" title={st("What to do before it expires")} summary={summary} warn>
      <div className="overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead>
            <tr>
              <th className={TH}>{st("Product")}</th>
              <th className={TH}>{st("Batch")}</th>
              <th className={`${TH} text-end`}>{st("Won't sell in time")}</th>
              <th className={TH}>{st("Sales pace")}</th>
              <th className={TH}>{st("Suggested")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {view.items.map((i) => (
              <tr key={`${i.productId}|${i.warehouseId}|${i.batchNumber}`} data-batch={i.batchNumber}>
                <td className={TD}><bdi>{i.code ?? `#${i.productId}`}</bdi>{i.name && <> · <bdi>{i.name}</bdi></>}</td>
                <td className={TD}>
                  <bdi className="font-mono">{i.batchNumber}</bdi> · {i.warehouse}
                  <span className="block text-slate-500">
                    {i.daysLeft < 0 ? st("expired {d} days ago", { d: -i.daysLeft }) : st("{d} days left", { d: i.daysLeft })}
                  </span>
                </td>
                <td className={`${TD} text-end`}>
                  {st("{r} of {q}", { r: i.atRisk, q: i.quantity })}
                  <span className="block text-slate-500">{formatMoney(i.valueAtRisk)}</span>
                </td>
                <td className={TD}>
                  {i.daysLeft < 0 ? "—" : st("sells {p} a day; needs {n}", { p: i.perDay, n: i.needPerDay ?? 0 })}
                </td>
                <td className={TD}>
                  <ul className="space-y-0.5">{i.actions.map((a, n) => <li key={n} data-action={a.kind}><Say a={a} from={i.warehouse ?? ""} /></li>)}</ul>
                  {i.daysLeft > 0 && <ExpiryBuyers productId={i.productId} daysLeft={i.daysLeft} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {view.more > 0 && <p className={`${NOTE} mt-1`}>{st("{n} more batches are left out.", { n: view.more })}</p>}
      <p className={`${NOTE} mt-2`}>
        {st("Each warehouse sells at its pace of the last 90 days, first-expiring batch first; reserved units go out anyway. In this order: move it, with 14 days or more left, to a warehouse that sells it fast enough after its own stock; return it to the vendor when its goods receipt is at most 120 days old; discount the rest by the days left (50% with 14 days or less, 30% up to 30, 20% up to 60, else 10%); write off expired stock too old to return. Nothing is moved, priced or returned for you.")}
      </p>
    </FoldBox>
  );
}
