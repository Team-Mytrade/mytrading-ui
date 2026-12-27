import { formatMoney } from "../company/format";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

type Pick = "RELEASE" | "PART" | "ADVANCE";
interface Keep { lineNo: number | null; code: string | null; name: string | null; quantity: number; of: number; value: number }
interface Advice {
  pick: Pick; reasons: string[]; total: number; shortfall: number; room: number; alreadyOver: boolean;
  advance: number; partValue: number; part: Keep[]; grade: string | null;
}
interface View { on: boolean; held: boolean; currency: string | null; advice: Advice | null }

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

/** Smart check sales.credit-hold-advice: release, part delivery or an advance for an order on credit hold. */
export default function CreditHoldAdvice({ id }: { id: number | null }) {
  const view = useCheck<View>(id ? `/v1/api/sales/sales-orders/${id}/credit-advice` : null);
  const a = view?.advice;
  if (!view?.on || !view.held || !a || !PICKS[a.pick]) return null;
  const money = (v: number) => formatMoney(Number(v), view.currency ?? undefined);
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
              </>}
        </li>
        <li className={row("ADVANCE")} data-option="ADVANCE">
          {st("Advance: ask the customer for {money} before it goes ahead. With the short path Hold released on payment on, the payment releases the order.", { money: money(a.advance) })}
        </li>
      </ul>
      <p className="mt-1 opacity-80">{st("By fixed rules, from your own records. Nothing is changed for you.")}</p>
    </div>
  );
}
