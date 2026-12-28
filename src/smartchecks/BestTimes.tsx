import { useState } from "react";
import axios from "axios";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { usePermissions } from "../access/usePermissions";
import { formatDateTime } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Tasks: call follow-ups set outside the time their customer or lead is usually reached, with a better time (smart check crm.contact-timing). */

interface Pattern { key: string; reaches: number; band: number; inBand: number; day: string | null; onDay: number; days: string[] }
interface Advice { activityId: number; key: string; name: string | null; title: string; scheduledTime: string; assignedTo: string | null;
  overdue: boolean; pattern: Pattern; suggested: string | null }
interface Result { now: string; followUps: number; checked: number; fitting: number; unknown: number; advice: Advice[] }
interface View { on: boolean; result: Result | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 text-xs text-slate-700 dark:text-gray-200";
const DAY: Record<string, string> = { MONDAY: "Monday", TUESDAY: "Tuesday", WEDNESDAY: "Wednesday", THURSDAY: "Thursday", FRIDAY: "Friday", SATURDAY: "Saturday", SUNDAY: "Sunday" };
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

export default function BestTimes({ onMoved }: { onMoved?: () => void }) {
  const { canUpdate } = usePermissions("CRM");
  const [round, setRound] = useState(0);
  const [moving, setMoving] = useState<number | null>(null);
  const view = useCheck<View>(`/v1/api/crm/activities/best-times${round ? `?r=${round}` : ""}`);
  if (!view?.on || !view.result) return null;
  const r = view.result;
  const summary = r.checked === 0
    ? st("No call follow-ups with a known best time in the next two weeks")
    : st("{n} of {checked} call follow-ups are outside the time the customer usually answers", { n: r.advice.length, checked: r.checked });

  const usually = (p: Pattern) => {
    // kept left to right inside an Arabic sentence, or it reads 16:00–14:00
    const hours = `\u2066${hh(p.band)}–${hh(p.band + 2)}\u2069`;
    return p.day
      ? st("{day}s, {hours} ({inBand} of {n} times in those hours)", { day: st(DAY[p.day] ?? p.day), hours, inBand: p.inBand, n: p.reaches })
      : st("Any of their days, {hours} ({inBand} of {n} times in those hours)", { hours, inBand: p.inBand, n: p.reaches });
  };

  const move = async (a: Advice) => {
    if (!a.suggested) return;
    setMoving(a.activityId);
    try {
      await axios.put(`/v1/api/crm/activities/${a.activityId}/time`, null, { params: { at: a.suggested } });
      ToasterService.success(st("Follow-up moved"), st("{title}: {when}", { title: a.title, when: formatDateTime(a.suggested) }));
      setRound((n) => n + 1);
      onMoved?.();
    } catch (e) {
      ToasterService.error(apiError(e, st("Follow-up not moved")));
    } finally {
      setMoving(null);
    }
  };

  return (
    <div className="mb-4">
      <FoldBox name="best-times" title={st("Best time to call")} summary={summary} warn={r.advice.length > 0}>
        {r.advice.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs" data-best-times>
              <thead>
                <tr>
                  <th className={TH}>{st("Follow-up")}</th>
                  <th className={TH}>{st("Customer or lead")}</th>
                  <th className={TH}>{st("Set for")}</th>
                  <th className={TH}>{st("Usually answers")}</th>
                  <th className={TH}>{st("Better time")}</th>
                  <th className={TH} />
                </tr>
              </thead>
              <tbody>
                {r.advice.map((a) => (
                  <tr key={a.activityId} className="border-t border-slate-100 dark:border-gray-800">
                    <td className={TD}><bdi>{a.title}</bdi>{a.assignedTo && <span className="block text-slate-500"><bdi>{a.assignedTo}</bdi></span>}</td>
                    <td className={TD}><bdi>{a.name ?? "—"}</bdi></td>
                    <td className={TD}>
                      <bdi>{formatDateTime(a.scheduledTime)}</bdi>
                      {a.overdue && <span className="block text-rose-700 dark:text-rose-400">{st("Overdue")}</span>}
                    </td>
                    <td className={TD}>{usually(a.pattern)}</td>
                    <td className={`${TD} font-semibold`}>{a.suggested ? <bdi>{formatDateTime(a.suggested)}</bdi> : st("No usable day near it")}</td>
                    <td className={TD}>
                      {canUpdate && a.suggested && (
                        <button type="button" disabled={moving === a.activityId} onClick={() => move(a)}
                          className="rounded border border-cyan-600 px-2 py-0.5 text-cyan-700 hover:bg-cyan-50 disabled:opacity-50 dark:text-cyan-300 dark:hover:bg-cyan-950/30">
                          {st("Move")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={`${NOTE} mt-2`}>
          {st("Call follow-ups from a week ago to two weeks ahead: {checked} with a known best time, {fitting} already in it, {unknown} whose customer or lead hasn't been reached often enough to tell.",
            { checked: r.checked, fitting: r.fitting, unknown: r.unknown })}{" "}
          {st("The best time is learned from the last year: WhatsApp and email they sent, calls and meetings logged, and call tasks marked done on their day; what was sent to them doesn't count. Hours go in 2-hour bands; the usual band needs at least 4 reaches and 40% of them, the usual weekday likewise. The better time is the start of that band on the nearest usable day. Move changes only the follow-up's time.")}
        </p>
      </FoldBox>
    </div>
  );
}
