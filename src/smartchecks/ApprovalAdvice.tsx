import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { formatDate, formatMoney } from "../company/format";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** What waits for the decision; each is read under its own document, so the same rights apply. */
export type AdviceKind = "credit" | "prices" | "orders" | "requisitions" | "payments" | "leave";
const URLS: Record<AdviceKind, (id: number) => string> = {
  credit: (id) => `/v1/api/sales/sales-orders/${id}/approval-advice`,
  prices: (id) => `/v1/api/sales/quotations/${id}/approval-advice`,
  orders: (id) => `/v1/api/purchase/purchase-orders/${id}/approval-advice`,
  requisitions: (id) => `/v1/api/purchase/purchase-requisitions/${id}/approval-advice`,
  payments: (id) => `/v1/api/invoice/vendor-payments/${id}/approval-advice`,
  leave: (id) => `/v1/api/attendance/leave-approvals/${id}/approval-advice`,
};

type Say = "APPROVE" | "LOOK" | "HOLD" | "UNKNOWN";
type Weight = "FOR" | "LOOK" | "AGAINST" | "NOTE";
interface Point { code: string; weight: Weight; value: number | null; usual: number | null; text: string | null }
interface View { on: boolean; say: Say | null; currency: string | null; points: Point[] }

// The server's codes, worded. {value} and {usual} are plain numbers; {money} and {than} the same as amounts; {date} is text as a date
const WORDS: Record<string, string> = {
  // Credit hold
  SMALL_EXCESS: "Only {money} over the credit, {usual}% of this order.",
  EXCESS: "{money} over the credit, {usual}% of this order.",
  ALREADY_OVER: "The customer is over the credit even without this order: {money} in all.",
  PAYS_WELL: "The customer pays well (credit grade {text}).",
  PAYS_FAIR: "The customer pays so-so (credit grade {text}).",
  PAYS_BADLY: "The customer pays badly (credit grade {text}).",
  PAYS_NO_HISTORY: "No invoices in the last two years, so nothing shows how this customer pays.",
  PAYS_UNREAD: "How this customer pays couldn't be read right now.",
  PAYS_LATE: "Pays {value} days late on average.",
  OVERDUE_NOW: "Has overdue invoices, the oldest by {value} days.",
  CHEQUES_BOUNCED: "Cheques returned unpaid: {value}.",
  BIG_ORDER: "{money} is far above the usual order of {than}.",
  USUAL_ORDER: "The size is in line with the last {value} orders (usually {than}).",
  // Quotation prices
  LOSS: "Sold below cost: line {text}.",
  MARGIN_KEPT: "The quotation as a whole makes {value}%, above your floor of {usual}%.",
  MARGIN_UNDER: "The quotation as a whole makes {value}%, below your floor of {usual}%.",
  MARGIN: "The quotation as a whole makes {value}%.",
  COST_UNREAD: "The cost couldn't be read right now, so the margin isn't known.",
  EXPIRED: "The quotation was valid until {date}.",
  REGULAR: "A regular customer: {value} orders in the last twelve months.",
  // Purchase orders and requisitions
  PRICE_HIGH: "Lines priced above the usual: {value}. The most is {text}, {usual}% above.",
  PRICE_USUAL: "Prices are in line with what these items usually cost.",
  PRICE_NEW: "These items weren't bought often enough to compare their prices.",
  VENDOR_GOOD: "The vendor delivers well (grade {text}).",
  VENDOR_WEAK: "The vendor's deliveries, quality or prices are weak (grade {text}).",
  VENDOR_NEW: "Too few deliveries from this vendor to judge them.",
  LIKE_ORDER: "Another order to this vendor for the same item in the last {value} days: {text}.",
  DATE_PASSED: "The date it is wanted by has passed: {date}.",
  ASKED_FOR: "It comes from an approved requisition: {text}.",
  ON_ORDER: "Already on order: {text}.",
  STOCK_ENOUGH: "{text}: the stock lasts about {value} weeks.",
  STOCK_LOW: "Stock is low: {text}.",
  NOT_SELLING: "{text}: {value} in stock and none sold in the last 12 weeks.",
  STOCK_UNREAD: "The stock couldn't be read right now.",
  // Vendor payments
  BILL_PAID: "Nothing is owed on bill {text} any more.",
  OVER_BALANCE: "More than bill {text} still owes ({money}).",
  ALSO_WAITING: "Other payments for bill {text} are waiting too: {value}.",
  EARLY: "The bill is due only on {date}, {value} days after this payment.",
  OVERDUE: "The bill was due on {date}.",
  DUE: "The bill is due on {date}.",
  RECEIVED: "The goods were received ({text}).",
  FIRST_PAYMENT: "The first payment to this vendor: check their bank details.",
  SAME_PAID: "The same amount was paid to this vendor just before or after: {text}.",
  BIG_PAYMENT: "{money} is far above the usual payment of {than}.",
  USUAL_PAYMENT: "The amount is in line with the last {value} payments (usually {than}).",
  BANK_SHORT: "{text} holds only {money}.",
  // Leave
  BALANCE_OK: "Enough leave: {value} days are left after this.",
  BALANCE_SHORT: "Not enough leave: {usual} days asked for, {value} left.",
  SHORT_NOTICE: "Asked for only {value} days before.",
  ASKED_AFTER: "Asked for {value} days after it began.",
  STARTED: "It has begun already: {date}.",
  NOBODY_AWAY: "Nobody else in the team is away on those days.",
  SOME_AWAY: "{value} of {usual} in the team would be away at once, with {text}.",
  MANY_AWAY: "{value} of {usual} in the team would be away at once, with {text}.",
  TEAM_UNREAD: "Who else is away couldn't be read right now.",
};

const SAYS: Record<Say, { title: string; box: string }> = {
  APPROVE: { title: "Suggestion: approve", box: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200" },
  LOOK: { title: "Suggestion: look at this first", box: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200" },
  HOLD: { title: "Suggestion: don't approve it as it is", box: "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200" },
  UNKNOWN: { title: "Too little to go by for a suggestion", box: "border-slate-200 bg-slate-50 text-slate-600 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-300" },
};
const ICONS: Record<Weight, typeof Info> = { FOR: CheckCircle2, LOOK: AlertTriangle, AGAINST: XCircle, NOTE: Info };

const ISO_DATE = /\d{4}-\d{2}-\d{2}/g;
const number = (v: number | null) => (v == null ? "" : Number(v).toLocaleString("en", { maximumFractionDigits: 2 }));

/** The approval helper: a suggestion with its reasons, by fixed rules. Shows nothing when it is off or can't be read. */
export default function ApprovalAdvice({ kind, id }: { kind: AdviceKind; id: number | null }) {
  const view = useCheck<View>(id ? URLS[kind](id) : null);
  if (!view?.on || !view.say || !SAYS[view.say]) return null;
  const money = (v: number | null) => (v == null ? "" : formatMoney(Number(v), view.currency ?? undefined));
  const say = SAYS[view.say];
  // A code this version doesn't know yet is left out
  const points = (view.points ?? []).filter((p) => WORDS[p.code]);
  return (
    <div className={`rounded-lg border px-3 py-2 text-xs ${say.box}`} data-smart-check="approval" data-say={view.say}>
      <p className="font-semibold">{st(say.title)}</p>
      <ul className="mt-1 space-y-1">
        {points.map((p, i) => {
          const Icon = ICONS[p.weight] ?? Info;
          const text = (p.text ?? "").replace(ISO_DATE, (d) => formatDate(d));
          return (
            <li key={i} className="flex items-start gap-1.5">
              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
              <span className="min-w-0">
                {st(WORDS[p.code], { value: number(p.value), usual: number(p.usual), money: money(p.value), than: money(p.usual), text, date: text })}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 opacity-80">{st("By fixed rules, from your own records. The decision is yours.")}</p>
    </div>
  );
}
