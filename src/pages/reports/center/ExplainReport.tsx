// reports.explain: a short AI note on the report on screen (what stands out, what moved). The table as shown goes to the
// AI — the same rows the person may take to Excel — at most 60 rows and the totals; nothing is saved.
import { useEffect, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../../components/common/unpopup";
import { errorText } from "../../../access/accessApi";
import { companyCurrency } from "../../../company/format";
import { language, t } from "../../../i18n/i18n";
import type { Period } from "../../../company/periods";

interface Column<T> { label: string; value: (row: T) => string | number | null | undefined; format?: "money" | "number" | "percent" }
interface Report<T> { title: string; period: Period; columns: Column<T>[]; rows: T[]; totals?: T; details?: { label: string; value: string }[]; currency?: string }
interface Note { headline: string; points: string[]; caution: string; unknownNumbers: string[]; partial: boolean; model: string; usedThisMonth: number; monthlyLimit: number | null }
interface Status { configured: boolean; enabled: boolean }

const ASK = "/v1/api/invoice/ask";
const MOST_ROWS = 60;
const buttonClass =
  "inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

// One check per page load for every report's button
let statusOnce: Promise<Status | null> | null = null;
const aiStatus = () => {
  statusOnce ??= axios.get<Status>(`${ASK}/status`, { skipSessionExpiredHandling: true } as object).then((r) => r.data).catch(() => null);
  return statusOnce;
};

const cellOf = (v: string | number | null | undefined) => (v === undefined ? null : v);

export function ExplainButton<T extends object>({ report, periodText, disabled }: { report: Report<T>; periodText: string; disabled?: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void aiStatus().then((s) => live && setStatus(s));
    return () => { live = false; };
  }, []);
  if (!status?.configured || !status.enabled) return null;

  const explain = async () => {
    setOpen(true);
    setBusy(true);
    setNote(null);
    setError(null);
    try {
      const line = (row: T) => report.columns.map((c) => cellOf(c.value(row)));
      const body = {
        title: t(report.title), period: periodText, details: (report.details ?? []).map((d) => ({ label: t(d.label), value: d.value })),
        columns: report.columns.map((c) => ({ label: t(c.label), format: c.format ?? null })),
        rows: report.rows.slice(0, MOST_ROWS).map(line), totals: report.totals ? line(report.totals) : null, rowCount: report.rows.length,
        currency: report.currency ?? companyCurrency(), language: language(),
      };
      const { data } = await axios.post<Note>(`${ASK}/report-note`, body, { quiet: true } as object);
      setNote(data);
    } catch (err) {
      setError(errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={buttonClass} disabled={disabled || busy || report.rows.length === 0} onClick={() => void explain()}
        title={t("A short note by AI on what stands out in this report")}>
        <SparklesIcon className="h-4 w-4" />
        {t("Explain")}
      </button>
      <PaginatedPopup isOpen={open} title={t("About this report")} subtitle={`${t(report.title)} · ${periodText}`} onClose={() => setOpen(false)}
        maxWidthClassName="max-w-xl"
        content={
          <div className="space-y-3 px-4 py-4 text-sm sm:px-5" data-report-note>
            {busy && <p className="text-slate-500">{t("Writing the note…")}</p>}
            {error && <p className="text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
            {note && (
              <>
                <p className="font-semibold text-slate-800 dark:text-white" dir="auto">{note.headline}</p>
                {note.points.length > 0 && (
                  <ul className="list-disc space-y-1 ps-5 text-slate-700 dark:text-gray-200">
                    {note.points.map((p, i) => <li key={i} dir="auto">{p}</li>)}
                  </ul>
                )}
                {note.caution && <p className="text-xs text-slate-500 dark:text-gray-400" dir="auto">{note.caution}</p>}
                {note.unknownNumbers.length > 0 && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300" data-unknown-numbers>
                    {t("These numbers aren't in the table, so they were worked out or are wrong — check them: {list}", { list: note.unknownNumbers.join(", ") })}
                  </p>
                )}
                {note.partial && <p className="text-xs text-slate-500">{t("Only the first {n} rows went to the AI, with the totals.", { n: MOST_ROWS })}</p>}
                <p className="border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400">
                  {t("Written by AI from the table on screen, which went to the AI as you see it. Nothing is saved. Read it before you pass it on.")}
                  {note.monthlyLimit ? ` ${t("AI uses this month: {used} of {limit}.", { used: note.usedThisMonth, limit: note.monthlyLimit })}` : ""}
                </p>
              </>
            )}
          </div>
        }
      />
    </>
  );
}
