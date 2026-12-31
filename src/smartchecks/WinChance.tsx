import { formatMoney } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** CRM → Deals: each stage's chance of winning, learned from the company's closed deals (smart check crm.win-chance). */

interface Stage { id: number | null; name: string; fixed: number; closed: number; won: number; raw: number | null; learned: number | null; openDeals: number; openValue: number }
interface Lane { id: number | null; name: string; closed: number; won: number; stages: Stage[]; openDeals: number; weightedFixed: number; weightedLearned: number }
interface View { on: boolean; allowed: boolean; from: string | null; closedDeals: number; currency: string | null; pipelines: Lane[] }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 align-top text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;

export default function WinChance() {
  const view = useCheck<View>("/v1/api/crm/pipelines/win-chance");
  if (!view?.on || !view.allowed || view.pipelines.length === 0) return null;
  const money = (v: number) => formatMoney(v, view.currency ?? undefined);
  const fixed = view.pipelines.reduce((s, p) => s + p.weightedFixed, 0);
  const learned = view.pipelines.reduce((s, p) => s + p.weightedLearned, 0);
  const summary = view.closedDeals === 0 ? st("No deals won or lost in the last two years yet.")
    : st("Weighted pipeline {l} by your own results, {f} by the fixed percentages", { l: money(learned), f: money(fixed) });
  return (
    <FoldBox name="win-chance" title={st("Learned win chance")} summary={summary} warn={Math.abs(learned - fixed) > fixed * 0.2 && fixed > 0}>
      <p className={NOTE}>{st("From {n} deals won or lost since {d}. A deal counts for the furthest stage it reached and every stage before it.", { n: view.closedDeals, d: view.from ?? "" })}</p>
      {view.pipelines.map((p) => (
        <div key={p.id ?? "standard"} className="mt-3" data-win-pipeline>
          <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200"><bdi>{p.name}</bdi> · {st("{w} won of {n} closed", { w: p.won, n: p.closed })}</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr>
                  <th className={TH}>{st("Stage")}</th>
                  <th className={`${TH} text-end`}>{st("Fixed %")}</th>
                  <th className={`${TH} text-end`}>{st("Learned %")}</th>
                  <th className={`${TH} text-end`}>{st("Reached it")}</th>
                  <th className={`${TH} text-end`}>{st("Won")}</th>
                  <th className={`${TH} text-end`}>{st("Open now")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {p.stages.map((s) => {
                  const far = s.learned != null && Math.abs(s.learned - s.fixed) >= 15;
                  return (
                    <tr key={s.id ?? s.name} data-stage={s.name}>
                      <td className={TD}><bdi>{s.name}</bdi></td>
                      <td className={`${TD} text-end`}>{s.fixed}%</td>
                      <td className={`${CELL} text-end ${far ? "font-semibold text-amber-700 dark:text-amber-300" : `font-medium ${PLAIN}`}`}>
                        {s.learned != null ? `${s.learned}%` : <span className="font-normal text-slate-500" title={st("Fewer than 10 closed deals reached this stage")}>{st("too few deals")}</span>}
                      </td>
                      <td className={`${TD} text-end`}>{s.closed}</td>
                      <td className={`${TD} text-end`}>{s.won}</td>
                      <td className={`${TD} text-end`}>{s.openDeals ? `${s.openDeals} · ${money(s.openValue)}` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <p className={`${NOTE} mt-2`}>{st("With few deals the learned figure leans on the fixed one. It changes no deal or stage: to use it, change the stage's probability in CRM Settings → Pipelines.")}</p>
    </FoldBox>
  );
}
