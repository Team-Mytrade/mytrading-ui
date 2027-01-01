import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Download, FileCheck2, FileText, Pencil, Plus, Printer, RotateCcw, Trash2, X } from "lucide-react";
import { ToasterService } from "../../../Services/ToasterService";
import { formatAmount, formatDate, todayIso } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { ReportColumn, TotalCard, exportExcel, exportPdf, useCanExport } from "../../reports/center/reportKit";
import { apiError } from "../invoiceShared";
import { t } from "../../../i18n/i18n";
import {
  ADJUSTMENT_KINDS, COST_LABELS, COST_STREAMS, CT_API, CtFreeZoneChoices, CtLine, CtReturn, CtRow, CtStream, KIND_LABELS, QUIET, SECTION_LABELS, effectWords, periodText,
  returnRows, withDates,
} from "./corporateTaxShared";
import CorporateTaxBooks from "./CorporateTaxBooks";
import CorporateTaxFreeZone from "./CorporateTaxFreeZone";
import CorporateTaxReview from "./corporateTaxReview";
import { INPUT, LABEL, NOTE, num, shownNumber } from "./corporateTaxUi";
import { askConfirm } from "../../../Services/dialogs";

/** The free zone card names these accounts itself, with a choice beside each. */
const SAID_BELOW = "Income without a place";

interface AdjustmentForm {
  id: number | null;
  kind: string;
  description: string;
  amount: string;
  stream: CtStream;
}

/** One tax period: what is chosen for it, the calculation, and filing it. */
const CorporateTaxReturn: React.FC<{ id: number; canEdit: boolean; onBack: () => void; onChanged: () => void }> = ({ id, canEdit, onBack, onChanged }) => {
  const navigate = useNavigate();
  const canExport = useCanExport(["INVOICE"]);
  const [view, setView] = useState<CtReturn | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [adjustment, setAdjustment] = useState<AdjustmentForm | null>(null);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [filing, setFiling] = useState<{ filedOn: string; reference: string } | null>(null);
  const [reopening, setReopening] = useState<string | null>(null);

  const load = useCallback(() => {
    axios.get<CtReturn>(`${CT_API}/returns/${id}`).then((r) => setView(r.data)).catch((err) => setProblem(apiError(err, t("The return could not be loaded"))));
  }, [id]);
  useEffect(load, [load]);

  /** Runs a change; the service answers the whole return, worked out again. */
  const run = async (work: () => Promise<{ data: CtReturn }>, failed: string, done?: () => void) => {
    try {
      setBusy(true);
      const { data } = await work();
      setView(data);
      done?.();
      onChanged();
    } catch (err) {
      ToasterService.error(t(failed), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  if (problem) return <p className={NOTE}>{problem}</p>;
  if (!view) return <p className="text-sm text-slate-500">{t("Working it out…")}</p>;

  const draft = view.status === "DRAFT";
  const editable = draft && canEdit;
  const rows = returnRows(view);
  const { result } = view;

  const saveAdjustment = () =>
    adjustment &&
    run(() => {
      const body = { kind: adjustment.kind, description: adjustment.description, amount: num(adjustment.amount), stream: view.freeZone ? adjustment.stream : null };
      return adjustment.id ? axios.put(`${CT_API}/returns/${id}/adjustments/${adjustment.id}`, body, QUIET) : axios.post(`${CT_API}/returns/${id}/adjustments`, body, QUIET);
    }, "The adjustment could not be saved", () => setAdjustment(null));
  const removeAdjustment = async (line: CtLine) => {
    if (!await askConfirm(t("Remove the adjustment {name}?", { name: line.label }), "Remove")) return;
    run(() => axios.delete(`${CT_API}/returns/${id}/adjustments/${line.adjustmentId}`, QUIET), "The adjustment could not be removed");
  };
  const saveZone = (patch: Partial<CtFreeZoneChoices>) =>
    run(() => axios.put(`${CT_API}/returns/${id}`, bodyOf(choicesOf(view), { ...view.freeZone?.choices, ...patch } as CtFreeZoneChoices), QUIET), "The return could not be saved");
  const treat = (accountId: number, kind: string) =>
    run(async () => {
      await axios.put(`${CT_API}/accounts`, { accountId, kind }, QUIET);
      return axios.get<CtReturn>(`${CT_API}/returns/${id}`);
    }, "The treatment could not be saved");
  const remove = async () => {
    if (!await askConfirm(t("Delete the draft return of {period}? Its adjustments go with it.", { period: periodText(view) }), "Delete")) return;
    try {
      setBusy(true);
      await axios.delete(`${CT_API}/returns/${id}`, QUIET);
      onBack();
    } catch (err) {
      ToasterService.error(t("The return could not be deleted"), apiError(err, ""));
      setBusy(false);
    }
  };

  const report = {
    title: "Corporate Tax return",
    period: { preset: "custom" as const, from: view.periodStart, to: view.periodEnd },
    details: [
      { label: "Amounts", value: "AED" },
      ...(view.trn ? [{ label: "TRN", value: view.trn }] : []),
      { label: "Status", value: draft ? t("Draft") : `${t("Filed")} ${formatDate(view.filedOn)}${view.filingReference ? ` · ${view.filingReference}` : ""}` },
      { label: "Due", value: formatDate(view.dueDate) },
    ],
    rows,
  };
  const excel = () => exportExcel<CtRow>({ ...report, columns: [
    { label: "Item", value: (r) => (r.kind === "line" || r.kind === "note" ? `   ${r.label}` : r.label) },
    { label: "What it is", value: (r) => r.hint ?? "" },
    { label: "Article", value: (r) => r.article ?? "" },
    { label: "Amount", value: (r) => (r.amount === null ? "" : Math.round(r.amount * 100) / 100) },
  ] });
  const pdfColumns: ReportColumn<CtRow>[] = [
    { label: "Item", value: (r) => (r.kind === "heading" ? r.label.toUpperCase() : `${r.kind === "line" || r.kind === "note" ? "    " : ""}${r.label}${r.hint ? ` (${r.hint})` : ""}`) },
    { label: "Article", value: (r) => r.article || " " },
    { label: "Amount", value: (r) => (r.amount === null ? " " : formatAmount(r.amount)), align: "right" },
  ];
  const pdf = (print: boolean) => exportPdf<CtRow>({ ...report, columns: pdfColumns, orientation: "portrait" }, print);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button type="button" className={SECONDARY_BUTTON} onClick={onBack}><ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t("All returns")}</button>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("Corporate Tax return {period}", { period: periodText(view) })}</h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {draft ? t("Draft, worked out from the books as they are now") : t("Filed on {date} by {person}", { date: formatDate(view.filedOn), person: view.filedBy ?? "—" })}
              {view.filingReference ? ` · ${view.filingReference}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canExport && (
            <>
              <button type="button" className={SECONDARY_BUTTON} onClick={excel}><Download className="h-4 w-4" /> {t("Excel")}</button>
              <button type="button" className={SECONDARY_BUTTON} onClick={() => pdf(false)}><FileText className="h-4 w-4" /> {t("PDF")}</button>
              <button type="button" className={SECONDARY_BUTTON} onClick={() => pdf(true)}><Printer className="h-4 w-4" /> {t("Print")}</button>
            </>
          )}
          {editable && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={remove}><Trash2 className="h-4 w-4" /> {t("Delete")}</button>}
          {editable && view.periodEnd < todayIso() && (
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => setFiling({ filedOn: todayIso(), reference: "" })}><FileCheck2 className="h-4 w-4" /> {t("Mark as filed")}</button>
          )}
          {!draft && canEdit && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setReopening("")}><RotateCcw className="h-4 w-4" /> {t("Open again")}</button>}
        </div>
      </div>

      {filing && (
        <div className={`${CARD} space-y-3 p-4`}>
          <h3 className={CARD_TITLE}>{t("Mark as filed")}</h3>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t("File the return in EmaraTax first. Here it is then kept as it is now: later changes in the books don't change it, and what it carries forward counts in the next one.")}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <label><span className={LABEL}>{t("Filed on")}</span><input type="date" className={INPUT} max={todayIso()} value={filing.filedOn} onChange={(e) => setFiling({ ...filing, filedOn: e.target.value })} /></label>
            <label><span className={LABEL}>{t("EmaraTax reference")}</span><input className={INPUT} maxLength={60} value={filing.reference} onChange={(e) => setFiling({ ...filing, reference: e.target.value })} /></label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setFiling(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy}
              onClick={() => run(() => axios.post(`${CT_API}/returns/${id}/file`, { filedOn: filing.filedOn || null, reference: filing.reference || null }, QUIET), "The return could not be filed", () => setFiling(null))}>
              {t("Mark as filed")}
            </button>
          </div>
        </div>
      )}
      {reopening !== null && (
        <div className={`${CARD} space-y-3 p-4`}>
          <h3 className={CARD_TITLE}>{t("Open the filed return again")}</h3>
          <label className="block max-w-xl"><span className={LABEL}>{t("Why, e.g. a voluntary disclosure")}</span><input className={INPUT} maxLength={300} value={reopening} onChange={(e) => setReopening(e.target.value)} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setReopening(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !reopening.trim()}
              onClick={() => run(() => axios.post(`${CT_API}/returns/${id}/reopen`, { reason: reopening }, QUIET), "The return could not be opened again", () => setReopening(null))}>
              {t("Open again")}
            </button>
          </div>
        </div>
      )}

      {view.booksChanged && (
        <p className={NOTE}>
          {t("The books changed after filing: the profit was {filed} and is {now} now. If it matters for the tax, a correction or a voluntary disclosure may be needed.",
            { filed: formatAmount(view.booksChanged.filed), now: formatAmount(view.booksChanged.now) })}
        </p>
      )}
      {view.warnings.filter((w) => !w.text.startsWith(SAID_BELOW)).map((w) => <p key={w.text} className={NOTE}>{t(w.text)}{w.detail ? ` (${withDates(w.detail)})` : ""}</p>)}
      {draft && view.unreviewed.length > 0 && (
        <div className={NOTE}>
          <p className="font-medium">{t("These accounts look as if they needed a treatment. It is only a guess from their names: confirm it, or choose Ordinary.")}</p>
          <ul className="mt-2 space-y-1">
            {view.unreviewed.map((u) => (
              <li key={u.accountId} className="flex flex-wrap items-center gap-2">
                <span>{u.account} · <bdi dir="ltr">{formatAmount(u.amount)}</bdi></span>
                {canEdit && (
                  <>
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => treat(u.accountId, u.suggested)}>{t(KIND_LABELS[u.suggested] ?? u.suggested)}</button>
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => treat(u.accountId, "ORDINARY")}>{t("Ordinary")}</button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {draft && <CorporateTaxReview view={view} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TotalCard label="Accounting income" value={formatAmount(view.accounting.income)} hint={t("Profit of the period")} />
        <TotalCard label="Taxable income" tone="cyan" value={formatAmount(result.taxableIncome)} hint={view.relief.applied ? t("Small Business Relief") : result.free ? t("At 9%; {amount} more at 0%", { amount: formatAmount(result.free.qualifyingIncome) }) : undefined} />
        <TotalCard label="Corporate Tax payable" tone="red" value={formatAmount(result.payable)}
          hint={view.books && Number(view.books.paid) > 0 ? (Number(view.books.due) > 0.004 ? t("{amount} still to pay", { amount: formatAmount(view.books.due) }) : t("Paid")) : t("AED")} />
        <TotalCard label="Return and payment due" value={formatDate(view.dueDate)} hint={draft && view.dueDate < todayIso() ? t("Overdue") : t("Nine months after the period")} />
      </div>

      {view.freeZone && <CorporateTaxFreeZone view={view} zone={view.freeZone} editable={editable} busy={busy} run={run} onChoices={saveZone} />}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[3fr_2fr]">
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h3 className={CARD_TITLE}>{t("The calculation")}</h3>
            {editable && !adjustment && <button type="button" className={PRIMARY_BUTTON} onClick={() => setAdjustment({ id: null, kind: "FINES", description: "", amount: "", stream: "SHARED" })}><Plus className="h-4 w-4" /> {t("Add an adjustment")}</button>}
          </div>
          {adjustment && editable && (
            <div className="space-y-3 border-b border-slate-100 bg-slate-50/60 p-4 dark:border-gray-800 dark:bg-[#1c1c1c]">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-800 dark:text-gray-100">{t(adjustment.id ? "Change the adjustment" : "Add an adjustment")}</h4>
                <button type="button" className={ROW_ICON_BUTTON} onClick={() => setAdjustment(null)} aria-label={t("Close")}><X className="h-4 w-4" /></button>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label><span className={LABEL}>{t("What it is")}</span>
                  <select className={`${INPUT} pe-8`} value={adjustment.kind} onChange={(e) => setAdjustment({ ...adjustment, kind: e.target.value })}>
                    {ADJUSTMENT_KINDS.map((g) => (
                      <optgroup key={g.section} label={t(SECTION_LABELS[g.section])}>{g.kinds.map((k) => <option key={k} value={k}>{t(KIND_LABELS[k])}</option>)}</optgroup>
                    ))}
                  </select></label>
                <label><span className={LABEL}>{t("Amount (AED)")} · {effectWords(adjustment.kind)}</span>
                  <input type="number" min={0} className={INPUT} value={adjustment.amount} onChange={(e) => setAdjustment({ ...adjustment, amount: e.target.value })} /></label>
                {view.freeZone && (
                  <label className="md:col-span-2"><span className={LABEL}>{t("Belongs to")}</span>
                    <select className={`${INPUT} pe-8`} value={adjustment.stream} onChange={(e) => setAdjustment({ ...adjustment, stream: e.target.value as CtStream })}>
                      {COST_STREAMS.map((s) => <option key={s} value={s}>{t(COST_LABELS[s])}</option>)}
                    </select></label>
                )}
                <label className="md:col-span-2"><span className={LABEL}>{t("Description")}</span>
                  <input className={INPUT} maxLength={300} value={adjustment.description} onChange={(e) => setAdjustment({ ...adjustment, description: e.target.value })} /></label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" className={SECONDARY_BUTTON} onClick={() => setAdjustment(null)}>{t("Cancel")}</button>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={saveAdjustment}>{t("Save")}</button>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody>
                {rows.map((row) => (
                  <CalculationRow key={row.key} row={row}
                    onOpenAccount={(accountId) => navigate("/generalLedger", { state: { accountId } })}
                    onOpenBooks={() => navigate("/financialStatements")}
                    onEdit={editable ? (line) => setAdjustment({ id: line.adjustmentId, kind: line.kind, description: line.label, amount: String(line.amount), stream: line.stream ?? "SHARED" }) : undefined}
                    onRemove={editable ? removeAdjustment : undefined} />
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-4">
          {view.books && <CorporateTaxBooks view={view} books={view.books} canEdit={canEdit} busy={busy} run={run} />}
          <section className={`${CARD} space-y-3 p-4`}>
            <div className="flex items-center justify-between">
              <h3 className={CARD_TITLE}>{t("Chosen for this period")}</h3>
              {editable && !choices && <button type="button" className={SECONDARY_BUTTON} onClick={() => setChoices(choicesOf(view))}><Pencil className="h-4 w-4" /> {t("Change")}</button>}
            </div>
            {choices && editable ? (
              <ChoicesForm view={view} value={choices} busy={busy} onChange={setChoices} onCancel={() => setChoices(null)}
                onSave={() => run(() => axios.put(`${CT_API}/returns/${id}`, bodyOf(choices, view.freeZone ? { ...view.freeZone.choices, otherIncomeStream: choices.otherIncomeStream } : null), QUIET), "The return could not be saved", () => setChoices(null))} />
            ) : (
              <ChoicesShown view={view} />
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

const CalculationRow: React.FC<{
  row: CtRow;
  onOpenAccount: (accountId: number) => void;
  onOpenBooks: () => void;
  onEdit?: (line: CtLine) => void;
  onRemove?: (line: CtLine) => void;
}> = ({ row, onOpenAccount, onOpenBooks, onEdit, onRemove }) => {
  if (row.kind === "heading") {
    return (
      <tr><td colSpan={3} className="bg-slate-50/60 px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-[#1c1c1c] dark:text-gray-400">{row.label}</td></tr>
    );
  }
  const strong = row.kind === "result" ? "font-semibold text-slate-900 dark:text-white" : row.kind === "total" ? "font-medium text-slate-800 dark:text-gray-100" : row.kind === "note" ? "text-slate-500 dark:text-gray-400" : "text-slate-700 dark:text-gray-200";
  const line = row.line;
  return (
    <tr className={row.kind === "result" ? "border-t-2 border-slate-200 dark:border-gray-700" : "border-t border-slate-100 dark:border-gray-800"}>
      <td className={`px-4 py-2 ${row.kind === "line" || row.kind === "note" ? "ps-6 sm:ps-8" : ""} ${strong}`}>
        {line?.accountId ? (
          <button type="button" className="text-start hover:text-cyan-700 hover:underline" onClick={() => onOpenAccount(line.accountId as number)}>{row.label}</button>
        ) : row.key === "profit" ? (
          <button type="button" className="text-start hover:text-cyan-700 hover:underline" onClick={onOpenBooks}>{row.label}</button>
        ) : row.label}
        {row.hint && <span className="block text-[11px] font-normal text-slate-400">{row.hint}</span>}
      </td>
      <td className="hidden whitespace-nowrap px-2 py-2 text-xs text-slate-400 sm:table-cell">{row.article ? t("Art. {n}", { n: `\u2066${row.article}\u2069` }) : ""}</td>
      <td className={`whitespace-nowrap px-3 py-2 text-end tabular-nums sm:px-4 ${strong}`}>
        <bdi dir="ltr">{row.amount === null ? "" : formatAmount(row.amount)}</bdi>
        {line?.adjustmentId && onEdit && onRemove && (
          <span className="ms-2 inline-flex gap-1 align-middle">
            <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Edit")} onClick={() => onEdit(line)}><Pencil className="h-3.5 w-3.5" /></button>
            <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={t("Delete")} onClick={() => onRemove(line)}><Trash2 className="h-3.5 w-3.5" /></button>
          </span>
        )}
      </td>
    </tr>
  );
};

/* ================= What is chosen for the period ================= */

interface Choices {
  periodStart: string;
  periodEnd: string;
  smallBusinessRelief: boolean;
  otherIncome: string;
  otherIncomeNote: string;
  otherIncomeStream: CtStream;
  revenueOverride: string;
  lossesLapsed: boolean;
  withholdingCredit: string;
  foreignIncome: string;
  foreignTax: string;
  otherCredits: string;
  notes: string;
}

const choicesOf = (v: CtReturn): Choices => ({
  periodStart: v.periodStart, periodEnd: v.periodEnd, smallBusinessRelief: v.chosen.smallBusinessRelief, otherIncome: shownNumber(v.chosen.otherIncome),
  otherIncomeNote: v.chosen.otherIncomeNote ?? "", revenueOverride: v.chosen.revenueOverride === null ? "" : String(v.chosen.revenueOverride), lossesLapsed: v.chosen.lossesLapsed,
  withholdingCredit: shownNumber(v.chosen.withholdingCredit), foreignIncome: shownNumber(v.chosen.foreignIncome), foreignTax: shownNumber(v.chosen.foreignTax),
  otherCredits: shownNumber(v.chosen.otherCredits), notes: v.chosen.notes ?? "", otherIncomeStream: v.freeZone?.choices.otherIncomeStream ?? "SHARED",
});

const bodyOf = (c: Choices, freeZone: CtFreeZoneChoices | null) => ({
  periodStart: c.periodStart || null, periodEnd: c.periodEnd || null, smallBusinessRelief: c.smallBusinessRelief, otherIncome: num(c.otherIncome), otherIncomeNote: c.otherIncomeNote || null,
  revenueOverride: num(c.revenueOverride), lossesLapsed: c.lossesLapsed, withholdingCredit: num(c.withholdingCredit), foreignIncome: num(c.foreignIncome), foreignTax: num(c.foreignTax),
  otherCredits: num(c.otherCredits), notes: c.notes || null, freeZone,
});

const ReliefNote: React.FC<{ view: CtReturn }> = ({ view }) => (
  <p className="text-xs text-slate-500 dark:text-gray-400">
    {t("Revenue {amount} ({source}).", { amount: formatAmount(view.relief.revenue), source: t(view.relief.revenueFromBooks ? "from the books" : "as entered") })}{" "}
    {view.relief.allowed
      ? t("Small Business Relief is possible: revenue up to AED 3,000,000 in this and every earlier tax period, periods ending by 31 December 2029.")
      : `${t("Small Business Relief isn't possible:")} ${view.relief.reasons.map((r) => t(r)).join(" ")}`}
  </p>
);

const ChoicesShown: React.FC<{ view: CtReturn }> = ({ view }) => {
  const { chosen } = view;
  const row = (label: string, value: string) => (
    <div className="flex items-baseline justify-between gap-4 border-t border-slate-100 py-1.5 text-sm first:border-t-0 dark:border-gray-800">
      <span className="text-slate-500 dark:text-gray-400">{t(label)}</span>
      <bdi dir="auto" className="text-end text-slate-800 dark:text-gray-100">{value}</bdi>
    </div>
  );
  const amount = (value: number | null) => (value ? formatAmount(value) : "—");
  return (
    <div>
      {row("Small Business Relief", t(chosen.smallBusinessRelief ? (view.relief.applied ? "Elected" : "Elected, not possible") : "Not elected"))}
      {row("Added to the profit in the books", chosen.otherIncome ? `${formatAmount(chosen.otherIncome)} · ${chosen.otherIncomeNote ?? ""}` : "—")}
      {row("Revenue in the financial statements", chosen.revenueOverride === null ? t("As in the books") : formatAmount(chosen.revenueOverride))}
      {row("Older losses", t(chosen.lossesLapsed ? "Left out: owners and business changed" : "Used"))}
      {row("Withholding tax credit", amount(chosen.withholdingCredit))}
      {row("Income taxed abroad", amount(chosen.foreignIncome))}
      {row("Tax paid on it abroad", amount(chosen.foreignTax))}
      {row("Other credits", amount(chosen.otherCredits))}
      {chosen.notes && <p className="border-t border-slate-100 pt-2 text-sm text-slate-700 dark:border-gray-800 dark:text-gray-200">{chosen.notes}</p>}
      <div className="pt-2"><ReliefNote view={view} /></div>
    </div>
  );
};

const ChoicesForm: React.FC<{ view: CtReturn; value: Choices; busy: boolean; onChange: (next: Choices) => void; onCancel: () => void; onSave: () => void }> = ({ view, value, busy, onChange, onCancel, onSave }) => {
  const set = (patch: Partial<Choices>) => onChange({ ...value, ...patch });
  const amount = (key: "otherIncome" | "revenueOverride" | "withholdingCredit" | "foreignIncome" | "foreignTax" | "otherCredits", label: string, negative = false) => (
    <label><span className={LABEL}>{t(label)}</span>
      <input type="number" min={negative ? undefined : 0} className={INPUT} value={value[key]} onChange={(e) => set({ [key]: e.target.value })} /></label>
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label><span className={LABEL}>{t("First day of the tax period")}</span><input type="date" className={INPUT} value={value.periodStart} onChange={(e) => set({ periodStart: e.target.value })} /></label>
        <label><span className={LABEL}>{t("Last day")}</span><input type="date" className={INPUT} value={value.periodEnd} onChange={(e) => set({ periodEnd: e.target.value })} /></label>
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
        <input type="checkbox" className="mt-0.5" checked={value.smallBusinessRelief} onChange={(e) => set({ smallBusinessRelief: e.target.checked })} />
        {t("Elect Small Business Relief: no taxable income for this period, and no loss of it carried forward")}
      </label>
      <ReliefNote view={view} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {amount("revenueOverride", "Revenue in the financial statements, if not as in the books")}
        {amount("otherIncome", "Added to the profit in the books (− deducts)", true)}
        <label className="md:col-span-2"><span className={LABEL}>{t("What is added, e.g. audit adjustments not posted, or the profit before the books start here")}</span>
          <input className={INPUT} maxLength={300} value={value.otherIncomeNote} onChange={(e) => set({ otherIncomeNote: e.target.value })} /></label>
        {view.freeZone && (
          <label className="md:col-span-2"><span className={LABEL}>{t("What is added belongs to")}</span>
            <select className={`${INPUT} pe-8`} value={value.otherIncomeStream} onChange={(e) => set({ otherIncomeStream: e.target.value as CtStream })}>
              {COST_STREAMS.map((s) => <option key={s} value={s}>{t(COST_LABELS[s])}</option>)}
            </select></label>
        )}
        {amount("foreignIncome", "Income taxed abroad, part of the taxable income")}
        {amount("foreignTax", "Tax paid on it abroad")}
        {amount("withholdingCredit", "Withholding tax deducted")}
        {amount("otherCredits", "Other credits by Cabinet decision")}
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
        <input type="checkbox" className="mt-0.5" checked={value.lossesLapsed} onChange={(e) => set({ lossesLapsed: e.target.checked })} />
        {t("More than half of the company changed hands and it no longer runs the same or a similar business: older losses can't be used")}
      </label>
      <label className="block"><span className={LABEL}>{t("Notes")}</span><textarea className={INPUT} rows={2} maxLength={1000} value={value.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={onCancel}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={onSave}>{busy ? t("Saving…") : t("Save")}</button>
      </div>
    </div>
  );
};

export default CorporateTaxReturn;
