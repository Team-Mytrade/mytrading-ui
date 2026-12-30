import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Sparkles } from "lucide-react";
import { SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INVOICE_API, apiError } from "./invoiceShared";
import { Action, tc } from "./collectionsShared";

// Words added to today's reminder (ar.reminder-wording): typed, or suggested by AI from how the customer has paid.
// The template stays as it is; the words go after it, before the pay links. Nothing is sent from here.

interface Suggestion {
  wording: string;
  // Numbers in it that aren't in what it was written from
  check: string[];
  warnings: ("THREAT" | "OFFER" | "LINK")[];
}

const MAX = 400;
const MAX_NOTE = 300;
const WARNING: Record<Suggestion["warnings"][number], string> = {
  THREAT: "The suggestion speaks of legal steps, charges or stopping supply. Keep that only if the company has decided it.",
  OFFER: "The suggestion speaks of a discount, instalments or more time. Keep that only if the company has agreed it.",
  LINK: "The suggestion has a link or an email address. Pay links are added when it is sent.",
};

/** draft: what is typed and not saved yet; the page keeps it, so Send can wait for it. Key it by the reminder. */
export default function ReminderWords({ action, draft, disabled, onDraft, onSave }: {
  action: Action; draft: string | undefined; disabled: boolean; onDraft: (text: string | undefined) => void; onSave: (text: string) => void;
}) {
  const saved = action.wording ?? "";
  const text = draft ?? saved;
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ suggestion: Suggestion; before: string } | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const change = (value: string) => onDraft(value === saved ? undefined : value);
  const suggest = async () => {
    setWriting(true);
    setError(null);
    try {
      const { data } = await axios.post<Suggestion>(`${INVOICE_API}/collections/actions/${action.id}/wording/suggest`,
        { note: text.trim().slice(0, MAX_NOTE) || null }, { quiet: true } as object);
      if (!live.current) return;
      setMade({ suggestion: { wording: data.wording, check: data.check ?? [], warnings: data.warnings ?? [] }, before: text });
      change(data.wording);
    } catch (err) {
      if (live.current) setError(apiError(err, tc("The words could not be suggested")));
    } finally {
      if (live.current) setWriting(false);
    }
  };

  // Those still in the words after the person changed them
  const check = made ? made.suggestion.check.filter((n) => text.includes(n)) : [];
  const busy = disabled || writing;
  const long = text.trim().length > MAX;
  const dir = action.language === "AR" ? "rtl" : "ltr";
  return (
    <div className="mt-3 max-w-2xl space-y-1.5" data-reminder-words>
      <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300" htmlFor={`co-w-${action.id}`}>{tc("Add a sentence or two (optional)")}</label>
      <textarea id={`co-w-${action.id}`} rows={2} dir={dir} value={text} disabled={busy} onChange={(e) => change(e.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#1b1b1b] dark:text-white" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline disabled:opacity-50 dark:text-cyan-400"
          disabled={busy} onClick={suggest} title={tc("What you typed is taken as what to say. The customer's name, contacts and invoice numbers are not sent to the AI.")}>
          <Sparkles className="h-4 w-4" /> {tc(writing ? "Writing…" : "Suggest with AI")}
        </button>
        {made?.before.trim() && !writing && draft !== undefined && text !== made.before && (
          <button type="button" className="text-xs font-semibold text-slate-600 hover:underline dark:text-gray-300" disabled={busy}
            onClick={() => { change(made.before); setMade(null); }}>{tc("Put my text back")}</button>
        )}
        <span className={`ms-auto text-xs ${long ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-gray-400"}`} dir="ltr">{text.trim().length} / {MAX}</span>
        {draft !== undefined && (
          <>
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => { onDraft(undefined); setMade(null); }}>{tc("Undo")}</button>
            <button type="button" className={SECONDARY_BUTTON} disabled={busy || long} onClick={() => onSave(text.trim())}>{tc("Save the words")}</button>
          </>
        )}
      </div>
      {error && <p className="text-xs text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
      {made && !writing && draft !== undefined && (
        <div className="space-y-1 text-xs" role="status">
          <p className="text-slate-500 dark:text-gray-400">{tc("Written by AI from the stage and how they have paid. Read it before you save.")}</p>
          {check.length > 0 && (
            <p className="text-amber-700 dark:text-amber-300">{tc("Check these numbers: they aren't in the reminder's figures:")} <bdi>{check.join(" · ")}</bdi></p>
          )}
          {made.suggestion.warnings.map((w) => <p key={w} className="text-amber-700 dark:text-amber-300">{tc(WARNING[w])}</p>)}
        </div>
      )}
      {action.channel === "EMAIL" && (
        <p className="text-xs text-slate-500 dark:text-gray-400">{tc("In the email they come where your reminder template has its pay-online line; a template without that line leaves them out.")}</p>
      )}
    </div>
  );
}