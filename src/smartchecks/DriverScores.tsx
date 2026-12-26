import { useContext } from "react";
import { hasPermission } from "../access/access";
import { AuthContext } from "../context/AuthContext";
import { formatDate, formatNumber } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Delivery runs: drivers over the last 90 days, for whoever manages deliveries. Shows nothing while the check is off. */

interface Fuel { vehiclePlate: string; per100Km: number; unit: string; percentOver: number | null }
interface Driver { userId: string; name: string | null; score: number | null; runs: number; drops: number; judged: number; onTime: number; broughtBack: number; km: number; fuel: Fuel[] }
interface View { on: boolean; from: string; to: string; least: number; drivers: Driver[]; noDriver: number }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 text-sm text-slate-700 dark:text-gray-200";
const ltr = (s: string) => `\u2066${s}\u2069`;

export default function DriverScores() {
  const { access } = useContext(AuthContext);
  const view = useCheck<View>(hasPermission(access, "DELIVERY:APPROVE") ? "/v1/api/delivery/runs/driver-scores" : null);
  if (!view?.on) return null;
  return (
    <div className="mt-4">
      <FoldBox name="driver-scores" title={st("Driver scores")} summary={view.drivers.length === 0 ? st("No runs with a driver yet") : st("Drivers in the last 90 days: {n}", { n: view.drivers.length })}>
        {view.drivers.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem]">
              <thead><tr className="border-b border-slate-200 dark:border-gray-700">
                {["Driver", "Score", "On time", "Brought back", "Runs", "Km driven", "Fuel"].map((h) => <th key={h} className={TH}>{st(h)}</th>)}
              </tr></thead>
              <tbody>
                {view.drivers.map((d) => (
                  <tr key={d.userId} className="border-b border-slate-100 dark:border-gray-800">
                    <td className={TD}><bdi>{d.name ?? d.userId}</bdi></td>
                    <td className={`${TD} font-semibold`}>{d.score ?? <span className="text-xs font-normal text-slate-500 dark:text-gray-400">{st("too few drops")}</span>}</td>
                    <td className={TD}>{d.judged === 0 ? "—" : ltr(`${Math.round((d.onTime / d.judged) * 100)}% (${d.onTime} / ${d.judged})`)}</td>
                    <td className={TD}>{ltr(`${d.broughtBack} / ${d.drops}`)}</td>
                    <td className={TD}>{d.runs}</td>
                    <td className={TD}>{formatNumber(d.km, 0)}</td>
                    <td className={TD}>{d.fuel.length === 0 ? "—" : d.fuel.map((f) => (
                      <span key={f.vehiclePlate} className="block text-xs">{ltr(`${f.vehiclePlate}: ${f.per100Km} ${f.unit}/100 km`)}
                        {f.percentOver !== null && f.percentOver !== 0 ? ` (${f.percentOver > 0 ? st("{n}% more than expected", { n: f.percentOver }) : st("{n}% less than expected", { n: -f.percentOver })})` : ""}</span>))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={`mt-2 ${NOTE}`}>
          {st("{from} to {to}. The score is 70 for drops on time and 30 for drops not brought back, from {least} drops with a planned time on. Traffic, a tight plan or a customer who refuses also lower it. Fuel is the vehicle's own, over a year, shown when the driver drove at least 80% of its km; it isn't in the score.",
            { from: formatDate(view.from), to: formatDate(view.to), least: view.least })}
          {view.noDriver > 0 ? ` ${st("Runs without a driver's trip, not counted: {n}.", { n: view.noDriver })}` : ""}
        </p>
      </FoldBox>
    </div>
  );
}
