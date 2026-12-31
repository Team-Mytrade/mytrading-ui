import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { CheckCircle2, Sparkles, TriangleAlert } from "lucide-react";
import { errorText } from "../access/accessApi";
import { t } from "../i18n/i18n";
import { MonitoringAlert } from "./monitoringApi";

/**
 * platform.ops-assistant: Platform → Monitoring's Explain, for MyTrade's operators. AI says what the alert means and puts
 * the steps of its RUNBOOKS.md section in the order that fits; a step whose runbook line wasn't found is marked. It runs
 * nothing.
 */

const URL = "/v1/api/common/platform/alerts/explain";
interface Step { what: string; runbookLine: string | null; fromRunbook: boolean }
interface Explained { alert: string; meaning: string; affects: string; firstLook: string; steps: Step[]; note: string; model: string }

/** Whether AI is set up on this server; asked once per page. */
export function useAlertExplain(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    axios.get<{ ready: boolean }>(URL).then(({ data }) => { if (live) setReady(!!data.ready); }).catch(() => { if (live) setReady(false); });
    return () => { live = false; };
  }, []);
  return ready;
}

export default function AlertExplain({ alert, onClose }: { alert: MonitoringAlert; onClose: () => void }) {
  const [answer, setAnswer] = useState<Explained | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The page refreshes its alerts every minute: ask once, for the alert as it was when Explain was clicked
  const asked = useRef(alert);

  useEffect(() => {
    let live = true;
    const alert = asked.current;
    axios.post<Explained>(URL, {
      name: alert.name, severity: alert.severity, area: alert.area, service: alert.service, summary: alert.summary, description: alert.description,
      state: alert.state, since: alert.since, forCompany: !!alert.tenant,
    }, { quiet: true } as object)
      .then(({ data }) => { if (live) setAnswer(data); })
      .catch((e) => { if (live) setError(errorText(e, t("The alert couldn't be explained"))); });
    return () => { live = false; };
  }, []);

  return (
    <div className="space-y-2 rounded-lg border border-cyan-200 bg-cyan-50/40 p-3 text-xs text-slate-700 dark:border-cyan-900 dark:bg-cyan-950/20 dark:text-gray-200" data-alert-explain>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1 font-semibold"><Sparkles className="h-3.5 w-3.5 text-cyan-600" />{t("What this alert means")}</p>
        <button type="button" className="text-cyan-700 hover:underline dark:text-cyan-300" onClick={onClose}>{t("Hide")}</button>
      </div>
      {!answer && !error && <p className="text-slate-500">{t("Reading the runbook…")}</p>}
      {error && <p className="text-red-700 dark:text-red-300" role="alert">{error}</p>}
      {answer && (
        <>
          <p dir="ltr" className="text-start">{answer.meaning}</p>
          {answer.affects && <p><span className="font-semibold">{t("Affects")}:</span> <bdi dir="ltr">{answer.affects}</bdi></p>}
          {answer.firstLook && <p><span className="font-semibold">{t("Look first at")}:</span> <bdi dir="ltr">{answer.firstLook}</bdi></p>}
          {answer.steps.length > 0 && (
            <ol dir="ltr" className="list-decimal space-y-1.5 ps-5 text-start">
              {answer.steps.map((s, i) => (
                <li key={i}>
                  <bdi dir="ltr">{s.what}</bdi>
                  {s.fromRunbook ? (
                    <span className="mt-0.5 flex items-start gap-1 text-slate-500"><CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" /><bdi dir="ltr">{s.runbookLine}</bdi></span>
                  ) : (
                    <span className="mt-0.5 flex items-start gap-1 text-amber-800 dark:text-amber-300"><TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" /><bdi>{t("Not found in the runbook: check before doing it.")}</bdi></span>
                  )}
                </li>
              ))}
            </ol>
          )}
          {answer.note && <p className="text-amber-800 dark:text-amber-300"><span className="font-semibold">{t("Not in the runbook")}:</span> <bdi dir="ltr">{answer.note}</bdi></p>}
          <p className="text-slate-500">
            {t("Written by AI from the alert and its section in RUNBOOKS.md, in English like the runbook. It runs nothing. Which company the alert is about isn't sent. Not counted against any company's AI uses.")}
          </p>
        </>
      )}
    </div>
  );
}
