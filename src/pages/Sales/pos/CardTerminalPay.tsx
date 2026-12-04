import { useEffect, useState } from "react";
import { ToasterService } from "../../../Services/ToasterService";
import { errorText } from "../../../access/accessApi";
import { formatMoney } from "../../../company/format";
import { newReference } from "../../../offline/sendOnce";
import { SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { tp } from "./posText";
import { CardPayment, Terminal, terminalsApi } from "./terminalsApi";

const ASK_EVERY_MS = 3000;
const INPUT = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

/** The amount on a connected terminal: sent, waited for, and (with no answer) as the cashier reads it off the machine. */
export function ConnectedPayment({ terminal, shiftId, amount, currency, payment, disabled, onPayment }: {
  terminal: Terminal; shiftId: number; amount: number; currency: string; payment: CardPayment | null; disabled: boolean; onPayment: (payment: CardPayment | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const id = payment?.id;
  const waiting = payment?.status === "WAITING";
  useEffect(() => {
    if (!id || !waiting) return;
    let live = true;
    const timer = window.setInterval(() => {
      terminalsApi.act(id, "check").then((p) => live && onPayment(p)).catch(() => undefined);
    }, ASK_EVERY_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [id, waiting, onPayment]);

  const run = async (work: () => Promise<CardPayment>) => {
    setBusy(true);
    try {
      onPayment(await work());
    } catch (err) {
      ToasterService.error(tp("The terminal couldn't be used"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  if (!payment || payment.status === "DECLINED" || payment.status === "CANCELLED" || payment.status === "REFUNDED") {
    return (
      <div className="space-y-1">
        {payment && <p className="text-sm text-rose-600">{tp("Not paid: {detail}", { detail: payment.detail ?? payment.status.toLowerCase() })}</p>}
        <button type="button" className={`${SECONDARY_BUTTON} w-full justify-center`} disabled={busy || disabled || amount <= 0}
          onClick={() => void run(() => terminalsApi.start({ clientReference: newReference(), shiftId, terminalId: terminal.id, amount }))}>
          {tp("Send {amount} to the terminal", { amount: formatMoney(amount, { currency }) })}
        </button>
      </div>
    );
  }
  if (payment.status === "APPROVED") {
    return (
      <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
        {tp("Approved on {name}", { name: payment.terminalName })}: <b>{formatMoney(payment.amount, { currency: payment.currencyCode })}</b> · {payment.approvalCode}{payment.cardLabel ? ` · ${payment.cardLabel}` : ""}
      </p>
    );
  }
  return (
    <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <p className="font-semibold">{tp("Waiting for the customer to pay on {name}", { name: payment.terminalName })} · {formatMoney(payment.amount, { currency: payment.currencyCode })}</p>
      {payment.detail && <p className="text-xs">{payment.detail}</p>}
      {payment.providerReference && (
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void run(async () => {
          const after = await terminalsApi.act(payment.id, "cancel");
          if (after.status === "APPROVED") ToasterService.success(tp("The customer already paid: the payment is approved."));
          return after;
        })}>{tp("Cancel on the terminal")}</button>
      )}
      <div className="flex flex-wrap gap-2">
        <input className={`${INPUT} max-w-40`} maxLength={60} aria-label={tp("Approval code")} placeholder={tp("Approval code")} value={code} onChange={(e) => setCode(e.target.value)} />
        <button type="button" className={SECONDARY_BUTTON} disabled={busy || !code.trim()} onClick={() => void run(() => terminalsApi.byHand(payment.id, code.trim()))}>{tp("The terminal says approved")}</button>
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void run(() => terminalsApi.byHand(payment.id, null))}>{tp("It wasn't taken")}</button>
      </div>
    </div>
  );
}
