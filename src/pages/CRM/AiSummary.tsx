import { useEffect, useState } from "react";
import axios from "axios";
import { FileText, Loader2, RefreshCw, X } from "lucide-react";
import { formatDateTime } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { apiError } from "./crmShared";

// AI summary of a lead, deal or customer (backlog 8.6.6 step 1): one click asks the CRM, which sends the record and its
// timeline to the AI and brings back where things stand, key facts, open points and risks, in the screens' language.
// Each click is one AI use of the company's allowance; nothing is kept.

export type SummaryKind = "lead" | "deal" | "customer";

interface Summary {
  kind: string; id: number; name?: string | null; language: string; summary: string;
  facts: string[]; open: string[]; risks: string[]; model: string; usedThisMonth: number; monthlyLimit?: number | null; generatedAt: string;
}

function SummaryPanel({ kind, id, name, onClose }: { kind: SummaryKind; id: number; name?: string | null; onClose: () => void }) {
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await axios.post<Summary>("/v1/api/crm/ai/summary", null, { params: { kind, id, language: language() } });
      setS(res.data);
    } catch (err) {
      setError(apiError(err, "The summary couldn't be made"));
    } finally {
      setBusy(false);
    }
  };

  // First open: ask straight away
  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = (title: string, items: string[], tone: string) =>
    items.length > 0 && (
      <div>
        <h4 className={`mb-1 text-xs font-semibold uppercase tracking-wide ${tone}`}>{t(title)}</h4>
        <ul className="list-disc space-y-1 ps-5 text-sm text-gray-800 dark:text-gray-100">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
    );

  return (
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div data-ai-summary className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-900" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-white"><FileText className="h-4 w-4 text-cyan-600" />{t("AI summary")}</h3>
            {name && <p className="text-xs text-slate-500">{name}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"><X className="h-4 w-4" /></button>
        </div>
        {busy && <p className="flex items-center gap-2 py-8 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{t("Reading the record and its history…")}</p>}
        {error && !busy && <p data-ai-summary-error className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
        {s && !busy && (
          <div className="space-y-4">
            <p data-ai-summary-text className="text-sm leading-relaxed text-gray-900 dark:text-gray-100">{s.summary}</p>
            {list("Key facts", s.facts, "text-slate-500")}
            {list("Still open", s.open, "text-amber-700 dark:text-amber-300")}
            {list("Risks", s.risks, "text-rose-700 dark:text-rose-300")}
            <p className="border-t border-gray-100 pt-3 text-xs text-slate-500 dark:border-gray-800">
              {t("Written by AI from what the CRM holds on {time}; check before you rely on it.", { time: formatDateTime(s.generatedAt) })}{" "}
              {s.monthlyLimit != null ? t("AI uses this month: {used} of {limit}", { used: String(s.usedThisMonth + 1), limit: String(s.monthlyLimit) }) : ""}
            </p>
          </div>
        )}
        {!busy && (s || error) && (
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={run} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">
              <RefreshCw className="h-3.5 w-3.5" />{t("Again")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** variant icon: a small icon button (for table rows); button: a labelled button (for record views). */
export function AiSummaryButton({ kind, id, name, variant = "button" }: { kind: SummaryKind; id: number; name?: string | null; variant?: "icon" | "button" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === "icon" ? (
        <button type="button" data-ai-summary-button onClick={() => setOpen(true)} title={t("Summarise with AI")}
          className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-cyan-50 hover:text-cyan-600">
          <FileText className="h-4 w-4" />
        </button>
      ) : (
        <button type="button" data-ai-summary-button onClick={() => setOpen(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-cyan-900 dark:bg-gray-900 dark:text-cyan-300">
          <FileText className="h-3.5 w-3.5" />{t("Summarise with AI")}
        </button>
      )}
      {open && <SummaryPanel kind={kind} id={id} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}
