import { useEffect, useState } from "react";
import axios from "axios";
import { Undo2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { bankAccountLabel, type BankAccount } from "./bankShared";
import FinanceApplication from "./FinanceApplication";
import { FINANCE_API, HINT, INPUT, LABEL, TD, TH, num, type FinanceEvent, type FinanceRequest, type OnlineFinance } from "./invoiceFinanceShared";
import { apart, tx } from "./invoiceFinanceText";
import { askConfirm } from "../../Services/dialogs";

type Kind = "fund" | "collected" | "partner-paid" | "repay" | "customer-paid" | "returned" | "decline" | "cancel";
const TITLES: Record<Kind, string> = {
  fund: "Partner paid the advance", collected: "Customers paid the partner", "partner-paid": "Partner paid the rest", repay: "Pay the partner back",
  "customer-paid": "Customer paid us", returned: "Partner returned an invoice", decline: "Partner declined", cancel: "Cancel request",
};
const LINE_STATUS: Record<string, string> = { ACTIVE: "Financed", COLLECTED: "Collected", RETURNED: "Returned to you", ENDED: "Ended" };
const EVENTS: Record<string, string> = {
  FUNDED: "Paid the advance", PARTNER_PAID: "Partner paid the rest", REPAID: "Paid back to the partner", CUSTOMER_PAID: "A customer paid us",
  RETURNED: "An invoice came back", CLOSED: "Closed",
};

interface Step {
  kind: Kind; date: string; amount: string; fee: string; bankId: string; reference: string; note: string; paid: string; invoiceId: string;
  collected: Record<number, string>; back: Set<number>;
}

/** An opened request: its invoices, what happened, and the steps that can follow. */
export default function FinanceRequestDetail({ request: r, banks, canChange, canApprove, onEdit, onChanged }: {
  request: FinanceRequest; banks: BankAccount[] | null; canChange: boolean; canApprove: boolean; onEdit: () => void; onChanged: () => void;
}) {
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState<OnlineFinance | null>(null);
  useEffect(() => {
    axios.get<OnlineFinance>(`${FINANCE_API}/requests/${r.id}/online`).then((res) => setOnline(res.data)).catch(() => setOnline(null));
  }, [r.id, r.status]);
  // With the partner online now: it is ended there first, and only an accepted offer is paid
  const offer = online?.current ?? null;
  const accepted = offer?.status === "ACCEPTED" || offer?.status === "PAID";
  const set = (patch: Partial<Step>) => setStep((s) => (s ? { ...s, ...patch } : s));
  const cash = (value: number) => money(value, r.currency);
  const active = r.invoices.filter((i) => i.status === "ACTIVE");
  const funded = r.status === "FUNDED";
  const waiting = r.status === "DRAFT" || r.status === "SENT";

  const begin = (kind: Kind) => setStep({
    kind, date: todayInput(), fee: kind === "fund" ? String(offer?.offerFee ?? r.feeAmount) : "", bankId: String(r.bankAccountId ?? ""), reference: r.partnerReference ?? offer?.paymentReference ?? "", note: "", paid: "",
    amount: kind === "fund" ? String(offer?.offerAdvance ?? r.advanceAmount) : kind === "partner-paid" ? String(r.due) : kind === "repay" ? String(r.owed) : "",
    invoiceId: active.length === 1 ? String(active[0].invoiceId) : "", collected: {}, back: new Set(),
  });

  const post = async (path: string, body?: object) => {
    try {
      setBusy(true);
      await axios.post(`${FINANCE_API}/requests/${r.id}/${path}`, body ?? {});
      ToasterService.success(tx("Saved"));
      setStep(null);
      onChanged();
    } catch (err) {
      ToasterService.error(tx("That could not be done"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const run = () => {
    if (!step) return;
    const { kind } = step;
    void post(kind, kind === "fund" ? { date: step.date || null, advanceAmount: num(step.amount), feeAmount: num(step.fee), bankAccountId: num(step.bankId), partnerReference: step.reference || null }
      : kind === "collected" ? {
        date: step.date || null, fee: num(step.fee), paidToUs: num(step.paid),
        invoices: Object.entries(step.collected).filter(([, v]) => num(v)).map(([id, v]) => ({ invoiceId: Number(id), amount: num(v) })),
      }
        : kind === "returned" ? { invoiceId: num(step.invoiceId), reason: step.note }
          : kind === "decline" || kind === "cancel" ? { reason: step.note || null }
            : { date: step.date || null, amount: num(step.amount), fee: num(step.fee), note: step.note || null, boughtBackInvoiceIds: [...step.back] });
  };

  const button = (kind: Kind) => <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => begin(kind)}>{tx(TITLES[kind])}</button>;
  const field = (key: "amount" | "fee" | "paid" | "reference" | "note", label: string, wide = "") => (
    <label className={wide}><span className={LABEL}>{label}</span>
      <input className={INPUT} value={step?.[key] ?? ""} {...(key === "reference" || key === "note" ? { maxLength: key === "note" ? 300 : 60 } : { type: "number", min: 0 })}
        onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  );
  const what = (e: FinanceEvent) => (e.kind === "COLLECTED" ? tx("Customers paid the partner {amount}", { amount: cash(e.collected) }) : tx(EVENTS[e.kind] ?? e.kind));

  // How the money the partner collected is divided, as the server will do it
  const sum = step ? Object.values(step.collected).reduce((s, v) => s + (num(v) ?? 0), 0) : 0;
  const taken = (num(step?.fee ?? "") ?? 0) + (num(step?.paid ?? "") ?? 0);
  const loan = Math.max(0, Math.min(r.owed, sum - taken));

  return (
    <div className="sticky start-0 w-[100cqw] space-y-4 bg-slate-50/60 p-4 dark:bg-[#1f1f1f]" data-finance-detail>
      <div className="flex flex-wrap gap-2">
        {r.status === "DRAFT" && canChange && <button type="button" className={SECONDARY_BUTTON} onClick={onEdit}>{tx("Edit")}</button>}
        {r.status === "DRAFT" && canChange && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => post("send")}>{tx("Mark as given to the partner")}</button>}
        {waiting && canApprove && (!offer || accepted) && button("fund")}
        {r.status === "SENT" && canChange && !offer && button("decline")}
        {waiting && canChange && !offer && button("cancel")}
        {funded && canApprove && (<>
          {r.recourse && r.partnerCollects && active.length > 0 && button("collected")}
          {r.due > 0 && button("partner-paid")}
          {!r.recourse && button("customer-paid")}
          {r.owed > 0 && button("repay")}
          {!r.recourse && active.length > 0 && button("returned")}
          {!r.recourse && Number(r.owed) === 0 && Number(r.due) === 0 && (
            <button type="button" className={SECONDARY_BUTTON} disabled={busy}
              onClick={async () => { if (await askConfirm(tx("Close {number}? Do this when its customers have paid the partner.", { number: apart(r.requestNumber) }))) void post("close"); }}>{tx("Close")}</button>
          )}
        </>)}
        {r.undo && canApprove && (
          <button type="button" className={SECONDARY_BUTTON} disabled={busy}
            onClick={async () => { if (await askConfirm(tx("Undo the last step of {number}? Its entries and receipts are reversed.", { number: apart(r.requestNumber) }))) void post("undo"); }}>
            <Undo2 className="h-4 w-4" /> {tx("Undo last step")}
          </button>
        )}
      </div>

      {step && (
        <div className="space-y-3 rounded-lg border border-cyan-200 bg-white p-4 dark:border-cyan-400/30 dark:bg-[#272727]" data-finance-step={step.kind}>
          <h3 className={CARD_TITLE}>{tx(TITLES[step.kind])}</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {!["returned", "decline", "cancel"].includes(step.kind) && (
              <label><span className={LABEL}>{tx("Date")}</span><input type="date" className={INPUT} value={step.date} max={todayInput()} onChange={(e) => set({ date: e.target.value })} /></label>
            )}
            {step.kind === "fund" && (<>
              {field("amount", tx("Advance ({currency})", { currency: r.currency }))}
              {field("fee", tx("Fee kept back ({currency})", { currency: r.currency }))}
              {field("reference", tx("Partner's reference"))}
              <label className="md:col-span-2"><span className={LABEL}>{tx("Bank account it pays into")}</span>
                <select className={INPUT} value={step.bankId} onChange={(e) => set({ bankId: e.target.value })}>
                  <option value="">{tx("Choose…")}</option>
                  {(banks ?? []).filter((b) => b.kind === "BANK").map((b) => <option key={b.id} value={b.id}>{bankAccountLabel(b)}</option>)}
                </select>
              </label>
            </>)}
            {step.kind === "collected" && (<>
              {field("fee", tx("Fee taken from it ({currency})", { currency: r.currency }))}
              {field("paid", tx("Paid on to you ({currency})", { currency: r.currency }))}
            </>)}
            {(step.kind === "partner-paid" || step.kind === "repay" || step.kind === "customer-paid") && field("amount", tx("Amount ({currency})", { currency: r.currency }))}
            {step.kind === "partner-paid" && field("fee", tx("Fee taken from it ({currency})", { currency: r.currency }))}
            {step.kind === "repay" && field("fee", tx("Fee on top ({currency})", { currency: r.currency }))}
            {step.kind === "returned" && (
              <label><span className={LABEL}>{tx("Invoice returned")}</span>
                <select className={INPUT} value={step.invoiceId} onChange={(e) => set({ invoiceId: e.target.value })}>
                  <option value="">{tx("Choose…")}</option>
                  {active.map((i) => <option key={i.invoiceId} value={i.invoiceId}>{i.invoiceNumber}</option>)}
                </select>
              </label>
            )}
            {["returned", "decline", "cancel"].includes(step.kind) ? field("note", tx("Reason"), "md:col-span-3")
              : ["partner-paid", "repay", "customer-paid"].includes(step.kind) ? field("note", tx("Note")) : null}
          </div>
          {step.kind === "collected" && (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {active.map((i) => (
                <label key={i.invoiceId} className="flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-gray-200">
                  <span>{i.invoiceNumber} <span className={HINT}>{i.customerName} · {cash(i.amount - i.collected)}</span></span>
                  <input type="number" min={0} className={`${INPUT} max-w-36`} aria-label={`${tx("Collected ({currency})", { currency: r.currency })} ${i.invoiceNumber}`}
                    value={step.collected[i.invoiceId] ?? ""} onChange={(e) => set({ collected: { ...step.collected, [i.invoiceId]: e.target.value } })} />
                </label>
              ))}
            </div>
          )}
          {step.kind === "repay" && r.recourse && active.length > 0 && (
            <fieldset className="text-sm text-slate-700 dark:text-gray-200">
              <legend className={LABEL}>{tx("Buy back (the customer didn't pay; you collect it again)")}</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {active.map((i) => (
                  <label key={i.invoiceId} className="flex items-center gap-2">
                    <input type="checkbox" checked={step.back.has(i.invoiceId)} onChange={() => { const back = new Set(step.back); if (!back.delete(i.invoiceId)) back.add(i.invoiceId); set({ back }); }} />
                    {i.invoiceNumber}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <p className={HINT}>
            {step.kind === "fund" && tx("Into the bank: {amount}", { amount: cash((num(step.amount) ?? 0) - (num(step.fee) ?? 0)) })}
            {step.kind === "repay" && tx("Out of the bank: {amount}", { amount: cash((num(step.amount) ?? 0) + (num(step.fee) ?? 0)) })}
            {step.kind === "collected" && sum > 0 && tx("Collected {collected}: {loan} pays back the advance, {fee} is the fee, {paid} comes to you, {rest} is still to come from the partner.",
              { collected: apart(cash(sum)), loan: apart(cash(loan)), fee: apart(cash(num(step.fee) ?? 0)), paid: apart(cash(num(step.paid) ?? 0)), rest: apart(cash(Math.max(0, Number(r.due) + sum - loan - taken))) })}
            {step.kind === "customer-paid" && tx("The money is the partner's: pay it on with Pay the partner back.")}
            {step.kind === "returned" && tx("The invoice is owed to you again, and you owe the partner what it paid for it.")}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep(null)}>{tx("Close")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={run}>{tx("Confirm")}</button>
          </div>
        </div>
      )}

      {r.status !== "CANCELLED" && <FinanceApplication key={r.status} request={r} online={online} canApprove={canApprove} onOnline={setOnline} onChanged={onChanged} />}

      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
        <div className="overflow-x-auto">
          <h3 className={CARD_TITLE}>{tx("Invoices")}</h3>
          <table className="min-w-full">
            <tbody>
              {r.invoices.map((i) => (
                <tr key={i.invoiceId}>
                  <td className={TD}><span className="whitespace-nowrap font-semibold">{i.invoiceNumber}</span><span className={`block ${HINT}`}>{i.customerName}</span></td>
                  <td className={`${TD} whitespace-nowrap`}>{tx("Due")} {dateLabel(i.dueDate)}</td>
                  <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{cash(i.amount)}</td>
                  <td className={TD}>{funded || r.status === "SETTLED" ? tx(LINE_STATUS[i.status] ?? i.status) : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {r.events.length > 0 && (
          <div className="overflow-x-auto">
            <h3 className={CARD_TITLE}>{tx("What happened")}</h3>
            <table className="min-w-full">
              <thead><tr><th className={TH}>{tx("Date")}</th><th className={TH} /><th className={`${TH} text-end`}>{tx("Bank")}</th><th className={`${TH} text-end`}>{tx("Fee")}</th></tr></thead>
              <tbody>
                {r.events.map((e) => (
                  <tr key={e.id}>
                    <td className={`${TD} whitespace-nowrap`}>{dateLabel(e.date)}</td>
                    <td className={TD}>{what(e)}{e.note && <span className={`block ${HINT}`}>{e.note}</span>}</td>
                    <td className={`${TD} whitespace-nowrap text-end tabular-nums`} dir="ltr">{Number(e.bankChange) === 0 ? "—" : cash(e.bankChange)}</td>
                    <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{Number(e.fee) === 0 ? "—" : cash(e.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {(r.notes || r.closeReason) && <p className={HINT}>{[r.closeReason, r.notes].filter(Boolean).join(" · ")}</p>}
    </div>
  );
}
