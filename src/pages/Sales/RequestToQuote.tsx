// Short path C1: a known customer's request for prices, by WhatsApp or email, is answered with a quotation by rule. The switch (Off, Try, On) and what the rule did.
import { useNavigate } from "react-router-dom";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

const API = "/v1/api/sales/quotations/request-to-quote";

/** sourceNumber: WHATSAPP or EMAIL; record: the contact or customer who wrote. */
interface Run extends ShortPathRun {
  sourceNumber: string | null; quotationId: number | null; quotationNumber: string | null; record: "CONTACT" | "CUSTOMER" | null; recordId: number | null;
}

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Answer price requests": "الرد على طلبات الأسعار",
  "When a known customer asks for prices by WhatsApp or email, and every line is matched for certain, the quotation is made at your list prices and sent back in the same conversation. Anything unusual is left to a person, as today.":
    "عندما يطلب عميل معروف أسعارًا عبر واتساب أو البريد، ويُطابَق كل بند على وجه اليقين، يُنشأ عرض السعر بأسعار قوائمكم ويُرسل في المحادثة نفسها. وكل ما هو غير معتاد يُترك لشخص، كما هو الحال اليوم.",
  "Requests are answered by hand.": "يُرد على الطلبات يدويًا.",
  "Nothing is made or sent. The list shows which requests the rule would have answered, and why it leaves the others.":
    "لا يُنشأ شيء ولا يُرسل. تعرض القائمة الطلبات التي كانت القاعدة سترد عليها، وسبب ترك البقية.",
  "The quotation goes to the customer about 5 minutes after their last message, without anyone looking at it first.":
    "يصل عرض السعر إلى العميل بعد نحو 5 دقائق من آخر رسالة له، دون أن يراجعه أحد أولًا.",
  "Largest quotation, with tax ({currency})": "أكبر عرض سعر، شاملًا الضريبة ({currency})",
  "Most quotations a day": "أقصى عدد عروض في اليوم",
  "Pick one in every … to look at": "اختيار واحد من كل … للمراجعة",
  "The customer gets the lines, prices, tax and total as text, with the quotation number; it is valid for 30 days. Always left to a person: someone who never ordered, a second request within 24 hours, a photo, file or voice message, a question about a discount or anything besides the goods, goods not all in stock now, prices that need an approver, and a conversation someone already answered. Where the company uses AI, each request the rule reads counts as one AI use, in Try too.":
    "يصل العميل نص فيه البنود والأسعار والضريبة والإجمالي مع رقم عرض السعر، وهو صالح 30 يومًا. ويُترك دائمًا لشخص: من لم يطلب من قبل، والطلب الثاني خلال 24 ساعة، والصورة أو الملف أو الرسالة الصوتية، والسؤال عن خصم أو عن أي شيء غير البضاعة، والبضاعة غير المتوفرة كلها الآن، والأسعار التي تحتاج إلى موافقة، والمحادثة التي رد عليها أحد. وحيث تستخدم الشركة الذكاء الاصطناعي، يُحتسب كل طلب تقرؤه القاعدة استخدامًا واحدًا، وفي وضع التجربة أيضًا.",
  "Only people who may approve prices and discounts can change this.": "لا يغيّر هذا إلا من يحق له الموافقة على الأسعار والخصومات.",
  "Nothing yet. Price requests that customers send from now on appear here.": "لا شيء بعد. تظهر هنا طلبات الأسعار التي يرسلها العملاء من الآن.",
  "From now on, customers who ask for prices by WhatsApp or email are sent a quotation up to {amount} without anyone looking at it first. Switch it on?":
    "من الآن فصاعدًا يُرسل عرض سعر حتى {amount} إلى العملاء الذين يطلبون الأسعار عبر واتساب أو البريد، دون أن يراجعه أحد أولًا. هل تريد التشغيل؟",
  "Would answer": "كانت سترد",
  "Answered": "رُدّ عليها",
  "Sent by rule": "أُرسل بالقاعدة",
  "Made by rule": "أُنشئ بالقاعدة",
  "Email": "البريد",
  "Open the conversation": "افتح المحادثة",
  "Open the draft": "افتح المسودة",
  // The reasons the service gives
  "They sent a file or a photo with it": "أرسل العميل ملفًا أو صورة معه",
  "The message is too long to answer by rule": "الرسالة أطول من أن ترد عليها القاعدة",
  "They ask for a discount or a better price": "يطلب العميل خصمًا أو سعرًا أفضل",
  "Someone already answered them": "رد عليه أحد بالفعل",
  "They wrote more than 24 hours ago, so WhatsApp doesn't let an answer through": "كتب العميل قبل أكثر من 24 ساعة، فلا يسمح واتساب بإرسال رد",
  "The company's WhatsApp number or mailbox can't send now": "لا يمكن الإرسال الآن من رقم واتساب أو بريد الشركة",
  "The customer hasn't ordered before": "لم يطلب العميل من قبل",
  "The rule already sent them a quotation in the last 24 hours": "أرسلت له القاعدة عرض سعر خلال آخر 24 ساعة",
  "It doesn't read as a request for prices": "لا تبدو الرسالة طلب أسعار",
  "They ask for the same as last time": "يطلب العميل مثل المرة السابقة",
  "They ask for another currency": "يطلب العميل عملة أخرى",
  "They ask for something besides the goods": "يطلب العميل شيئًا غير البضاعة",
  "Part of it couldn't be read for certain": "تعذّرت قراءة جزء منها على وجه اليقين",
  "The date they want it by has passed": "مضى التاريخ المطلوب",
  "No goods were found in it": "لم يُعثر فيها على بضاعة",
  "More lines than fit a message": "بنود أكثر مما تتسع له رسالة",
  "A line isn't matched for certain": "بند لم يُطابَق على وجه اليقين",
  "A quantity is missing or isn't clear": "كمية ناقصة أو غير واضحة",
  "The unit of a line isn't clear": "وحدة أحد البنود غير واضحة",
  "They name a price": "ذكر العميل سعرًا",
  "A line has no price in the books": "بند ليس له سعر في الدفاتر",
  "Not all of it is in stock now": "ليست كلها متوفرة في المخزون الآن",
  "Its prices need a sales approver": "تحتاج أسعاره إلى موافقة المبيعات",
  "The quotation would be for nothing": "ستكون قيمة عرض السعر صفرًا",
  "Above the rule's largest quotation": "أكبر من الحد الأقصى للقاعدة",
  "The rule already sent its quotations for the day": "أرسلت القاعدة عدد عروضها لهذا اليوم",
  "The quotation couldn't be made": "تعذّر إنشاء عرض السعر",
  "The prices changed while it was being made": "تغيّرت الأسعار أثناء إنشائه",
  "It isn't certain that it went out; look at the conversation before you send it": "ليس مؤكدًا أنه أُرسل؛ راجع المحادثة قبل أن ترسله",
  "It was sent, but the quotation couldn't be marked as sent": "أُرسل، لكن تعذّر تعليم عرض السعر كمُرسل",
  "They wrote again while it was being made": "كتب العميل مجددًا أثناء إنشائه",
  "The answer couldn't be sent": "تعذّر إرسال الرد",
  "It wasn't finished; look at the conversation before you answer": "لم يكتمل؛ راجع المحادثة قبل أن ترد",
  "Something it needs couldn't be read just now": "تعذّرت قراءة شيء تحتاجه القاعدة الآن",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Answer price requests",
  intro: "When a known customer asks for prices by WhatsApp or email, and every line is matched for certain, the quotation is made at your list prices and sent back in the same conversation. Anything unusual is left to a person, as today.",
  modes: {
    OFF: "Requests are answered by hand.",
    TRY: "Nothing is made or sent. The list shows which requests the rule would have answered, and why it leaves the others.",
    ON: "The quotation goes to the customer about 5 minutes after their last message, without anyone looking at it first.",
  },
  max: "Largest quotation, with tax ({currency})",
  perDay: "Most quotations a day",
  always: "The customer gets the lines, prices, tax and total as text, with the quotation number; it is valid for 30 days. Always left to a person: someone who never ordered, a second request within 24 hours, a photo, file or voice message, a question about a discount or anything besides the goods, goods not all in stock now, prices that need an approver, and a conversation someone already answered. Where the company uses AI, each request the rule reads counts as one AI use, in Try too.",
  noRight: "Only people who may approve prices and discounts can change this.",
  empty: "Nothing yet. Price requests that customers send from now on appear here.",
  confirm: "From now on, customers who ask for prices by WhatsApp or email are sent a quotation up to {amount} without anyone looking at it first. Switch it on?",
  outcomes: { WOULD: "Would answer", DONE: "Answered" },
};

const NO_EXTRA = () => undefined;
const nothing = () => null;
const noBody = () => ({});

export const requestToQuoteLabel = () => td("Answer price requests");

/** The mark on a quotation the rule made from a customer's message; a draft of it didn't go out. */
export const QuotedByRule = ({ made, draft }: { made?: boolean; draft: boolean }) => (made ? <RuleMark label={td(draft ? "Made by rule" : "Sent by rule")} /> : null);

/** The rule stopped after making the quotation: a person sends the draft. */
const isDraft = (r: Run) => r.outcome === "LEFT" && r.quotationId !== null;

export default function RequestToQuote({ open, canChange, onClose }: { open: boolean; canChange: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const openRun = (r: Run) => {
    onClose();
    if (isDraft(r)) navigate(`/quotations?approval=${r.quotationId}`);
    else if (r.record === "CONTACT") navigate(`/crm-view/contacts/${r.recordId}`);
    else navigate(`/crm-view/customers/${r.recordId}${r.sourceNumber === "EMAIL" ? "" : "?tab=whatsapp"}`);
  };
  return (
    <ShortPathDialog<ShortPathSettings, Run> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={NO_EXTRA}
      extra={nothing} extraBody={noBody}
      describe={(r) => ({
        source: r.sourceNumber === "EMAIL" ? td("Email") : "WhatsApp",
        document: isDraft(r) ? td("Open the draft") : r.recordId === null ? null : td("Open the conversation"),
        notes: [r.quotationNumber],
      })}
      onOpenDocument={openRun}
    />
  );
}