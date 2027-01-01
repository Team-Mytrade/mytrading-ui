import { useState } from "react";
import axios from "axios";
import { formatMoney } from "../company/format";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";
import AdvanceMessage from "./AdvanceMessage";

type Pick = "RELEASE" | "PART" | "ADVANCE";
interface Keep { lineNo: number | null; code: string | null; name: string | null; quantity: number; of: number; value: number }
interface Advice {
  pick: Pick; reasons: string[]; total: number; shortfall: number; room: number; alreadyOver: boolean;
  advance: number; partValue: number; part: Keep[]; grade: string | null;
}
interface View { on: boolean; held: boolean; currency: string | null; advice: Advice | null; maySplit?: boolean; notSplit?: string | null; orderNumber?: string | null; customerName?: string | null; arabic?: boolean }
interface Split<T> { order: T; rest: T | null }

// Why the order can't be split in one click
const NOT_SPLIT: Record<string, string> = {
  SCHEME: "It has a trade scheme's lines, so split it by editing the order.",
  PROFORMA: "Its proforma was issued for the whole amount, so split it by editing the order.",
  PAID: "Money was already recorded on it, so split it by editing the order.",
  STORE: "It came from an online store, so split it by editing the order.",
  LINES: "Open the order and save it once, then it can be split here.",
};

const PICKS: Record<Pick, string> = {
  RELEASE: "Suggested: release the hold",
  PART: "Suggested: deliver part of it now",
  ADVANCE: "Suggested: ask for an advance",
};

// The server's reasons, worded; {grade} is the credit grade
const REASONS: Record<string, string> = {
  PAYS_WELL: "pays well (grade {grade})",
  PAYS_FAIR: "pays so-so (grade {grade})",
  PAYS_BADLY: "pays badly (grade {grade})",
  PAYS_NO_HISTORY: "no invoices to show how they pay",
  PAYS_UNREAD: "how they pay couldn't be read",
  OVERDUE: "has overdue invoices",
  BOUNCED: "has had cheques returned",
  SMALL_EXCESS: "only a little over",
  EXCESS: "well over",
  ALREADY_OVER: "over the credit even without this order",
  MOST_FITS: "most of the order fits",
  LITTLE_FITS: "less than half fits",
  NOTHING_FITS: "no line fits",
};

const number = (v: number) => Number(v).toLocaleString("en", { maximumFractionDigits: 3 });

/**
 * Smart check sales.credit-hold-advice: release, part delivery or an advance for an order on credit hold. onSplit: gets the
 * order and the new one with the rest (none when the whole order fits by now) after the part delivery was done in one click.
 */
export default function CreditHoldAdvice<T extends { orderNumber?: string | null }>({ id, onSplit }: { id: number | null; onSplit?: (order: T, rest: T | null) => void }) {
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const view = useCheck<View>(id ? `/v1/api/sales/sales-orders/${id}/credit-advice${round ? `?again=${round}` : ""}` : null);
  const a = view?.advice;
  if (!view?.on || !view.held || !a || !PICKS[a.pick]) return null;
  const money = (v: number) => formatMoney(Number(v), view.currency ?? undefined);
  const canSplit = !!onSplit && !!view.maySplit && a.part.length > 0;
  const split = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const { data } = await axios.post<Split<T>>(`/v1/api/sales/sales-orders/${id}/credit-split`,
        { keep: a.part.map((k) => ({ lineNo: k.lineNo, quantity: k.quantity })) }, { quiet: true } as object);
      ToasterService.success(data.rest
        ? st("{order} is off credit hold. The rest is on {rest}, still on hold.", { order: data.order.orderNumber ?? "", rest: data.rest.orderNumber ?? "" })
        : st("The whole of {order} fits the customer's credit by now, so it wasn't split. It is off credit hold.", { order: data.order.orderNumber ?? "" }));
      onSplit?.(data.order, data.rest);
    } catch (error) {
      setProblem(st(apiError(error, "The order could not be split")));
      // The credit moved, or someone was quicker: the figures as they are now
      setRound((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };
  const reasons = a.reasons.filter((r) => REASONS[r]).map((r) => st(REASONS[r], { grade: a.grade ?? "" }));
  const row = (pick: Pick) => `rounded-md px-2 py-1.5 ${a.pick === pick ? "bg-white font-medium ring-1 ring-cyan-300 dark:bg-[#1b1b1b] dark:ring-cyan-800" : "opacity-80"}`;
  return (
    <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-950 dark:border-cyan-900/50 dark:bg-cyan-950/20 dark:text-cyan-100"
      data-smart-check="credit-hold-advice" data-pick={a.pick}>
      <p className="font-semibold">{st(PICKS[a.pick])}</p>
      {reasons.length > 0 && <p className="mt-0.5 opacity-80">{reasons.join(" · ")}</p>}
      <ul className="mt-2 space-y-1">
        <li className={row("RELEASE")} data-option="RELEASE">
          {a.alreadyOver
            ? st("Release: the customer is over the credit even without this order, by {money} with it.", { money: money(a.shortfall) })
            : st("Release: the order goes {money} over the credit.", { money: money(a.shortfall) })}
        </li>
        <li className={row("PART")} data-option="PART">
          {a.part.length === 0
            ? st("Part delivery: nothing fits within the credit left ({money}).", { money: money(a.room) })
            : <>
                {st("Part delivery: {money} of {total} fits within the credit now. Keep these on the order and move the rest to a later one:", { money: money(a.partValue), total: money(a.total) })}
                <ul className="mt-1 list-disc ps-5">
                  {a.part.map((k, i) => (
                    <li key={i}>
                      {[k.code, k.name].filter(Boolean).join(" · ")}:{" "}
                      {Number(k.quantity) === Number(k.of) ? st("all {q}", { q: number(k.of) }) : st("{q} of {of}", { q: number(k.quantity), of: number(k.of) })}{" "}
                      ({money(k.value)})
                    </li>
                  ))}
                </ul>
                {canSplit && (view.notSplit
                  ? <p className="mt-1 opacity-80">{st(NOT_SPLIT[view.notSplit] ?? "Split it by editing the order.")}</p>
                  : <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <button type="button" disabled={busy} onClick={split}
                        className="rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-60">
                        {st(busy ? "Splitting..." : "Split the order")}
                      </button>
                      <span className="opacity-80">{st("The rest moves to a new order, on hold until it is paid or released.")}</span>
                    </div>)}
              </>}
        </li>
        <li className={row("ADVANCE")} data-option="ADVANCE">
          {st("Advance: ask the customer for {money} before it goes ahead. With the short path Hold released on payment on, the payment releases the order.", { money: money(a.advance) })}
          {view.orderNumber && <div><AdvanceMessage key={`${id} ${round}`} order={view.orderNumber} customer={view.customerName ?? null} total={money(a.total)} advance={money(a.advance)} arabic={!!view.arabic} /></div>}
        </li>
      </ul>
      {problem && <p className="mt-1 font-medium text-red-700 dark:text-red-400" role="alert">{problem}</p>}
      <p className="mt-1 opacity-80">{st(canSplit && !view.notSplit
        ? "By fixed rules, from your own records. Nothing changes until you press a button."
        : "By fixed rules, from your own records. Nothing is changed for you.")}</p>
    </div>
  );
}
