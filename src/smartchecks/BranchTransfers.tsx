import { formatMoney } from "../company/format";
import type { Branch } from "../company/branchesApi";
import { language } from "../i18n/i18n";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Demand Forecast: stock to move between branches ahead of their forecast (smart check inventory.transfers). Suggests only. */

interface Move { fromBranchId: number; fromWarehouse: string; toBranchId: number; toWarehouse: string; quantity: number; toFree: number; toNeed: number; fromFree: number; fromNeed: number }
interface Suggestion { productId: number; code: string | null; name: string | null; move: Move; value: number }
interface View { on: boolean; branches: number; coverDays: number; moves: Suggestion[]; value: number | null; namesMissing: boolean }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";

export default function BranchTransfers({ branches }: { branches: Branch[] }) {
  const view = useCheck<View>("/v1/api/inventory/demand-forecast/transfers");
  if (!view?.on) return null;
  const branchName = (id: number) => {
    const b = branches.find((x) => x.id === id);
    if (!b) return `#${id}`;
    return language() === "ar" && b.nameArabic ? b.nameArabic : b.name;
  };
  const title = st("Move stock between branches");
  if (view.branches < 2) return <FoldBox name="branch-transfers" title={title} summary={st("Needs at least two branches with warehouses.")}><span /></FoldBox>;
  if (view.moves.length === 0) return <FoldBox name="branch-transfers" title={title} summary={st("Every branch has what its forecast needs for {d} days, or no branch can spare it.", { d: view.coverDays })}><span /></FoldBox>;
  const summary = st("{n} transfers worth {v} would cover the next {d} days' forecast", { n: view.moves.length, v: formatMoney(view.value ?? 0), d: view.coverDays });
  return (
    <FoldBox name="branch-transfers" title={title} summary={summary} warn>
      <div className="overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead>
            <tr>
              <th className={TH}>{st("Product")}</th>
              <th className={TH}>{st("From")}</th>
              <th className={TH}>{st("To")}</th>
              <th className={`${TH} text-end`}>{st("Move")}</th>
              <th className={`${TH} text-end`}>{st("Value")}</th>
              <th className={TH}>{st("Why")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {view.moves.map((s, i) => (
              <tr key={i} data-transfer={s.code ?? s.productId}>
                <td className={TD}><bdi>{s.code ?? `#${s.productId}`}</bdi>{s.name && <> · <bdi>{s.name}</bdi></>}</td>
                <td className={TD}><bdi>{branchName(s.move.fromBranchId)}</bdi> · <bdi>{s.move.fromWarehouse}</bdi></td>
                <td className={TD}><bdi>{branchName(s.move.toBranchId)}</bdi> · <bdi>{s.move.toWarehouse}</bdi></td>
                <td className={`${TD} text-end font-medium`}>{s.move.quantity}</td>
                <td className={`${TD} text-end`}>{formatMoney(s.value)}</td>
                <td className={TD}>
                  {st("needs {n}, has {h}", { n: s.move.toNeed, h: s.move.toFree })} · {st("sender needs {n}, has {h}", { n: s.move.fromNeed, h: s.move.fromFree })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {view.namesMissing && <p className={`${NOTE} mt-1`}>{st("Product names could not be read just now.")}</p>}
      <p className={`${NOTE} mt-2`}>
        {st("A branch needs its forecast sales for {d} days (your days of cover), less what it has free. A sender keeps its own need plus a quarter. Nothing is moved: make the transfer on Stock Movements.", { d: view.coverDays })}
      </p>
    </FoldBox>
  );
}
