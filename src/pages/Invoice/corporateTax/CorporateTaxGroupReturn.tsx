import { useState } from "react";
import axios from "axios";
import { FileCheck2, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { ToasterService } from "../../../Services/ToasterService";
import { formatAmount, formatDate, todayIso } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { INVOICE_API, apiError } from "../invoiceShared";
import { t } from "../../../i18n/i18n";
import { CT_API, QUIET, percentText, periodText } from "./corporateTaxShared";
import { CELL, INPUT, LABEL, NOTE, PLAIN, TD, TH, num, shownNumber } from "./corporateTaxUi";
import type { GroupPeriod } from "./CorporateTaxGroup";
import { askConfirm } from "../../../Services/dialogs";

/* ================= The tax group's own return (LEAD-30 step 2) ================= */

export interface GroupChoices {
  smallBusinessRelief: boolean;
  revenueOverride: number | null;
  lossesFirst: string[];
  withholdingCredit: number;
  foreignIncome: number;
  foreignTax: number;
  otherCredits: number;
  notes: string | null;
}

export interface GroupReturnInfo {
  id: number;
  status: "DRAFT" | "FILED";
  choices: GroupChoices;
  filedOn: string | null;
  filingReference: string | null;
  filedBy: string | null;
  booksChanged: { filed: number; now: number } | null;
}

export interface GroupAdjustment {
  id: number | null;
  kind: string;
  company: string;
  companyName: string;
  otherCompany: string | null;
  otherName: string | null;
  description: string | null;
  amount: number;
  stock: number | null;
  margin: number | null;
  effect: number;
}

const KINDS: Record<string, { label: string; adds: boolean; hint: string }> = {
  STOCK_PROFIT: { label: "Profit on goods still in stock", adds: false, hint: "What one company sold another and that one still holds: the group hasn't made this profit yet. It comes back by itself in the next period. Leave out what was sold before both were in the group." },
  LOSS_REVERSED: { label: "Reversal of a loss deducted before joining", adds: true, hint: "A loss on another company of the group, such as a loan written down, that was deducted before joining and is reversed now: taxed up to what was deducted." },
  TRANSFER_GAIN: { label: "Gain on a transfer within two years of leaving", adds: true, hint: "An asset or debt moved between companies of the group at no gain, and one of the two leaves within two years: the gain at the market value of that day is taxed now, unless another relief covers it." },
  TRANSFER_LOSS: { label: "Loss on a transfer within two years of leaving", adds: false, hint: "The same, where the market value was lower." },
  OTHER_ADD: { label: "Something else that adds", adds: true, hint: "What belongs to the group's return only. What belongs to one company goes on its own return, where the group reads it." },
  OTHER_DEDUCT: { label: "Something else that deducts", adds: false, hint: "What belongs to the group's return only. What belongs to one company goes on its own return, where the group reads it." },
  STOCK_PROFIT_BACK: { label: "Profit in stock of the period before", adds: true, hint: "" },
};

const Money = ({ value }: { value: number }) => <bdi dir="ltr">{formatAmount(value)}</bdi>;

type Run = (work: () => Promise<{ data: GroupPeriod }>, failed: string, done?: () => void) => Promise<void>;

/** Runs a change; the service answers the whole period, worked out again. */
const useRun = (onView: (v: GroupPeriod) => void): [boolean, Run] => {
  const [busy, setBusy] = useState(false);
  const run: Run = async (work, failed, done) => {
    try {
      setBusy(true);
      const { data } = await work();
      onView(data);
      done?.();
    } catch (err) {
      ToasterService.error(t(failed), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };
  return [busy, run];
};

/** Where the group's return stands: not started, a draft, or filed. */
export const GroupReturnStatus: React.FC<{ view: GroupPeriod; canEdit: boolean; onView: (v: GroupPeriod) => void; onDeleted: () => void }> = ({ view, canEdit, onView, onDeleted }) => {
  const [busy, run] = useRun(onView);
  const [filing, setFiling] = useState<{ filedOn: string; reference: string } | null>(null);
  const [reopening, setReopening] = useState<string | null>(null);
  const its = view.groupReturn;
  const url = `${CT_API}/group/returns`;
  const period = periodText({ periodStart: view.from, periodEnd: view.to });
  const overdue = view.dueDate < todayIso();

  const remove = async () => {
    if (!its || !await askConfirm(t("Delete the draft of the group's return for {period}? Its adjustments go with it.", { period }), "Delete")) return;
    try {
      await axios.delete(`${url}/${its.id}`, QUIET);
      onDeleted();
    } catch (err) {
      ToasterService.error(t("The return could not be deleted"), apiError(err, ""));
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className={CARD_TITLE}>{t("The group's return")}{" "}
            <span className={`ms-1 rounded px-2 py-0.5 text-xs font-semibold ${its?.status === "FILED" ? "bg-emerald-50 text-emerald-700" : its ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>
              {t(its?.status === "FILED" ? "Filed" : its ? "Draft" : "Not started")}</span></h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
            {its?.status === "FILED"
              ? `${t("Filed on {date} by {person}", { date: formatDate(its.filedOn), person: its.filedBy ?? "—" })}${its.filingReference ? ` · ${its.filingReference}` : ""}`
              : t("The parent files it in EmaraTax and pays for all. Due {date}.", { date: formatDate(view.dueDate) })}
            {its?.status !== "FILED" && overdue && <span className="ms-1 font-semibold text-rose-600">{t("Overdue")}</span>}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            {!its && view.problems.every((p) => p.kind !== "ENDED") && (
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => run(() => axios.post(url, { periodStart: view.from }, QUIET), "The return could not be started")}><Plus className="h-4 w-4" /> {t("Start the return")}</button>
            )}
            {its?.status === "DRAFT" && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={remove}><Trash2 className="h-4 w-4" /> {t("Delete")}</button>}
            {its?.status === "DRAFT" && view.to < todayIso() && (
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => setFiling({ filedOn: todayIso(), reference: "" })}><FileCheck2 className="h-4 w-4" /> {t("Mark as filed")}</button>
            )}
            {its?.status === "FILED" && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setReopening("")}><RotateCcw className="h-4 w-4" /> {t("Open again")}</button>}
          </div>
        )}
      </div>
      {its && filing && (
        <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-gray-800">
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
              onClick={() => run(() => axios.post(`${url}/${its.id}/file`, { filedOn: filing.filedOn || null, reference: filing.reference || null }, QUIET), "The return could not be filed", () => setFiling(null))}>{t("Mark as filed")}</button>
          </div>
        </div>
      )}
      {its && reopening !== null && (
        <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-gray-800">
          <label className="block max-w-xl"><span className={LABEL}>{t("Why, e.g. a voluntary disclosure")}</span><input className={INPUT} maxLength={300} value={reopening} onChange={(e) => setReopening(e.target.value)} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setReopening(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !reopening.trim()}
              onClick={() => run(() => axios.post(`${url}/${its.id}/reopen`, { reason: reopening }, QUIET), "The return could not be opened again", () => setReopening(null))}>{t("Open again")}</button>
          </div>
        </div>
      )}
      {its?.booksChanged && (
        <p className={NOTE}>
          {t("The books changed after filing: the companies' income before Corporate Tax was {filed} and is {now} now. If it matters for the tax, a correction or a voluntary disclosure may be needed.",
            { filed: formatAmount(its.booksChanged.filed), now: formatAmount(its.booksChanged.now) })}
        </p>
      )}
    </div>
  );
};

/* ================= What only the group adds or deducts ================= */

interface Form { id: number | null; kind: string; company: string; otherCompany: string; description: string; amount: string; stock: string; margin: string }

export const GroupAdjustments: React.FC<{ view: GroupPeriod; canEdit: boolean; onView: (v: GroupPeriod) => void }> = ({ view, canEdit, onView }) => {
  const [busy, run] = useRun(onView);
  const [form, setForm] = useState<Form | null>(null);
  const [asking, setAsking] = useState(false);
  const its = view.groupReturn;
  const editable = canEdit && its?.status === "DRAFT";
  if (!editable && view.adjustments.length === 0) return null;
  const url = `${CT_API}/group/returns/${its?.id}/adjustments`;
  const stock = form?.kind === "STOCK_PROFIT";
  const byMargin = stock && !!form.stock && !!form.margin;
  const open = (a?: GroupAdjustment) => setForm(a
    ? { id: a.id, kind: a.kind, company: a.company, otherCompany: a.otherCompany ?? "", description: a.description ?? "", amount: String(a.amount), stock: shownNumber(a.stock), margin: shownNumber(a.margin) }
    : { id: null, kind: "STOCK_PROFIT", company: view.members[0]?.tenantId ?? "", otherCompany: view.members[1]?.tenantId ?? "", description: "", amount: "", stock: "", margin: "" });
  const save = () => {
    if (!form) return;
    const body = {
      kind: form.kind, company: form.company, otherCompany: stock ? form.otherCompany : null, description: form.description || null, amount: byMargin ? null : num(form.amount),
      stock: byMargin ? num(form.stock) : null, margin: byMargin ? num(form.margin) : null,
    };
    run(() => (form.id ? axios.put(`${url}/${form.id}`, body, QUIET) : axios.post(url, body, QUIET)), "The adjustment could not be saved", () => setForm(null));
  };
  const askMargin = async () => {
    if (!form) return;
    try {
      setAsking(true);
      const { data } = await axios.get<{ margin: number | null }>(`${INVOICE_API}/group/stock-profit`, { params: { seller: form.company, buyer: form.otherCompany, date: view.to }, ...QUIET });
      if (data.margin === null) ToasterService.error(t("The seller has no sales in the year before, so there is no margin to take"), "");
      else setForm((f) => f && { ...f, margin: String(data.margin) });
    } catch (err) {
      ToasterService.error(t("The seller's margin could not be read"), apiError(err, ""));
    } finally {
      setAsking(false);
    }
  };
  const remove = async (a: GroupAdjustment) => {
    if (await askConfirm(t("Remove the adjustment {name}?", { name: t(KINDS[a.kind]?.label ?? a.kind) }), "Remove")) run(() => axios.delete(`${url}/${a.id}`, QUIET), "The adjustment could not be removed");
  };
  const company = (value: string, onChange: (id: string) => void, label: string) => (
    <label><span className={LABEL}>{t(label)}</span>
      <select className={`${INPUT} pe-8`} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">–</option>{view.members.map((m) => <option key={m.tenantId} value={m.tenantId}>{m.name}</option>)}
      </select></label>
  );

  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <h2 className={CARD_TITLE}>{t("What only the group adds or deducts (AED)")}</h2>
        {editable && !form && <button type="button" className={PRIMARY_BUTTON} onClick={() => open()}><Plus className="h-4 w-4" /> {t("Add an adjustment")}</button>}
      </div>
      {editable && form && (
        <div className="space-y-3 border-b border-slate-100 bg-slate-50/60 p-4 dark:border-gray-800 dark:bg-[#1c1c1c]">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-gray-100">{t(form.id ? "Change the adjustment" : "Add an adjustment")}</h3>
            <button type="button" className={ROW_ICON_BUTTON} onClick={() => setForm(null)} aria-label={t("Close")}><X className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
            <label><span className={LABEL}>{t("What it is")}</span>
              <select className={`${INPUT} pe-8`} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {Object.keys(KINDS).filter((k) => k !== "STOCK_PROFIT_BACK").map((k) => <option key={k} value={k}>{t(KINDS[k].label)}</option>)}
              </select></label>
            {company(form.company, (id) => setForm({ ...form, company: id }), stock ? "Seller" : "Company whose income it changes")}
            {stock && company(form.otherCompany, (id) => setForm({ ...form, otherCompany: id }), "Buyer, who still holds the goods")}
            {stock && (
              <>
                <label><span className={LABEL}>{t("Goods still held, at the buyer's cost")}</span>
                  <input type="number" min={0} className={INPUT} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></label>
                <label><span className={LABEL}>{t("The seller's margin in %")}</span>
                  <span className="flex gap-2"><input type="number" min={0} max={100} className={INPUT} value={form.margin} onChange={(e) => setForm({ ...form, margin: e.target.value })} />
                    <button type="button" className={`${SECONDARY_BUTTON} shrink-0`} disabled={asking || !form.company || !form.otherCompany || form.company === form.otherCompany} onClick={askMargin}>{t("From its books")}</button></span></label>
              </>
            )}
            <label><span className={LABEL}>{t("Amount (AED)")} · {t(KINDS[form.kind].adds ? "adds" : "deducts")}</span>
              <input type="number" min={0} className={INPUT} disabled={byMargin} onChange={(e) => setForm({ ...form, amount: e.target.value })}
                value={byMargin ? (Math.round(Number(form.stock) * Number(form.margin)) / 100).toFixed(2) : form.amount} /></label>
            <label className="md:col-span-3"><span className={LABEL}>{t("Description")}</span>
              <input className={INPUT} maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          </div>
          <p className="text-xs text-slate-500 dark:text-gray-400">{t(KINDS[form.kind].hint)}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{busy ? t("Saving…") : t("Save")}</button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr><th className={TH}>{t("What it is")}</th><th className={TH}>{t("Company")}</th><th className={`${TH} text-end`}>{t("Changes the income by")}</th>{editable && <th className={TH} aria-label={t("Actions")} />}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {view.adjustments.length === 0 && <tr><td className={TD} colSpan={4}>{t("Nothing yet. Check the goods the companies sold each other and still had on the last day.")}</td></tr>}
            {view.adjustments.map((a, i) => (
              <tr key={a.id ?? `before-${i}`}>
                <td className={TD}>{t(KINDS[a.kind]?.label ?? a.kind)}
                  {a.description && <span className="block text-[11px] text-slate-400">{a.description}</span>}
                  {a.stock !== null && a.margin !== null && <span className="block text-[11px] text-slate-400">{t("{stock} at {margin}", { stock: formatAmount(a.stock), margin: percentText(Number(a.margin)) })}</span>}
                  {a.id === null && <span className="block text-[11px] text-slate-400">{t("Comes from the return before by itself; what is still in stock now is deducted again")}</span>}</td>
                <td className={TD}>{a.otherName ? `${a.companyName} → ${a.otherName}` : a.companyName}</td>
                <td className={`${CELL} text-end tabular-nums ${a.effect < 0 ? "text-rose-600" : PLAIN}`}><Money value={a.effect} /></td>
                {editable && (
                  <td className={`${TD} text-end`}>{a.id !== null && (
                    <span className="inline-flex gap-1">
                      <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Edit")} onClick={() => open(a)}><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={t("Delete")} disabled={busy} onClick={() => remove(a)}><Trash2 className="h-3.5 w-3.5" /></button>
                    </span>)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ================= What the parent chooses for the period ================= */

type Amounts = "revenueOverride" | "withholdingCredit" | "foreignIncome" | "foreignTax" | "otherCredits";
type ChoiceForm = Record<Amounts, string> & { smallBusinessRelief: boolean; lossesFirst: string; notes: string };

export const GroupChoicesCard: React.FC<{ view: GroupPeriod; canEdit: boolean; onView: (v: GroupPeriod) => void }> = ({ view, canEdit, onView }) => {
  const [busy, run] = useRun(onView);
  const [form, setForm] = useState<ChoiceForm | null>(null);
  const its = view.groupReturn;
  if (!its) return null;
  const c = its.choices;
  const name = (id: string) => view.members.find((m) => m.tenantId === id)?.name ?? id;
  // Only where there is something to choose: two companies that brought losses in
  const brought = view.members.filter((m) => Number(m.broughtLossUsed) + Number(m.broughtLossLeft) > 0.004);
  const editable = canEdit && its.status === "DRAFT";
  const edit = () => setForm({
    smallBusinessRelief: c.smallBusinessRelief, revenueOverride: c.revenueOverride === null ? "" : String(c.revenueOverride), lossesFirst: c.lossesFirst[0] ?? "",
    withholdingCredit: shownNumber(c.withholdingCredit), foreignIncome: shownNumber(c.foreignIncome), foreignTax: shownNumber(c.foreignTax), otherCredits: shownNumber(c.otherCredits), notes: c.notes ?? "",
  });
  const save = () => form && run(() => axios.put(`${CT_API}/group/returns/${its.id}`, {
    smallBusinessRelief: form.smallBusinessRelief, revenueOverride: num(form.revenueOverride), lossesFirst: form.lossesFirst ? [form.lossesFirst] : [], withholdingCredit: num(form.withholdingCredit),
    foreignIncome: num(form.foreignIncome), foreignTax: num(form.foreignTax), otherCredits: num(form.otherCredits), notes: form.notes || null,
  }, QUIET), "The return could not be saved", () => setForm(null));
  const amount = (key: Amounts, label: string) => form && (
    <label><span className={LABEL}>{t(label)}</span><input type="number" min={0} className={INPUT} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>
  );
  const row = (label: string, value: string) => (
    <div className="flex items-baseline justify-between gap-4 border-t border-slate-100 py-1.5 text-sm first:border-t-0 dark:border-gray-800">
      <span className="text-slate-500 dark:text-gray-400">{t(label)}</span><bdi dir="auto" className="text-end text-slate-800 dark:text-gray-100">{value}</bdi>
    </div>
  );
  const shown = (v: number) => (Number(v) ? formatAmount(v) : "—");

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={CARD_TITLE}>{t("Chosen for this period")}</h2>
        {editable && !form && <button type="button" className={SECONDARY_BUTTON} onClick={edit}><Pencil className="h-4 w-4" /> {t("Change")}</button>}
      </div>
      {editable && form ? (
        <>
          <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
            <input type="checkbox" className="mt-0.5" checked={form.smallBusinessRelief} disabled={!view.relief?.allowed && !form.smallBusinessRelief} onChange={(e) => setForm({ ...form, smallBusinessRelief: e.target.checked })} />
            {t("Elect Small Business Relief: no taxable income for this period, and no loss of it carried forward")}
          </label>
          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
            {amount("revenueOverride", "Revenue in the group's statements, if not as worked out")}
            {brought.length > 1 && (
              <label><span className={LABEL}>{t("Whose losses from before go first")}</span>
                <select className={`${INPUT} pe-8`} value={form.lossesFirst} onChange={(e) => setForm({ ...form, lossesFirst: e.target.value })}>
                  <option value="">{t("In the order they are listed")}</option>{brought.map((m) => <option key={m.tenantId} value={m.tenantId}>{m.name}</option>)}
                </select></label>
            )}
            {amount("withholdingCredit", "Withholding tax deducted")}
            {amount("foreignIncome", "Income taxed abroad, part of the taxable income")}
            {amount("foreignTax", "Tax paid on it abroad")}
            {amount("otherCredits", "Other credits by Cabinet decision")}
          </div>
          <p className="text-xs text-slate-500 dark:text-gray-400">{t("Credits entered on a company's own return count already; enter here only what isn't on one.")}</p>
          <label className="block"><span className={LABEL}>{t("Notes")}</span><textarea className={INPUT} rows={2} maxLength={1000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{busy ? t("Saving…") : t("Save")}</button>
          </div>
        </>
      ) : (
        <div>
          {row("Small Business Relief", t(c.smallBusinessRelief ? (view.relief?.applied ? "Elected" : "Elected, not possible") : "Not elected"))}
          {row("Revenue in the financial statements", c.revenueOverride === null ? t("As worked out") : formatAmount(c.revenueOverride))}
          {brought.length > 1 && row("Whose losses from before go first", c.lossesFirst.length ? c.lossesFirst.map(name).join(", ") : t("In the order they are listed"))}
          {row("Withholding tax credit", shown(c.withholdingCredit))}
          {row("Income taxed abroad", shown(c.foreignIncome))}
          {row("Tax paid on it abroad", shown(c.foreignTax))}
          {row("Other credits", shown(c.otherCredits))}
          {c.notes && <p className="border-t border-slate-100 pt-2 text-sm text-slate-700 dark:border-gray-800 dark:text-gray-200">{c.notes}</p>}
        </div>
      )}
    </div>
  );
};
