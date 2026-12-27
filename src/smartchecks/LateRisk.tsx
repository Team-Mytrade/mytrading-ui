import { useState } from "react";
import { Copy } from "lucide-react";
import { formatDate, formatTime } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Delivery Runs: stops likely to miss what the customer was promised, with a drafted notice (smart check delivery.late-risk). */

interface Stop {
  runId: number; runDate: string; vehiclePlate: string; started: boolean; deliveryOrderId: number; order: string; customer: string | null;
  windowFrom: string | null; windowTo: string | null; plannedEta: string; liveEta: string | null; delay: number; expected: string;
  promisedBy: string; minutesOver: number; risk: "LATE" | "AT_RISK"; notice: string | null;
}
interface View { on: boolean; companyDelay: number; learntFrom: number; stopsChecked: number; noPin: number; stops: Stop[] }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const clock = (iso: string) => formatTime(iso.slice(11, 16));

export default function LateRisk({ version }: { version?: number }) {
  const view = useCheck<View>(`/v1/api/delivery/runs/late-risk${version ? `?v=${version}` : ""}`);
  const [copied, setCopied] = useState<number | null>(null);
  if (!view?.on) return null;
  const late = view.stops.filter((s) => s.risk === "LATE").length;
  const close = view.stops.length - late;
  const title = st("Late delivery risk");
  const summary = view.stops.length === 0
    ? st("All {n} open stops of today and tomorrow should arrive on time.", { n: view.stopsChecked })
    : st("{late} stops expected late, {close} close to their promise, of {n} open stops", { late, close, n: view.stopsChecked });
  const copy = async (s: Stop) => {
    if (!s.notice) return;
    try { await navigator.clipboard.writeText(s.notice); setCopied(s.deliveryOrderId); } catch { setCopied(null); }
  };
  return (
    <FoldBox name="late-risk" title={title} summary={summary} warn={late > 0}>
      {view.stops.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead>
              <tr>
                <th className={TH}>{st("Order")}</th>
                <th className={TH}>{st("Run")}</th>
                <th className={TH}>{st("Promised by")}</th>
                <th className={TH}>{st("Expected")}</th>
                <th className={TH}>{st("Why")}</th>
                <th className={TH}>{st("Notice to the customer")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {view.stops.map((s) => (
                <tr key={`${s.runId}-${s.deliveryOrderId}`} data-late-risk={s.order}>
                  <td className={TD}><bdi>{s.order}</bdi>{s.customer && <> · <bdi>{s.customer}</bdi></>}</td>
                  <td className={TD}><bdi>{s.vehiclePlate}</bdi> · {formatDate(s.runDate)}</td>
                  <td className={TD}>{clock(s.promisedBy)}{s.windowTo ? "" : ` (${st("plan + 30 min")})`}</td>
                  <td className={TD}>
                    <span className={s.risk === "LATE" ? "font-semibold text-rose-700 dark:text-rose-300" : "font-medium text-amber-700 dark:text-amber-300"}>{clock(s.expected)}</span>
                    {" "}{s.risk === "LATE" ? st("{m} min late", { m: s.minutesOver }) : st("close")}
                  </td>
                  <td className={TD}>
                    {s.started ? st("live arrival time of the started run") : s.delay > 0 ? st("planned {p} + usual delay of {d} min", { p: clock(s.plannedEta), d: s.delay }) : st("planned {p}", { p: clock(s.plannedEta) })}
                  </td>
                  <td className={TD}>
                    {s.notice ? (
                      <div className="flex items-start gap-2">
                        <p className="max-w-md"><bdi>{s.notice}</bdi></p>
                        <button type="button" className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800" onClick={() => copy(s)}
                          title={st("Copy")} aria-label={st("Copy")}><Copy size={14} /></button>
                        {copied === s.deliveryOrderId && <span className={NOTE}>{st("Copied")}</span>}
                      </div>
                    ) : <span className={NOTE}>—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {view.noPin > 0 && <p className={`${NOTE} mt-1`}>{st("{n} stops have no map pin, so they can't be judged.", { n: view.noPin })}</p>}
      <p className={`${NOTE} mt-2`}>
        {view.learntFrom >= 10
          ? st("Runs not started yet usually arrive {d} minutes after plan (from {n} stops in the last 30 days).", { d: view.companyDelay, n: view.learntFrom })
          : st("Too few past stops to learn the usual delay yet, so runs not started are judged by their plan.")}
        {" "}{st("Promised by is the end of the delivery window, else the planned time plus 30 minutes. The notice is in the customer's language and is not sent: copy it into a message.")}
      </p>
    </FoldBox>
  );
}
