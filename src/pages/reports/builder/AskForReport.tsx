// reports.from-question: a question in words becomes a design for the report builder. Only the question and the names of
// the lists and columns below go to the AI, never any data; the report then reads the data with the person's own rights.
import { useEffect, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { errorText } from "../../../access/accessApi";
import { customFields, CustomField } from "../../../customfields/customFields";
import { language } from "../../../i18n/i18n";
import { CARD, PRIMARY_BUTTON } from "../../Payroll/hrmsUi";
import { Design, columnsOf } from "./engine";
import { Source } from "./sources";
import { tb } from "./builderShared";

interface Note { code: "AI" | "NO_SOURCE" | "FILTER_LEFT_OUT" | "NOT_A_NUMBER" | "PERIOD" | "UNKNOWN_COLUMNS"; value: string | null }
interface Answer { title: string; design: Design | null; notes: Note[]; model: string; usedThisMonth: number; monthlyLimit: number | null }
interface Status { configured: boolean; enabled: boolean; message: string | null }

const ASK = "/v1/api/invoice/ask";
const LABEL = "mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300";

const noteText = (n: Note): string => {
  switch (n.code) {
    case "AI": return n.value ?? "";
    case "NO_SOURCE": return tb("None of the lists you can open holds what was asked.");
    case "FILTER_LEFT_OUT": return tb("A condition on {name} couldn't be used and was left out.", { name: tb(n.value ?? "") });
    case "NOT_A_NUMBER": return tb("{name} isn't a number, so it can't be added up.", { name: tb(n.value ?? "") });
    case "PERIOD": return tb("The period asked for isn't one the builder offers, so it opens with this month.");
    case "UNKNOWN_COLUMNS": return tb("Columns the AI named that aren't in the list were left out: {n}.", { n: n.value ?? "" });
  }
};

export default function AskForReport({ sources, onDesign }: { sources: Source[]; onDesign: (design: Design, title: string) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [fields, setFields] = useState<CustomField[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);

  useEffect(() => {
    axios.get<Status>(`${ASK}/status`, { skipSessionExpiredHandling: true } as object).then((r) => setStatus(r.data)).catch(() => setStatus(null));
    customFields().then(setFields).catch(() => setFields([]));
  }, []);
  if (!status?.configured || sources.length === 0) return null;

  const ask = async () => {
    const q = question.trim();
    if (!q) return;
    setBusy(true);
    setError(null);
    setNotes([]);
    try {
      const catalogue = sources.map((s) => ({
        id: s.id, label: s.label, dated: !!s.dateKey, needsDates: !!s.needsDates,
        columns: columnsOf(s, fields).map((c) => ({ key: c.key, label: c.label, kind: c.kind })),
      }));
      const { data } = await axios.post<Answer>(`${ASK}/report-design`, { question: q, language: language(), sources: catalogue }, { quiet: true } as object);
      setNotes(data.notes ?? []);
      if (data.design) onDesign(data.design, data.title);
    } catch (err) {
      setError(errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`${CARD} space-y-2 p-4`} data-ai-feature="report-from-question">
      <label className={LABEL} htmlFor="rb-question">{tb("Ask for a report")}</label>
      <div className="flex flex-wrap items-start gap-2">
        <textarea id="rb-question" rows={2} maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(); } }}
          placeholder={tb("For example: confirmed sales orders by customer this quarter, largest first")}
          className="min-h-[2.75rem] min-w-64 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#1c1c1c] dark:text-gray-100" />
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || !question.trim() || !status.enabled} onClick={() => void ask()}>
          <SparklesIcon className="h-4 w-4" /> {busy ? tb("Designing…") : tb("Design it")}
        </button>
      </div>
      {!status.enabled && <p className="text-xs text-amber-700 dark:text-amber-300">{status.message || tb("AI is switched off for your company.")}</p>}
      {error && <p className="text-xs text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
      {notes.length > 0 && (
        <ul className="list-disc space-y-0.5 ps-5 text-xs text-amber-800 dark:text-amber-300" data-report-notes>
          {notes.map((n, i) => <li key={i} dir={n.code === "AI" ? "auto" : undefined}>{noteText(n)}</li>)}
        </ul>
      )}
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {tb("Only your question and the names of the lists and columns you can open go to the AI, never your data. The report opens below for you to check, change and save; each design counts as one AI use.")}
      </p>
    </section>
  );
}
