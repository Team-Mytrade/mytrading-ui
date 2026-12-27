import { useState } from "react";
import axios from "axios";
import { Undo2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { bankAccountLabel, type BankAccount } from "./bankShared";
import RepaymentPlan, { planBody, planReady, type PlanRow } from "./RepaymentPlan";
import { FINANCE_API, HINT, INPUT, LABEL, TD, TH, nextRepayment, num, type BillFinanceRequest } from "./invoiceFinanceShared";
import { apart, tx } from "./invoiceFinanceText";
import { askConfirm } from "../../Services/dialogs";

type Kind = "pay" | "repay" | "schedule" | "cancel";
const TITLES: Record<Kind, string> = { pay: "Partner paid the vendor", repay: "Pay the partner back", schedule: "Change the dates", cancel: "Cancel request" };
interface Step { kind: Kind; date: string; amount: string; fee: string; bankId: string; reference: string; note: string; skipTds: boolean; plan: PlanRow[] }

/** An opened request: the bills, when it is paid back, what happened, and the steps that can follow. */
export default function BillFinanceDetail({ request: r, banks, canChange, canApprove, onEdit, onChanged }: {
  request: BillFinanceRequest; banks: BankAccount[] | null; canChange: boolean; canApprove: boolean; onEdit: () => void; onChanged: () => void;
}) {
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Step>) => setStep((s) => (s ? { ...s, ...patch } : s));
  const cash = (value: number) => money(value, r.currency);
  const owed = Number(r.owed);
  const open = r.instalments.filter((i) => Number(i.paid) < Number(i.amount));

  const begin = (kind: Kind) => setStep({
    kind, date: todayInput(), amount: kind === "repay" ? String(nextRepayment(r)?.left ?? owed) : "", fee: "", bankId: String(r.bankAccountId ?? ""), reference: r.partnerReference ?? "", note: "",
    skipTds: false, plan: open.map((i) => ({ dueDate: i.dueDate, amount: String(Number(i.amount) - Number(i.paid)) })),
  });
  const post = async (path: string, body?: object) => {
    try {
      setBusy(true);
      await axios.post(`${FINANCE_API}/bills/requests/${r.id}/${path}`, body ?? {});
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
    void post(step.kind, step.kind === "pay" ? { date: step.date || null, partnerReference: step.reference || null, ...(step.skipTds ? { skipTds: true, tdsReason: step.note || null } : {}) }
      : step.kind === "repay" ? { date: step.date || null, amount: num(step.amount), fee: num(step.fee), bankAccountId: num(step.bankId), note: step.note || null }
        : step.kind === "schedule" ? { instalments: planBody(step.plan, owed) } : { reason: step.note || null });
  };
  const button = (kind: Kind) => <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => begin(kind)}>{tx(TITLES[kind])}</button>;

  return (
    <div className="sticky start-0 w-[100cqw] space-y-4 bg-slate-50/60 p-4 dark:bg-[#1f1f1f]" data-bill-finance-detail>
      <div className="flex flex-wrap gap-2">
        {r.status === "DRAFT" && canChange && <button type="button" className={SECONDARY_BUTTON} onClick={onEdit}>{tx("Edit")}</button>}
        {r.status === "DRAFT" && canApprove && button("pay")}
        {r.status === "DRAFT" && canChange && button("cancel")}
        {r.status === "FUNDED" && canApprove && button("repay")}
        {r.status === "FUNDED" && canApprove && button("schedule")}
        {r.undo && canApprove && (
          <button type="button" className={SECONDARY_BUTTON} disabled={busy}
            onClick={async () => { if (await askConfirm(tx("Undo the last step of {number}? Its entries and payments are reversed.", { number: apart(r.requestNumber) }))) void post("undo"); }}>
            <Undo2 className="h-4 w-4" /> {tx("Undo last step")}
          </button>
        )}
      </div>

      {step && (
        <div className="space-y-3 rounded-lg border border-cyan-200 bg-white p-4 dark:border-cyan-400/30 dark:bg-[#272727]" data-bill-finance-step={step.kind}>
          <h3 className={CARD_TITLE}>{tx(TITLES[step.kind])}</h3>
          {step.kind === "schedule" ? <RepaymentPlan rows={step.plan} total={owed} currency={r.currency} onChange={(plan) => set({ plan })} /> : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              {step.kind !== "cancel" && <label><span className={LABEL}>{tx("Date")}</span><input type="date" className={INPUT} value={step.date} max={todayInput()} onChange={(e) => set({ date: e.target.value })} /></label>}
              {step.kind === "pay" && <label><span className={LABEL}>{tx("Partner's reference")}</span><input className={INPUT} value={step.reference} maxLength={60} onChange={(e) => set({ reference: e.target.value })} /></label>}
              {step.kind === "repay" && (<>
                <label><span className={LABEL}>{tx("Amount ({currency})", { currency: r.currency })}</span><input type="number" min={0} className={INPUT} value={step.amount} onChange={(e) => set({ amount: e.target.value })} /></label>
                <label><span className={LABEL}>{tx("Fee on top ({currency})", { currency: r.currency })}</span><input type="number" min={0} className={INPUT} value={step.fee} onChange={(e) => set({ fee: e.target.value })} /></label>
                <label><span className={LABEL}>{tx("From bank account")}</span>
                  <select className={INPUT} value={step.bankId} onChange={(e) => set({ bankId: e.target.value })}>
                    <option value="">{tx("Choose…")}</option>
                    {(banks ?? []).filter((b) => b.kind === "BANK").map((b) => <option key={b.id} value={b.id}>{bankAccountLabel(b)}</option>)}
                  </select>
                </label>
              </>)}
              {step.kind === "pay" && r.currency === "INR" && (
                <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700 dark:text-gray-200"><input type="checkbox" checked={step.skipTds} onChange={(e) => set({ skipTds: e.target.checked })} />{tx("Don't deduct tax (TDS)")}</label>
              )}
              {(step.kind !== "pay" || step.skipTds) && (
                <label className={step.kind === "pay" ? "" : "md:col-span-4"}><span className={LABEL}>{tx(step.kind === "repay" ? "Note" : "Reason")}</span><input className={INPUT} value={step.note} maxLength={300} onChange={(e) => set({ note: e.target.value })} /></label>
              )}
            </div>
          )}
          <p className={HINT}>
            {step.kind === "pay" && tx(r.purpose === "DEPOSIT" ? "The deposit is kept as an advance to the vendor, and you owe the partner instead." : "The bills are marked paid, and you owe the partner instead. Nothing leaves your bank.")}
            {step.kind === "pay" && r.currency === "INR" && !step.skipTds && ` ${tx("If tax is deducted for this vendor, the partner pays that much less and the last repayments shrink with it.")}`}
            {step.kind === "repay" && tx("Out of the bank: {amount}", { amount: cash((num(step.amount) ?? 0) + (num(step.fee) ?? 0)) })}
            {step.kind === "schedule" && tx("What is already paid stays as it is.")}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep(null)}>{tx("Close")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || (step.kind === "schedule" && !planReady(step.plan, owed))} onClick={run}>{tx("Confirm")}</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="overflow-x-auto">
          <h3 className={CARD_TITLE}>{tx("Repayments")}</h3>
          <table className="min-w-full">
            <thead><tr><th className={TH}>{tx("Due")}</th><th className={`${TH} text-end`}>{tx("Amount")}</th><th className={`${TH} text-end`}>{tx("Paid")}</th></tr></thead>
            <tbody>
              {r.instalments.map((i) => {
                const late = r.status === "FUNDED" && Number(i.paid) < Number(i.amount) && i.dueDate < todayInput();
                return (
                  <tr key={i.id}>
                    <td className={`${TD} whitespace-nowrap ${late ? "!text-rose-600 dark:!text-rose-400" : ""}`}>{dateLabel(i.dueDate)}{late ? ` · ${tx("Overdue")}` : ""}</td>
                    <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{cash(i.amount)}</td>
                    <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{Number(i.paid) === 0 ? "—" : cash(i.paid)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {r.bills.length > 0 && (
          <div className="overflow-x-auto">
            <h3 className={CARD_TITLE}>{tx("Vendor bills")}</h3>
            <table className="min-w-full">
              <tbody>
                {r.bills.map((b) => (
                  <tr key={b.billId}>
                    <td className={`${TD} whitespace-nowrap font-semibold`}>{b.billNumber}</td>
                    <td className={`${TD} whitespace-nowrap`}>{b.dueDate ? `${tx("Due")} ${dateLabel(b.dueDate)}` : ""}</td>
                    <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{cash(b.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {r.events.length > 0 && (
          <div className="overflow-x-auto">
            <h3 className={CARD_TITLE}>{tx("What happened")}</h3>
            <table className="min-w-full">
              <thead><tr><th className={TH}>{tx("Date")}</th><th className={TH} /><th className={`${TH} text-end`}>{tx("Bank")}</th><th className={`${TH} text-end`}>{tx("Fee")}</th></tr></thead>
              <tbody>
                {r.events.map((e) => (
                  <tr key={e.id}>
                    <td className={`${TD} whitespace-nowrap`}>{dateLabel(e.date)}</td>
                    <td className={TD}>{tx(e.kind === "FUNDED" ? "The partner paid the vendor" : "Paid back to the partner")}{e.note && <span className={`block ${HINT}`}>{e.note}</span>}</td>
                    <td className={`${TD} whitespace-nowrap text-end tabular-nums`} dir="ltr">{Number(e.bankChange) === 0 ? "—" : cash(e.bankChange)}</td>
                    <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{Number(e.fee) === 0 ? "—" : cash(e.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {Number(r.tax) > 0 && <p className={HINT}>{tx("Tax kept back from the vendor (TDS): {amount}", { amount: cash(r.tax) })}</p>}
      {(r.notes || r.closeReason) && <p className={HINT}>{[r.closeReason, r.notes].filter(Boolean).join(" · ")}</p>}
    </div>
  );
}