import { useEffect, useState } from "react";
import axios from "axios";
import { TruckIcon } from "@heroicons/react/24/outline";
import { formatDate } from "../company/format";
import { language, t } from "../i18n/i18n";
import { MESSAGES_API, MessageRecord } from "./messagesApi";

/**
 * In a customer's WhatsApp or email conversation: where their order is, when they ask (smart check
 * delivery.where-is-my-order). It writes the reply into the answer box; a person reads and sends it.
 */

interface Item {
  number: string; reference: string | null; delivery: string | null; state: "ON_THE_WAY" | "PLANNED" | "OVERDUE" | "PREPARING" | "DELIVERED" | "RETURNED";
  day: string | null; windowFrom: string | null; windowTo: string | null; expected: string | null; stopsBefore: number | null; endedAt: string | null; partly: boolean;
}
interface View { on: boolean; asked: boolean; to: string | null; notFound: boolean; timesRead: boolean; orders: Item[]; reply: string }

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "They ask where their order is": "يسألون أين طلبهم",
  "On the way": "في الطريق",
  "On the way, about {time}": "في الطريق، نحو الساعة {time}",
  "stops before it: {n}": "محطات قبله: {n}",
  "Planned for {day}": "مخطط ليوم {day}",
  "Late: the time planned has passed": "متأخر: مضى الموعد المخطط",
  "Being prepared, no delivery day yet": "قيد التجهيز، ولا يوم توصيل بعد",
  "Recorded as delivered {day}": "مسجل أنه سُلّم {day}",
  "Recorded as delivered": "مسجل أنه سُلّم",
  "Came back undelivered": "عاد دون تسليم",
  "the rest of it": "بقيته",
  "Write the reply": "اكتب الرد",
  "Read it before you send.": "اقرأه قبل الإرسال.",
  "They name an order number that isn't among this customer's open or recent orders. Check it before you answer.": "ذكروا رقم طلب ليس ضمن طلبات هذا العميل المفتوحة أو الحديثة. تحقق منه قبل الرد.",
  "This customer has no open or recent orders.": "ليس لهذا العميل طلبات مفتوحة أو حديثة.",
  "Check with the driver or the warehouse first.": "تحقق أولًا مع السائق أو المستودع.",
  "Delivery times couldn't be read, so only the dates on the orders are used.": "تعذّرت قراءة مواعيد التوصيل، لذلك استُخدمت تواريخ الطلبات فقط.",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const isolated = (text: string) => `\u2068${text}\u2069`;
const clock = (at: string) => isolated(at.slice(11, 16));

const standing = (i: Item) => {
  switch (i.state) {
    case "ON_THE_WAY":
      return [i.expected ? tr("On the way, about {time}", { time: clock(i.expected) }) : tr("On the way"), i.stopsBefore ? tr("stops before it: {n}", { n: i.stopsBefore }) : ""].filter(Boolean).join(" · ");
    case "PLANNED": {
      const time = i.windowTo ? [i.windowFrom, i.windowTo].filter(Boolean).map((w) => String(w).slice(0, 5)).join("–") : i.expected?.slice(11, 16);
      return tr("Planned for {day}", { day: isolated([i.day ? formatDate(i.day) : "", time].filter(Boolean).join(" ")) });
    }
    case "OVERDUE": return tr("Late: the time planned has passed");
    case "DELIVERED": return i.endedAt ? tr("Recorded as delivered {day}", { day: isolated(`${formatDate(i.endedAt.slice(0, 10))} ${i.endedAt.slice(11, 16)}`) }) : tr("Recorded as delivered");
    case "RETURNED": return tr("Came back undelivered");
    default: return tr("Being prepared, no delivery day yet");
  }
};

/** version: changes when they write or are answered, so it is asked again. onReply gets the text for the answer box and, on WhatsApp, their number. */
export default function WhereIsMyOrder({ record, id, messageId, version, text, disabled, onReply }: {
  record: MessageRecord; id: number; messageId?: number; version: string | number; text: string; disabled?: boolean; onReply: (text: string, to: string | null) => void;
}) {
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    let live = true;
    axios.get<View>(`${MESSAGES_API}/${record.toLowerCase()}/${id}/where-is-my-order`, { params: { messageId }, quiet: true } as object)
      .then((r) => { if (live) setView(r.data?.on && r.data.asked && Array.isArray(r.data.orders) ? r.data : null); })
      .catch(() => { if (live) setView(null); });
    return () => { live = false; };
  }, [record, id, messageId, version]);
  if (!view) return null;

  const check = view.orders.some((i) => i.state === "OVERDUE" || i.state === "DELIVERED");
  // What was typed stays: the reply goes below it
  const write = () => onReply(text.trim() ? `${text.trimEnd()}\n\n${view.reply}` : view.reply, view.to);
  return (
    <div data-smart-check="delivery.where-is-my-order" className="space-y-1 rounded-lg bg-cyan-50 px-2.5 py-1.5 text-xs text-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-100">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 font-semibold"><TruckIcon className="h-3.5 w-3.5" />{tr("They ask where their order is")}</span>
        {view.reply && (
          <button type="button" data-write-where disabled={disabled || text.includes(view.reply)} onClick={write}
            className="ms-auto font-semibold text-cyan-700 hover:underline disabled:opacity-50 dark:text-cyan-300">{tr("Write the reply")}</button>
        )}
      </div>
      {view.orders.map((i) => (
        <p key={`${i.number}|${i.delivery ?? ""}`}><bdi className="font-medium">{i.number}</bdi>{i.partly ? ` (${tr("the rest of it")})` : ""} · {standing(i)}</p>
      ))}
      {view.orders.length === 0 && !view.notFound && <p>{tr("This customer has no open or recent orders.")}</p>}
      {view.notFound && <p className="font-medium text-amber-800 dark:text-amber-300">{tr("They name an order number that isn't among this customer's open or recent orders. Check it before you answer.")}</p>}
      {check && view.reply && <p className="font-medium text-amber-800 dark:text-amber-300">{tr("Check with the driver or the warehouse first.")}</p>}
      {!view.timesRead && <p>{tr("Delivery times couldn't be read, so only the dates on the orders are used.")}</p>}
      {view.reply && text.includes(view.reply) && <p>{tr("Read it before you send.")}</p>}
    </div>
  );
}
