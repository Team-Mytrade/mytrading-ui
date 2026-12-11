import { useEffect, useState } from "react";
import axios from "axios";
import { t } from "../../i18n/i18n";
import { formatDateTime, formatMoney } from "../../company/format";
import { DEAL_STAGE_OPTIONS } from "./crmShared";

// Deal stage history (backlog 8.4.21): every move of the deal from stage to stage, with who, when and how, and how long
// it stayed in each stage. Shown in the deal's details panel.

interface StageStep {
  fromStage?: string | null;
  toStage: string;
  via?: string | null;
  at?: string | null;
  byName?: string | null;
  amount?: number | null;
  currencyCode?: string | null;
  probability?: number | null;
  lostReason?: string | null;
  daysInStage?: number | null;
  current: boolean;
  // The pipeline stages' own names (8.6.2), when the deal is in a pipeline
  fromStageName?: string | null;
  toStageName?: string | null;
}

interface StageHistory {
  dealId: number;
  stage?: string | null;
  earlierMovesUnrecorded: boolean;
  steps: StageStep[];
  daysByStage: Record<string, number>;
}

const stageName = (stage?: string | null) =>
  t(String(DEAL_STAGE_OPTIONS.find((option) => option.id === stage)?.name ?? stage ?? ""));

// How the move happened, when it wasn't simply someone changing the stage
const VIA: Record<string, string> = {
  QUOTED: "A quotation was made from the deal",
  ACCEPTED: "The customer accepted the quotation",
};

const daysText = (days: number) =>
  days < 1 ? t("under a day") : days === 1 ? t("1 day") : t("{count} days", { count: String(days) });

export function DealStageHistory({ dealId }: { dealId: number }) {
  const [history, setHistory] = useState<StageHistory | null | "failed">(null);

  useEffect(() => {
    let live = true;
    setHistory(null);
    axios
      .get<StageHistory>(`/v1/api/crm/deals/${dealId}/stage-history`)
      .then((res) => live && setHistory(res.data))
      .catch(() => live && setHistory("failed"));
    return () => {
      live = false;
    };
  }, [dealId]);

  const spent = history && history !== "failed"
    ? Object.entries(history.daysByStage ?? {}).filter(([, days]) => days > 0)
    : [];

  return (
    <section className="record-detail-dashboard__section" aria-labelledby="deal-stage-history-title" data-stage-history>
      <div className="record-detail-dashboard__section-heading">
        <div>
          <p>{t("How the deal moved")}</p>
          <h3 id="deal-stage-history-title">{t("Stage history")}</h3>
        </div>
      </div>
      {history === null ? (
        <p className="px-1 py-3 text-xs text-slate-400">{t("Loading…")}</p>
      ) : history === "failed" ? (
        <p className="px-1 py-3 text-xs text-slate-400">{t("The stage history could not be loaded.")}</p>
      ) : (
        <div className="space-y-3 px-1 pb-2">
          {spent.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label={t("Time in each stage")}>
              {spent.map(([stage, days]) => (
                <span key={stage} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 dark:bg-white/10 dark:text-gray-200">
                  {stageName(stage)} · {daysText(days)}
                </span>
              ))}
            </div>
          )}
          {history.steps.length === 0 ? (
            <p className="text-xs text-slate-500">{t("No stage moves recorded yet.")}</p>
          ) : (
            <ol className="relative space-y-3 border-s border-slate-200 ps-4 dark:border-white/15">
              {[...history.steps].reverse().map((step, i) => (
                <li key={i} className="relative">
                  <span className={`absolute -start-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-gray-900 ${
                    step.toStage === "WON" ? "bg-emerald-500" : step.toStage === "LOST" ? "bg-rose-500" : "bg-cyan-500"}`} />
                  <p className="text-sm font-medium text-slate-800 dark:text-gray-100">
                    {step.fromStage || step.fromStageName
                      ? t("{from} → {to}", { from: step.fromStageName || stageName(step.fromStage), to: step.toStageName || stageName(step.toStage) })
                      : t("Created at {stage}", { stage: step.toStageName || stageName(step.toStage) })}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {[step.at ? formatDateTime(step.at) : null, step.byName, step.via && VIA[step.via] ? t(VIA[step.via]) : null]
                      .filter(Boolean).join(" · ")}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {[step.amount != null ? formatMoney(step.amount, step.currencyCode || undefined) : null,
                      step.probability != null && step.toStage !== "WON" && step.toStage !== "LOST" ? `${step.probability}%` : null,
                      step.lostReason,
                      step.daysInStage != null
                        ? step.current
                          ? t("in this stage for {time}", { time: daysText(step.daysInStage) })
                          : t("{time} in {stage}", { time: daysText(step.daysInStage), stage: step.toStageName || stageName(step.toStage) })
                        : null]
                      .filter(Boolean).join(" · ")}
                  </p>
                </li>
              ))}
            </ol>
          )}
          {history.earlierMovesUnrecorded && (
            <p className="text-[11px] text-slate-400">{t("Moves made before stage history was kept aren't listed.")}</p>
          )}
        </div>
      )}
    </section>
  );
}
