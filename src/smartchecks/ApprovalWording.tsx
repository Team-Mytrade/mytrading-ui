import { useState } from "react";
import axios from "axios";
import { Loader2, WandSparkles } from "lucide-react";
import { language } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import { aw } from "./approvalWordingWords";
import { useCheck } from "./SmartCheckPanels";

const URL = "/v1/api/common/approval-wording";
interface Wording { advice: string; question: string; unknown: string[]; usedThisMonth: number; monthlyLimit?: number | null }

const LINK = "font-semibold underline-offset-2 hover:underline disabled:opacity-60";

/**
 * The approval helper's suggestion in free words, on a click (one AI use). Sends what stands on the screen: the rules'
 * suggestion with its points, and the document's own lines without the customer's, vendor's or employee's name. Not shown
 * when AI can't be used. Give it a key, so that an answer never stands beside another document.
 */
export default function ApprovalWording({ kind, say, points, about }: {
  kind: string; say: string; points: { weight: string; text: string }[]; about?: string[];
}) {
  const ai = useCheck<{ ready: boolean }>(URL);
  const [found, setFound] = useState<Wording | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  if (!ai?.ready || points.length === 0) return null;

  const ask = async () => {
    setAsking(true);
    setError(null);
    try {
      const res = await axios.post<Wording>(URL, { kind, say, points, about, language: language() }, { quiet: true } as object);
      setFound(res.data);
    } catch (err) {
      setError(aw(apiError(err, "It couldn't be explained right now")));
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="mt-2 border-t border-current/20 pt-2" data-approval-wording aria-live="polite">
      {asking ? (
        <p className="flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />{aw("Weighing the points…")}</p>
      ) : found ? (
        <div className="flex items-start gap-1.5">
          <WandSparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1 break-words">
            <p dir="auto">{found.advice}</p>
            {found.question && <p dir="auto"><span className="font-semibold">{aw("Ask first")}:</span> {found.question}</p>}
            {found.unknown.length > 0 && <p className="font-semibold">{aw("Not in the points above, check first: {what}", { what: found.unknown.join(", ") })}</p>}
            <p className="opacity-80">
              {aw("Written by AI from the points above; it decides nothing.")}{" "}
              {found.monthlyLimit != null && aw("AI uses this month: {used} of {limit}", { used: String(found.usedThisMonth + 1), limit: String(found.monthlyLimit) })}
            </p>
          </div>
          <button type="button" className={LINK} onClick={() => setFound(null)}>{aw("Hide")}</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" className={`inline-flex items-center gap-1.5 ${LINK}`} onClick={() => void ask()}>
            <WandSparkles className="h-3.5 w-3.5" aria-hidden="true" />{aw("Explain with AI")}
          </button>
          {error && <span>{error}</span>}
        </div>
      )}
    </div>
  );
}
