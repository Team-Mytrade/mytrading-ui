import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Sparkles } from "lucide-react";
import { formatDateTime } from "../../company/format";
import { ToasterService } from "../../Services/ToasterService";
import { language as screenLanguage, t } from "../../i18n/i18n";
import { INVOICE_API, apiError } from "./invoiceShared";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";

// The notes on a month's profit and loss and balance sheet, kept with its close (gl.commentary). AI can write a first
// version from the books; a person corrects and saves it. Once the month is signed off they are only read.

interface View {
  // Not for someone who works in some branches only: the notes are about the whole company
  visible: boolean;
  notes: string | null;
  by: string | null;
  at: string | null;
  version: number | null;
}

interface Draft {
  text: string;
  // Numbers in it that aren't in the books' figures
  check: string[];
  budget: boolean;
  openSteps: string[];
}

const MAX = 6000;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const AMBER = "rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-300";
// These calls say on the page what happened: no general message besides (AuthContext)
const QUIET = { quiet: true } as object;

/** Give it the month as key. onUnsaved: whether something typed here isn't saved yet. */
export default function MonthCloseNotes({ month, ended, closed, onUnsaved }: { month: string; ended: boolean; closed: boolean; onUnsaved: (unsaved: boolean) => void }) {
  const api = `${INVOICE_API}/month-close/${month}/notes`;
  const [saved, setSaved] = useState<View | null>(null);
  const [text, setText] = useState("");
  const [asking, setAsking] = useState(false);
  const [happened, setHappened] = useState("");
  const [lang, setLang] = useState<"en" | "ar">(screenLanguage() === "ar" ? "ar" : "en");
  const [busy, setBusy] = useState<"writing" | "saving" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ draft: Draft; before: string } | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    axios.get<View>(api, QUIET).then(({ data }) => {
      if (!live.current) return;
      setSaved(data);
      setText(data.notes ?? "");
    }).catch((err) => live.current && setError(t(apiError(err, "The notes couldn't be read"))));
    return () => {
      live.current = false;
    };
  }, [api]);

  const unsaved = !!saved && !closed && text.trim() !== (saved.notes ?? "").trim();
  useEffect(() => {
    onUnsaved(unsaved);
    return () => onUnsaved(false);
  }, [unsaved, onUnsaved]);

  if (saved && (!saved.visible || (closed && !saved.notes))) return null;

  const write = async () => {
    setBusy("writing");
    setError(null);
    try {
      const { data } = await axios.post<Draft>(`${api}/draft`, { language: lang, happened: happened.trim() || null }, QUIET);
      if (!live.current) return;
      setMade({ draft: { ...data, check: data.check ?? [], openSteps: data.openSteps ?? [] }, before: text });
      setText(data.text);
      setAsking(false);
    } catch (err) {
      if (live.current) setError(t(apiError(err, "The notes couldn't be written")));
    } finally {
      if (live.current) setBusy(null);
    }
  };

  const save = async () => {
    setBusy("saving");
    setError(null);
    try {
      const { data } = await axios.put<View>(api, { notes: text, version: saved?.version ?? null }, QUIET);
      if (!live.current) return;
      setSaved(data);
      setText(data.notes ?? "");
      setMade(null);
      ToasterService.success(t("Notes saved"));
    } catch (err) {
      if (live.current) setError(t(apiError(err, "The notes couldn't be saved")));
    } finally {
      if (live.current) setBusy(null);
    }
  };

  return (
    <section className={`${CARD} space-y-3 p-4`} data-month-notes>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className={CARD_TITLE}>{t("Notes on the figures")}</h3>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {saved?.by ? t("Saved by {name} on {date}", { name: saved.by, date: formatDateTime(saved.at ?? "") })
              : t("What moved in the profit and loss and the balance sheet, kept with the month's close.")}
          </p>
        </div>
        {!closed && ended && saved && !asking && (
          <button type="button" className={SECONDARY_BUTTON} data-notes-ai disabled={busy !== null} onClick={() => setAsking(true)}>
            <Sparkles className="h-4 w-4" /> {t("Write with AI")}
          </button>
        )}
      </div>

      {asking && !closed && (
        <div className="space-y-2 rounded-lg border border-cyan-100 bg-cyan-50/50 p-3 dark:border-cyan-900 dark:bg-cyan-950/20" data-notes-ask>
          <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
            {t("What happened this month (optional)")}
            <textarea className={`${INPUT} mt-1 font-normal`} rows={2} dir="auto" maxLength={1000} value={happened} disabled={busy !== null}
              placeholder={t("e.g. moved to the new warehouse on 10 November")} onChange={(e) => setHappened(e.target.value)} />
          </label>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t("The month's totals, account names and closing steps go to the AI, compared with the month before and the budget; customers, vendors and entries don't.")}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex gap-1" role="group" aria-label={t("Language")}>
              {(["en", "ar"] as const).map((l) => (
                <button key={l} type="button" disabled={busy !== null} aria-pressed={l === lang} onClick={() => setLang(l)}
                  className={`h-9 rounded-md px-3 text-xs font-semibold ring-1 ${l === lang ? "bg-cyan-600 text-white ring-cyan-600" : "bg-white ring-slate-200 hover:bg-slate-50 dark:bg-gray-900 dark:ring-gray-700"}`}>
                  {l === "en" ? "English" : "العربية"}
                </button>
              ))}
            </span>
            <span className="flex gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy !== null} onClick={() => setAsking(false)}>{t("Cancel")}</button>
              <button type="button" className={PRIMARY_BUTTON} data-notes-write disabled={busy !== null} onClick={() => void write()}>
                <Sparkles className="h-4 w-4" /> {t(busy === "writing" ? "Writing…" : "Write the notes")}
              </button>
            </span>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-rose-700 dark:text-rose-300" role="alert" data-notes-error>{error}</p>}
      {made && busy === null && (
        <div className="space-y-2" data-notes-made>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t(made.draft.budget ? "Written by AI from the books, against the month before and the budget. Read and correct it, then save." : "Written by AI from the books, against the month before. Read and correct it, then save.")}{" "}
            {made.before.trim() && (
              <button type="button" className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300" data-notes-back onClick={() => { setText(made.before); setMade(null); }}>{t("Put my text back")}</button>
            )}
          </p>
          {made.draft.check.length > 0 && <p className={AMBER} data-notes-check>{t("Check these numbers: they aren't in the books' figures:")} <bdi>{made.draft.check.join(" · ")}</bdi></p>}
          {made.draft.openSteps.length > 0 && <p className={AMBER} data-notes-open>{t("Figures may still change. Still to do:")} {made.draft.openSteps.map((s) => t(s)).join(", ")}</p>}
        </div>
      )}

      {closed ? <p className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-gray-200" dir="auto" data-notes-text>{saved?.notes}</p> : saved && (
        <>
          <textarea className={INPUT} rows={text ? Math.min(18, Math.max(5, text.split("\n").length + 2)) : 3} dir="auto" maxLength={MAX} value={text} disabled={busy !== null}
            aria-label={t("Notes on the figures")} onChange={(e) => setText(e.target.value)} data-notes-text />
          <div className="flex items-center justify-end gap-3">
            {unsaved && <span className="text-xs text-amber-700 dark:text-amber-300">{t("Not saved yet")}</span>}
            <button type="button" className={PRIMARY_BUTTON} data-notes-save disabled={busy !== null || !unsaved} onClick={() => void save()}>{t(busy === "saving" ? "Saving…" : "Save notes")}</button>
          </div>
        </>
      )}
    </section>
  );
}
