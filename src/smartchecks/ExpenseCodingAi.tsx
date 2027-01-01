import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Sparkles } from "lucide-react";
import { errorText } from "../access/accessApi";
import { t } from "../i18n/i18n";
import type { CodingField } from "./SmartCheckPanels";

/**
 * ap.coding, the AI part, on Record expense or income: when the description was never booked before, AI picks the
 * category and an account from the company's own chart. Only that list can come back; the person clicks what they take.
 * On a new bill the same for its expense account and cost centre, from what its notes say it is for.
 */

const EXPENSE_URL = "/v1/api/invoice/expenses-revenue/coding/ai";
const BILL_URL = "/v1/api/invoice/purchase-invoices/coding/ai";
interface Suggested { fields: CodingField[]; fromHistory: boolean; why: string | null; sure: "HIGH" | "MEDIUM" | "LOW" | null; warnings: string[]; usedThisMonth: number | null; monthlyLimit: number | null }

const NAME: Record<string, string> = { CATEGORY: "Category", ACCOUNT: "Ledger account", COST_CENTRE: "Cost centre" };
const SURE: Record<string, string> = { HIGH: "Likely", MEDIUM: "Possible", LOW: "A guess" };

export default function ExpenseCodingAi({ type, description, isSet, use, label }: {
  type: string; description: string; isSet: (f: CodingField) => boolean; use: (f: CodingField) => void; label: (f: CodingField) => string;
}) {
  const words = description.trim();
  if ((type !== "EXPENSE" && type !== "REVENUE") || !hasWords(words)) return null;
  return <AskCoding subject={`${type}|${words}`} url={EXPENSE_URL} body={{ type, description: words.slice(0, 200) }} ask="Suggest the category and account with AI"
    sent="Picked from your own chart of accounts; only the description was sent. Check it before saving." isSet={isSet} use={use} label={label} />;
}

/** A new bill's expense account and cost centre, under their fields. hasCentre, hasAccount: the form has it already, so it isn't asked for. */
export function BillCodingAi({ vendorId, vendorName, notes, hasCentre, hasAccount, isSet, use }: {
  vendorId?: string; vendorName?: string; notes: string; hasCentre: boolean; hasAccount: boolean; isSet: (f: CodingField) => boolean; use: (f: CodingField) => void;
}) {
  const words = notes.trim();
  return <AskCoding subject={`${vendorId ?? ""}|${words}`} url={BILL_URL} body={{ vendorId: vendorId ? Number(vendorId) : null, vendorName: vendorName ?? null, notes: words.slice(0, 300), hasCentre, hasAccount }}
    ask="Suggest the account and cost centre with AI" hint={hasWords(words) ? undefined : "Write in Notes what the bill is for, and AI can suggest the account and cost centre."} quiet={hasCentre && hasAccount}
    sent="AI chooses only from your own expense accounts and cost centres. The notes, the vendor's name and those lists with a few earlier notes were sent. Check it before saving."
    isSet={isSet} use={use} label={(f) => f.label ?? f.value} />;
}

const hasWords = (text: string) => text.replace(/[^\p{L}]/gu, "").length >= 3;

/** subject: what is asked about; another one asks again. hint: why it can't be asked yet, shown instead of the button. quiet: nothing to ask, only an answer already given shows. */
function AskCoding({ subject, url, body, ask: askLabel, sent, hint, quiet, isSet, use, label }: {
  subject: string; url: string; body: object; ask: string; sent: string; hint?: string; quiet?: boolean; isSet: (f: CodingField) => boolean; use: (f: CodingField) => void; label: (f: CodingField) => string;
}) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Suggested | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    axios.get<{ ready: boolean }>(url, { quiet: true } as object).then(({ data }) => { if (live) setReady(!!data.ready); }).catch(() => undefined);
    return () => { live = false; };
  }, [url]);
  const now = useRef(subject);
  useEffect(() => { now.current = subject; setAnswer(null); setError(null); }, [subject]);

  if (!ready || (quiet && !answer)) return null;
  if (hint) return <p className="mt-1 text-xs text-slate-500 dark:text-gray-400" data-coding-ai="hint">{t(hint)}</p>;

  const ask = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await axios.post<Suggested>(url, body, { quiet: true } as object);
      // Typed on meanwhile: this answer is for other words
      if (now.current === subject) setAnswer(data);
    } catch (e) {
      if (now.current === subject) setError(errorText(e, t("AI couldn't suggest how to book it")));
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
          <Sparkles className="h-3.5 w-3.5" />{busy ? t("Asking AI…") : t(askLabel)}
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
                  {t(NAME[f.field] ?? f.field)}: <bdi className="font-semibold" dir={f.field === "ACCOUNT" || f.field === "COST_CENTRE" ? "ltr" : undefined}>{f.label ?? label(f)}</bdi>
                  {!answer.fromHistory && f.times > 0 && <span className="opacity-70"> · {t("As booked before")}</span>}
                </button>
              ))}
            </div>
          )}
          {answer.fields.length > 0 && open.length === 0 && <p className="mt-1 opacity-80">{t("The form has these already.")}</p>}
          {answer.why && <p className="mt-1.5" dir="ltr"><bdi>{answer.why}</bdi></p>}
          {answer.warnings.map((w) => <p key={w} className="mt-1 text-amber-800 dark:text-amber-300">{t(w)}</p>)}
          {!answer.fromHistory && (
            <p className="mt-1.5 opacity-70">
              {t(sent)}
              {answer.usedThisMonth != null && ` ${t("AI uses this month")}: ${answer.usedThisMonth}${answer.monthlyLimit != null ? ` / ${answer.monthlyLimit}` : ""}`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
