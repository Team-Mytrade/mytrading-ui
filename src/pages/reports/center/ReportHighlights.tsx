// reports.highlights: the unusual numbers of the report on screen — spikes and drops against the usual level, or odd
// changes against the compared period. Statistics in invoice (no AI, nothing saved); off until the smart check is on.
import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../../components/common/unpopup";
import { money } from "../../Invoice/invoiceShared";
import { t } from "../../../i18n/i18n";
import { st } from "../../../smartchecks/smartCheckWords";

type Cell = string | number | null | undefined;
interface Column<T> { label: string; value: (row: T) => Cell; format?: "money" | "number" | "percent" }
type Kind = "HIGH" | "LOW" | "UP" | "DOWN";
interface Mark { row: number; column: number; kind: Kind; value: number; normal: number | null; changePercent: number | null }
interface View { on: boolean; table: "SERIES" | "DOCUMENTS" | "COMPARED" | "NONE"; rows: number; partial: boolean; marks: Mark[] }

const API = "/v1/api/invoice/ask/report-highlights";
const MOST_ROWS = 2000;
// When the check is off, the pages stop asking for a minute
let offUntil = 0;

const HOW: Record<View["table"], string> = {
  SERIES: "Figures far from the usual level of the other rows (the middle value), up or down.",
  DOCUMENTS: "Documents far larger than the usual one.",
  COMPARED: "Changes far from the other rows' changes, or large changes on rows that matter (2% of the total or more).",
  NONE: "",
};

const shown = (value: number, format?: Column<unknown>["format"], currency?: string) =>
  format === "money" ? money(value, currency) : format === "percent" ? `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}%`
    : value.toLocaleString(undefined, { maximumFractionDigits: 3 });

export function HighlightsButton<T extends object>({ columns, rows, title, currency }: { columns: Column<T>[]; rows: T[]; title: string; currency?: string }) {
  const [view, setView] = useState<View | null>(null);
  const [open, setOpen] = useState(false);
  // A totals line some reports keep among their rows would always stand out: it is left out
  const cells = useMemo(() => {
    const total = t("Total");
    return rows.slice(0, MOST_ROWS).map((r) => columns.map((c) => c.value(r) ?? null)).filter((line) => !line.some((v) => v === total || v === "Total"));
  }, [rows, columns]);
  const body = useMemo(() => JSON.stringify({ columns: columns.map((c) => ({ label: c.label, format: c.format ?? null })), rows: cells }), [columns, cells]);

  useEffect(() => {
    if (Date.now() < offUntil || cells.length < 6) {
      setView(null);
      return;
    }
    let live = true;
    const wait = window.setTimeout(() => {
      const sent = JSON.parse(body) as { columns: unknown; rows: unknown };
      axios.post<View>(API, { columns: sent.columns, rows: sent.rows }, { quiet: true } as object)
        .then(({ data }) => {
          if (!data.on) offUntil = Date.now() + 60_000;
          if (live) setView(data.on ? data : null);
        })
        .catch(() => live && setView(null));
    }, 600);
    return () => { live = false; window.clearTimeout(wait); };
  }, [body, cells.length]);

  if (!view || view.marks.length === 0) return null;
  // The row's name: the first text column whose cells all differ (a document number, a month, a customer), not a type
  // or a date many rows share; else the row's first text cell; else its place in the list
  const isText = (v: Cell) => typeof v === "string" && v.trim() !== "" && Number.isNaN(Number(v));
  const named = columns.findIndex((_, i) => cells.every((line) => isText(line[i])) && new Set(cells.map((line) => line[i])).size === cells.length);
  const nameOf = (row: number) => {
    const line = cells[row] ?? [];
    const text = named >= 0 ? line[named] : line.find(isText);
    return text ? String(text) : st("Row {n}", { n: row + 1 });
  };
  const what = (m: Mark) => {
    const format = columns[m.column]?.format;
    if (m.kind === "HIGH") return st("Far above usual ({normal})", { normal: m.normal === null ? "" : shown(m.normal, format, currency) });
    if (m.kind === "LOW") return st("Far below usual ({normal})", { normal: m.normal === null ? "" : shown(m.normal, format, currency) });
    const pct = Math.abs(m.changePercent ?? 0).toLocaleString(undefined, { maximumFractionDigits: 1 });
    const then = m.normal === null ? "" : shown(m.normal, format, currency);
    return m.kind === "UP" ? st("Up {p}% on the compared period ({then})", { p: pct, then }) : st("Down {p}% on the compared period ({then})", { p: pct, then });
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-highlights-count={view.marks.length}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-sm font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
        <ExclamationTriangleIcon className="h-4 w-4" />
        {st("Unusual numbers: {n}", { n: view.marks.length })}
      </button>
      <PaginatedPopup isOpen={open} title={st("Unusual numbers")} subtitle={`${t(title)} · ${st(HOW[view.table])}`} onClose={() => setOpen(false)}
        maxWidthClassName="max-w-2xl"
        content={
          <div className="px-4 py-4 sm:px-5" data-report-highlights>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-start text-xs text-slate-500 dark:border-gray-700 dark:text-gray-400">
                  <th className="py-1.5 text-start font-medium">{st("Row")}</th>
                  <th className="py-1.5 text-start font-medium">{st("Column")}</th>
                  <th className="py-1.5 text-end font-medium">{st("Figure")}</th>
                  <th className="py-1.5 ps-3 text-start font-medium">{st("Why it stands out")}</th>
                </tr>
              </thead>
              <tbody>
                {view.marks.map((m) => (
                  <tr key={`${m.row}-${m.column}`} className="border-b border-slate-100 dark:border-gray-800">
                    <td className="py-1.5 text-slate-800 dark:text-white" dir="auto">{nameOf(m.row)}</td>
                    <td className="py-1.5 text-slate-600 dark:text-gray-300">{t(columns[m.column]?.label ?? "")}</td>
                    <td className="py-1.5 text-end tabular-nums text-slate-800 dark:text-white">{shown(m.value, columns[m.column]?.format, currency)}</td>
                    <td className={`py-1.5 ps-3 ${m.kind === "HIGH" || m.kind === "UP" ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>{what(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">
              {st("Worked out from the rows on screen only; a mark is a reason to look, not a mistake.")}
              {rows.length > MOST_ROWS ? ` ${st("Only the first {n} rows were checked.", { n: MOST_ROWS })}` : ""}
            </p>
          </div>
        }
      />
    </>
  );
}
