// Collections agent (LEAD-2, backlog 10.1): types and this page's words.
import { language, t } from "../../i18n/i18n";

export type Mode = "OFF" | "PROPOSE" | "AUTO";

export interface Settings {
  mode: Mode;
  language: "EN" | "AR";
  changedBy: string | null;
  changedAt: string | null;
  stages: number;
  texts: boolean;
}

export interface Action {
  id: number;
  date: string;
  customerId: number;
  customerName: string | null;
  reminderType: string;
  tone: string | null;
  channel: "TEXT" | "EMAIL";
  language: "EN" | "AR";
  owed: string | null;
  title: string | null;
  message: string | null;
  status: "PROPOSED" | "SENT" | "SKIPPED" | "FAILED";
  decidedBy: string | null;
  decidedAt: string | null;
  failure: string | null;
  planId: number | null;
  instalmentNo: number | null;
  // Words a person added to it (ar.reminder-wording)
  wording?: string | null;
}

export interface Instalment { no: number; dueDate: string; amount: number; paid: number; state: "PAID" | "PART" | "DUE" | "MISSED" }

export interface Plan {
  id: number;
  customerId: number;
  customerName: string | null;
  currency: string;
  total: number;
  paid: number;
  left: number;
  startedOn: string;
  status: "ACTIVE" | "COMPLETED" | "BROKEN" | "CANCELLED";
  note: string | null;
  madeBy: string | null;
  endedOn: string | null;
  endReason: string | null;
  sentAt: string | null;
  sentBy: "TEXT" | "EMAIL" | null;
  sendFailure: string | null;
  invoices: { invoiceId: number; invoiceNumber: string | null; startBalance: number; balance: number }[];
  instalments: Instalment[];
  next: Instalment | null;
}

export interface Overdue { invoiceId: number; invoiceNumber: string | null; dueDate: string; balance: number; currency: string }

export type Next = "SEND" | "SENT_TODAY" | "FIX" | "ON_PLAN" | "CALL_BROKEN_PLAN" | "WAIT_PROMISE" | "CALL_BROKEN_PROMISE" | "ADD_CONTACT" | "CALL" | "WAIT";

export interface Row {
  customerId: number;
  customerName: string | null;
  owed: string;
  invoices: number;
  oldestDue: string;
  daysLate: number;
  stage: number;
  stages: number;
  lastReminderOn: string | null;
  lastReminderType: string | null;
  promiseDate: string | null;
  promiseAmount: number | null;
  promiseState: "RUNNING" | "PASSED" | null;
  language: "EN" | "AR";
  hasPhone: boolean;
  hasEmail: boolean;
  today: Action | null;
  next: Next;
  nextOn: string | null;
  plan: Plan | null;
  overdue: Overdue[];
}

export interface Worklist {
  today: string;
  settings: Settings;
  rows: Row[];
  proposed: number;
}

export const NEXT_LABEL: Record<Next, string> = {
  SEND: "Send today's reminder",
  SENT_TODAY: "Reminded today",
  FIX: "Not sent: check the contact",
  ON_PLAN: "On a payment plan: next instalment on {date}",
  CALL_BROKEN_PLAN: "Call: the payment plan was not kept",
  WAIT_PROMISE: "Wait for the promised day",
  CALL_BROKEN_PROMISE: "Call: the promise was not kept",
  ADD_CONTACT: "Add an email or phone",
  CALL: "Call: every reminder has gone",
  WAIT: "Next reminder on {date}",
};

const AR: Record<string, string> = {
  "Collections": "التحصيل",
  "Customers with overdue money, longest late first. Each morning the collections agent prepares at most one reminder per customer: the stage its invoices reached, in the customer's language, by WhatsApp / SMS where the company sends reminders by text and the customer has a phone, else by email, with pay-online links. It waits while a promise to pay is running and never writes to someone who opted out.":
    "العملاء الذين لديهم مبالغ متأخرة، الأطول تأخرًا أولًا. كل صباح يُعدّ وكيل التحصيل تذكيرًا واحدًا على الأكثر لكل عميل: المرحلة التي بلغتها فواتيره، بلغة العميل، عبر واتساب / الرسائل النصية إن كانت الشركة ترسل التذكيرات نصيًا وللعميل رقم هاتف، وإلا بالبريد الإلكتروني، مع روابط الدفع عبر الإنترنت. ينتظر ما دام وعد بالسداد قائمًا، ولا يراسل من ألغى اشتراكه.",
  "Collections agent": "وكيل التحصيل",
  "Off (payment reminders as before)": "متوقف (تذكيرات السداد كما كانت)",
  "Prepare, finance sends": "يُعدّ والمالية ترسل",
  "Send by itself": "يرسل تلقائيًا",
  "Language": "اللغة",
  "Default language": "اللغة الافتراضية",
  "English": "الإنجليزية",
  "Arabic": "العربية",
  "Save": "حفظ",
  "Saved": "حُفظ",
  "Prepare now": "أعدّ الآن",
  "Send all ({n})": "أرسل الكل ({n})",
  "Customer": "العميل",
  "Overdue": "المتأخر",
  "{n} invoices": "{n} فواتير",
  "1 invoice": "فاتورة واحدة",
  "Days late": "أيام التأخير",
  "Stage": "المرحلة",
  "{stage} of {stages}": "{stage} من {stages}",
  "None yet": "لا شيء بعد",
  "Last reminder": "آخر تذكير",
  "Promise to pay": "وعد بالسداد",
  "Next step": "الخطوة التالية",
  "Send today's reminder": "أرسل تذكير اليوم",
  "Reminded today": "ذُكّر اليوم",
  "Not sent: check the contact": "لم يُرسل: راجع بيانات التواصل",
  "Wait for the promised day": "انتظر اليوم الموعود",
  "Call: the promise was not kept": "اتصل: لم يُوفَ بالوعد",
  "Add an email or phone": "أضف بريدًا أو هاتفًا",
  "Call: every reminder has gone": "اتصل: أُرسلت كل التذكيرات",
  "Next reminder on {date}": "التذكير التالي في {date}",
  "Send": "أرسل",
  "Skip": "تخطَّ",
  "Show the message": "اعرض الرسالة",
  "Hide the message": "أخفِ الرسالة",
  "By WhatsApp / SMS": "عبر واتساب / الرسائل النصية",
  "By email": "بالبريد الإلكتروني",
  "Pay-online links are added when it is sent.": "تُضاف روابط الدفع عبر الإنترنت عند الإرسال.",
  "Add a sentence or two (optional)": "أضف جملة أو اثنتين (اختياري)",
  "Suggest with AI": "اقترح بالذكاء الاصطناعي",
  "Writing…": "تجري الكتابة…",
  "Put my text back": "أعد نصّي",
  "Undo": "تراجع",
  "Save the words": "احفظ العبارة",
  "Words saved": "حُفظت العبارة",
  "Save or undo the words you added first.": "احفظ العبارة التي أضفتها أو تراجع عنها أولًا.",
  "The words could not be saved": "تعذّر حفظ العبارة",
  "The words could not be suggested": "تعذّر اقتراح العبارة",
  "What you typed is taken as what to say. The customer's name, contacts and invoice numbers are not sent to the AI.": "يُؤخذ ما كتبته على أنه ما تريد قوله. لا يُرسل اسم العميل ولا بيانات التواصل ولا أرقام الفواتير إلى الذكاء الاصطناعي.",
  "Written by AI from the stage and how they have paid. Read it before you save.": "كتبها الذكاء الاصطناعي من المرحلة وطريقة سداد العميل. اقرأها قبل الحفظ.",
  "Check these numbers: they aren't in the reminder's figures:": "راجع هذه الأرقام: ليست ضمن أرقام التذكير:",
  "The suggestion speaks of legal steps, charges or stopping supply. Keep that only if the company has decided it.": "يتحدث الاقتراح عن إجراءات قانونية أو رسوم أو وقف التوريد. لا تُبقِ ذلك إلا إن قررته الشركة.",
  "The suggestion speaks of a discount, instalments or more time. Keep that only if the company has agreed it.": "يتحدث الاقتراح عن خصم أو أقساط أو مهلة إضافية. لا تُبقِ ذلك إلا إن وافقت عليه الشركة.",
  "The suggestion has a link or an email address. Pay links are added when it is sent.": "في الاقتراح رابط أو عنوان بريد. تُضاف روابط الدفع عند الإرسال.",
  "In the email they come where your reminder template has its pay-online line; a template without that line leaves them out.": "في البريد تأتي حيث يوجد سطر الدفع عبر الإنترنت في قالب التذكير لديكم؛ والقالب الخالي من هذا السطر لا يعرضها.",
  "Log a promise": "سجّل وعدًا",
  "Amount": "المبلغ",
  "By": "بحلول",
  "Note": "ملاحظة",
  "Close": "إغلاق",
  "Promise to pay logged": "سُجّل الوعد بالسداد",
  "The promise could not be logged": "تعذّر تسجيل الوعد",
  "Enter the amount and the day.": "أدخل المبلغ واليوم.",
  "{amount} by {date}": "{amount} بحلول {date}",
  "promised day passed": "مضى اليوم الموعود",
  "Reminder sent": "أُرسل التذكير",
  "The reminder could not be sent": "تعذّر إرسال التذكير",
  "Reminder skipped": "تُخطّي التذكير",
  "{sent} sent, {failed} not sent, {skipped} no longer needed": "أُرسل {sent}، ولم يُرسل {failed}، ولم يعد {skipped} لازمًا",
  "{n} reminders prepared": "أُعدّ {n} تذكيرات",
  "The collections could not be loaded": "تعذّر تحميل التحصيل",
  "Nothing is overdue.": "لا شيء متأخر.",
  "Loading...": "جارٍ التحميل...",
  "Sent and skipped (last 30 days)": "المرسل والمتخطى (آخر 30 يومًا)",
  "Date": "التاريخ",
  "Status": "الحالة",
  "How": "الطريقة",
  "Who": "من",
  "Agent": "الوكيل",
  "Proposed": "مُعدّ",
  "Sent": "مُرسل",
  "Skipped": "متخطى",
  "Failed": "لم يُرسل",
  "Nothing yet": "لا شيء بعد",
  "Only those who approve invoices can change the agent.": "لا يغيّر الوكيل إلا من يعتمد الفواتير.",
  "Reminder stages: {n} (Notification Settings). Texts: {texts}.": "مراحل التذكير: {n} («إعدادات الإشعارات»). الرسائل النصية: {texts}.",
  "on": "مفعّلة",
  "off": "متوقفة",
  "single overdue reminder": "تذكير تأخر واحد",
  "Each customer is written to in their Message language, unless you choose another below; the default is for those with none. Emails use the reminder templates in Notification Settings.":
    "يُكتب إلى كل عميل باللغة المسجلة في بطاقته ما لم تختر غيرها أدناه؛ واللغة الافتراضية لمن لا لغة له. تستخدم الرسائل البريدية قوالب التذكير في إعدادات الإشعارات.",
  "On a payment plan: next instalment on {date}": "ضمن خطة سداد: الدفعة التالية في {date}",
  "Call: the payment plan was not kept": "اتصل: لم يُلتزم بخطة السداد",
  "Payment plan": "خطة سداد",
  "Payment plans": "خطط السداد",
  "Agree a payment plan": "اتفق على خطة سداد",
  "Invoices": "الفواتير",
  "Instalments": "الدفعات",
  "First on": "الأولى في",
  "Every (days)": "كل (أيام)",
  "Spread evenly": "وزّع بالتساوي",
  "Due on": "تستحق في",
  "Add an instalment": "أضف دفعة",
  "Remove": "إزالة",
  "Instalments: {sum} of {total}": "الدفعات: {sum} من {total}",
  "Send the plan to the customer": "أرسل الخطة إلى العميل",
  "Agree the plan": "اعتمد الخطة",
  "Payment plan agreed": "اعتُمدت خطة السداد",
  "The payment plan could not be saved": "تعذّر حفظ خطة السداد",
  "Choose invoices of one currency.": "اختر فواتير بعملة واحدة.",
  "The instalments must add up to what the invoices owe.": "يجب أن يساوي مجموع الدفعات ما على الفواتير.",
  "Total": "الإجمالي",
  "Paid": "المدفوع",
  "Left": "المتبقي",
  "Next instalment": "الدفعة التالية",
  "Running": "قائمة",
  "Completed": "مكتملة",
  "Broken": "لم يُلتزم بها",
  "Cancelled": "ملغاة",
  "Part paid": "مدفوعة جزئيًا",
  "Due": "مستحقة",
  "Missed": "فائتة",
  "Sent to the customer {how}": "أُرسلت إلى العميل {how}",
  "Not sent to the customer": "لم تُرسل إلى العميل",
  "Send to the customer": "أرسل إلى العميل",
  "Plan sent": "أُرسلت الخطة",
  "Cancel the plan": "ألغِ الخطة",
  "Why is it cancelled?": "لماذا أُلغيت؟",
  "Plan cancelled": "أُلغيت الخطة",
  "No payment plans yet.": "لا خطط سداد بعد.",
  "Instalment {n}": "الدفعة {n}",
  "This customer has late money": "لدى هذا العميل مبالغ متأخرة",
  "{owed} overdue on {n} invoices, the oldest {days} days late.": "{owed} متأخرة على {n} فواتير، أقدمها متأخرة {days} يومًا.",
  "{n} overdue invoices, the oldest {days} days late.": "{n} فواتير متأخرة، أقدمها متأخرة {days} يومًا.",
  "Promised to pay by {date} and did not.": "وعد بالسداد بحلول {date} ولم يفِ.",
  "Paying overdue money in instalments (payment plan).": "يسدد المبالغ المتأخرة على دفعات (خطة سداد).",
  "Did not keep a payment plan.": "لم يلتزم بخطة سداد.",
  "Has had the last payment reminder.": "تلقى آخر تذكير بالسداد.",
  "You can still save; talk to finance before promising more credit.": "يمكنك الحفظ؛ تحدث مع المالية قبل الوعد بائتمان إضافي.",
  "Late money, promises and payment plans": "المبالغ المتأخرة والوعود وخطط السداد",
  "Collections figures are not available.": "أرقام التحصيل غير متاحة.",
  "customers": "عملاء",
  "Promised this week": "الموعود هذا الأسبوع",
  "promises": "وعود",
  "Promises kept / broken": "وعود موفاة / غير موفاة",
  "Last 90 days": "آخر 90 يومًا",
  "DSO": "متوسط أيام التحصيل",
  "days": "أيام",
  "payment plans running": "خطط سداد قائمة",
  "While a plan runs, its invoices get one reminder a few days before each instalment and one the day after if it is unpaid, with pay-online links for that instalment; other reminders stop. An instalment unpaid {days} days after its day breaks the plan. Agreeing or cancelling a plan needs the right to approve invoices.": "ما دامت الخطة قائمة، تتلقى فواتيرها تذكيرًا قبل كل دفعة بأيام قليلة وتذكيرًا في اليوم التالي إن لم تُسدَّد، مع روابط دفع لتلك الدفعة فقط؛ وتتوقف التذكيرات الأخرى. والدفعة غير المسددة بعد {days} أيام من موعدها تُنهي الخطة. اعتماد الخطة أو إلغاؤها يتطلب صلاحية اعتماد الفواتير.",
};

export const tc = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
