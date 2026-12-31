// The expense policy (ap.expense-policy): finance writes what the company pays back, employees read it on My Expenses.
import { FormEvent, useEffect, useState } from "react";
import axios from "axios";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { Notice, PHONE_CARD } from "../../components/phone/PhoneUi";
import { ToasterService } from "../../Services/ToasterService";
import { companyCurrency, companyWeekendDays, formatMoney, moneyDecimals, weekDays, weekdayName } from "../../company/format";
import { labelOf } from "./invoiceShared";
import { QUIET, problem } from "./claimsShared";
import { ExpensePolicy, POLICY_API, sayPolicy } from "./policyShared";

const BUTTON = "rounded-lg px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60";
const MUTED = "text-xs text-slate-500 dark:text-gray-400";
const typed = (v?: number | null) => (v == null ? "" : String(Number(v)));
const asNumber = (v: string) => (v.trim() === "" ? null : Number(v));

export function ExpensePolicyDialog({ canChange, onClose }: { canChange: boolean; onClose: () => void }) {
  const [policy, setPolicy] = useState<ExpensePolicy | null>(null);
  const [limits, setLimits] = useState<Record<string, { perExpense: string; perDay: string }>>({});
  const [receiptAbove, setReceiptAbove] = useState("");
  const [mostDays, setMostDays] = useState("");
  const [daysOff, setDaysOff] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios.get<ExpensePolicy>(POLICY_API, QUIET).then(({ data }) => {
      setPolicy(data);
      setLimits(Object.fromEntries(data.limits.map((l) => [l.category, { perExpense: typed(l.perExpense), perDay: typed(l.perDay) }])));
      setReceiptAbove(typed(data.receiptAbove));
      setMostDays(typed(data.mostDays));
      setDaysOff(data.daysOff);
      setNote(data.note ?? "");
    }).catch((e) => setError(sayPolicy(problem(e, "The expense policy could not be loaded"))));
  }, []);

  const now = companyCurrency();
  const step = String(10 ** -moneyDecimals(now));
  const setLimit = (category: string, part: "perExpense" | "perDay", value: string) =>
    setLimits((all) => ({ ...all, [category]: { ...(all[category] ?? { perExpense: "", perDay: "" }), [part]: value } }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!canChange) return;
    setBusy(true);
    setError(null);
    try {
      await axios.put(POLICY_API, {
        receiptAbove: asNumber(receiptAbove), mostDays: asNumber(mostDays), daysOff, note: note.trim() || null,
        limits: Object.entries(limits).map(([category, l]) => ({ category, perExpense: asNumber(l.perExpense), perDay: asNumber(l.perDay) }))
          .filter((l) => l.perExpense != null || l.perDay != null),
      }, QUIET);
      ToasterService.success(sayPolicy("Expense policy saved"));
      onClose();
    } catch (e) {
      setError(sayPolicy(problem(e, "The expense policy was not saved")));
      setBusy(false);
    }
  };

  return (
    <PaginatedPopup isOpen title={sayPolicy("Expense policy")} maxWidthClassName="max-w-3xl" onClose={onClose}
      subtitle={sayPolicy("What the company pays back on expense claims. Employees see it, and both of you see what doesn't fit. Nothing is refused by itself.")} content={
        <form onSubmit={save} className="flex flex-col">
          <fieldset disabled={!canChange || busy} className="space-y-5 px-4 py-4 sm:px-5">
            {!policy && !error && <div className="h-40 animate-pulse rounded-xl bg-slate-100 dark:bg-gray-800" />}
            {policy?.outdated && <Notice tone="amber">{sayPolicy("These amounts are in {old}, but the company now uses {now}. They aren't checked until you save them again.", { old: policy.currency ?? "", now })}</Notice>}
            {policy && !policy.set && !canChange && <Notice tone="slate">{sayPolicy("No policy has been written yet.")}</Notice>}
            {policy && (policy.set || canChange) && (
              <>
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-gray-100">{sayPolicy("Limits")}</h3>
                  <p className={MUTED}>{sayPolicy("Leave a field empty for no limit. Amounts in {currency}.", { currency: now })}</p>
                  {policy.categories.map((c) => (
                    <div key={c} className="grid grid-cols-2 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]" data-limit={c}>
                      <span className="col-span-2 text-sm text-slate-700 dark:text-gray-200 sm:col-span-1">{labelOf(c)}</span>
                      <FloatingInput label={sayPolicy("Most per expense")} name={`each-${c}`} type="number" min="0" step={step} value={limits[c]?.perExpense ?? ""} onChange={(e) => setLimit(c, "perExpense", e.target.value)} />
                      <FloatingInput label={sayPolicy("Most per day")} name={`day-${c}`} type="number" min="0" step={step} value={limits[c]?.perDay ?? ""} onChange={(e) => setLimit(c, "perDay", e.target.value)} />
                    </div>
                  ))}
                </section>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <FloatingInput label={sayPolicy("Receipt needed above")} name="receiptAbove" type="number" min="0" step={step} value={receiptAbove} onChange={(e) => setReceiptAbove(e.target.value)} />
                    <p className={`mt-1 ${MUTED}`}>{sayPolicy("0 means every expense needs one")}</p>
                  </div>
                  <div>
                    <FloatingInput label={sayPolicy("Send within (days)")} name="mostDays" type="number" min="1" max="730" step="1" value={mostDays} onChange={(e) => setMostDays(e.target.value)} />
                    <p className={`mt-1 ${MUTED}`}>{sayPolicy("Counted from the day of the expense")}</p>
                  </div>
                </div>
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-gray-100">{sayPolicy("Days off")}</h3>
                  <div className="flex flex-wrap gap-2">
                    {weekDays().map((d) => (
                      <button key={d} type="button" aria-pressed={daysOff.includes(d)} onClick={() => setDaysOff((all) => (all.includes(d) ? all.filter((x) => x !== d) : [...all, d]))}
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${daysOff.includes(d) ? "border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-200" : `border-slate-200 bg-white text-slate-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 ${companyWeekendDays().includes(d) ? "border-dashed" : ""}`}`}>
                        {weekdayName(d, "long")}
                      </button>
                    ))}
                  </div>
                  <p className={MUTED}>{sayPolicy("Expenses on these days are marked, so someone asks what they were for.")}</p>
                </section>
                <FloatingInput label={sayPolicy("A note to employees (optional)")} name="note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
              </>
            )}
            {error && <Notice tone="red">{error}</Notice>}
          </fieldset>
          <div className="flex justify-end gap-2 border-t border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
            <button type="button" onClick={onClose} className={`${BUTTON} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200`}>{sayPolicy(canChange ? "Cancel" : "Close")}</button>
            {canChange && <button type="submit" disabled={busy || !policy} className={`${BUTTON} bg-cyan-600 text-white shadow-sm hover:bg-cyan-700`}>{sayPolicy("Save policy")}</button>}
          </div>
        </form>
      } />
  );
}

/** The policy as an employee reads it, folded away. */
export function PolicyCard({ policy }: { policy: ExpensePolicy | null }) {
  if (!policy?.set) return null;
  const money = (v?: number | null) => formatMoney(v ?? 0, policy.currency ?? undefined);
  return (
    <details className={`${PHONE_CARD} text-sm text-slate-600 dark:text-gray-300`} data-policy>
      <summary className="cursor-pointer font-medium text-slate-800 dark:text-gray-100">{sayPolicy("What the company pays back")}</summary>
      <ul className="mt-2 space-y-1">
        {!policy.outdated && policy.limits.map((l) => (
          <li key={l.category}><span className="font-medium">{labelOf(l.category)}</span>{": "}
            {[l.perExpense != null && sayPolicy("up to {amount} each", { amount: money(l.perExpense) }), l.perDay != null && sayPolicy("up to {amount} a day", { amount: money(l.perDay) })].filter(Boolean).join(" · ")}</li>
        ))}
        {!policy.outdated && policy.receiptAbove != null && <li>{Number(policy.receiptAbove) === 0 ? sayPolicy("Every expense needs a receipt.") : sayPolicy("An expense above {amount} needs a receipt.", { amount: money(policy.receiptAbove) })}</li>}
        {policy.mostDays != null && <li>{sayPolicy("Send expenses within {days} days.", { days: String(policy.mostDays) })}</li>}
        {policy.note && <li className="whitespace-pre-line">{policy.note}</li>}
      </ul>
    </details>
  );
}
