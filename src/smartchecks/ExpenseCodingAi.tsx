import { useEffect, useState } from "react";
import axios from "axios";
import { Sparkles } from "lucide-react";
import { errorText } from "../access/accessApi";
import { t } from "../i18n/i18n";
import type { CodingField } from "./SmartCheckPanels";

/**
 * ap.coding, the AI part, on Record expense or income: when the description was never booked before, AI picks the
 * category and an account from the company's own chart. Only that list can come back; the person clicks what they take.
 */

const URL = "/v1/api/invoice/expenses-revenue/coding/ai";
interface Suggested { fields: CodingField[]; fromHistory: boolean; why: string | null; sure: "HIGH" | "MEDIUM" | "LOW" | null; warnings: string[]; usedThisMonth: number | null; monthlyLimit: number | null }

const NAME: Record<string, string> = { CATEGORY: "Category", ACCOUNT: "Ledger account" };
const SURE: Record<string, string> = { HIGH: "Likely", MEDIUM: "Possible", LOW: "A guess" };

export default function ExpenseCodingAi({ type, description, isSet, use, label }: {
  type: string; description: string; isSet: (f: CodingField) => boolean; use: (f: CodingField) => void; label: (f: CodingField) => string;
}) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Suggested | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    axios.get<{ ready: boolean }>(URL, { quiet: true } as object).then(({ data }) => { if (live) setReady(!!data.ready); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  // A new description or kind asks again
  useEffect(() => { setAnswer(null); setError(null); }, [type, description]);

  const words = description.trim();
  if (!ready || (type !== "EXPENSE" && type !== "REVENUE") || words.replace(/[^\p{L}]/gu, "").length < 3) return null;

  const ask = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await axios.post<Suggested>(URL, { type, description: words.slice(0, 200) }, { quiet: true } as object);
      setAnswer(data);
    } catch (e) {
      setError(errorText(e, t("AI couldn't suggest how to book it")));
    } finally {
      setBusy(false);
    }
  };

  const open = answer ? answer.fields.filter((f) => !isSet(f)) : [];
  return (
    <div className="mt-2 text-xs" data-coding-ai>
      {!answer && (
        <button type="button" onClick={ask} disabled={busy}
          className="inline-flex items-center gap-1 text-cyan-700 hover:underline disabled:opacity-60 dark:text-cyan-300">
          <Sparkles className="h-3.5 w-3.5" />{busy ? t("Asking AI…") : t("Suggest the category and account with AI")}
        </button>
      )}
      {error && <p className="mt-1 text-red-700 dark:text-red-300" role="alert">{error}</p>}
      {answer && (
        <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-cyan-900 dark:border-cyan-900/50 dark:bg-cyan-950/30 dark:text-cyan-200">
          <p className="flex items-center gap-1 font-semibold">
            <Sparkles className="h-3.5 w-3.5" />{answer.fromHistory ? t("As booked before") : t("Suggested by AI")}
            {answer.sure && <span className="font-normal opacity-70">· {t(SURE[answer.sure])}</span>}
          </p>
          {open.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-2">
              {open.map((f) => (
                <button key={f.field} type="button" onClick={() => use(f)} title={t("Click to use it")}
                  className="rounded-full border border-cyan-300 bg-white px-2.5 py-1 text-start hover:bg-cyan-100 dark:border-cyan-800 dark:bg-[#222222]">
                  {t(NAME[f.field] ?? f.field)}: <bdi className="font-semibold" dir={f.field === "ACCOUNT" ? "ltr" : undefined}>{f.label ?? label(f)}</bdi>
                </button>
              ))}
            </div>
          )}
          {answer.fields.length > 0 && open.length === 0 && <p className="mt-1 opacity-80">{t("The form has these already.")}</p>}
          {answer.why && <p className="mt-1.5" dir="ltr"><bdi>{answer.why}</bdi></p>}
          {answer.warnings.map((w) => <p key={w} className="mt-1 text-amber-800 dark:text-amber-300">{w}</p>)}
          {!answer.fromHistory && (
            <p className="mt-1.5 opacity-70">
              {t("Picked from your own chart of accounts; only the description was sent. Check it before saving.")}
              {answer.usedThisMonth != null && ` ${t("AI uses this month")}: ${answer.usedThisMonth}${answer.monthlyLimit != null ? ` / ${answer.monthlyLimit}` : ""}`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
