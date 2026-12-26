// Short path C2: a new enquiry that asks for an order and gives the company and its tax number becomes a customer with its
// contact and a deal at once. The switch (Off, Try, On), the words that mean an order, and what the rule did. CRM admins only.
import { useCallback, useState } from "react";
import ShortPathDialog, { PATH_INPUT, PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

interface Settings extends ShortPathSettings { words: string[] }
interface Run extends ShortPathRun { sourceId: number; leadName: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Lead fast conversion": "التحويل السريع للعملاء المحتملين",
  "Order requests become customers": "طلبات الشراء تصبح عملاء",
  "A new enquiry from the website form, email, WhatsApp or an ad that asks for an order and gives the company and its tax number becomes a customer, with the person as its contact and a deal, at once.":
    "الاستفسار الجديد من نموذج الموقع أو البريد أو واتساب أو إعلان، إذا طلب شراءً وذكر الشركة ورقمها الضريبي، يصبح فورًا عميلًا مع الشخص جهةَ اتصال له وصفقة.",
  "People convert every lead.": "يحوّل الأشخاص كل عميل محتمل.",
  "No lead is changed. The list shows which ones the rule would have converted.": "لا يتغيّر أي عميل محتمل. تعرض القائمة من كانت القاعدة ستحوّله.",
  "The customer, contact and deal are made without anyone looking at the lead first.": "يُنشأ العميل وجهة الاتصال والصفقة دون أن يراجع أحد العميل المحتمل أولًا.",
  "Most customers a day": "أقصى عدد عملاء في اليوم",
  "Always left to a person: an enquiry without a company, a tax number, or an email or phone; one whose email, phone, name or tax number is a customer's or another lead's already; and one that doesn't meet your rules for new customers (CRM Settings). Leads added by hand, imported or sent by API are never converted. The rule makes no order and sets no credit limit.":
    "يُترك دائمًا لشخص: الاستفسار بلا شركة أو رقم ضريبي أو بلا بريد وهاتف؛ ومن بريده أو هاتفه أو اسمه أو رقمه الضريبي لدى عميل أو عميل محتمل آخر؛ ومن لا يستوفي قواعدكم للعملاء الجدد (إعدادات علاقات العملاء). ولا يُحوَّل أبدًا من أُضيف يدويًا أو استُورد أو أُرسل عبر API. لا تنشئ القاعدة أمر بيع ولا تحدد حدًّا ائتمانيًا.",
  "Only CRM admins can change this.": "لا يغيّر هذا إلا مسؤولو علاقات العملاء.",
  "Nothing yet. New enquiries that ask for an order appear here.": "لا شيء بعد. تظهر هنا الاستفسارات الجديدة التي تطلب شراءً.",
  "Would convert": "كانت ستُحوَّل",
  "Converted": "حُوِّلت",
  "Not finished": "لم تكتمل",
  "From now on, a new enquiry that asks for an order and gives its company and tax number becomes a customer with a deal, without anyone looking first. Switch it on?":
    "من الآن فصاعدًا، يصبح الاستفسار الجديد الذي يطلب شراءً ويذكر شركته ورقمها الضريبي عميلًا له صفقة دون أن يراجعه أحد أولًا. هل تريد التشغيل؟",
  "An enquiry asks for an order when it has one of these": "يُعد الاستفسار طلب شراء إذا تضمّن إحدى هذه العبارات",
  "One a line. The website form's own tick, “I want to place an order”, always counts.": "عبارة في كل سطر. وعلامة «أريد تقديم طلب» في نموذج الموقع تُحتسب دائمًا.",
  "Open the lead": "فتح العميل المحتمل",
  // The reasons the service gives
  "The enquiry names no company": "الاستفسار لا يذكر شركة",
  "The enquiry gives no tax number": "الاستفسار لا يذكر رقمًا ضريبيًا",
  "The enquiry gives no email or phone": "الاستفسار لا يذكر بريدًا ولا هاتفًا",
  "The tax number isn't right for the country": "الرقم الضريبي غير صحيح لهذه الدولة",
  "The email or phone is a customer's already": "البريد أو الهاتف لدى عميل بالفعل",
  "A customer with this name is there already": "يوجد عميل بهذا الاسم بالفعل",
  "The tax number is a customer's already": "الرقم الضريبي لدى عميل بالفعل",
  "Another lead has the same email, phone or tax number": "لدى عميل محتمل آخر البريد أو الهاتف أو الرقم الضريبي نفسه",
  "What the company asks of a new customer isn't complete": "ما تطلبه الشركة من العميل الجديد غير مكتمل",
  "Something couldn't be checked": "تعذّر التحقق من شيء ما",
  "The rule already made its customers for the day": "أنشأت القاعدة عملاءها لهذا اليوم بالفعل",
  "The customer couldn't be made": "تعذّر إنشاء العميل",
  "A person was faster": "سبقها شخص",
  "It wasn't finished; check the lead and its customer": "لم يكتمل؛ راجع العميل المحتمل وعميله",
  "The customer is made, but the deal couldn't be opened; add it by hand": "أُنشئ العميل لكن تعذّر فتح الصفقة؛ أضفها يدويًا",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Order requests become customers",
  intro: "A new enquiry from the website form, email, WhatsApp or an ad that asks for an order and gives the company and its tax number becomes a customer, with the person as its contact and a deal, at once.",
  modes: {
    OFF: "People convert every lead.",
    TRY: "No lead is changed. The list shows which ones the rule would have converted.",
    ON: "The customer, contact and deal are made without anyone looking at the lead first.",
  },
  perDay: "Most customers a day",
  always: "Always left to a person: an enquiry without a company, a tax number, or an email or phone; one whose email, phone, name or tax number is a customer's or another lead's already; and one that doesn't meet your rules for new customers (CRM Settings). Leads added by hand, imported or sent by API are never converted. The rule makes no order and sets no credit limit.",
  noRight: "Only CRM admins can change this.",
  empty: "Nothing yet. New enquiries that ask for an order appear here.",
  outcomes: { WOULD: "Would convert", DONE: "Converted", WAITING: "Not finished" },
  confirm: "From now on, a new enquiry that asks for an order and gives its company and tax number becomes a customer with a deal, without anyone looking first. Switch it on?",
};

export const leadFastLabel = () => td("Lead fast conversion");

export default function LeadFast({ onClose, onOpenLead }: { onClose: () => void; onOpenLead: (id: number) => void }) {
  const [words, setWords] = useState("");
  const onSettings = useCallback((s: Settings) => setWords((s.words ?? []).join("\n")), []);

  return (
    <ShortPathDialog<Settings, Run> open canChange onClose={onClose} api="/v1/api/crm/lead-rules" texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ words: words.split("\n").map((w) => w.trim()).filter(Boolean) })}
      extra={(editable) => (
        <label className="block w-full text-xs text-slate-600">{td("An enquiry asks for an order when it has one of these")}
          <textarea className={PATH_INPUT} rows={5} dir="auto" value={words} disabled={!editable} onChange={(e) => setWords(e.target.value)} />
          <span className="mt-1 block text-slate-500">{td("One a line. The website form's own tick, “I want to place an order”, always counts.")}</span>
        </label>
      )}
      describe={(r) => ({ source: r.leadName, document: r.leadName ? td("Open the lead") : null, notes: [] })}
      onOpenDocument={(r) => onOpenLead(r.sourceId)}
    />
  );
}
