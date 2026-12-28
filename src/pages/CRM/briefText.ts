import { formatDate, formatDateTime, formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { toneT, wroteText } from "./toneText";

// The meeting brief (docs/MEETING-BRIEF-DESIGN.md in the services): what the CRM sends, and its talking points in words.
// The CRM says which rule fits and with what figures; the wording is here so it reads in Arabic too.

export type BriefKind = "customers" | "leads" | "deals";

export interface Some<T> { rows: T[]; total: number }
export interface Point { code: string; params: Record<string, string | number | string[]> }
export interface BriefOrder {
  id: number; number: string; status: string; open: boolean; orderedOn?: string | null; expectedOn?: string | null; total?: number | null; currency?: string | null;
  late: boolean; lines?: number | null; linesLeft?: number | null; product?: string | null; left?: number | null; ordered?: number | null; unit?: string | null; fresh: boolean;
}
export interface BriefMoney {
  lateInvoices: number; days: number; overdue?: number | null; outstanding?: number | null; limit?: number | null; currency?: string | null;
  invoices?: { id: number; number: string; dueDate?: string | null; balance?: number | null; currency?: string | null; daysLate: number; fresh: boolean }[] | null;
  cheques?: { number?: string | null; bank?: string | null; date?: string | null; amount?: number | null; currency?: string | null }[] | null;
  promise?: { day: string; amount?: number | null } | null;
}
export interface Brief {
  who: {
    kind: "customers" | "leads"; id: number; name?: string | null; type?: string | null; health?: string | null; firstPurchase?: string | null; lastPurchase?: string | null;
    daysSince?: number | null;
    lead?: {
      company?: string | null; jobTitle?: string | null; city?: string | null; source?: string | null; interest?: string | null; value?: number | null; currency?: string | null;
      status?: string | null; grade?: string | null; phone?: string | null; customerId?: number | null;
    } | null;
  };
  dealId?: number | null;
  points: Point[];
  warning?: { overLimit: boolean; lateTooLong: boolean; invoices: number; days: number } | null;
  lastMet?: string | null;
  contacts: { id: number; name?: string | null; jobTitle?: string | null; role?: string | null; main: boolean; phone?: string | null }[];
  talks: { day: string; type: string; by?: string | null; text: string }[];
  tasks: Some<{ id: number; title: string; type?: string | null; due?: string | null; late: boolean }>;
  orders?: Some<BriefOrder> | null;
  quotes?: Some<{ id: number; number: string; sentOn?: string | null; validUntil?: string | null; total?: number | null; currency?: string | null; fresh: boolean }> | null;
  money?: BriefMoney | null;
  tickets: Some<{ id: number; number: string; subject: string; status: string; priority?: string | null; opened: string; days: number; waiting: boolean; fresh: boolean }>;
  deals: Some<{ id: number; name: string; stage?: string | null; value?: number | null; currency?: string | null; closes?: string | null; focus: boolean; fresh: boolean }>;
  usual?: Some<{ productId: number; name: string; quantity: number; unit?: string | null; everyDays: number; daysAgo: number; runOut: boolean }> | null;
  contracts: { id: number; number: string; name?: string | null; ends: string; days: number }[];
  notes: { day?: string | null; by?: string | null; text: string }[];
  missing: string[];
  readAt: string;
}

/** "1 day", "5 days". */
export const days = (n: number | string) => (Number(n) === 1 ? t("1 day") : t("{days} days", { days: String(n) }));

/** "10 pieces"; a unit of the company's own stays as it is. */
export const quantity = (n: number | string, unit?: string | null) => {
  if (!unit) return formatNumber(n);
  const word = t(unit.charAt(0) + unit.slice(1).toLowerCase());
  return `${formatNumber(n)} ${language() === "en" ? word.toLowerCase() : word}`;
};

/** What is left of an order: "4 of 10 pieces still to deliver"; null when it isn't known. */
export const orderLeft = (o: { left?: number | null; ordered?: number | null; unit?: string | null; lines?: number | null; linesLeft?: number | null }) => {
  if (o.left != null && o.ordered != null) return t("{left} of {ordered} still to deliver", { left: formatNumber(o.left), ordered: quantity(o.ordered, o.unit) });
  if (o.linesLeft != null && o.lines != null) return t("{left} of {lines} items still to deliver", { left: String(o.linesLeft), lines: String(o.lines) });
  return null;
};

/** A talking point: what to say, and why. */
export function pointText({ code, params }: Point): { title: string; reason: string } {
  const p = (k: string) => String(params[k] ?? "");
  const n = (k: string) => (params[k] == null ? null : Number(params[k]));
  const date = (k: string) => formatDate(p(k));
  const more = Number(params.more ?? 0) > 0 ? t("And {n} more.", { n: p("more") }) : "";
  const say = (title: string, ...why: (string | null | false)[]) => ({ title, reason: [...why, more].filter(Boolean).join(" ") });
  switch (code) {
    case "UPSET": {
      const words = Array.isArray(params.words) ? params.words : [];
      return say(toneT("Start with what went wrong"), toneT(p("level") === "MAY_LEAVE" ? "They may leave." : "They are unhappy."),
        words.length ? words.map((w) => `“\u2068${w}\u2069”`).join(" ") : toneT("They chose the type Complaint."), wroteText(p("by"), p("channel"), formatDateTime(p("at"))));
    }
    case "ANSWER":
      return say(t("Answer their message"), p("channel") === "EMAIL" ? t("They wrote by email on {date} and wait for an answer.", { date: formatDateTime(p("at")) })
        : t("They wrote on WhatsApp on {date} and wait for an answer.", { date: formatDateTime(p("at")) }));
    case "TICKET":
      return say(n("waiting") ? t("Answer ticket {ticket}", { ticket: p("ticket") }) : t("Say where ticket {ticket} stands", { ticket: p("ticket") }),
        `${p("subject").replace(/[.\s]+$/, "")}.`, t("Opened: {when}.", { when: n("days") === 0 ? t("today") : t("{days} ago", { days: days(p("days")) }) }));
    case "LATE_ORDER": {
      const left = orderLeft({ left: n("left"), ordered: n("ordered"), unit: p("unit") || null, lines: n("lines"), linesLeft: n("linesLeft") });
      return say(t("Say when order {order} will arrive", { order: p("order") }), t("Expected {date}.", { date: date("date") }), left && `${p("product") ? `${p("product")}: ` : ""}${left}.`);
    }
    case "PROMISE":
      return say(t("Ask about the payment they promised for {date}", { date: date("date") }), t("Invoices are still late, the oldest by {days}.", { days: days(p("days")) }));
    case "LATE_MONEY":
      return say(t("Ask when the late invoices will be paid"), t("Late invoices: {n}. The oldest is {days} late.", { n: p("invoices"), days: days(p("days")) }));
    case "QUOTE":
      return say(t("Ask what they think of quotation {quote}", { quote: p("quote") }), t("Sent {date}, no answer yet.", { date: date("sent") }),
        !!n("soon") && t("It is valid until {date} only.", { date: date("until") }));
    case "DECIDE":
      return say(t("Ask if they have decided on {deal}", { deal: p("deal") }),
        n("past") ? t("It was expected to close on {date}.", { date: date("date") }) : t("It is expected to close on {date}.", { date: date("date") }));
    case "BUYS_LESS":
      return say(t("Ask why they buy less"), `${t("Bought {pct}% less in the last 90 days than the 90 before", { pct: p("pct") })}.`);
    case "USUAL":
      return say(t("Offer {items}", { items: (Array.isArray(params.items) ? params.items : []).join(language() === "ar" ? "، " : ", ") }),
        t("They usually buy {item} every {every}; the last time was {ago} ago.", { item: p("item"), every: days(p("every")), ago: days(p("ago")) }));
    case "CONTRACT":
      return say(t("Offer to renew contract {contract}", { contract: p("contract") }), t("It ends on {date}.", { date: date("date") }));
    case "FIRST_CONTACT":
      return say(t("Introduce yourself and ask what they need"), t("Nobody has contacted them yet."), !!p("interest") && t("Interested in: {interest}", { interest: p("interest") }));
    default:
      return say(t("Ask how things are going and what they need next"), t("Nothing stands out."));
  }
}
