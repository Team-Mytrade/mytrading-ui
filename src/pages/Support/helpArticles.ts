import { language, t } from "../../i18n/i18n";

// What the Knowledge base page and the articles on a ticket share

export const ARTICLES_API = "/v1/api/crm/help-articles";

export interface Article {
  id: number; title: string; problem: string | null; answer: string; category: string | null; productName: string | null; status: "DRAFT" | "PUBLISHED";
  /** Those it was written from that this person may open; ticketCount: all of them. */
  tickets: { id: number; ticketNumber: string }[]; ticketCount: number; writtenBy: string | null; changedBy: string | null; updatedDate: string;
}

export const CATEGORY: Record<string, string> = { COMPLAINT: "Complaint", REPAIR: "Repair", INSTALLATION: "Installation", MAINTENANCE: "Maintenance", QUESTION: "Question", RETURN: "Return", OTHER: "Other" };

// These files' Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Search the articles": "ابحث في المقالات",
  "New article": "مقالة جديدة",
  "Change the article": "تعديل المقالة",
  "The articles could not be loaded": "تعذّر تحميل المقالات",
  "The article could not be drafted": "تعذّر إعداد مسودة المقالة",
  "The article was not saved": "لم تُحفظ المقالة",
  "The article was not deleted": "لم تُحذف المقالة",
  "Article published": "نُشرت المقالة",
  "Article deleted": "حُذفت المقالة",
  "Draft kept": "حُفظت المسودة",
  "Delete this article? It no longer shows on tickets.": "هل تحذف هذه المقالة؟ لن تظهر على التذاكر بعد ذلك.",
  "Leave the article you are writing? What you typed is lost.": "هل تترك المقالة التي تكتبها؟ سيضيع ما كتبته.",
  "Leave it": "اتركها",
  "Drafted by AI from {n} solved tickets. Check it against them before you publish it.": "مسودة من الذكاء الاصطناعي، عدد التذاكر المحلولة التي كُتبت منها: {n}. راجعها على التذاكر قبل نشرها.",
  "These numbers aren't in the tickets:": "هذه الأرقام ليست في التذاكر:",
  "The problem, as a customer would say it": "المشكلة كما يقولها العميل",
  "How it shows": "كيف تظهر المشكلة",
  "Use the customers' own words: tickets with the same words find the article.": "استخدم كلمات العملاء أنفسهم: التذاكر التي فيها الكلمات نفسها تجد المقالة.",
  "What solves it": "ما الذي يحلها",
  "Leave out customers' names and what was agreed with one of them.": "لا تذكر أسماء العملاء ولا ما اتُّفق عليه مع أحدهم.",
  "Up to {n} characters": "حتى {n} حرف",
  "Any": "أي فئة",
  "Published: shows on tickets like it": "منشورة: تظهر على التذاكر المشابهة",
  "Solved again and again, without an article": "حُلّت مرات عديدة ولا مقالة عنها",
  "From tickets of the last 12 months that share the same words. Draft with AI sends what was reported, answered and done; names, phone numbers, email addresses and serial numbers on the ticket are taken out first.":
    "من تذاكر آخر 12 شهرًا التي تشترك في الكلمات نفسها. «مسودة بالذكاء الاصطناعي» ترسل ما أُبلغ عنه وما أُجيب به وما تم؛ وتُحذف أولًا الأسماء وأرقام الهواتف وعناوين البريد والأرقام التسلسلية المسجلة على التذكرة.",
  "Tickets: {n}": "التذاكر: {n}",
  "Customers: {n}": "العملاء: {n}",
  "Draft with AI": "مسودة بالذكاء الاصطناعي",
  "Drafting…": "جارٍ إعداد المسودة…",
  "Write it myself": "أكتبها بنفسي",
  "Show the tickets": "عرض التذاكر",
  "Hide the tickets": "إخفاء التذاكر",
  "Not needed": "لا حاجة إليها",
  "And more: {n}": "وغيرها: {n}",
  "More such problems: {n}": "مشكلات أخرى مثلها: {n}",
  "Articles": "المقالات",
  "No article has all these words.": "لا توجد مقالة فيها كل هذه الكلمات.",
  "No articles yet. Write down what solves a problem you see often, and it shows on the next ticket like it.": "لا توجد مقالات بعد. اكتب حل مشكلة تتكرر عليك، فتظهر على التذكرة التالية التي تشبهها.",
  "Written from solved tickets:": "كُتبت من التذاكر المحلولة:",
  "(not open to you: {n})": "(لا يمكنك فتحها: {n})",
  "From the knowledge base": "من قاعدة المعرفة",
  "Found by the words they share. Check that it is the same problem.": "وُجدت بالكلمات المشتركة. تأكد من أنها المشكلة نفسها.",
  "Put it in the answer": "ضعها في الإجابة",
  "It is in the answer box below. Read it before you send it.": "أصبحت في مربع الإجابة أدناه. اقرأها قبل الإرسال.",
  "Open the article": "افتح المقالة",
};

export const helpTr = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
