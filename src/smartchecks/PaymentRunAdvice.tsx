import { formatDate, formatMoney } from "../company/format";
import { FoldBox, Group, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

type Reason = "OVERDUE" | "DISCOUNT" | "DUE";
export interface AdviceLine {
  billId: number; number: string | null; vendorId: number | null; vendorName: string | null; dueDate: string | null; currency: string | null;
  balance: number; companyBalance: number | null; reason: Reason; overdueDays: number; discountUntil: string | null; discountPercent: number | null;
  saving: number; pay: number; vendorBills: number; held: string | null;
}
interface Advice { room: number | null; pay: AdviceLine[]; waiting: AdviceLine[]; leftOut: AdviceLine[]; payTotal: number; waitingTotal: number; savingCompany: number }
interface View { on: boolean; currency: string | null; cash: number | null; minimum: number | null; otherOut: number | null; advice: Advice | null }

/**
 * Smart check ap.payment-run: this week's payments, in order: overdue bills, early-payment discounts that end this
 * week, bills due this week, while they fit in the cash room. Pay opens the payment to that vendor with its bills filled in.
 */
export default function PaymentRunAdvice({ canPay, onPay }: { canPay: boolean; onPay: (vendorId: number, lines: AdviceLine[]) => void }) {
  const view = useCheck<View>("/v1/api/invoice/vendor-payments/advice");
  const a = view?.advice;
  if (!view?.on || !a || (!a.pay.length && !a.waiting.length && !a.leftOut.length)) return null;
  const company = (v: number | null | undefined) => (v == null ? "" : formatMoney(Number(v), view.currency ?? undefined));
  const why = (l: AdviceLine) => (l.reason === "OVERDUE" ? st("{days} days overdue", { days: l.overdueDays })
    : l.reason === "DISCOUNT" ? st("{percent}% off if paid by {date}: saves {saving}", { percent: l.discountPercent ?? "", date: l.discountUntil ? formatDate(l.discountUntil) : "", saving: formatMoney(Number(l.saving), l.currency ?? undefined) })
      : st("Due {date}", { date: l.dueDate ? formatDate(l.dueDate) : "" }));
  const line = (l: AdviceLine, button: boolean) => ({
    key: l.billId,
    node: (
      <div className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs" data-bill={l.billId}>
        <span className="min-w-0">
          <span className="font-medium text-slate-800 dark:text-white">{l.vendorName}</span> · {l.number} · {formatMoney(Number(l.pay), l.currency ?? undefined)}
          <span className="block text-slate-500 dark:text-gray-400">{l.held ? st(l.held) : why(l)}</span>
        </span>
        {button && canPay && l.vendorId != null && (
          <button type="button" onClick={() => onPay(l.vendorId as number, a.pay.filter((p) => p.vendorId === l.vendorId))}
            className="shrink-0 rounded-md border border-cyan-300 bg-white px-2 py-0.5 font-medium text-cyan-800 hover:bg-cyan-50 dark:border-cyan-800 dark:bg-[#1b1b1b] dark:text-cyan-200">
            {st("Pay")}
          </button>
        )}
      </div>
    ),
  });
  const summary = a.room == null
    ? st("{count} bills to pay, {total}. No bank balance known: the cash isn't checked.", { count: a.pay.length, total: company(a.payTotal) })
    : st("{count} bills to pay, {total}, within {room} of cash room; {waiting} wait.", { count: a.pay.length, total: company(a.payTotal), room: company(Math.max(0, Number(a.room))), waiting: a.waiting.length });
  return (
    <FoldBox name="payment-run" title={st("This week's payments")} summary={summary} warn={a.waiting.length > 0}>
      {a.room != null && (
        <p className={NOTE}>
          {st("Cash room: {cash} in the bank, less the minimum balance {minimum} and this week's other payments {other}.", { cash: company(view.cash), minimum: company(view.minimum), other: company(view.otherOut) })}
        </p>
      )}
      {Number(a.savingCompany) > 0 && <p className={NOTE}>{st("Early-payment discounts taken: {saving}. Pay fills each one in, and the bill closes with the payment.", { saving: company(a.savingCompany) })}</p>}
      <Group title={st("Pay this week")} items={a.pay.map((l) => line(l, true))} />
      <Group title={st("Waiting: not enough cash room ({total})", { total: company(a.waitingTotal) })} items={a.waiting.map((l) => line(l, false))} />
      <Group title={st("Left out")} items={a.leftOut.map((l) => line(l, false))} />
      <p className={`mt-2 ${NOTE}`}>{st("Overdue bills first, then early-payment discounts ending this week (from vendor terms like 2/10 net 30), then bills due this week; a regular vendor first on the same day.")}</p>
    </FoldBox>
  );
}
