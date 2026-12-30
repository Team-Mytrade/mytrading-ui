import { useEffect, useState } from "react";
import axios from "axios";
import { Loader2, Scale, Sparkles } from "lucide-react";
import { formatDate, formatMoney, formatNumber } from "../company/format";
import { language } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import { CARD, CARD_TITLE, PRIMARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { useCheck } from "./SmartCheckPanels";

/**
 * Smart check ar.dispute-summary, on an issued invoice, on Collections and on invoices paid short: everything on file about
 * an invoice by day, which of it supports the invoice, which the customer and what waits, and what to do next, by fixed
 * rules. AI writes it up only when asked. It decides, changes and sends nothing.
 */

type Params = Record<string, string | number | boolean | null | undefined>;
type Side = "OURS" | "THEIRS" | "OPEN";
interface View {
  invoiceId: number; number: string; customerName: string | null; currency: string | null; total: number; balance: number; due: string | null; daysLate: number;
  points: { side: Side; code: string; params: Params }[];
  next: string[];
  events: { day: string | null; code: string; params: Params; text: string | null }[];
  moreTalks: number; hidden: string[]; unread: string[]; ai: boolean;
}
interface Summary { language: string; dispute: string; story: string; ours: string[]; theirs: string[]; missing: string[]; next: string; check: string[] }

const API = "/v1/api/invoice/disputes";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const SMALL = "text-xs text-slate-600 dark:text-gray-300";
const HEAD = "text-xs font-semibold text-slate-800 dark:text-gray-100";
const BUTTON = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 disabled:opacity-60 dark:border-cyan-900 dark:bg-gray-900 dark:text-cyan-300";

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Dispute summary": "ملخص النزاع",
  "If the customer questions this invoice: what is on file about it, for and against.": "إذا اعترض العميل على هذه الفاتورة: كل ما هو مسجل عنها، لها وعليها.",
  "Show what is on file": "اعرض ما هو مسجل",
  "Hide": "إخفاء",
  "Reading the records…": "جارٍ قراءة السجلات…",
  "Supports the invoice": "يؤيد الفاتورة",
  "Supports the customer": "يؤيد العميل",
  "Not settled yet": "لم يُحسم بعد",
  "Nothing found": "لم يُعثر على شيء",
  "{open} of {total} is open, {days} days past due.": "المتبقي {open} من {total}، متأخر {days} يومًا.",
  "{open} of {total} is open, not due yet.": "المتبقي {open} من {total}، ولم يحن الاستحقاق بعد.",
  "Nothing is open on this invoice any more.": "لم يعد هناك مبلغ مفتوح على هذه الفاتورة.",
  "You can't open: {parts}. Someone who can may see more.": "لا يمكنك فتح: {parts}. قد يرى من يملك الصلاحية أكثر.",
  "Couldn't be read just now: {parts}. Nothing above speaks for or against these.": "تعذرت قراءة: {parts} الآن. لا شيء أعلاه يحكم بشأنها.",
  "Try again": "حاول مرة أخرى",
  "the sales order": "أمر البيع",
  "returns": "المرتجعات",
  "proofs of delivery": "إثباتات التسليم",
  "messages and calls": "الرسائل والمكالمات",
  "tickets": "التذاكر",
  "Prices and quantities are as on the sales order.": "الأسعار والكميات مطابقة لأمر البيع.",
  "{product}: invoiced at {invoiced}, ordered at {ordered}.": "{product}: السعر في الفاتورة {invoiced} وفي الطلب {ordered}.",
  "{product}: {invoiced} invoiced, {ordered} ordered.": "{product}: الكمية في الفاتورة {invoiced} وفي الطلب {ordered}.",
  "The goods went out, but no proof of delivery is on file.": "خرجت البضاعة، ولا يوجد إثبات تسليم مسجل.",
  "Delivered on {day}": "سُلّمت في {day}",
  "Only part was delivered on {day}": "سُلّم جزء فقط في {day}",
  "received by {name}": "استلمها {name}",
  "signed": "موقّع",
  "photos: {count}": "الصور: {count}",
  "delivery code given": "أُعطي رمز التسليم",
  "Return {number} ({units} units, {reason}) has waited {days} days for a decision.": "المرتجع {number} (عدد الوحدات {units}، {reason}) ينتظر قرارًا منذ {days} يومًا.",
  "Return {number} ({units} units, {reason}) was refused. Does the customer know why?": "رُفض المرتجع {number} (عدد الوحدات {units}، {reason}). هل يعرف العميل السبب؟",
  "Returns not yet credited on this invoice: {numbers}, worth {amount}.": "مرتجعات لم تُقيّد دائنًا بعد على هذه الفاتورة: {numbers}، بقيمة {amount}.",
  "Returns not yet credited on this invoice: {numbers}.": "مرتجعات لم تُقيّد دائنًا بعد على هذه الفاتورة: {numbers}.",
  "Returns not yet credited: {numbers}. The order has {count} invoices, so check which one they belong to.": "مرتجعات لم تُقيّد دائنًا بعد: {numbers}. للطلب عدة فواتير ({count})، فتحقّق لأيّها تعود.",
  "The open amount is what the returns not yet credited are worth ({amount}).": "المبلغ المفتوح يساوي قيمة المرتجعات غير المقيدة دائنًا ({amount}).",
  "The accepted returns are credited or paid back.": "المرتجعات المقبولة قُيّدت دائنًا أو رُدّ مبلغها.",
  "Delivered on {day}, without a signature or code": "سُلّمت في {day}، دون توقيع أو رمز",
  "The driver noted: “{text}”": "كتب السائق: «{text}»",
  "Cheques bounced: {count}.": "شيكات مرتدة: {count}.",
  "Payments reversed: {count}.": "دفعات مُلغاة: {count}.",
  "The invoice is in an active payment plan.": "الفاتورة ضمن خطة سداد نشطة.",
  "Reason noted for the open amount: {reason}.": "السبب المسجل للمبلغ المفتوح: {reason}.",
  "Cheque bounced, receipt {number}: {amount}": "ارتد الشيك، الإيصال {number}: {amount}",
  "Payment reversed, receipt {number}: {amount}": "أُلغيت الدفعة، الإيصال {number}: {amount}",
  "Reminder sent": "أُرسل تذكير",
  "What to do next": "ما الخطوة التالية",
  "Decide the return that is waiting.": "اتخذ قرارًا بشأن المرتجع المنتظر.",
  "Issue the draft credit note, or delete it.": "أصدر مسودة الإشعار الدائن أو احذفها.",
  "Answer the open ticket.": "أجب عن التذكرة المفتوحة.",
  "Issue a credit note for the returns not yet credited.": "أصدر إشعارًا دائنًا عن المرتجعات غير المقيدة بعد.",
  "Ask delivery for proof: there is none for this invoice.": "اطلب من التوصيل إثباتًا: لا يوجد إثبات لهذه الفاتورة.",
  "Check the delivery and returns with the warehouse before agreeing what was damaged or missing.": "راجع التسليم والمرتجعات مع المستودع قبل الاتفاق على التالف أو الناقص.",
  "Compare the invoice's prices and quantities with the order or quotation the customer accepted.": "قارن أسعار الفاتورة وكمياتها بالطلب أو عرض السعر الذي قبله العميل.",
  "Check the tax kept back: ask the customer for the tax certificate.": "راجع الضريبة المحتجزة: اطلب من العميل شهادة الضريبة.",
  "Check whether the discount taken was agreed in the payment terms.": "تحقّق مما إذا كان الخصم المأخوذ متفقًا عليه في شروط الدفع.",
  "Bank charges: write them off, or ask the customer to pay them as agreed.": "رسوم بنكية: اشطبها، أو اطلب من العميل دفعها كما اتُّفق.",
  "Ask the customer why the amount is still open, and note it as a call or a ticket.": "اسأل العميل لماذا لا يزال المبلغ مفتوحًا، وسجّل الجواب كمكالمة أو تذكرة.",
  "Agree the open amount with the customer: a credit note, or a payment date.": "اتفق مع العميل على المبلغ المفتوح: إشعار دائن أو موعد دفع.",
  "Everything about one invoice in one place, for whoever settles a disagreement about it.": "كل ما يخص فاتورة واحدة في مكان واحد، لمن يسوّي خلافًا عليها.",
  "Invoice number": "رقم الفاتورة",
  "Show the summary": "عرض الملخص",
  "No invoice with this number": "لا توجد فاتورة بهذا الرقم",
  "The summary could not be read": "تعذّرت قراءة الملخص",
  "Credit note {number} for {amount} is still a draft.": "الإشعار الدائن {number} بمبلغ {amount} ما زال مسودة.",
  "Ticket {number} is still open.": "التذكرة {number} ما زالت مفتوحة.",
  "The customer waits for an answer.": "العميل ينتظر الرد.",
  "Payment was promised for {day}, and the invoice is still open.": "وُعد بالدفع في {day}، والفاتورة ما زالت مفتوحة.",
  "Payment is promised for {day}.": "وُعد بالدفع في {day}.",
  "No record says what the customer disputes.": "لا يوجد سجل يبين على ماذا يعترض العميل.",
  "What happened": "ما حدث",
  "Invoiced: {amount}": "صدرت الفاتورة: {amount}",
  "Delivered": "تم التسليم",
  "Delivered in part": "تم التسليم جزئيًا",
  "Return {number}: {units} units, {reason}. {status}": "المرتجع {number}: عدد الوحدات {units}، {reason}. {status}",
  "Credit note {number}: {amount}": "الإشعار الدائن {number}: {amount}",
  "(draft)": "(مسودة)",
  "Paid: {amount}": "دُفع: {amount}",
  "Reason noted for {amount} left open: {reason}": "السبب المسجل لبقاء {amount}: {reason}",
  "Reminders so far: {count}, this was the last one": "عدد التذكيرات حتى الآن: {count}، وهذا آخرها",
  "Ticket {number}: {subject}": "التذكرة {number}: {subject}",
  "Email": "بريد إلكتروني", "Call": "مكالمة", "Meeting": "اجتماع", "WhatsApp": "واتساب", "Message": "رسالة", "Contact": "تواصل",
  "names this invoice": "يذكر هذه الفاتورة",
  "Day not known": "اليوم غير معروف",
  "Other contacts with this customer since the invoice, not shown: {count}": "اتصالات أخرى مع هذا العميل منذ الفاتورة غير معروضة: {count}",
  "damaged product": "منتج تالف", "wrong item": "صنف خاطئ", "customer changed their mind": "غيّر العميل رأيه", "late delivery": "تأخر التسليم", "another reason": "سبب آخر",
  "damaged, missing or returned goods": "بضاعة تالفة أو ناقصة أو مرتجعة", "price not as agreed": "السعر ليس كما اتُفق", "tax kept back or not agreed": "ضريبة محتجزة أو غير متفق عليها",
  "discount taken": "خصم أخذه العميل", "bank charges": "رسوم بنكية",
  "Asked for": "مطلوب", "Approved": "مقبول", "Refused": "مرفوض", "Completed": "مكتمل",
  "Write it up with AI": "اكتب الملخص بالذكاء الاصطناعي",
  "Write it again": "اكتبه من جديد",
  "Writing…": "جارٍ الكتابة…",
  "Sends the facts above to the AI. Phone numbers and email addresses are taken out; names written inside messages and notes are not. Uses one of the company's AI uses.": "يرسل الحقائق أعلاه إلى الذكاء الاصطناعي. تُحذف أرقام الهواتف وعناوين البريد، أما الأسماء المكتوبة داخل الرسائل والملاحظات فلا. يستهلك استخدامًا واحدًا من رصيد الشركة.",
  "The summary couldn't be written": "تعذرت كتابة الملخص",
  "What the customer questions": "على ماذا يعترض العميل",
  "The records don't say.": "السجلات لا تبين ذلك.",
  "Find out first": "اعرف أولًا",
  "Next step": "الخطوة التالية",
  "These numbers are not in the records, so check them: {numbers}": "هذه الأرقام ليست في السجلات، فتحقق منها: {numbers}",
  "Written by AI from the facts above; who is right is for you to decide.": "كتبه الذكاء الاصطناعي من الحقائق أعلاه؛ وقرار من المحق يعود إليك.",
};

function tr(text: string, params?: Record<string, string | number>): string {
  const ar = language() === "ar";
  let out = ar ? AR[text] ?? text : text;
  Object.entries(params ?? {}).forEach(([k, v]) => { out = out.split(`{${k}}`).join(ar ? `\u2068${v}\u2069` : String(v)); });
  return out;
}

const PART: Record<string, string> = { ORDER: "the sales order", RETURNS: "returns", DELIVERY: "proofs of delivery", TALKS: "messages and calls", TICKETS: "tickets" };
const REASON: Record<string, string> = {
  DAMAGED_PRODUCT: "damaged product", WRONG_ITEM: "wrong item", CUSTOMER_CHANGED_MIND: "customer changed their mind", LATE_DELIVERY: "late delivery", OTHER: "another reason",
  GOODS: "damaged, missing or returned goods", PRICE: "price not as agreed", TAX: "tax kept back or not agreed", DISCOUNT: "discount taken", BANK_CHARGES: "bank charges",
};
const RETURNED: Record<string, string> = { REQUESTED: "Asked for", PENDING: "Asked for", APPROVED: "Approved", REJECTED: "Refused", COMPLETED: "Completed" };
const TALK: Record<string, string> = { EMAIL: "Email", CALL: "Call", VIDEO_CALL: "Call", MEETING: "Meeting", WHATSAPP: "WhatsApp", OTHER: "Contact" };
const NEXT: Record<string, string> = {
  DECIDE_RETURN: "Decide the return that is waiting.", ISSUE_DRAFT: "Issue the draft credit note, or delete it.", ANSWER_TICKET: "Answer the open ticket.",
  CREDIT_RETURNS: "Issue a credit note for the returns not yet credited.", ASK_PROOF: "Ask delivery for proof: there is none for this invoice.",
  CHECK_GOODS: "Check the delivery and returns with the warehouse before agreeing what was damaged or missing.",
  CHECK_PRICE: "Compare the invoice's prices and quantities with the order or quotation the customer accepted.",
  CHECK_TAX: "Check the tax kept back: ask the customer for the tax certificate.",
  CHECK_DISCOUNT: "Check whether the discount taken was agreed in the payment terms.",
  WRITE_OFF_CHARGES: "Bank charges: write them off, or ask the customer to pay them as agreed.",
  ASK_REASON: "Ask the customer why the amount is still open, and note it as a call or a ticket.",
  AGREE_AMOUNT: "Agree the open amount with the customer: a credit note, or a payment date.",
};
const parts = (names: string[]) => names.map((n) => tr(PART[n] ?? n)).join(language() === "ar" ? "، " : ", ");

function Words({ view }: { view: View }) {
  const money = (v: unknown) => formatMoney(Number(v ?? 0), view.currency ?? undefined);
  const about = (p: Params) => ({ number: String(p.number ?? ""), units: Number(p.units ?? 0), reason: tr(REASON[String(p.reason)] ?? "another reason"), days: Number(p.days ?? 0) });
  const proof = (p: Params) => [
    p.receiver ? tr("received by {name}", { name: String(p.receiver) }) : "", p.signed ? tr("signed") : "",
    Number(p.photos) > 0 ? tr("photos: {count}", { count: Number(p.photos) }) : "", p.code ? tr("delivery code given") : "",
  ].filter(Boolean).join(language() === "ar" ? "، " : ", ");
  const withProof = (text: string, p: Params) => { const more = proof(p); return more ? `${text} (${more})` : text; };

  const point = (code: string, p: Params): string => {
    switch (code) {
      case "AS_ORDERED": return tr("Prices and quantities are as on the sales order.");
      case "PRICE_ABOVE_ORDER": return tr("{product}: invoiced at {invoiced}, ordered at {ordered}.", { product: String(p.product ?? ""), invoiced: money(p.invoiced), ordered: money(p.ordered) });
      case "MORE_THAN_ORDERED": return tr("{product}: {invoiced} invoiced, {ordered} ordered.", { product: String(p.product ?? ""), invoiced: formatNumber(p.invoiced, 3), ordered: formatNumber(p.ordered, 3) });
      case "NO_PROOF": return tr("The goods went out, but no proof of delivery is on file.");
      case "DELIVERED": return withProof(tr("Delivered on {day}", { day: formatDate(p.day) }), p);
      case "DELIVERED_PARTLY": return withProof(tr("Only part was delivered on {day}", { day: formatDate(p.day) }), p);
      case "RETURN_WAITING": return tr("Return {number} ({units} units, {reason}) has waited {days} days for a decision.", about(p));
      case "RETURN_REFUSED": return tr("Return {number} ({units} units, {reason}) was refused. Does the customer know why?", about(p));
      case "RETURNS_NOT_CREDITED": return p.amount == null ? tr("Returns not yet credited on this invoice: {numbers}.", { numbers: String(p.numbers ?? "") })
        : tr("Returns not yet credited on this invoice: {numbers}, worth {amount}.", { numbers: String(p.numbers ?? ""), amount: money(p.amount) });
      case "RETURNS_ORDER_WIDE": return tr("Returns not yet credited: {numbers}. The order has {count} invoices, so check which one they belong to.", { numbers: String(p.numbers ?? ""), count: Number(p.invoices ?? 0) });
      case "MATCHES_RETURNS": return tr("The open amount is what the returns not yet credited are worth ({amount}).", { amount: money(p.amount) });
      case "RETURNS_CREDITED": return tr("The accepted returns are credited or paid back.");
      case "DELIVERED_UNSIGNED": return withProof(tr("Delivered on {day}, without a signature or code", { day: formatDate(p.day) }), p);
      case "DELIVERY_REMARK": return tr("The driver noted: “{text}”", { text: String(p.remark ?? "") });
      case "BOUNCED": return tr("Cheques bounced: {count}.", { count: Number(p.count ?? 0) });
      case "REVERSED": return tr("Payments reversed: {count}.", { count: Number(p.count ?? 0) });
      case "IN_PLAN": return tr("The invoice is in an active payment plan.");
      case "REASON_GIVEN": return tr("Reason noted for the open amount: {reason}.", { reason: tr(REASON[String(p.reason)] ?? "another reason") });
      case "CREDIT_DRAFT": return tr("Credit note {number} for {amount} is still a draft.", { number: String(p.number ?? ""), amount: money(p.amount) });
      case "TICKET_OPEN": return `${tr("Ticket {number} is still open.", { number: String(p.number ?? "") })}${p.waiting ? ` ${tr("The customer waits for an answer.")}` : ""}`;
      case "PROMISE_PASSED": return tr("Payment was promised for {day}, and the invoice is still open.", { day: formatDate(p.day) });
      case "PROMISE_RUNNING": return tr("Payment is promised for {day}.", { day: formatDate(p.day) });
      case "NO_REASON": return tr("No record says what the customer disputes.");
      default: return "";
    }
  };

  const event = (code: string, p: Params): string => {
    switch (code) {
      case "INVOICED": return tr("Invoiced: {amount}", { amount: money(p.amount) });
      case "DELIVERED": return withProof(tr("Delivered"), p);
      case "DELIVERED_PARTLY": return withProof(tr("Delivered in part"), p);
      case "RETURN": return tr("Return {number}: {units} units, {reason}. {status}", { ...about(p), status: tr(RETURNED[String(p.status)] ?? "Asked for") });
      case "CREDIT": return `${tr("Credit note {number}: {amount}", { number: String(p.number ?? ""), amount: money(p.amount) })}${p.issued ? "" : ` ${tr("(draft)")}`}`;
      case "PAID": return tr("Paid: {amount}", { amount: money(p.amount) });
      case "SHORT_REASON": return tr("Reason noted for {amount} left open: {reason}", { amount: money(p.amount), reason: tr(REASON[String(p.reason)] ?? "another reason") });
      case "BOUNCED": return tr("Cheque bounced, receipt {number}: {amount}", { number: String(p.receipt ?? ""), amount: money(p.amount) });
      case "REVERSED": return tr("Payment reversed, receipt {number}: {amount}", { number: String(p.receipt ?? ""), amount: money(p.amount) });
      case "REMINDED": return p.count == null ? tr("Reminder sent") : tr("Reminders so far: {count}, this was the last one", { count: Number(p.count ?? 0) });
      case "TICKET": return tr("Ticket {number}: {subject}", { number: String(p.number ?? ""), subject: String(p.subject ?? "") });
      case "TALK": return `${tr(TALK[String(p.type)] ?? "Message")}${p.named ? ` (${tr("names this invoice")})` : ""}`;
      default: return "";
    }
  };

  const side = (which: Side, title: string, tone: string) => {
    const rows = view.points.filter((p) => p.side === which);
    return (
      <section className={`rounded-lg border p-3 ${tone}`} data-dispute-side={which}>
        <h6 className={HEAD}>{tr(title)}</h6>
        {rows.length === 0 ? <p className={`mt-1 ${SMALL}`}>{tr("Nothing found")}</p>
          : <ul className={`mt-1 list-disc space-y-1 ps-4 ${SMALL}`}>{rows.map((p, i) => <li key={i} dir="auto">{point(p.code, p.params)}</li>)}</ul>}
      </section>
    );
  };

  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        {side("OURS", "Supports the invoice", "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20")}
        {side("THEIRS", "Supports the customer", "border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20")}
        {side("OPEN", "Not settled yet", "border-slate-200 bg-slate-50 dark:border-gray-700 dark:bg-[#222222]")}
      </div>
      {view.next.length > 0 && (
        <section data-dispute-next>
          <h6 className={HEAD}>{tr("What to do next")}</h6>
          <ol className="mt-1 list-decimal space-y-1 ps-5 text-sm text-slate-800 dark:text-gray-100">{view.next.map((n) => <li key={n}>{tr(NEXT[n] ?? n)}</li>)}</ol>
        </section>
      )}
      <section>
        <h6 className={HEAD}>{tr("What happened")}</h6>
        <ol className="mt-2 max-h-72 space-y-2 overflow-y-auto border-s border-slate-200 ps-3 dark:border-gray-700" data-dispute-events>
          {view.events.map((e, i) => (
            <li key={i} className={SMALL}>
              <span className="font-medium text-slate-800 dark:text-gray-100">{e.day ? formatDate(e.day) : tr("Day not known")}</span> · {event(e.code, e.params)}
              {e.text && <p className="mt-0.5 text-slate-500 dark:text-gray-400" dir="auto">“{e.text}”</p>}
            </li>
          ))}
        </ol>
        {view.moreTalks > 0 && <p className={`mt-1 ${SMALL}`}>{tr("Other contacts with this customer since the invoice, not shown: {count}", { count: view.moreTalks })}</p>}
      </section>
    </>
  );
}

function Written({ s }: { s: Summary }) {
  const list = (title: string, rows: string[]) => rows.length > 0 && (
    <div><h6 className={HEAD}>{tr(title)}</h6><ul className={`mt-1 list-disc space-y-1 ps-4 ${SMALL}`}>{rows.map((r, i) => <li key={i}>{r}</li>)}</ul></div>
  );
  return (
    <div className="space-y-3 rounded-lg border border-cyan-200 bg-cyan-50/40 p-3 dark:border-cyan-900 dark:bg-cyan-950/20" data-dispute-summary dir={s.language === "ar" ? "rtl" : "ltr"}>
      <div><h6 className={HEAD}>{tr("What the customer questions")}</h6><p className={`mt-1 ${SMALL}`}>{s.dispute || tr("The records don't say.")}</p></div>
      <p className="text-sm leading-relaxed text-slate-800 dark:text-gray-100">{s.story}</p>
      {list("Supports the invoice", s.ours)}
      {list("Supports the customer", s.theirs)}
      {list("Find out first", s.missing)}
      {s.next && <div><h6 className={HEAD}>{tr("Next step")}</h6><p className={`mt-1 ${SMALL}`}>{s.next}</p></div>}
      {s.check.length > 0 && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          {tr("These numbers are not in the records, so check them: {numbers}", { numbers: s.check.join(", ") })}
        </p>
      )}
      <p className="text-xs text-slate-500 dark:text-gray-400">{tr("Written by AI from the facts above; who is right is for you to decide.")}</p>
    </div>
  );
}

export const useDisputeOn = () => !!useCheck<{ on: boolean }>(API)?.on;

/** The summary of one invoice, by id or by the number as printed; it is read when this is shown. */
export function DisputeBox({ invoiceId, number, named = true, onClose }: { invoiceId?: number; number?: string; named?: boolean; onClose?: () => void }) {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reading, setReading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [writing, setWriting] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setReading(true);
    setError(null);
    axios.get<View>(invoiceId ? `${API}/${invoiceId}` : `${API}/by-number`, { params: invoiceId ? undefined : { number } })
      .then((r) => { if (current) setView(r.data); })
      .catch((e) => { if (current) setError(tr(apiError(e, "The summary could not be read").replace(/^number: /, ""))); })
      .finally(() => { if (current) setReading(false); });
    return () => { current = false; };
  }, [invoiceId, number, attempt]);

  const write = async () => {
    if (!view) return;
    setWriting(true);
    setRefused(null);
    try {
      // It changes nothing, so no "saved" message
      setSummary((await axios.post<Summary>(`${API}/${view.invoiceId}/summary`, null, { params: { language: language() }, quiet: true } as object)).data);
    } catch (e) {
      setRefused(apiError(e, tr("The summary couldn't be written")));
    } finally {
      setWriting(false);
    }
  };

  const again = <button type="button" className="font-semibold underline" disabled={reading} onClick={() => setAttempt((n) => n + 1)}>{tr("Try again")}</button>;
  const amounts = view && { open: formatMoney(view.balance, view.currency ?? undefined), total: formatMoney(view.total, view.currency ?? undefined), days: view.daysLate };
  return (
    <div className="mt-3 space-y-3" data-dispute-box>
      {(named || onClose) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-sm font-semibold text-slate-800 dark:text-white">
            {named && view && <><bdi>{view.number}</bdi>{view.customerName && <> · <bdi>{view.customerName}</bdi></>}</>}
          </p>
          {onClose && <button type="button" className={BUTTON} onClick={onClose}>{tr("Hide")}</button>}
        </div>
      )}
      {reading && !view && <p className={`flex items-center gap-2 ${SMALL}`}><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />{tr("Reading the records…")}</p>}
      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error} {again}</p>}
      {view && amounts && (
        <>
          <p className="text-sm text-slate-800 dark:text-gray-100">
            {Number(view.balance) <= 0 ? tr("Nothing is open on this invoice any more.")
              : view.daysLate > 0 ? tr("{open} of {total} is open, {days} days past due.", amounts) : tr("{open} of {total} is open, not due yet.", amounts)}
          </p>
          <Words view={view} />
          {view.hidden.length > 0 && <p className={SMALL}>{tr("You can't open: {parts}. Someone who can may see more.", { parts: parts(view.hidden) })}</p>}
          {view.unread.length > 0 && (
            <p role="alert" className="text-xs text-amber-800 dark:text-amber-300">
              {tr("Couldn't be read just now: {parts}. Nothing above speaks for or against these.", { parts: parts(view.unread) })} {again}
            </p>
          )}
          {summary && <Written s={summary} />}
          {view.ai && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={BUTTON} disabled={writing} onClick={() => void write()}>
                {writing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
                {writing ? tr("Writing…") : summary ? tr("Write it again") : tr("Write it up with AI")}
              </button>
              <span className="min-w-0 flex-1 basis-60 text-xs text-slate-500 dark:text-gray-400">{tr("Sends the facts above to the AI. Phone numbers and email addresses are taken out; names written inside messages and notes are not. Uses one of the company's AI uses.")}</span>
            </div>
          )}
          {refused && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{refused}</p>}
        </>
      )}
    </div>
  );
}

function OnInvoice({ invoiceId }: { invoiceId: number }) {
  const on = useDisputeOn();
  const [open, setOpen] = useState(false);
  if (!on) return null;
  return (
    <section className="rounded-xl border border-slate-200 p-3 dark:border-gray-700" data-invoice-dispute>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-gray-100"><Scale className="h-4 w-4 text-cyan-600" aria-hidden="true" />{tr("Dispute summary")}</h5>
          <p className={SMALL}>{tr("If the customer questions this invoice: what is on file about it, for and against.")}</p>
        </div>
        <button type="button" className={BUTTON} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? tr("Hide") : tr("Show what is on file")}</button>
      </div>
      {open && <DisputeBox invoiceId={invoiceId} named={false} />}
    </section>
  );
}

/** In the invoice's own window. */
export function InvoiceDispute({ invoiceId, status }: { invoiceId: number; status: string }) {
  if (["DRAFT", "CANCELLED", "VOID"].includes(status)) return null;
  // Another invoice starts closed
  return <OnInvoice key={invoiceId} invoiceId={invoiceId} />;
}

/** The card on Collections: type an invoice number. */
export default function DisputeFinder() {
  const on = useDisputeOn();
  const [typed, setTyped] = useState("");
  const [number, setNumber] = useState<string | null>(null);
  if (!on) return null;
  return (
    <section className={`${CARD} p-4`} data-smart-check="dispute-summary" aria-label={tr("Dispute summary")}>
      <h2 className={CARD_TITLE}>{tr("Dispute summary")}</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{tr("Everything about one invoice in one place, for whoever settles a disagreement about it.")}</p>
      <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setNumber(typed.trim() || null); }}>
        <div className="min-w-[12rem] flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300" htmlFor="ds-number">{tr("Invoice number")}</label>
          <input id="ds-number" className={INPUT} dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </div>
        <button type="submit" className={PRIMARY_BUTTON} disabled={!typed.trim()}>{tr("Show the summary")}</button>
      </form>
      {number && <DisputeBox key={number} number={number} onClose={() => setNumber(null)} />}
    </section>
  );
}