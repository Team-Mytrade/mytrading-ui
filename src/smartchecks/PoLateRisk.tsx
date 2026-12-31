import { formatDate } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Purchase Orders: open orders likely to arrive late and the customer orders they hold up (smart check purchase.late-risk). */

type Basis = "VENDOR" | "COMPANY" | "NONE";
interface Line { productId: number | null; productName: string; pending: number }
interface Waiting { salesOrderId: number; orderNumber: string; customerName: string | null; wantedBy: string | null; productName: string; pending: number; unit: string | null }
interface Risk { purchaseOrderId: number; poNumber: string; vendorName: string | null; due: string; expected: string; daysLate: number; overdue: boolean;
  usualDelay: number; basis: Basis; pastOrders: number; lines: Line[]; holdsUp: Waiting[]; moreHeldUp: number }
interface Result { today: string; companyDelay: number; companyPast: number; openChecked: number; noDueDate: number; risks: Risk[] }
interface View { on: boolean; salesUnavailable: boolean; result: Result | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 align-top text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;

export default function PoLateRisk() {
  const view = useCheck<View>("/v1/api/purchase/purchase-orders/late-risk");
  if (!view?.on || !view.result) return null;
  const r = view.result;
  const holding = r.risks.filter((x) => x.holdsUp.length > 0).length;
  const summary = r.risks.length === 0
    ? st("All {n} open orders with a date should arrive on time.", { n: r.openChecked - r.noDueDate })
    : st("{n} open orders likely late, {held} of them holding up customer orders", { n: r.risks.length, held: holding });
  const why = (x: Risk) => x.basis === "VENDOR"
    ? st("This vendor is usually {d} days late (from {n} orders).", { d: x.usualDelay, n: x.pastOrders })
    : x.basis === "COMPANY"
      ? st("Vendors are usually {d} days late (from {n} orders); this one has too few of its own.", { d: x.usualDelay, n: r.companyPast })
      : st("Already past its date and not received.");
  return (
    <div className="mb-4">
      <FoldBox name="po-late-risk" title={st("Purchase orders likely late")} summary={summary} warn={holding > 0}>
        {view.salesUnavailable && <p className={`${NOTE} mb-2`}>{st("The customer orders waiting couldn't be read just now; try again shortly.")}</p>}
        {r.risks.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs" data-po-late-risk>
              <thead>
                <tr>
                  <th className={TH}>{st("Order")}</th>
                  <th className={TH}>{st("Vendor")}</th>
                  <th className={TH}>{st("Expected by")}</th>
                  <th className={TH}>{st("Likely on")}</th>
                  <th className={TH}>{st("Why")}</th>
                  <th className={TH}>{st("Customer orders waiting")}</th>
                </tr>
              </thead>
              <tbody>
                {r.risks.map((x) => (
                  <tr key={x.purchaseOrderId} className="border-t border-slate-100 dark:border-gray-800">
                    <td className={TD}>
                      <a className="font-medium text-cyan-700 hover:underline dark:text-cyan-400"
                        href={`?purchaseOrderId=${x.purchaseOrderId}&poNumber=${encodeURIComponent(x.poNumber)}`}>{x.poNumber}</a>
                      <div className={NOTE}><bdi>{x.lines.map((l) => `${l.productName} × ${l.pending}`).join(st(", "))}</bdi></div>
                    </td>
                    <td className={TD}><bdi>{x.vendorName ?? "—"}</bdi></td>
                    <td className={TD}>{formatDate(x.due)}</td>
                    <td className={`${CELL} font-medium text-rose-700 dark:text-rose-400`}>
                      {formatDate(x.expected)}
                      <div className={NOTE}>{st("{d} days late", { d: x.daysLate })}</div>
                    </td>
                    <td className={TD}>{why(x)}</td>
                    <td className={TD}>
                      {x.holdsUp.length === 0 ? <span className={NOTE}>—</span> : (
                        <ul className="space-y-0.5">
                          {x.holdsUp.map((w) => (
                            <li key={`${w.salesOrderId}-${w.productName}`}>
                              <bdi>{w.orderNumber} · {w.customerName ?? ""}</bdi>{" "}
                              <span className={NOTE}>
                                <bdi>{w.productName} × {Number(w.pending).toLocaleString()} {w.unit ?? ""}</bdi>
                                {" · "}{w.wantedBy ? st("wanted by {date}", { date: formatDate(w.wantedBy) }) : st("no date")}
                              </span>
                            </li>
                          ))}
                          {x.moreHeldUp > 0 && <li className={NOTE}>{st("and {n} more", { n: x.moreHeldUp })}</li>}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={`${NOTE} mt-2`}>
          {r.noDueDate > 0 && <>{st("{n} open orders have no expected date, so they can't be judged.", { n: r.noDueDate })}{" "}</>}
          {st("A vendor's usual delay is the three-quarter mark of how late its orders' first goods arrived in the last 12 months (5 orders or more; else all vendors', from 10). Customer orders waiting are open sales orders for the same products wanted before the goods are likely in. It changes nothing: tell the customer or chase the vendor.")}
        </p>
      </FoldBox>
    </div>
  );
}
