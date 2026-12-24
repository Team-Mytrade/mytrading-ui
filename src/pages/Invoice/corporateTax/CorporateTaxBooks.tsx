import { useState } from "react";
import axios from "axios";
import { Banknote, BookCheck, RotateCcw } from "lucide-react";
import { formatAmount, formatDate, todayIso } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { t } from "../../../i18n/i18n";
import { bankAccountLabel, defaultBankAccountId, useBankAccounts } from "../bankShared";
import { CT_API, CtBooks, QUIET } from "./corporateTaxShared";
import { INPUT, LABEL, NOTE, num } from "./corporateTaxUi";

interface Props<T> {
  view: { id: number; periodStart: string; result: { payable: number } };
  books: CtBooks;
  canEdit: boolean;
  busy: boolean;
  /** The service answers with the page's view, worked out again. */
  run: (work: () => Promise<{ data: T }>, failed: string, done?: () => void) => void;
  /** Where its entries are posted, if not the company's own return (a tax group's). */
  base?: string;
}

const some = (v: number) => Math.abs(Number(v)) > 0.004;

/** The return in the books: its tax as an expense and a debt, and the payments of it. A filed return's too. */
const CorporateTaxBooks = <T,>({ view, books, canEdit, busy, run, base = `${CT_API}/returns/${view.id}/books` }: Props<T>) => {
  const banks = useBankAccounts();
  const [posting, setPosting] = useState<string | null>(null);
  const [payment, setPayment] = useState<{ date: string; amount: string; bankAccountId: string; reference: string } | null>(null);
  const [undoing, setUndoing] = useState<{ id: number; reason: string } | null>(null);
  const open = Number(books.posted) - Number(books.paid);
  const inAed = (banks ?? []).filter((b) => b.active && (!b.currency || b.currency === "AED"));

  const startPayment = () => setPayment({
    date: todayIso(), amount: String(Math.round(open * 100) / 100), bankAccountId: defaultBankAccountId(inAed, "BANK_TRANSFER") || (inAed[0] ? String(inAed[0].id) : ""), reference: "",
  });
  const row = (label: string, value: number, strong = false) => (
    <div className={`flex items-baseline justify-between gap-4 border-t border-slate-100 py-1.5 text-sm first:border-t-0 dark:border-gray-800 ${strong ? "font-semibold" : ""}`}>
      <span className={strong ? "text-slate-800 dark:text-gray-100" : "text-slate-500 dark:text-gray-400"}>{t(label)}</span>
      <bdi dir="ltr" className="tabular-nums text-slate-800 dark:text-gray-100">{formatAmount(value)}</bdi>
    </div>
  );

  return (
    <section className={`${CARD} space-y-3 p-4`}>
      <h3 className={CARD_TITLE}>{t("In the books")}</h3>
      <div>
        {row("Tax of the return", view.result.payable)}
        {row("Posted in the books", books.posted)}
        {row("Paid", books.paid)}
        {row(Number(books.due) < -0.004 ? "Paid too much" : "Still to pay", Math.abs(Number(books.due)), true)}
      </div>

      {some(books.toPost) && (
        <p className={NOTE}>
          {some(books.posted)
            ? t("The return's tax changed since it was posted: {amount} is still to be posted.", { amount: `⁦${formatAmount(books.toPost)}⁩` })
            : t("The tax isn't in the books yet: it isn't an expense of the period, nor owed.")}
        </p>
      )}
      {canEdit && (some(books.toPost) || open > 0.004) && posting === null && !payment && (
        <div className="flex flex-wrap gap-2">
          {some(books.toPost) && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setPosting(books.suggestedDate)}><BookCheck className="h-4 w-4" /> {t(some(books.posted) ? "Post the difference" : "Post the tax")}</button>}
          {open > 0.004 && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={startPayment}><Banknote className="h-4 w-4" /> {t("Record a payment")}</button>}
        </div>
      )}

      {posting !== null && canEdit && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-gray-700 dark:bg-[#1c1c1c]">
          <label className="block"><span className={LABEL}>{t("Date of the entry")}</span><input type="date" className={INPUT} min={view.periodStart} max={todayIso()} value={posting} onChange={(e) => setPosting(e.target.value)} /></label>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t("{amount} from Corporate Tax (an expense) to Corporate Tax payable. The return adds the expense back, so its taxable income stays the same. It belongs to the period's last day; where that is closed, to today.",
              { amount: `⁦${formatAmount(books.toPost)}⁩` })}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setPosting(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !posting} onClick={() => run(() => axios.post(`${base}/tax`, { date: posting || null }, QUIET), "The tax could not be posted", () => setPosting(null))}>{t("Post")}</button>
          </div>
        </div>
      )}

      {payment && canEdit && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-gray-700 dark:bg-[#1c1c1c]">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label><span className={LABEL}>{t("Paid on")}</span><input type="date" className={INPUT} min={view.periodStart} max={todayIso()} value={payment.date} onChange={(e) => setPayment({ ...payment, date: e.target.value })} /></label>
            <label><span className={LABEL}>{t("Amount (AED)")}</span><input type="number" min={0} className={INPUT} value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} /></label>
            <label><span className={LABEL}>{t("Paid from")}</span>
              <select className={`${INPUT} pe-8`} value={payment.bankAccountId} onChange={(e) => setPayment({ ...payment, bankAccountId: e.target.value })}>
                <option value="">{t("The bank posting account")}</option>
                {inAed.map((b) => <option key={b.id} value={b.id}>{bankAccountLabel(b)}</option>)}
              </select></label>
            <label><span className={LABEL}>{t("EmaraTax reference")}</span><input className={INPUT} maxLength={60} value={payment.reference} onChange={(e) => setPayment({ ...payment, reference: e.target.value })} /></label>
          </div>
          <p className="text-xs text-slate-500 dark:text-gray-400">{t("Pay in EmaraTax; here the payment is recorded in the books. Late-payment penalties are fines: enter them as an expense.")}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setPayment(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy}
              onClick={() => run(() => axios.post(`${base}/payments`, { date: payment.date || null, amount: num(payment.amount), bankAccountId: payment.bankAccountId ? Number(payment.bankAccountId) : null, reference: payment.reference || null }, QUIET),
                "The payment could not be recorded", () => setPayment(null))}>
              {t("Record the payment")}
            </button>
          </div>
        </div>
      )}

      {books.entries.map((e) => (
        <div key={e.id} className="border-t border-slate-100 pt-2 text-sm dark:border-gray-800">
          <div className="flex items-start justify-between gap-2">
            <span className={e.undoneOn ? "text-slate-400 line-through" : "text-slate-700 dark:text-gray-200"}>
              {t(e.type === "TAX" ? (Number(e.amount) < 0 ? "Tax posted before, taken down" : "Tax posted") : "Payment")} · {formatDate(e.date)}
              <span className="block text-xs text-slate-500 dark:text-gray-400">{[e.bankAccount, e.reference, e.journalNumber].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="whitespace-nowrap tabular-nums text-slate-800 dark:text-gray-100"><bdi dir="ltr" className={e.undoneOn ? "text-slate-400 line-through" : ""}>{formatAmount(e.amount)}</bdi>
              {canEdit && !e.undoneOn && (
                <button type="button" className="ms-2 align-middle text-slate-400 hover:text-rose-600" title={t("Take back")} aria-label={`${t("Take back")} ${formatDate(e.date)} ${formatAmount(e.amount)}`} onClick={() => setUndoing({ id: e.id, reason: "" })}>
                  <RotateCcw className="inline h-3.5 w-3.5" />
                </button>
              )}
            </span>
          </div>
          {e.undoneOn && <p className="text-xs text-slate-500 dark:text-gray-400">{t("Taken back on {date}: {reason}", { date: formatDate(e.undoneOn), reason: e.undoneReason ?? "" })}</p>}
          {undoing?.id === e.id && canEdit && (
            <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-gray-700 dark:bg-[#1c1c1c]">
              <label className="block"><span className={LABEL}>{t("Why it is taken back")}</span><input className={INPUT} maxLength={300} value={undoing.reason} onChange={(x) => setUndoing({ ...undoing, reason: x.target.value })} /></label>
              <div className="flex justify-end gap-2">
                <button type="button" className={SECONDARY_BUTTON} onClick={() => setUndoing(null)}>{t("Cancel")}</button>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy || !undoing.reason.trim()}
                  onClick={() => run(() => axios.post(`${base}/${e.id}/undo`, { reason: undoing.reason }, QUIET), "It could not be taken back", () => setUndoing(null))}>
                  {t("Take back")}
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </section>
  );
};

export default CorporateTaxBooks;
