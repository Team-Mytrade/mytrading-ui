import { useState } from "react";
import axios from "axios";
import { Loader2, WandSparkles } from "lucide-react";
import { language } from "../../i18n/i18n";
import { apiError } from "./crmShared";
import type { NextKind, Suggestion } from "./nextAction";
import { nw } from "./nextStepAiWords";

interface Pick {
  step: Suggestion;
  why: string;
  /** Figures in the sentence that the record doesn't have. */
  check: string[];
  usedThisMonth: number;
  monthlyLimit?: number | null;
}

const LINK = "shrink-0 font-semibold text-cyan-700 hover:underline disabled:opacity-60 dark:text-cyan-300";

/**
 * "Suggest with AI" under the next best action (NEXT-BEST-ACTION-DESIGN.md, slice 4): the AI picks one of the steps
 * possible on the record and says why. One click is one AI use; the rules' own step stays. Give it a key, so that an
 * answer never outlives the record or step it was asked on.
 */
export function NextStepAi({ kind, id, ruleCode, title, button, act, busy }: {
  kind: NextKind; id: number; ruleCode: string; title: (step: Suggestion) => string;
  /** The step's button, or null when it has none here. */
  button: (step: Suggestion) => string | null; act: (step: Suggestion, why: string) => void; busy: boolean;
}) {
  const [pick, setPick] = useState<Pick | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const ask = async () => {
    setAsking(true);
    setError(null);
    try {
      const res = await axios.post<Pick>(`/v1/api/crm/next-action/${kind}/${id}/ai`, null, { params: { language: language() }, quiet: true } as object);
      setPick(res.data);
    } catch (err) {
      setPick(null);
      setError(nw(apiError(err, "The step couldn't be suggested")));
    } finally {
      setAsking(false);
    }
  };

  const label = pick && button(pick.step);
  return (
    <div className="mt-2 border-t border-cyan-200 pt-2 text-xs dark:border-cyan-900" data-next-ai aria-live="polite">
      {asking ? (
        <p className="flex items-center gap-2 text-slate-600 dark:text-gray-300"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />{nw("Reading the record and its history…")}</p>
      ) : pick ? (
        <div className="flex items-start gap-2 text-slate-700 dark:text-gray-200">
          <WandSparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-600" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p><span className="text-slate-500 dark:text-gray-400">{nw(pick.step.code === ruleCode ? "AI agrees" : "AI suggests")}:</span> <span className="font-semibold">{title(pick.step)}</span></p>
            <p dir="auto" className="break-words">{pick.why}</p>
            {pick.check.length > 0 && <p className="text-amber-700 dark:text-amber-300">{nw("Not in the record, check first: {numbers}", { numbers: pick.check.join(", ") })}</p>}
            <p className="text-slate-500 dark:text-gray-400">
              {nw("Written by AI; check before you rely on it.")}{" "}
              {pick.monthlyLimit != null && nw("AI uses this month: {used} of {limit}", { used: String(pick.usedThisMonth + 1), limit: String(pick.monthlyLimit) })}
            </p>
          </div>
          {label && <button type="button" disabled={busy} onClick={() => act(pick.step, pick.why)} className={LINK}>{label}</button>}
          <button type="button" onClick={() => setPick(null)} className={LINK}>{nw("Hide")}</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" onClick={() => void ask()} className={`inline-flex items-center gap-1.5 ${LINK}`}>
            <WandSparkles className="h-3.5 w-3.5" aria-hidden="true" />{nw("Suggest with AI")}
          </button>
          <span className={error ? "text-rose-700 dark:text-rose-300" : "text-slate-500 dark:text-gray-400"}>
            {error ?? nw("Reads this record and its history and picks one step. It changes nothing.")}
          </span>
        </div>
      )}
    </div>
  );
}
