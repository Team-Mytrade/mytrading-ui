// Explain with AI below a tax return's review (tax.return-review): what the findings say together and what to look at first.
// The server works the findings out again and sends them without customers, vendors and document numbers; nothing is saved.
import { useState } from "react";
import axios from "axios";
import { Loader2, WandSparkles } from "lucide-react";
import { errorText } from "../../access/accessApi";
import { language, t } from "../../i18n/i18n";
import { useCheck } from "../../smartchecks/SmartCheckPanels";

export type ReturnAsked = { kind: "VAT"; from: string; to: string } | { kind: "GST"; period: string; quarter: boolean } | { kind: "CORPORATE_TAX"; id: number };
interface Note { headline: string; points: string[]; checks: string[]; unknownNumbers: string[]; usedThisMonth: number; monthlyLimit: number | null }

const AR: Record<string, string> = {
  "Explain with AI": "اشرح بالذكاء الاصطناعي",
  "Reading the findings…": "جارٍ قراءة النتائج…",
  "Look at first": "راجع أولًا",
  "Hide": "إخفاء",
  "These numbers aren't in the findings, so they were worked out or are wrong. Check them: {list}": "هذه الأرقام ليست في النتائج، فهي محسوبة أو خاطئة. تحقق منها: {list}",
  "Written by AI from the findings above; it may be wrong and is no tax advice. Customer and vendor names, document numbers and the text of entries weren't sent. Nothing is saved.":
    "كتبه الذكاء الاصطناعي من النتائج أعلاه؛ وقد يخطئ، وليس استشارة ضريبية. لم تُرسل أسماء العملاء والموردين ولا أرقام المستندات ولا نصوص القيود. ولا يُحفظ شيء.",
  "AI uses this month: {used} of {limit}.": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}.",
};
const rn = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const LINK = "font-semibold text-amber-900 underline-offset-2 hover:underline dark:text-amber-200";

/** Not shown when AI can't be used. Give it a key, so that a note never stands below another return's findings. */
export default function ReturnNote({ asked }: { asked: ReturnAsked }) {
  const ai = useCheck<{ configured: boolean; enabled: boolean }>("/v1/api/invoice/ask/status");
  const [note, setNote] = useState<Note | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  if (!ai?.configured || !ai.enabled) return null;

  const ask = async () => {
    setAsking(true);
    setError(null);
    try {
      const { data } = await axios.post<Note>("/v1/api/invoice/return-note", { ...asked, language: language() }, { quiet: true } as object);
      setNote(data);
    } catch (err) {
      setError(errorText(err, "Please try again."));
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="border-t border-amber-200 pt-2 dark:border-amber-900" data-return-note aria-live="polite">
      {asking ? (
        <p className="flex items-center gap-1.5 text-slate-600 dark:text-gray-300"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />{rn("Reading the findings…")}</p>
      ) : note ? (
        <div className="space-y-2 break-words text-slate-800 dark:text-gray-100">
          <div className="flex items-start gap-2">
            <WandSparkles className="mt-1 h-3.5 w-3.5 shrink-0 text-amber-800 dark:text-amber-300" aria-hidden="true" />
            <p className="min-w-0 flex-1 font-semibold" dir="auto">{note.headline}</p>
            <button type="button" className={`${LINK} shrink-0 text-xs`} onClick={() => setNote(null)}>{rn("Hide")}</button>
          </div>
          {note.points.length > 0 && <ul className="list-disc space-y-1 ps-5">{note.points.map((p, i) => <li key={i} dir="auto">{p}</li>)}</ul>}
          {note.checks.length > 0 && (
            <>
              <h3 className="font-semibold">{rn("Look at first")}</h3>
              <ol className="list-decimal space-y-1 ps-5">{note.checks.map((c, i) => <li key={i} dir="auto">{c}</li>)}</ol>
            </>
          )}
          {note.unknownNumbers.length > 0 && (
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200" data-unknown-numbers>
              {rn("These numbers aren't in the findings, so they were worked out or are wrong. Check them: {list}", { list: note.unknownNumbers.join(", ") })}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {rn("Written by AI from the findings above; it may be wrong and is no tax advice. Customer and vendor names, document numbers and the text of entries weren't sent. Nothing is saved.")}
            {note.monthlyLimit != null && ` ${rn("AI uses this month: {used} of {limit}.", { used: note.usedThisMonth, limit: note.monthlyLimit })}`}
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" className={`inline-flex items-center gap-1.5 ${LINK}`} onClick={() => void ask()}>
            <WandSparkles className="h-3.5 w-3.5" aria-hidden="true" />{rn("Explain with AI")}
          </button>
          {error && <span className="text-xs text-rose-700 dark:text-rose-300" role="alert">{error}</span>}
        </div>
      )}
    </div>
  );
}
