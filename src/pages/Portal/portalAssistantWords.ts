// The words of the portal's Ask tab (portal.assistant), and what the server says there, in the customer's language.
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Ask": "اسأل",
  "Ask about your account": "اسأل عن حسابك",
  "Ask about your orders, invoices, payments, statement or rebates. AI answers from your own account only and can't change anything.":
    "اسأل عن طلباتك أو فواتيرك أو مدفوعاتك أو كشف حسابك أو خصومات الكمية. يجيب الذكاء الاصطناعي من حسابك فقط ولا يمكنه تغيير أي شيء.",
  "How much do I owe, and what is overdue?": "كم المبلغ المستحق عليّ، وما المتأخر منه؟",
  "Where is my last order?": "أين طلبي الأخير؟",
  "Did you receive my last payment?": "هل وصلتكم دفعتي الأخيرة؟",
  "What is left to reach my next rebate?": "كم بقي لأصل إلى خصم الكمية التالي؟",
  "Ask us under Support": "اسألنا عبر الدعم",
  "I can't answer that for certain. The lists in this portal have the exact figures, or ask us.":
    "لا يمكنني الإجابة عن ذلك بيقين. تجد الأرقام الدقيقة في قوائم هذه البوابة، أو اسألنا.",
  "Ask again": "اسأل مجددًا",
  "Looking at your account…": "جارٍ الاطلاع على حسابك…",
  "Your question": "سؤالك",
  "Type your question…": "اكتب سؤالك…",
  "Answers are written by AI (Claude, by Anthropic) and can be wrong: check amounts and dates in the lists. {company} can see what you ask.":
    "يكتب الإجابات الذكاء الاصطناعي (Claude من Anthropic) وقد تكون خاطئة: تحقق من المبالغ والتواريخ في القوائم. يمكن لـ {company} رؤية ما تسأل عنه.",
  "See it under": "تجده ضمن",
  "Invoices": "الفواتير",
  "Payments": "المدفوعات",
  "Credit notes": "إشعارات الدائن",
  "Statement": "كشف الحساب",
  "My orders": "طلباتي",
  // What the server says (PortalAssistantService, AiUsageService)
  "The assistant isn't available right now. Please use Support, or contact us.": "المساعد غير متاح الآن. يرجى استخدام الدعم أو التواصل معنا.",
  "The assistant is busy right now. Please try again in a minute.": "المساعد مشغول الآن. يرجى المحاولة بعد دقيقة.",
  "You have asked {n} questions today. You can ask again tomorrow; until then, please use Support.":
    "طرحت {n} سؤالًا اليوم. يمكنك السؤال مجددًا غدًا، وحتى ذلك الحين يرجى استخدام الدعم.",
};

const fill = (text: string, vars?: Record<string, string | number>) =>
  (vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

export const ta = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  return own ? fill(own, vars) : t(text, vars);
};

const TOO_MANY = "You have asked {n} questions today. You can ask again tomorrow; until then, please use Support.";
const UNAVAILABLE = "The assistant isn't available right now. Please use Support, or contact us.";

/** The server's reason when it is one of its known ones; anything else (a lost connection, a gateway's page) as unavailable. */
export const said = (message: string): string => {
  const many = /^You have asked (\d+) questions today\./.exec(message);
  if (many) return ta(TOO_MANY, { n: many[1] });
  return ta(message in AR ? message : UNAVAILABLE);
};
