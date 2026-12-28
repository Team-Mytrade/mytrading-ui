import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { BookOpenIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { Notice, PHONE_PLAIN, Sheet } from "../components/phone/PhoneUi";
import { formatDate, formatDateTime, formatMoney, formatTime } from "../company/format";
import { language, t } from "../i18n/i18n";
import { HEALTH_STATUSES } from "../pages/CRM/healthShared";
import { useCheck } from "./SmartCheckPanels";

/**
 * Smart check crm.meeting-brief: one page about a customer before a call or visit, with what to raise first. On the customer
 * page, on visits and on My day. The CRM says which rule fired and with what figures; the wording is here, in both languages.
 */

type Params = Record<string, string | number>;
interface Point { code: string; tone: "HIGH" | "MEDIUM" | "GOOD"; params: Params }
interface Visit { day: string; rep: string | null; text: string | null }
interface View {
  on: boolean; customerId: number; name: string; code: string | null; at: string; points: Point[];
  buying: { status: string; lastPurchase: string | null; daysSince: number | null; buyingDays12m: number; usualGapDays: number | null; nextOrderDue: string | null; changePct: number | null } | null;
  money: { known: boolean; shown: boolean; overdue: number | null; overdueInvoices: number; oldestDays: number; moreInvoices: number;
    invoices: { number: string; due: string | null; currency: string | null; balance: number; daysLate: number }[] } | null;
  orders: { number: string; reference: string | null; state: string; day: string | null; from: string | null; to: string | null; partly: boolean }[]; moreOrders: number;
  tickets: { id: number; number: string; subject: string; priority: string; waiting: boolean }[]; moreTickets: number;
  deals: { id: number; name: string; stage: string; amount: number | null; currency: string | null; closes: string | null; quote: string | null }[]; moreDeals: number;
  tasks: { id: number; title: string; type: string; at: string | null; late: boolean }[]; moreTasks: number;
  people: { name: string; title: string | null; role: string | null; primary: boolean }[];
  talks: { type: string; at: string; subject: string | null; text: string | null }[];
  nextVisit: Visit | null; lastVisit: Visit | null; hidden: string[]; unread: string[];
}

const API = "/v1/api/crm/meeting-brief";

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Meeting brief": "موجز الاجتماع",
  "Prepare": "استعد",
  "Preparing…": "جارٍ التحضير…",
  "The brief could not be read.": "تعذرت قراءة الموجز.",
  "Try again": "حاول مرة أخرى",
  "This check is switched off for your company.": "هذا الفحص مطفأ لشركتك.",
  "Print": "طباعة",
  "As of {time}": "حتى {time}",
  "What to raise": "ما يجب طرحه",
  "Nothing pressing: a good moment to ask what they need next.": "لا شيء عاجل: وقت مناسب لسؤالهم عمّا يحتاجونه لاحقًا.",
  "Raise it": "اطرحه",
  "Worth raising": "يستحق الطرح",
  "Good news": "خبر جيد",
  "1 invoice is late, by {days} days": "فاتورة واحدة متأخرة منذ {days} يومًا",
  "{count} invoices are late, the oldest by {days} days": "الفواتير المتأخرة: {count}، وأقدمها منذ {days} يومًا",
  "{amount} in all": "المجموع {amount}",
  "They promised to pay by {date}, and money is still late. Ask what happened.": "وعدوا بالدفع قبل {date}، وما زال هناك مبلغ متأخر. اسأل عمّا حدث.",
  "They promised to pay {amount} by {date}, and money is still late. Ask what happened.": "وعدوا بدفع {amount} قبل {date}، وما زال هناك مبلغ متأخر. اسأل عمّا حدث.",
  "They promised to pay by {date}. Confirm it.": "وعدوا بالدفع قبل {date}. أكّد ذلك.",
  "They promised to pay {amount} by {date}. Confirm it.": "وعدوا بدفع {amount} قبل {date}. أكّد ذلك.",
  "They are over their credit limit: agree on a payment before a new order.": "تجاوزوا حد الائتمان: اتفق على دفعة قبل أي طلب جديد.",
  "They wait for our answer on ticket {number}: {subject}": "ينتظرون ردنا على التذكرة {number}: {subject}",
  "Urgent ticket {number} is open: {subject}": "التذكرة العاجلة {number} مفتوحة: {subject}",
  "Ticket {number} is open: {subject}": "التذكرة {number} مفتوحة: {subject}",
  "Order {number} is late: it was due on {date}. Say when it comes.": "الطلب {number} متأخر: كان موعده {date}. أخبرهم متى يصل.",
  "Order {number} is late. Say when it comes.": "الطلب {number} متأخر. أخبرهم متى يصل.",
  "{count} orders late": "الطلبات المتأخرة: {count}",
  "Order {number} is on its way.": "الطلب {number} في الطريق.",
  "Order {number} is planned for {date}.": "الطلب {number} مخطط له في {date}.",
  "Still to do for them: {task} (was due {date})": "ما زال علينا لهم: {task} (كان موعده {date})",
  "Last visit, on {date}: {outcome}": "الزيارة السابقة، في {date}: {outcome}",
  "The deal \"{deal}\" should have closed on {date}. Ask where it stands.": "كان يجب إغلاق الصفقة \"{deal}\" في {date}. اسأل عن وضعها.",
  "They have our quotation {quote} for \"{deal}\". Ask for their answer.": "لديهم عرض السعر {quote} لصفقة \"{deal}\". اطلب ردهم.",
  "The deal \"{deal}\" is open. Agree on the next step.": "الصفقة \"{deal}\" مفتوحة. اتفق على الخطوة التالية.",
  "{count} open deals": "الصفقات المفتوحة: {count}",
  "They bought {pct}% less in the last 90 days than in the 90 before. Ask why.": "اشتروا أقل بنسبة {pct}% في آخر 90 يومًا مقارنة بالـ90 التي قبلها. اسأل عن السبب.",
  "They have bought nothing for {days} days. Ask what changed.": "لم يشتروا شيئًا منذ {days} يومًا. اسأل عمّا تغيّر.",
  "They usually order every {gap} days; the last was {days} days ago. Offer to take the next order.": "يطلبون عادةً كل {gap} يومًا، وآخر طلب كان قبل {days} يومًا. اعرض تسجيل الطلب التالي.",
  "They bought {pct}% more in the last 90 days than in the 90 before. Thank them.": "اشتروا أكثر بنسبة {pct}% في آخر 90 يومًا مقارنة بالـ90 التي قبلها. اشكرهم.",
  "They are a new customer: ask how the first orders went.": "عميل جديد: اسأل كيف سارت الطلبات الأولى.",
  "No contact is noted for {days} days.": "لا يوجد تواصل مسجل منذ {days} يومًا.",
  "Money": "المبالغ",
  "Late in all: {amount}": "إجمالي المتأخر: {amount}",
  "Late invoices: {count}, the oldest by {days} days.": "الفواتير المتأخرة: {count}، وأقدمها منذ {days} يومًا.",
  "Nothing is late.": "لا شيء متأخر.",
  "No open invoices.": "لا توجد فواتير مفتوحة.",
  "Invoices are shown to finance only.": "الفواتير تظهر للمالية فقط.",
  "due {date}": "تستحق في {date}",
  "{days} days late": "متأخرة {days} يومًا",
  "Open orders": "الطلبات المفتوحة",
  "No open orders.": "لا توجد طلبات مفتوحة.",
  "You need the right to see sales for this part.": "تحتاج إلى صلاحية عرض المبيعات لهذا الجزء.",
  "On its way": "في الطريق",
  "Planned": "مخطط",
  "Late": "متأخر",
  "Being prepared": "قيد التحضير",
  "partly delivered": "سُلّم جزئيًا",
  "Open tickets": "التذاكر المفتوحة",
  "No open tickets.": "لا توجد تذاكر مفتوحة.",
  "waiting for our answer": "بانتظار ردنا",
  "Open deals": "الصفقات المفتوحة",
  "No open deals.": "لا توجد صفقات مفتوحة.",
  "Prospecting": "استكشاف",
  "Qualified": "مؤهلة",
  "Negotiation": "تفاوض",
  "closes {date}": "تُغلق في {date}",
  "quotation {number}": "عرض السعر {number}",
  "Still to do": "ما زال مطلوبًا",
  "No open tasks.": "لا توجد مهام مفتوحة.",
  "How they buy": "كيف يشترون",
  "Last bought {date} ({days} days ago)": "آخر شراء في {date} (قبل {days} يومًا)",
  "Usually every {days} days": "عادةً كل {days} يومًا",
  "Next order due about {date}": "الطلب التالي متوقع نحو {date}",
  "Bought on {count} days in the last 12 months": "اشتروا في {count} يومًا خلال آخر 12 شهرًا",
  "Who to ask for": "من تسأل عنه",
  "Main contact": "جهة الاتصال الرئيسية",
  "Decision maker": "صاحب القرار",
  "Influencer": "مؤثر",
  "Buyer": "المشتري",
  "User": "مستخدم",
  "Last contacts": "آخر التواصل",
  "Nothing noted yet.": "لا شيء مسجل بعد.",
  "Visits": "الزيارات",
  "Next: {date}": "القادمة: {date}",
  "Last: {date}": "السابقة: {date}",
  "and {count} more": "و{count} أخرى",
  "Could not be read just now: {parts}. Don't take it that there is nothing.": "تعذرت القراءة الآن: {parts}. لا تفترض أنه لا يوجد شيء.",
  "how they buy": "كيف يشترون",
  "money": "المبالغ",
  "orders": "الطلبات",
  "what the CRM holds": "بيانات إدارة العملاء",
  "Call": "مكالمة", "Meeting": "اجتماع", "Email": "بريد إلكتروني", "Task": "مهمة", "Chat": "محادثة", "Video call": "مكالمة فيديو", "Social media": "وسائل التواصل", "Other": "أخرى",
  "Low": "منخفضة", "Medium": "متوسطة", "High": "عالية", "Urgent": "عاجلة",
};
const tr = (text: string, vars?: Params) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  // Each value on its own (U+2068…U+2069), or an English subject after a number turns the line round
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? `\u2068${vars[k]}\u2069` : m)) : own;
};

const KIND: Record<string, string> = { CALL: "Call", MEETING: "Meeting", EMAIL: "Email", TASK: "Task", CHAT: "Chat", SMS: "SMS", VIDEO_CALL: "Video call", SOCIAL_MEDIA: "Social media", WHATSAPP: "WhatsApp", OTHER: "Other" };
const PRIORITY: Record<string, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent" };
const STAGE: Record<string, string> = { PROSPECTING: "Prospecting", QUALIFIED: "Qualified", NEGOTIATION: "Negotiation" };
const ROLE: Record<string, string> = { DECISION_MAKER: "Decision maker", INFLUENCER: "Influencer", BUYER: "Buyer", USER: "User" };
const STATE: Record<string, string> = { ON_THE_WAY: "On its way", PLANNED: "Planned", OVERDUE: "Late", PREPARING: "Being prepared", RETURNED: "Returned" };
const PART: Record<string, string> = { BUYING: "how they buy", MONEY: "money", ORDERS: "orders", CRM: "what the CRM holds" };
const TONE: Record<Point["tone"], { label: string; dot: string }> = {
  HIGH: { label: "Raise it", dot: "bg-rose-500" }, MEDIUM: { label: "Worth raising", dot: "bg-amber-500" }, GOOD: { label: "Good news", dot: "bg-emerald-500" },
};

/** A point in words. */
function wording({ code, params: p }: Point): string {
  const date = p.date ? formatDate(p.date) : "";
  const amount = p.amount != null ? formatMoney(Number(p.amount)) : "";
  const more = (text: string) => (Number(p.count) > 1 ? ` (${tr(text, { count: text === "and {count} more" ? Number(p.count) - 1 : p.count })})` : "");
  switch (code) {
    case "OVERDUE": return tr(Number(p.count) === 1 ? "1 invoice is late, by {days} days" : "{count} invoices are late, the oldest by {days} days", p) + (amount ? ` · ${tr("{amount} in all", { amount })}` : "");
    case "PROMISE_PASSED": return tr(amount ? "They promised to pay {amount} by {date}, and money is still late. Ask what happened." : "They promised to pay by {date}, and money is still late. Ask what happened.", { date, amount });
    case "PROMISE_DUE": return tr(amount ? "They promised to pay {amount} by {date}. Confirm it." : "They promised to pay by {date}. Confirm it.", { date, amount });
    case "OVER_LIMIT": return tr("They are over their credit limit: agree on a payment before a new order.");
    case "TICKET_WAITING": return tr("They wait for our answer on ticket {number}: {subject}", p) + more("and {count} more");
    case "TICKET_URGENT": return tr("Urgent ticket {number} is open: {subject}", p) + more("and {count} more");
    case "TICKET_OPEN": return tr("Ticket {number} is open: {subject}", p) + more("and {count} more");
    case "ORDER_LATE": return tr(date ? "Order {number} is late: it was due on {date}. Say when it comes." : "Order {number} is late. Say when it comes.", { ...p, date }) + more("{count} orders late");
    case "ORDER_COMING": return tr("Order {number} is on its way.", p);
    case "ORDER_PLANNED": return tr("Order {number} is planned for {date}.", { ...p, date });
    case "TASK_LATE": return tr("Still to do for them: {task} (was due {date})", { ...p, date: formatDate(p.at) });
    case "AGREED": return tr("Last visit, on {date}: {outcome}", { ...p, date });
    case "DEAL_PASSED": return tr("The deal \"{deal}\" should have closed on {date}. Ask where it stands.", { ...p, date }) + more("{count} open deals");
    case "DEAL_QUOTED": return tr("They have our quotation {quote} for \"{deal}\". Ask for their answer.", p) + more("{count} open deals");
    case "DEAL_OPEN": return tr("The deal \"{deal}\" is open. Agree on the next step.", p) + more("{count} open deals");
    case "BUYING_LESS": return tr("They bought {pct}% less in the last 90 days than in the 90 before. Ask why.", p);
    case "BUYING_MORE": return tr("They bought {pct}% more in the last 90 days than in the 90 before. Thank them.", p);
    case "LAPSED": return tr("They have bought nothing for {days} days. Ask what changed.", p);
    case "REORDER": return tr("They usually order every {gap} days; the last was {days} days ago. Offer to take the next order.", p);
    case "NEW_CUSTOMER": return tr("They are a new customer: ask how the first orders went.");
    case "QUIET": return tr("No contact is noted for {days} days.", p);
    default: return code;
  }
}

const SMALL = "text-xs text-slate-500 dark:text-gray-400";
function Part({ title, name, children }: { title: string; name: string; children: React.ReactNode }) {
  return (
    <section data-brief-part={name} className="border-t border-slate-100 pt-3 dark:border-gray-800">
      <h3 className="text-xs font-semibold text-slate-500 dark:text-gray-400">{tr(title)}</h3>
      {children}
    </section>
  );
}
function Rows({ rows, more = 0, empty }: { rows: { key: string; text: string; note?: string; late?: boolean }[]; more?: number; empty: string }) {
  if (!rows.length) return <p className={SMALL}>{tr(empty)}</p>;
  return (
    <ul className="mt-1 space-y-1">
      {rows.map((r) => (
        <li key={r.key} className="break-words text-sm">
          <bdi>{r.text}</bdi>{r.note && <span className={r.late ? "text-xs font-medium text-rose-700 dark:text-rose-300" : SMALL}> · {r.note}</span>}
        </li>
      ))}
      {more > 0 && <li className={SMALL}>{tr("and {count} more", { count: more })}</li>}
    </ul>
  );
}
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

function Page({ v }: { v: View }) {
  const b = v.buying;
  const m = v.money;
  const crm = !v.unread.includes("CRM"); // what couldn't be read is said above, not shown as empty
  return (
    <div className="space-y-3">
      <p className={SMALL}>{join(v.code, tr("As of {time}", { time: formatDateTime(v.at) }))}</p>
      {v.unread.length > 0 && <Notice tone="amber">{tr("Could not be read just now: {parts}. Don't take it that there is nothing.", { parts: v.unread.map((x) => tr(PART[x] ?? x)).join(language() === "ar" ? "، " : ", ") })}</Notice>}
      {(v.points.length > 0 || !v.unread.length) && <section data-brief-part="points">
        <h3 className="text-sm font-semibold">{tr("What to raise")}</h3>
        {v.points.length === 0 && <p className={SMALL}>{tr("Nothing pressing: a good moment to ask what they need next.")}</p>}
        <ul className="mt-1 space-y-1.5">
          {v.points.map((p) => (
            <li key={p.code} data-brief-point={p.code} className="flex gap-2 text-sm">
              <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[p.tone].dot}`} />
              <span className="min-w-0 break-words"><span className="font-medium">{tr(TONE[p.tone].label)}:</span> {wording(p)}</span>
            </li>
          ))}
        </ul>
      </section>}
      {(v.nextVisit || v.lastVisit) && (
        <Part title="Visits" name="visits">
          <Rows empty="Nothing noted yet." rows={[
            ...(v.nextVisit ? [{ key: "next", text: tr("Next: {date}", { date: formatDate(v.nextVisit.day) }), note: join(v.nextVisit.rep, v.nextVisit.text) }] : []),
            ...(v.lastVisit ? [{ key: "last", text: tr("Last: {date}", { date: formatDate(v.lastVisit.day) }), note: join(v.lastVisit.rep, v.lastVisit.text) }] : []),
          ]} />
        </Part>
      )}
      {v.people.length > 0 && (
        <Part title="Who to ask for" name="people">
          <Rows empty="Nothing noted yet." rows={v.people.map((p, i) => ({ key: String(i), text: p.name, note: join(p.title, p.role && tr(ROLE[p.role] ?? p.role), p.primary && tr("Main contact")) }))} />
        </Part>
      )}
      {m?.known && (
        <Part title="Money" name="money">
          <p className={m.overdueInvoices ? "text-xs font-medium text-rose-700 dark:text-rose-300" : SMALL}>
            {m.overdueInvoices ? join(tr("Late invoices: {count}, the oldest by {days} days.", { count: m.overdueInvoices, days: m.oldestDays }), m.overdue != null && tr("Late in all: {amount}", { amount: formatMoney(m.overdue) })) : tr("Nothing is late.")}
          </p>
          {m.shown ? (
            <Rows empty="No open invoices." more={m.moreInvoices} rows={m.invoices.map((i) => ({
              key: i.number, text: `${i.number} · ${formatMoney(i.balance, i.currency ?? undefined)}`, late: i.daysLate > 0,
              note: i.daysLate > 0 ? tr("{days} days late", { days: i.daysLate }) : i.due ? tr("due {date}", { date: formatDate(i.due) }) : undefined,
            }))} />
          ) : <p className={SMALL}>{tr("Invoices are shown to finance only.")}</p>}
        </Part>
      )}
      {!v.unread.includes("ORDERS") && (
        <Part title="Open orders" name="orders">
          {v.hidden.includes("ORDERS") ? <p className={SMALL}>{tr("You need the right to see sales for this part.")}</p> : (
            <Rows empty="No open orders." more={v.moreOrders} rows={v.orders.map((o, i) => ({
              key: `${o.number}-${i}`, text: join(o.number, o.reference), late: o.state === "OVERDUE",
              note: join(tr(STATE[o.state] ?? o.state), o.day && formatDate(o.day), o.from && o.to && `${formatTime(o.from)}–${formatTime(o.to)}`, o.partly && tr("partly delivered")),
            }))} />
          )}
        </Part>
      )}
      {crm && (
        <>
          <Part title="Open tickets" name="tickets">
            <Rows empty="No open tickets." more={v.moreTickets} rows={v.tickets.map((x) => ({ key: x.number, text: `${x.number} · ${x.subject}`, note: join(tr(PRIORITY[x.priority] ?? x.priority), x.waiting && tr("waiting for our answer")), late: x.waiting }))} />
          </Part>
          <Part title="Open deals" name="deals">
            <Rows empty="No open deals." more={v.moreDeals} rows={v.deals.map((d) => ({
              key: String(d.id), text: d.name,
              note: join(tr(STAGE[d.stage] ?? d.stage), d.amount != null && formatMoney(d.amount, d.currency ?? undefined), d.closes && tr("closes {date}", { date: formatDate(d.closes) }), d.quote && tr("quotation {number}", { number: d.quote })),
            }))} />
          </Part>
          <Part title="Still to do" name="tasks">
            <Rows empty="No open tasks." more={v.moreTasks} rows={v.tasks.map((x) => ({ key: String(x.id), text: x.title, note: join(tr(KIND[x.type] ?? x.type), x.at && formatDateTime(x.at), x.late && tr("Late")), late: x.late }))} />
          </Part>
        </>
      )}
      {b && (
        <Part title="How they buy" name="buying">
          <p className="mt-1 text-sm">{t(HEALTH_STATUSES[b.status]?.label ?? b.status)}</p>
          <p className={SMALL}>{join(
            b.lastPurchase && tr("Last bought {date} ({days} days ago)", { date: formatDate(b.lastPurchase), days: b.daysSince ?? 0 }),
            b.usualGapDays != null && tr("Usually every {days} days", { days: b.usualGapDays }),
            b.nextOrderDue && tr("Next order due about {date}", { date: formatDate(b.nextOrderDue) }),
            b.buyingDays12m > 0 && tr("Bought on {count} days in the last 12 months", { count: b.buyingDays12m }),
          )}</p>
        </Part>
      )}
      {crm && (
        <Part title="Last contacts" name="talks">
          <Rows empty="Nothing noted yet." rows={v.talks.map((x, i) => ({ key: String(i), text: join(formatDate(x.at), tr(KIND[x.type] ?? x.type), x.subject), note: x.text ?? undefined }))} />
        </Part>
      )}
    </div>
  );
}

/** The page alone, in a frame of its own: the screen around it stays off the paper. */
function print(title: string, html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const page = frame.contentWindow;
  if (!doc || !page) return frame.remove();
  doc.documentElement.lang = language();
  doc.documentElement.dir = language() === "ar" ? "rtl" : "ltr";
  doc.title = title;
  const style = doc.createElement("style");
  style.textContent = "@page{size:A4;margin:14mm}body{font:12px/1.4 'Segoe UI',Tahoma,Arial,sans-serif;color:#111}h1{font-size:18px;margin:0}h3{font-size:12px;margin:9px 0 2px;border-bottom:1px solid #ccc}p{margin:2px 0}ul{margin:2px 0;padding-inline-start:16px}li{margin:1px 0;break-inside:avoid}";
  doc.head.appendChild(style);
  const heading = doc.createElement("h1");
  heading.textContent = title;
  doc.body.innerHTML = html; // made by React above, so already escaped
  doc.body.prepend(heading);
  page.onafterprint = () => frame.remove();
  page.focus();
  page.print();
}

function Brief({ customerId, name, onClose }: { customerId: number; name?: string | null; onClose: () => void }) {
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let current = true;
    setFailed(false);
    axios.get<View>(`${API}/${customerId}`).then((r) => { if (current) setView(r.data); }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [customerId, asked]);
  const title = `${tr("Meeting brief")}: ${view?.name || name || ""}`;
  return (
    <Sheet title={title} onClose={onClose}>
      <div data-smart-check="meeting-brief">
        {failed && <Notice tone="red">{tr("The brief could not be read.")} <button type="button" className="font-semibold underline" onClick={() => setAsked((n) => n + 1)}>{tr("Try again")}</button></Notice>}
        {!view && !failed && <p role="status" className={`${SMALL} py-6`}>{tr("Preparing…")}</p>}
        {view && !view.on && <Notice tone="slate">{tr("This check is switched off for your company.")}</Notice>}
        {view?.on && (
          <>
            <div ref={page}><Page v={view} /></div>
            <button type="button" className={`${PHONE_PLAIN} mt-4`} onClick={() => print(title, page.current?.innerHTML ?? "")}><PrinterIcon className="h-5 w-5" /> {tr("Print")}</button>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** Whether the company uses the brief: asked once for a page, not for each of its rows. */
export const useBriefOn = () => !!useCheck<{ on: boolean }>(API)?.on;

/** variant link: beside a visit; button: on the customer page. Shown only when the check is on (useBriefOn). */
export default function MeetingBriefButton({ customerId, name, variant = "button" }: { customerId: number; name?: string | null; variant?: "button" | "link" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-meeting-brief aria-label={`${tr("Meeting brief")}${name ? `: ${name}` : ""}`} onClick={() => setOpen(true)}
        className={variant === "link" ? "inline-flex shrink-0 items-center justify-center gap-1 text-sm font-semibold text-cyan-700 dark:text-cyan-300"
          : "inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-cyan-900 dark:bg-gray-900 dark:text-cyan-300"}>
        <BookOpenIcon className={variant === "link" ? "h-4 w-4" : "h-3.5 w-3.5"} />{tr(variant === "link" ? "Prepare" : "Meeting brief")}
      </button>
      {open && <Brief customerId={customerId} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

/** On the customer page: asks for itself. */
export function CustomerBrief({ customerId, name }: { customerId: number; name?: string | null }) {
  return useBriefOn() ? <MeetingBriefButton customerId={customerId} name={name} /> : null;
}