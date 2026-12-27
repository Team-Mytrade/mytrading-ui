import { useContext, useState } from "react";
import axios from "axios";
import { AuthContext } from "../context/AuthContext";
import { hasPermission } from "../access/access";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { formatNumber } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Reorder Suggestions: proposed reorder level, maximum and safety stock per product and warehouse (smart check inventory.reorder-levels). */

type Status = "NOT_SET" | "TOO_LOW" | "TOO_HIGH" | "OK";
interface Level { productId: number; productCode: string | null; productName: string; unit: string | null; warehouseId: number; warehouseName: string;
  stockLevelId: number | null; onHand: number; currentLevel: number | null; dailyDemand: number; dailySpread: number; leadDays: number; leadSpread: number;
  leadOrders: number; leadFrom: "PRODUCT" | "VENDOR" | "DEFAULT"; safetyStock: number; fromLateDeliveries: number; reorderLevel: number; maximum: number; status: Status }
interface Result { serviceLevel: number; coverDays: number; weeks: number; checked: number; tooLow: number; notSet: number; tooHigh: number; levels: Level[]; more: number }
interface View { on: boolean; perWarehouse: boolean; result: Result | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const NUM = `${TD} text-end tabular-nums`;
const TONE: Record<Status, string> = {
  TOO_LOW: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
  NOT_SET: "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  TOO_HIGH: "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
  OK: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
};
const LABEL: Record<Status, string> = { TOO_LOW: "Too low", NOT_SET: "Not set", TOO_HIGH: "Too high", OK: "About right" };

export default function ReorderLevels({ serviceLevel, coverDays }: { serviceLevel: number; coverDays: number }) {
  const view = useCheck<View>(`/v1/api/purchase/reorder/levels?serviceLevel=${serviceLevel}&coverDays=${coverDays}`);
  const { access } = useContext(AuthContext);
  const canSet = hasPermission(access, "INVENTORY:UPDATE");
  const [used, setUsed] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState<string | null>(null);
  if (!view?.on || !view.result) return null;
  const r = view.result;
  const key = (l: Level) => `${l.productId}-${l.warehouseId}`;
  const shown = r.levels.filter((l) => l.status !== "OK");
  // Rows set with Use since the figures came are no longer waiting.
  const fixed = (s: Status) => r.levels.filter((l) => l.status === s && used[key(l)] !== undefined).length;
  const low = r.tooLow - fixed("TOO_LOW"), none = r.notSet - fixed("NOT_SET"), high = r.tooHigh - fixed("TOO_HIGH");
  const summary = !view.perWarehouse ? st("Inventory sends no sales per warehouse yet.")
    : low + none + high === 0 ? st("All {n} reorder levels look about right.", { n: r.checked })
      : st("{low} too low, {none} not set, {high} too high, of {n}", { low, none, high, n: r.checked });

  const use = async (l: Level) => {
    if (!l.stockLevelId) return;
    setSaving(key(l));
    try {
      await axios.put(`/v1/api/inventory/stock-levels/${l.stockLevelId}/reorder-level`, null, { params: { level: l.reorderLevel } });
      setUsed((u) => ({ ...u, [key(l)]: l.reorderLevel }));
      ToasterService.success(st("Reorder level set"), st("{product} in {warehouse}: {n}", { product: l.productName, warehouse: l.warehouseName, n: l.reorderLevel }));
    } catch (e) {
      ToasterService.error(apiError(e, st("Reorder level not set")));
    } finally {
      setSaving(null);
    }
  };

  const why = (l: Level) => {
    const lead = l.leadFrom === "PRODUCT" ? st("{d} days from {n} orders", { d: l.leadDays, n: l.leadOrders })
      : l.leadFrom === "VENDOR" ? st("{d} days, the vendor's {n} orders", { d: l.leadDays, n: l.leadOrders })
        : st("{d} days (default)", { d: l.leadDays });
    return `${st("{d} a day", { d: formatNumber(l.dailyDemand) })} · ${lead}${l.leadSpread > 0 ? ` ± ${formatNumber(l.leadSpread)}` : ""}`;
  };

  return (
    <FoldBox name="reorder-levels" title={st("Reorder levels to review")} summary={summary} warn={low + none > 0}>
      {shown.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs" data-reorder-levels>
            <thead>
              <tr>
                <th className={TH}>{st("Product")}</th>
                <th className={TH}>{st("Warehouse")}</th>
                <th className={TH}>{st("Sales and lead time")}</th>
                <th className={`${TH} text-end`}>{st("Set now")}</th>
                <th className={`${TH} text-end`}>{st("Safety stock")}</th>
                <th className={`${TH} text-end`}>{st("Proposed level")}</th>
                <th className={`${TH} text-end`}>{st("Maximum")}</th>
                <th className={TH} />
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => {
                const done = used[key(l)];
                return (
                  <tr key={key(l)} className="border-t border-slate-100 dark:border-gray-800">
                    <td className={TD}><bdi>{l.productName}</bdi>{l.productCode && <div className={NOTE}><bdi>{l.productCode}</bdi></div>}</td>
                    <td className={TD}><bdi>{l.warehouseName}</bdi><div className={NOTE}>{st("{n} on hand", { n: formatNumber(l.onHand) })}</div></td>
                    <td className={TD}>{why(l)}</td>
                    <td className={NUM}>
                      {done ?? l.currentLevel ?? "—"}
                      <div><span className={`rounded px-1.5 text-[11px] font-medium ${TONE[done ? "OK" : l.status]}`}>{st(LABEL[done ? "OK" : l.status])}</span></div>
                    </td>
                    <td className={NUM}>
                      {formatNumber(l.safetyStock)}
                      {l.fromLateDeliveries > 0 && <div className={NOTE}>{st("{n} for late deliveries", { n: formatNumber(l.fromLateDeliveries) })}</div>}
                    </td>
                    <td className={`${NUM} font-semibold`}>{formatNumber(l.reorderLevel)}</td>
                    <td className={NUM}>{formatNumber(l.maximum)}</td>
                    <td className={TD}>
                      {canSet && l.stockLevelId && done === undefined && (
                        <button type="button" disabled={saving === key(l)} onClick={() => use(l)}
                          className="rounded-md border border-cyan-600 px-2 py-0.5 text-xs font-medium text-cyan-700 hover:bg-cyan-50 disabled:opacity-50 dark:text-cyan-300 dark:hover:bg-cyan-950/30">
                          {st("Use")}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {r.more > 0 && <tr><td className={NOTE} colSpan={8}>{st("and {n} more", { n: r.more })}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <p className={`${NOTE} mt-2`}>
        {st("From each warehouse's own sales over the last {w} weeks, at {s}% and {c} days of cover as chosen above. Safety stock = z × √(lead time × the daily sales spread² + daily sales² × the lead-time spread²), so a vendor that delivers unevenly needs more; the lead-time spread needs 3 orders. Reorder level = daily sales × lead time + safety stock; maximum = reorder level + the cover. Too low: under 80% of the proposal; too high: over 150% and a week of sales above it. Use sets the warehouse's reorder level; nothing changes otherwise.", { w: r.weeks, s: r.serviceLevel, c: r.coverDays })}
      </p>
    </FoldBox>
  );
}
