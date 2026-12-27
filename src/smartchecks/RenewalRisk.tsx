import { useEffect, useState } from "react";
import axios from "axios";
import { FoldBox, Name, NOTE, WARN } from "./FoldBox";
import { formatDate, formatMoney } from "../company/format";
import { language, t } from "../i18n/i18n";

/**
 * CRM → Maintenance Contracts: contracts that will probably not be renewed, why, and a renewal offer to copy (smart check
 * service.amc-renewal). The offer is only text: nothing is sent.
 */

interface Sign { code: string; n: number | null; days: number | null; like: number | null; likeKept: number | null }
interface Item {
  id: number; contractNumber: string; name: string; customerId: number; customerName: string | null; endDate: string; daysLeft: number; ownerName: string | null;
  value: number | null; level: "HIGH" | "SOME"; signs: Sign[]; visits: number; jobs: number; nextStart: string; nextEnd: string; language: string | null;
}
interface View { on: boolean; days: number; ending: number; ended: number; kept: number; paymentsRead: boolean; contracts: Item[] }

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "May not be renewed": "قد لا تُجدَّد",
  "No contract ends within {d} days.": "لا ينتهي أي عقد خلال {d} يومًا.",
  "Contracts ending within {d} days: {n}. None shows a sign that it won't be renewed.": "العقود التي تنتهي خلال {d} يومًا: {n}. ولا تظهر على أي منها علامة على عدم التجديد.",
  "Contracts ending within {d} days: {n}. With signs that they may not be renewed: {m}": "العقود التي تنتهي خلال {d} يومًا: {n}. وعليها علامات قد تعني عدم التجديد: {m}",
  "In the last three years {k} of {n} contracts that ended were renewed.": "في السنوات الثلاث الأخيرة جُدِّد {k} من {n} من العقود المنتهية.",
  "The customers' payments could not be read now, so late invoices are not in this.": "تعذّرت قراءة مدفوعات العملاء الآن، لذلك لا تظهر هنا الفواتير المتأخرة.",
  "Strong signs": "علامات قوية",
  "Ends {date}": "ينتهي في {date}",
  "Looked after by {name}": "المسؤول عنه: {name}",
  "It ended {d} days ago and nothing follows it.": "انتهى قبل {d} يومًا ولا عقد بعده.",
  "Late invoices of the customer: {n}, the oldest by {d} days.": "الفواتير المتأخرة على العميل: {n}، أقدمها منذ {d} يومًا.",
  "Complaints under it: {n}.": "الشكاوى ضمنه: {n}.",
  "Tickets open for more than two weeks: {n}.": "تذاكر مفتوحة منذ أكثر من أسبوعين: {n}.",
  "Not used: no ticket under it but the planned visits.": "لم يُستخدم: لا تذاكر ضمنه سوى الزيارات المخططة.",
  "The customer let earlier contracts end: {n}.": "عقود سابقة تركها العميل تنتهي: {n}.",
  "Of {n} ended contracts like that, {k} were renewed.": "من {n} من العقود المنتهية المشابهة جُدِّد {k}.",
  "Open the contract": "فتح العقد",
  "Write a renewal offer": "كتابة عرض تجديد",
  "Hide the offer": "إخفاء العرض",
  "Offer in": "لغة العرض",
  "Renewal offer": "عرض التجديد",
  "Copy": "نسخ",
  "Copied": "تم النسخ",
  "The text could not be copied. Select it and copy it yourself.": "تعذّر نسخ النص. حدده وانسخه بنفسك.",
  "Nothing is sent: check it, change it and copy it into a message. Settle an open complaint or ticket first.": "لا يُرسل شيء: راجعه وعدّله وانسخه في رسالة. وعالج الشكوى أو التذكرة المفتوحة أولًا.",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const LINK = "text-xs font-medium text-cyan-700 underline dark:text-cyan-400";

const why = (s: Sign) => {
  const text = s.code === "ENDED" ? tr("It ended {d} days ago and nothing follows it.", { d: s.days ?? 0 })
    : s.code === "OVERDUE" ? tr("Late invoices of the customer: {n}, the oldest by {d} days.", { n: s.n ?? 0, d: s.days ?? 0 })
    : s.code === "COMPLAINTS" ? tr("Complaints under it: {n}.", { n: s.n ?? 0 })
    : s.code === "OPEN_LONG" ? tr("Tickets open for more than two weeks: {n}.", { n: s.n ?? 0 })
    : s.code === "UNUSED" ? tr("Not used: no ticket under it but the planned visits.")
    : s.code === "LAPSED" ? tr("The customer let earlier contracts end: {n}.", { n: s.n ?? 0 }) : s.code;
  return s.like ? `${text} ${tr("Of {n} ended contracts like that, {k} were renewed.", { n: s.like, k: s.likeKept ?? 0 })}` : text;
};

// The offer, in the customer's language: what was done, the next period and the price
const offerOf = (x: Item, ar: boolean) => {
  const from = formatDate(x.nextStart), to = formatDate(x.nextEnd), end = formatDate(x.endDate);
  const price = x.value ? formatMoney(x.value) : null;
  if (ar) {
    const done = [x.visits > 0 ? `الزيارات الدورية المنجزة: ${x.visits}` : "", x.jobs > 0 ? `طلبات الخدمة المنجزة: ${x.jobs}` : ""].filter(Boolean).join("، ");
    return [
      `السادة ${x.customerName ?? ""}،`,
      x.daysLeft < 0 ? `انتهى عقد الصيانة ${x.contractNumber} (${x.name}) في ${end}.` : `ينتهي عقد الصيانة ${x.contractNumber} (${x.name}) في ${end}.`,
      done && `ما أنجزناه خلال هذه الفترة: ${done}.`,
      `يسعدنا تجديده للفترة من ${from} إلى ${to} بالتغطية نفسها${price ? ` وبالقيمة نفسها: ${price}` : ""}.`,
      "نرجو إبلاغنا بموافقتكم، أو بأي تعديل ترغبون فيه.",
      "مع الشكر،",
    ].filter(Boolean).join("\n");
  }
  const done = [x.visits > 0 ? `planned visits completed: ${x.visits}` : "", x.jobs > 0 ? `service requests completed: ${x.jobs}` : ""].filter(Boolean).join(", ");
  return [
    `Dear ${x.customerName ?? "customer"},`,
    `Your maintenance contract ${x.contractNumber} (${x.name}) ${x.daysLeft < 0 ? "ended" : "ends"} on ${end}.`,
    done && `During this period, ${done}.`,
    `We would be glad to renew it from ${from} to ${to} with the same cover${price ? ` and at the same price: ${price}` : ""}.`,
    "Please let us know if you agree, or if you would like anything changed.",
    "Kind regards,",
  ].filter(Boolean).join("\n");
};

function Offer({ x }: { x: Item }) {
  const [lang, setLang] = useState(x.language ?? (language() === "ar" ? "ar" : "en"));
  const [text, setText] = useState(() => offerOf(x, lang === "ar"));
  const [said, setSaid] = useState("");
  const choose = (next: string) => { setLang(next); setText(offerOf(x, next === "ar")); setSaid(""); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setSaid(tr("Copied")); } catch { setSaid(tr("The text could not be copied. Select it and copy it yourself.")); }
  };
  return (
    <div className="mt-1 space-y-1" data-renewal-offer>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1 text-xs">
          {tr("Offer in")}
          <select className="h-7 rounded border border-gray-300 bg-white px-1 text-xs dark:border-gray-700 dark:bg-gray-900" value={lang} onChange={(e) => choose(e.target.value)}>
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </select>
        </label>
        <button type="button" className={LINK} onClick={copy}>{tr("Copy")}</button>
        <span className={NOTE} role="status">{said}</span>
      </div>
      <textarea aria-label={tr("Renewal offer")} dir={lang === "ar" ? "rtl" : "ltr"} rows={7} value={text} onChange={(e) => { setText(e.target.value); setSaid(""); }}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white" />
      <p className={NOTE}>{tr("Nothing is sent: check it, change it and copy it into a message. Settle an open complaint or ticket first.")}</p>
    </div>
  );
}

/** version: changes when the contracts were read again. */
export default function RenewalRisk({ version, onOpen }: { version: unknown; onOpen: (id: number) => void }) {
  const [view, setView] = useState<View | null>(null);
  const [offer, setOffer] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    axios.get<View>("/v1/api/crm/amc-contracts/renewal-risk").then((r) => { if (current) setView(r.data); }).catch(() => { if (current) setView(null); });
    return () => { current = false; };
  }, [version]);
  if (!view?.on) return null;
  const m = view.contracts.length;
  const summary = view.ending === 0 ? tr("No contract ends within {d} days.", { d: view.days })
    : m === 0 ? tr("Contracts ending within {d} days: {n}. None shows a sign that it won't be renewed.", { d: view.days, n: view.ending })
    : tr("Contracts ending within {d} days: {n}. With signs that they may not be renewed: {m}", { d: view.days, n: view.ending, m });
  return (
    <FoldBox name="renewal-risk" title={tr("May not be renewed")} summary={summary} warn={m > 0}>
      {view.ended > 0 && <p className={NOTE}>{tr("In the last three years {k} of {n} contracts that ended were renewed.", { k: view.kept, n: view.ended })}</p>}
      {!view.paymentsRead && <p className={WARN}>{tr("The customers' payments could not be read now, so late invoices are not in this.")}</p>}
      <ul className="mt-1 max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
        {view.contracts.map((x) => (
          <li key={x.id} data-renewal-risk={x.contractNumber} className="space-y-0.5 break-words py-2 text-xs text-slate-600 dark:text-gray-300">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <Name>{x.customerName ?? x.contractNumber}</Name>
              <span><bdi>{x.contractNumber}</bdi> · <bdi>{x.name}</bdi></span>
              {x.daysLeft >= 0 && <span>{tr("Ends {date}", { date: formatDate(x.endDate) })}</span>}
              {x.value != null && <span>{formatMoney(x.value)}</span>}
              {x.ownerName && <span>{tr("Looked after by {name}", { name: x.ownerName })}</span>}
              {x.level === "HIGH" && <span className={WARN}>{tr("Strong signs")}</span>}
            </div>
            <ul className="list-disc ps-5">{x.signs.map((s) => <li key={s.code}>{why(s)}</li>)}</ul>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={LINK} onClick={() => onOpen(x.id)}>{tr("Open the contract")}</button>
              <button type="button" className={LINK} aria-expanded={offer === x.id} onClick={() => setOffer(offer === x.id ? null : x.id)}>
                {offer === x.id ? tr("Hide the offer") : tr("Write a renewal offer")}
              </button>
            </div>
            {offer === x.id && <Offer x={x} />}
          </li>
        ))}
      </ul>
    </FoldBox>
  );
}
