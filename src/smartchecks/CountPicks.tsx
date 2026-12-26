import { useEffect, useState } from "react";
import axios from "axios";
import { CheckCircle2, Circle } from "lucide-react";
import { formatDate, formatNumber } from "../company/format";
import { st } from "./smartCheckWords";

/**
 * Stock Count → what to count next in the warehouse, with the reasons. The stock on hand isn't shown, so the count
 * isn't led by it. An item is ticked once it's in the count. Shows nothing while the check is off or without a connection.
 */

interface Reason { code: string; value: number | null; on: string | null }
interface Pick { productId: number; productCode: string | null; productName: string | null; reasons: Reason[] }
interface View { on: boolean; productsRead: boolean; picks: Pick[]; due: number; tracked: number }

const FIRST = 10;

const reasonText = (r: Reason): string | null => {
  switch (r.code) {
    case "NEGATIVE": return st("The books show less than zero.");
    case "HIGH_VALUE": return st("Among the most valuable items here.");
    case "DIFFERENCES": return st("Differences found in the last year: {value}.", { value: r.value ?? 0 });
    case "BUSY": return st("Moves a lot: {value} times in 90 days.", { value: formatNumber(r.value ?? 0, 0) });
    case "NEVER_COUNTED": return st("Never counted here.");
    case "LAST_COUNTED": return st("Last counted on {date}.", { date: formatDate(r.on) });
    default: return null;
  }
};

/** refresh: read again whenever it changes (the stock on hand was read again, as after a posted count). */
export default function CountPicks({ warehouseId, counted, refresh }: { warehouseId: string; counted: Set<number>; refresh: unknown }) {
  const [found, setFound] = useState<{ warehouseId: string; view: View } | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    if (!warehouseId || !refresh) return undefined;
    let current = true;
    axios.get<View>("/v1/api/inventory/stock-adjustments/count/picks", { params: { warehouseId } })
      .then((r) => { if (current) setFound({ warehouseId, view: r.data }); }).catch(() => undefined);
    return () => { current = false; };
  }, [warehouseId, refresh]);

  // Never another warehouse's list while this one's is on its way
  const view = found?.warehouseId === warehouseId ? found.view : null;
  if (!view?.on) return null;
  const shown = all ? view.picks : view.picks.slice(0, FIRST);
  const done = view.picks.filter((p) => counted.has(p.productId)).length;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="count-picks" aria-label={st("What to count next")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{st("What to count next")}</h2>
        {view.picks.length > 0 && <span className="text-xs text-slate-500 dark:text-gray-400">{st("Due: {due} · in this count: {done}", { due: formatNumber(view.due, 0), done })}</span>}
      </div>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
        {st("Chosen by fixed rules: the value here, past differences, how much it moves and when it was last counted. Scan or type an item to count it.")}
      </p>
      {!view.productsRead ? (
        <p className="py-3 text-sm text-amber-700 dark:text-amber-300" role="alert">{st("The product catalogue can't be read right now, so there is no list.")}</p>
      ) : view.picks.length === 0 ? (
        <p className="py-3 text-sm text-slate-500 dark:text-gray-400">{st("Nothing is due for a count here.")}</p>
      ) : (
        <ul className="mt-2 grid gap-x-6 md:grid-cols-2">
          {shown.map((p) => {
            const ticked = counted.has(p.productId);
            const Icon = ticked ? CheckCircle2 : Circle;
            return (
              <li key={p.productId} className="flex items-start gap-2 border-t border-slate-100 py-2 dark:border-gray-800">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ticked ? "text-emerald-600" : "text-slate-300 dark:text-gray-600"}`} role="img" aria-label={st(ticked ? "In this count" : "Not counted yet")} />
                <div className="min-w-0">
                  <p className={`text-sm ${ticked ? "text-slate-400" : "text-slate-800 dark:text-gray-100"}`}>
                    {p.productCode && <><bdi dir="ltr" className="font-semibold">{p.productCode}</bdi> · </>}{p.productName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">{p.reasons.map(reasonText).filter(Boolean).join(" ")}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {view.picks.length > FIRST && (
        <button type="button" className="mt-1 text-xs text-cyan-700 underline dark:text-cyan-400" onClick={() => setAll(!all)}>
          {all ? st("Show fewer") : st("Show {n}", { n: view.picks.length })}
        </button>
      )}
      {view.tracked > 0 && (
        <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">{st("Also due, but tracked by batch or serial (count those on Stock Adjustments): {n}", { n: view.tracked })}</p>
      )}
    </section>
  );
}
