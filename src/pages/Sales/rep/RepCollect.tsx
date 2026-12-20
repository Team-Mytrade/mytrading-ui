import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import { Notice, PHONE_CARD, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY } from "../../../components/phone/PhoneUi";
import { companyCurrency, formatDate, formatMoney, roundMoney, todayIso } from "../../../company/format";
import { t } from "../../../i18n/i18n";
import { addressesOf, useBlocked } from "../../../consent/consentApi";
import { customerCurrency, customerName, phoneDigits, QUIET, repApi, RepCustomer, RepInvoice, repKey, SavedReceipt } from "./repApi";
import { useSendOnce } from "../../../offline/sendOnce";
import Unsure from "../../../offline/Unsure";
import DictateButton from "../../../voice/DictateButton";
import SayValueButton from "../../../voice/SayValueButton";

interface ReceiptBody {
  customerId: number; paymentDate: string; totalAmountReceived: number; paymentMethod: string; currency: string; referenceNumber: string | null;
  chequeDate: string | null; chequeBank: string | null; notes: string | null; allocations: { invoiceId: number; allocatedAmount: number }[];
}

const METHODS = [
  { id: "CASH", label: "Cash" },
  { id: "CHEQUE", label: "Cheque" },
  { id: "BANK_TRANSFER", label: "Bank transfer" },
  { id: "CARD", label: "Card" },
];

/**
 * Money taken at the customer's (Rep Mode): pays the ticked invoices, the oldest due first; what's left over is kept as
 * the customer's credit. It goes to the company's default cash box or bank account for the method, as on Payment Receipts.
 */
export default function RepCollect({ customer, tenant, userId, onClose }: { customer: RepCustomer; tenant: string; userId: string; onClose: () => void }) {
  const [invoices, setInvoices] = useState<RepInvoice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [currency, setCurrency] = useState(customerCurrency(customer));
  const [left, setLeft] = useState<Set<number>>(new Set());
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [chequeBank, setChequeBank] = useState("");
  const [notes, setNotes] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedReceipt | null>(null);

  const post = useCallback(async (body: ReceiptBody & { clientReference: string }) =>
    (await axios.post<SavedReceipt>("/v1/api/invoice/receipts", body, QUIET)).data, []);
  const sender = useSendOnce<ReceiptBody, SavedReceipt>(repKey(tenant, userId, "receipt-sent", customer.id), post);

  const nothing = useBlocked(addressesOf([], [customer.phone]), true);

  const load = useCallback(async () => {
    setFailed(false);
    setInvoices(null);
    try {
      const open = await repApi.openInvoices(customer.id);
      setInvoices(open);
      // A receipt is in one currency: the oldest invoice's
      if (open.length > 0) setCurrency(open[0].currencyCode || companyCurrency());
    } catch {
      setFailed(true);
    }
  }, [customer.id]);
  useEffect(() => void load(), [load]);

  const currencies = useMemo(() => [...new Set((invoices ?? []).map((i) => i.currencyCode || companyCurrency()))], [invoices]);
  const shown = useMemo(() => (invoices ?? []).filter((i) => (i.currencyCode || companyCurrency()) === currency), [invoices, currency]);
  const due = roundMoney(shown.filter((i) => !left.has(i.id)).reduce((sum, i) => sum + Number(i.balanceAmount || 0), 0), currency);
  const received = roundMoney(Number(amount) || 0, currency);

  useEffect(() => setProblem(null), [amount, method, reference]);

  // Oldest due first, up to what was received
  const allocations = useMemo(() => {
    let rest = received;
    const result = new Map<number, number>();
    for (const invoice of shown) {
      if (left.has(invoice.id) || rest <= 0) continue;
      const take = roundMoney(Math.min(rest, Number(invoice.balanceAmount || 0)), currency);
      if (take > 0) {
        result.set(invoice.id, take);
        rest = roundMoney(rest - take, currency);
      }
    }
    return result;
  }, [shown, left, received, currency]);
  const advance = roundMoney(received - [...allocations.values()].reduce((a, b) => a + b, 0), currency);

  const finish = (receipt: SavedReceipt | null) => {
    if (!receipt) return;
    setSaved(receipt);
    window.scrollTo(0, 0);
  };
  const save = async () => {
    if (sender.busy) return;
    if (!(received > 0)) return setProblem(t("Enter the amount received."));
    if (method === "CHEQUE" && !reference.trim()) return setProblem(t("Enter the cheque number."));
    setProblem(null);
    finish(await sender.submit({
      customerId: customer.id, paymentDate: todayIso(), totalAmountReceived: received, paymentMethod: method, currency,
      referenceNumber: reference.trim() || null, chequeDate: method === "CHEQUE" && chequeDate ? chequeDate : null,
      chequeBank: method === "CHEQUE" ? chequeBank.trim() || null : null, notes: notes.trim() || null,
      allocations: [...allocations].map(([invoiceId, allocatedAmount]) => ({ invoiceId, allocatedAmount })),
    }));
  };

  if (saved) {
    const money = formatMoney(saved.totalAmountReceived, { currency: saved.currency || currency });
    const digits = phoneDigits(customer.phone).replace(/\D/g, "");
    const message = t("Receipt {number}: {amount} received from {customer} on {date}. Thank you.",
      { number: saved.receiptNumber, amount: money, customer: customerName(customer), date: formatDate(todayIso()) });
    return (
      <div className="space-y-4">
        <div className={`${PHONE_CARD} text-center`}>
          <CheckCircleIcon className="mx-auto h-12 w-12 text-emerald-500" />
          <p className="mt-2 text-lg font-semibold">{saved.receiptNumber}</p>
          <p className="mt-1 text-2xl font-bold">{money}</p>
          {saved.unallocatedAmount > 0 && <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">{t("{amount} kept as the customer's credit", { amount: formatMoney(saved.unallocatedAmount, { currency: saved.currency || currency }) })}</p>}
          {saved.chequeStatus && <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">{t("A post-dated cheque: the money counts once it clears.")}</p>}
        </div>
        {saved.status === "REVERSED" && <Notice tone="red">{t("This receipt has been reversed since.")}</Notice>}
        {digits && nothing("WHATSAPP", customer.phone) && <Notice tone="amber">{t("They asked for no WhatsApp messages.")}</Notice>}
        {digits && saved.status !== "REVERSED" && !nothing("WHATSAPP", customer.phone) && (
          <a className={PHONE_PLAIN} target="_blank" rel="noreferrer" href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`}>{t("Tell the customer on WhatsApp")}</a>
        )}
        <button type="button" className={PHONE_PRIMARY} onClick={onClose}>{t("Done")}</button>
      </div>
    );
  }
  if (sender.unsure) {
    return (
      <Unsure what={t("{amount} from {customer}", { amount: formatMoney(sender.unsure.body.totalAmountReceived, { currency: sender.unsure.body.currency }), customer: customerName(customer) })}
        problem={sender.problem} busy={sender.busy}
        check={t("It may have been recorded. Ask the office whether the receipt is there; discard it only if it is, or if no money was taken.")}
        onRetry={async () => finish(await sender.retry())} onForget={() => { sender.forget(); void load(); }} />
    );
  }

  return (
    <div className="space-y-4">
      {failed && (
        <Notice tone="red">
          {t("The open invoices couldn't be read.")} <button type="button" className="font-semibold underline" onClick={() => void load()}>{t("Try again")}</button>
        </Notice>
      )}
      {!invoices && !failed && <div className={`${PHONE_CARD} text-center text-sm text-slate-500`}>{t("Loading…")}</div>}

      {invoices && (
        <>
          {currencies.length > 1 && (
            <div className={PHONE_CARD}>
              <label className={PHONE_LABEL} htmlFor="rep-currency">{t("Currency")}</label>
              <select id="rep-currency" value={currency} onChange={(e) => { setCurrency(e.target.value); setLeft(new Set()); }} className={PHONE_INPUT}>
                {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          )}

          <div className={`${PHONE_CARD} space-y-3`}>
            <div>
              <div className="flex items-end justify-between">
                <label className={PHONE_LABEL} htmlFor="rep-amount">{t("Amount received")} ({currency}) *</label>
                {due > 0 && <button type="button" className="mb-1 text-xs font-semibold text-cyan-700 dark:text-cyan-400" onClick={() => setAmount(String(due))}>{t("All due: {amount}", { amount: formatMoney(due, { currency }) })}</button>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input id="rep-amount" type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${PHONE_INPUT} !w-auto min-w-0 flex-1 text-xl font-semibold`} />
                <SayValueButton kind="number" label={t("Amount received")} value={amount} onValue={setAmount} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("Payment method")}>
              {METHODS.map((m) => (
                <button key={m.id} type="button" aria-pressed={method === m.id} onClick={() => setMethod(m.id)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium ${method === m.id ? "border-cyan-600 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-slate-300 dark:border-gray-700"}`}>
                  {t(m.label)}
                </button>
              ))}
            </div>
            {method !== "CASH" && (
              <div>
                <label className={PHONE_LABEL} htmlFor="rep-reference">{method === "CHEQUE" ? `${t("Cheque number")} *` : t("Reference")}</label>
                <input id="rep-reference" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} className={PHONE_INPUT} autoComplete="off" />
              </div>
            )}
            {method === "CHEQUE" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className={PHONE_LABEL} htmlFor="rep-cheque-date">{t("Cheque date")}</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input id="rep-cheque-date" type="date" value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} className={`${PHONE_INPUT} !w-auto min-w-0 flex-1`} />
                    <SayValueButton kind="date" label={t("Cheque date")} value={chequeDate} onValue={setChequeDate} />
                  </div>
                </div>
                <div>
                  <label className={PHONE_LABEL} htmlFor="rep-cheque-bank">{t("Customer's bank")}</label>
                  <input id="rep-cheque-bank" value={chequeBank} maxLength={100} onChange={(e) => setChequeBank(e.target.value)} className={PHONE_INPUT} />
                </div>
              </div>
            )}
            <div>
              <label className={PHONE_LABEL} htmlFor="rep-notes">{t("Note (optional)")}</label>
              <input id="rep-notes" value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} className={PHONE_INPUT} />
              <DictateButton className="mt-2" value={notes} maxLength={300} onChange={setNotes} />
            </div>
          </div>

          <div className={PHONE_CARD}>
            <p className="text-sm font-semibold">{t("Open invoices")}</p>
            {shown.length === 0 && <p className="mt-1 text-sm text-slate-500">{t("None: the money is kept as the customer's credit.")}</p>}
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
              {shown.map((i) => (
                <li key={i.id}>
                  <label className="flex items-center gap-3 py-2.5 text-sm">
                    <input type="checkbox" className="h-5 w-5" checked={!left.has(i.id)} aria-label={i.invoiceNumber}
                      onChange={() => setLeft((s) => { const next = new Set(s); if (!next.delete(i.id)) next.add(i.id); return next; })} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{i.invoiceNumber}</span>
                      <span className={`block text-xs ${i.dueDate && i.dueDate < todayIso() ? "text-rose-600" : "text-slate-500"}`}>{t("Due")} {formatDate(i.dueDate)}</span>
                    </span>
                    <span className="text-end">
                      <span className="block">{formatMoney(i.balanceAmount, { currency })}</span>
                      {allocations.has(i.id) && <span className="block text-xs font-semibold text-emerald-700 dark:text-emerald-400">{t("pays")} {formatMoney(allocations.get(i.id), { currency })}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {received > 0 && advance > 0 && shown.length > 0 && <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">{t("{amount} is more than these invoices: it's kept as the customer's credit.", { amount: formatMoney(advance, { currency }) })}</p>}
          </div>

          {(problem || sender.problem) && <Notice tone="red">{problem || sender.problem}</Notice>}
          <button type="button" className={PHONE_PRIMARY} disabled={sender.busy} onClick={save}>{sender.busy ? t("Sending…") : t("Record the payment")}</button>
        </>
      )}
    </div>
  );
}
