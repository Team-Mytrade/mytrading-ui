import { Plus, Trash2 } from "lucide-react";
import { ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { money, todayInput } from "./invoiceShared";
import { HINT, INPUT, LABEL, num } from "./invoiceFinanceShared";
import { tx } from "./invoiceFinanceText";

export interface PlanRow { dueDate: string; amount: string }

const cents = (value: number) => Math.round(value * 1000);
/** What the rows of a plan add up to; one row without an amount is all of it. */
export const planSum = (rows: PlanRow[], total: number) => (rows.length === 1 && rows[0].amount.trim() === "" ? total : rows.reduce((s, r) => s + (num(r.amount) ?? 0), 0));
export const planReady = (rows: PlanRow[], total: number) => total > 0 && rows.length > 0 && rows.every((r) => r.dueDate) && cents(planSum(rows, total)) === cents(total);
export const planBody = (rows: PlanRow[], total: number) => rows.map((r) => ({ dueDate: r.dueDate, amount: rows.length === 1 && r.amount.trim() === "" ? total : num(r.amount) }));

// The same day of a later month, or that month's last day
const laterMonth = (date: string, months: number) => {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
};

/** When a finance partner is paid back: one date, or instalments that add up to the whole. */
export default function RepaymentPlan({ rows, total, currency, onChange }: { rows: PlanRow[]; total: number; currency?: string; onChange: (rows: PlanRow[]) => void }) {
  const set = (i: number, patch: Partial<PlanRow>) => onChange(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const difference = total - planSum(rows, total);
  // Equal parts each month from the first date; the last takes what rounding leaves
  const split = (parts: number) => {
    const from = rows[0]?.dueDate || laterMonth(todayInput(), 1);
    const each = Math.floor((total / parts) * 100) / 100;
    onChange(Array.from({ length: parts }, (_, i) => ({ dueDate: laterMonth(from, i), amount: String(i < parts - 1 ? each : Math.round((total - each * (parts - 1)) * 1000) / 1000) })));
  };
  return (
    <fieldset className="space-y-2" data-repayment-plan>
      <legend className={LABEL}>{tx("When you pay the partner back")}</legend>
      {rows.map((r, i) => (
        <div key={i} className="flex max-w-xl items-center gap-2">
          <input type="date" className={INPUT} aria-label={`${tx("Due")} ${i + 1}`} min={todayInput()} value={r.dueDate} onChange={(e) => set(i, { dueDate: e.target.value })} />
          <input type="number" min={0} className={INPUT} aria-label={`${tx("Amount")} ${i + 1}`} value={r.amount} placeholder={rows.length === 1 && total > 0 ? String(total) : tx("Amount")} onChange={(e) => set(i, { amount: e.target.value })} />
          {rows.length > 1 && <button type="button" className={ROW_ICON_BUTTON} aria-label={tx("Remove")} onClick={() => onChange(rows.filter((_, n) => n !== i))}><Trash2 className="h-4 w-4" /></button>}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={rows.length >= 36} onClick={() => onChange([...rows, { dueDate: "", amount: "" }])}><Plus className="h-4 w-4" /> {tx("Add a date")}</button>
        {total > 0 && [3, 6, 12].map((n) => <button key={n} type="button" className={SECONDARY_BUTTON} onClick={() => split(n)}>{tx("{n} monthly", { n })}</button>)}
      </div>
      {total > 0 && (cents(difference) === 0 ? <p className={HINT}>{tx("To pay back in all: {amount}", { amount: money(total, currency) })}</p>
        : <p className="text-xs text-rose-600 dark:text-rose-400">{tx(difference > 0 ? "{amount} still has no date" : "{amount} too much", { amount: money(Math.abs(difference), currency) })}</p>)}
    </fieldset>
  );
}