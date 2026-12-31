import { useContext, useState } from "react";
import axios from "axios";
import { AuthContext } from "../context/AuthContext";
import { hasPermission } from "../access/access";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { formatMoney } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Sales Targets: a realistic revenue target per sales person for a coming month, from recent sales and the season (smart check reports.targets). */

type Verdict = "NO_TARGET" | "LOW" | "FAIR" | "STRETCH";
interface Person { salesPersonId: number; name: string | null; recent: number[]; recentAverage: number; lastYear: number | null;
  suggested: number | null; low: number | null; high: number | null; target: number | null; verdict: Verdict | null; targetsSet: number; targetsMet: number }
interface Result { month: string; recentMonths: string[]; seasonKnown: boolean; season: number; people: Person[];
  total: { suggested: number; target: number; companyLikely: number } }
interface View { on: boolean; targetsUnavailable: boolean; suggestion: Result | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const NUM = `${TD} text-end tabular-nums`;
const WORD: Record<Verdict, string> = { NO_TARGET: "No target yet", LOW: "Low", FAIR: "Fair", STRETCH: "Stretch" };
const TONE: Record<Verdict, string> = {
  NO_TARGET: "text-slate-500", LOW: "text-amber-700 dark:text-amber-400", FAIR: "text-emerald-700 dark:text-emerald-400",
  STRETCH: "text-rose-700 dark:text-rose-400",
};

function shift(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function TargetSuggestions({ onUsed }: { onUsed?: () => void }) {
  const { access } = useContext(AuthContext);
  const canSet = hasPermission(access, "SALES:CREATE");
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(shift(thisMonth, 1));
  const [used, setUsed] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState<number | null>(null);
  const view = useCheck<View>(`/v1/api/invoice/reports/sales/target-suggestions?month=${month}`);
  if (!view?.on || !view.suggestion) return null;
  const r = view.suggestion;
  const money = (v: number | null) => (v == null ? "—" : formatMoney(Number(v)));
  const targetOf = (p: Person) => used[`${r.month}:${p.salesPersonId}`] ?? p.target;
  const open = r.people.filter((p) => p.suggested != null && targetOf(p) == null).length;
  const summary = r.people.length === 0
    ? st("No sales people with recent sales or targets")
    : st("{month}: suggested {total} across {n} people; {open} without a target yet", { month: r.month, total: money(r.total.suggested), n: r.people.length, open });

  const use = async (p: Person) => {
    if (p.suggested == null) return;
    const [y, m] = r.month.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    setSaving(p.salesPersonId);
    try {
      await axios.post("/v1/api/sales/sales-targets", {
        id: 0, salesPersonId: p.salesPersonId, salesPersonName: p.name ?? "", salesPersonCode: "", targetType: "REVENUE",
        targetAmount: p.suggested, period: r.month, achievedAmount: 0, targetYear: y, targetMonth: m,
        startDate: `${r.month}-01`, endDate: `${r.month}-${String(last).padStart(2, "0")}`,
        remarks: "Suggested from recent sales", status: "ON_TRACK",
      });
      setUsed((u) => ({ ...u, [`${r.month}:${p.salesPersonId}`]: p.suggested as number }));
      ToasterService.success(st("Target saved"), st("{name}, {month}: {amount}", { name: p.name ?? `#${p.salesPersonId}`, month: r.month, amount: money(p.suggested) }));
      onUsed?.();
    } catch (e) {
      ToasterService.error(apiError(e, st("Target not set")));
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="mb-4">
      <FoldBox name="target-suggestions" title={st("Suggested targets")} summary={summary} warn={open > 0}>
        <label className="mb-2 flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
          <span>{st("Month")}</span>
          <input type="month" value={month} min={thisMonth} max={shift(thisMonth, 12)} onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-gray-600 dark:bg-[#1e1e1e]" />
        </label>
        {view.targetsUnavailable && <p className={`${NOTE} mb-2`}>{st("The targets couldn't be read just now; try again shortly.")}</p>}
        {r.people.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs" data-target-suggestions>
              <thead>
                <tr>
                  <th className={TH}>{st("Sales person")}</th>
                  <th className={`${TH} text-end`}>{st("Last 3 months")}</th>
                  <th className={`${TH} text-end`}>{st("Same month last year")}</th>
                  <th className={`${TH} text-end`}>{st("Suggested")}</th>
                  <th className={`${TH} text-end`}>{st("Likely range")}</th>
                  <th className={`${TH} text-end`}>{st("Target set")}</th>
                  <th className={TH}>{st("Set target is")}</th>
                  <th className={TH}>{st("Past targets met")}</th>
                  <th className={TH} />
                </tr>
              </thead>
              <tbody>
                {r.people.map((p) => {
                  const target = targetOf(p);
                  const verdict = used[`${r.month}:${p.salesPersonId}`] != null ? "FAIR" : p.verdict;
                  return (
                    <tr key={p.salesPersonId} className="border-t border-slate-100 dark:border-gray-800">
                      <td className={TD}><bdi>{p.name ?? `#${p.salesPersonId}`}</bdi></td>
                      <td className={NUM} title={p.recent.map((v, i) => `${r.recentMonths[i]}: ${money(v)}`).join("\n")}>{money(p.recentAverage)}</td>
                      <td className={NUM}>{money(p.lastYear)}</td>
                      <td className={`${NUM} font-semibold`}>{p.suggested == null ? <span className="font-normal text-slate-500">{st("Too little to go by")}</span> : money(p.suggested)}</td>
                      <td className={NUM}>{p.low == null ? "—" : <bdi>{`${money(p.low)} – ${money(p.high)}`}</bdi>}</td>
                      <td className={NUM}>{money(target)}</td>
                      <td className={`${CELL} ${verdict ? TONE[verdict] : PLAIN}`}>{verdict ? st(WORD[verdict]) : "—"}</td>
                      <td className={TD}>{p.targetsSet > 0 ? st("{met} of {set}", { met: p.targetsMet, set: p.targetsSet }) : "—"}</td>
                      <td className={TD}>
                        {canSet && p.suggested != null && target == null && (
                          <button type="button" disabled={saving === p.salesPersonId} onClick={() => use(p)}
                            className="rounded border border-cyan-600 px-2 py-0.5 text-cyan-700 hover:bg-cyan-50 disabled:opacity-50 dark:text-cyan-300 dark:hover:bg-cyan-950/30">
                            {st("Use")}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                <tr className="border-t border-slate-100 font-semibold dark:border-gray-800">
                  <td className={TD}>{st("All people")}</td>
                  <td className={NUM} />
                  <td className={NUM} />
                  <td className={NUM}>{money(r.total.suggested)}</td>
                  <td className={NUM} />
                  <td className={NUM}>{money(r.total.target + Object.entries(used).filter(([k]) => k.startsWith(`${r.month}:`)).reduce((s, [, v]) => s + v, 0))}</td>
                  <td className={TD} colSpan={3} />
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className={`${NOTE} mt-2`}>
          {st("The whole company is likely to sell about {amount} that month, people or not.", { amount: money(r.total.companyLikely) })}{" "}
          {r.seasonKnown
            ? st("Suggested = the average of the last 3 full months ({from} to {to}) × how that month usually sells against them ({season}×, from up to 24 months of the company's sales).",
              { from: r.recentMonths[0], to: r.recentMonths[r.recentMonths.length - 1], season: r.season.toLocaleString(undefined, { maximumFractionDigits: 2 }) })
            : st("Suggested = the average of the last 3 full months ({from} to {to}); under 12 months of sales, so the season isn't taken into account.",
              { from: r.recentMonths[0], to: r.recentMonths[r.recentMonths.length - 1] })}{" "}
          {st("The range is how much the person's month varied over the last 6. Too little to go by: sales in fewer than 3 of the last 6 months. A set target over 1.25× the suggestion is a stretch, under 0.8× low. Sales are invoices net of tax less credit notes, in the company's currency. Use saves the suggestion as the person's revenue target; nothing changes otherwise.")}
        </p>
      </FoldBox>
    </div>
  );
}
