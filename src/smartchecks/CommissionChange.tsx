import { useState } from "react";
import { formatMoney } from "../company/format";
import { language } from "../i18n/i18n";
import { FoldBox, Group, Name, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

type Reason = "SALES" | "RATE" | "CREDITED" | "REVERSED" | "CANCELLED" | "MOVED" | "RECALCULATED" | "RULE";
interface Part { reason: Reason; amount: number; before: number; now: number }
interface View {
  on: boolean; month: string; previous: string; ended: boolean; basis: string; currency: string; before: number; now: number; change: number;
  valueBefore: number; valueNow: number; rateBefore: number | null; rateNow: number | null; parts: Part[];
  customers: { name: string; before: number; now: number; change: number }[]; otherCustomers: number; otherChange: number;
  ruleChanged: boolean; earlierToo: number;
}

const ltr = (v: string) => `\u2066${v}\u2069`;
const monthName = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(language(), { month: "long", year: "numeric", timeZone: "UTC" });
};
/** This month and the 11 before it, newest first. */
const lastMonths = () => {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(now.getFullYear(), now.getMonth() - i, 1)).toISOString().slice(0, 7));
};

/**
 * Smart check sales.commission-explain: why a month's commission differs from the month before, with reasons that add
 * up to the change. Without `salesPersonId` it is the signed-in person's own, with a choice of month.
 */
export default function CommissionChange({ salesPersonId, month }: { salesPersonId?: number; month?: string }) {
  const [chosen, setChosen] = useState("");
  const base = salesPersonId === undefined ? "/v1/api/invoice/my-earnings/change"
    : `/v1/api/invoice/commission/change?salesPersonId=${salesPersonId}${month ? `&month=${month}` : ""}`;
  const first = useCheck<View>(base);
  const other = useCheck<View>(chosen ? `${base}?month=${chosen}` : null);
  if (!first?.on) return null;
  const view = chosen ? (other?.on ? other : null) : first;

  const m = (v: number) => ltr(formatMoney(v, first.currency));
  const signed = (v: number) => ltr(`${v > 0 ? "+" : v < 0 ? "−" : ""}${formatMoney(Math.abs(v), first.currency)}`);
  const pc = (v: number | null) => ltr(`${(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`);
  const reason = (v: View, p: Part) => {
    const both = { before: m(p.before), now: m(p.now) };
    switch (p.reason) {
      case "SALES": return v.basis === "COLLECTED"
        ? st(p.amount < 0 ? "Customers paid less: {now} of sales before tax, {before} the month before" : "Customers paid more: {now} of sales before tax, {before} the month before", { before: m(v.valueBefore), now: m(v.valueNow) })
        : st(p.amount < 0 ? "Less was invoiced: {now} before tax, {before} the month before" : "More was invoiced: {now} before tax, {before} the month before", { before: m(v.valueBefore), now: m(v.valueNow) });
      case "RATE": return st("The average rate went from {before} to {now}: other products, or other rates", { before: pc(v.rateBefore), now: pc(v.rateNow) });
      case "CREDITED": return st("Credit notes took commission back: {now}, {before} the month before", both);
      case "REVERSED": return st("Payments that came back (bounced or reversed): {now}, {before} the month before", both);
      case "CANCELLED": return st("Cancelled invoices: {now}, {before} the month before", both);
      case "MOVED": return st("Invoices moved to another sales person: {now}, {before} the month before", both);
      case "RECALCULATED": return st("A rate or an invoice was changed after its commission was approved: {now}, {before} the month before", both);
      case "RULE": return st("The rule changed between earned when invoiced and earned when paid: {now}, {before} the month before", both);
      default: return "";
    }
  };
  const direction = (v: View) => (v.change === 0 ? st("the same as {previous}", { previous: monthName(v.previous) })
    : st(v.change > 0 ? "{amount} more than {previous}" : "{amount} less than {previous}", { amount: m(Math.abs(v.change)), previous: monthName(v.previous) }));
  const summary = !view ? st("Comparing…") : view.before === 0 && view.now === 0 && view.parts.length === 0
    ? st("No commission in {month} or the month before", { month: monthName(view.month) })
    : `${monthName(view.month)}${view.ended ? "" : ` (${st("so far")})`}: ${m(view.now)}, ${direction(view)}`;

  return (
    <FoldBox name="commission-explain" title={salesPersonId === undefined ? st("Why your commission changed") : st("Why it changed")} summary={summary}>
      {salesPersonId === undefined && (
        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
          {st("Month")}
          <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-800 dark:border-gray-700 dark:bg-[#222222] dark:text-white"
            value={chosen || first.month} onChange={(e) => setChosen(e.target.value === first.month ? "" : e.target.value)}>
            {lastMonths().map((key) => <option key={key} value={key}>{monthName(key)}</option>)}
          </select>
        </label>
      )}
      {view && (
        <>
          <Group title={st("What made the difference")} items={view.parts.map((p) => ({
            key: p.reason, node: <span data-reason={p.reason}><b className={p.amount < 0 ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"}>{signed(p.amount)}</b> · {reason(view, p)}</span>,
          }))} />
          <Group title={st("By customer")} items={[
            ...view.customers.map((c) => ({ key: c.name || "-", node: <><Name>{c.name || "—"}</Name> {signed(c.change)} · {st("{now}, {before} the month before", { now: m(c.now), before: m(c.before) })}</> })),
            ...(view.otherCustomers > 0 ? [{ key: "others", node: <>{st("{n} other customers", { n: view.otherCustomers })}: {signed(view.otherChange)}</> }] : []),
          ]} />
          <p className={`mt-2 ${NOTE}`}>
            {[
              view.ended ? null : st("The month isn't over, so it is compared with a whole month."),
              view.earlierToo !== 0 ? st("The statement for {month} also holds {amount} from earlier months not approved yet; it is left out here.", { month: monthName(view.month), amount: m(view.earlierToo) }) : null,
              view.ruleChanged ? st("The two months were worked out under different rules.") : null,
              st("The reasons add up to the change. Months not approved yet are shown as they stand today."),
            ].filter(Boolean).join(" ")}
          </p>
        </>
      )}
    </FoldBox>
  );
}
