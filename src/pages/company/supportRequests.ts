import axios from "axios";
import { errorText } from "../../access/accessApi";
import { formatDateTime } from "../../company/format";
import { language, t } from "../../i18n/i18n";

// Requests to MyTrade's own support: a company's own, and all of them for MyTrade (Super Admin).

export interface SupportMessage { id: number; fromSupport: boolean; author: string | null; text: string; writtenAt: string }
export interface SupportRequest {
  id: number; number: string; kind: string; subject: string; blocked: boolean; page: string | null; status: "OPEN" | "ANSWERED" | "RESOLVED";
  personName: string; mine: boolean; createdAt: string; updatedAt: string;
  // Only for MyTrade
  companyName: string | null; email: string | null;
  // Only when one is opened
  messages: SupportMessage[] | null;
}
export interface NewSupportRequest { kind: string; subject: string; text: string; blocked: boolean; page: string | null }

const MINE = "/v1/api/user/support-requests";
const PLATFORM = "/v1/api/user/platform/support-requests";
const quiet = { quiet: true } as object;
export const supportApi = {
  mine: () => axios.get<SupportRequest[]>(MINE, quiet).then((r) => r.data),
  one: (id: string) => axios.get<SupportRequest>(`${MINE}/${id}`, quiet).then((r) => r.data),
  ask: (form: NewSupportRequest) => axios.post<SupportRequest>(MINE, form, quiet).then((r) => r.data),
  write: (id: number, text: string) => axios.post<SupportRequest>(`${MINE}/${id}/messages`, { text }, quiet).then((r) => r.data),
  solved: (id: number) => axios.post<SupportRequest>(`${MINE}/${id}/solved`, {}, quiet).then((r) => r.data),
  all: (resolved: boolean) => axios.get<SupportRequest[]>(PLATFORM, { ...quiet, params: { resolved } }).then((r) => r.data),
  any: (id: string) => axios.get<SupportRequest>(`${PLATFORM}/${id}`, quiet).then((r) => r.data),
  answer: (id: number, text: string, resolve: boolean) => axios.post<SupportRequest>(`${PLATFORM}/${id}/answer`, { text, resolve }, quiet).then((r) => r.data),
};

export const KINDS: Record<string, string> = { PROBLEM: "Something doesn't work", QUESTION: "How do I do something?", ACCOUNT: "Our plan or bill", IDEA: "An idea" };

// The times are UTC without saying so
export const when = (at: string): string => formatDateTime(/Z$/.test(at) ? at : `${at}Z`);
// "text: Write between…" → the sentence
export const reason = (err: unknown): string => su(errorText(err, "Please try again.").replace(/^[a-zA-Z]+: /, ""));

// The Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "MyTrade support": "دعم MyTrade",
  "Support requests": "طلبات الدعم",
  "Ask MyTrade support": "اسأل دعم MyTrade",
  "Your requests": "طلباتك",
  "Your company's requests": "طلبات شركتك",
  "Ask the people who run MyTrade. The answer comes here, and your bell tells you.": "اسأل فريق MyTrade. يصل الرد هنا، وينبّهك الجرس.",
  "New request": "طلب جديد",
  "What is it about?": "ما موضوعه؟",
  "In a few words": "باختصار",
  "e.g. A quotation doesn't print": "مثال: عرض السعر لا يُطبع",
  "Tell us more": "أخبرنا بالمزيد",
  "What did you do, what did you expect, and what happened? Give document numbers if you can.": "ماذا فعلت، وماذا توقعت، وماذا حدث؟ اذكر أرقام المستندات إن أمكن.",
  "Never write passwords or card numbers here.": "لا تكتب هنا كلمات مرور أو أرقام بطاقات أبدًا.",
  "We can't work until this is solved": "لا يمكننا العمل حتى يُحل هذا",
  "Page: {page}": "الصفحة: {page}",
  "Leave the page out": "لا ترسل الصفحة",
  "Send": "إرسال",
  "Cancel": "إلغاء",
  "Request {number} sent": "أُرسل الطلب {number}",
  "The request couldn't be sent": "تعذر إرسال الطلب",
  "The message couldn't be sent": "تعذر إرسال الرسالة",
  "That couldn't be saved": "تعذر الحفظ",
  "Please try again.": "يرجى المحاولة مرة أخرى.",
  "Something doesn't work": "شيء لا يعمل",
  "How do I do something?": "كيف أفعل شيئًا؟",
  "Our plan or bill": "خطتنا أو فاتورتنا",
  "An idea": "فكرة",
  "With MyTrade": "لدى MyTrade",
  "MyTrade answered": "ردّ MyTrade",
  "Solved": "تم الحل",
  "To answer": "بانتظار ردّنا",
  "Waiting for them": "بانتظار ردّهم",
  "Can't work": "العمل متوقف",
  "Number": "الرقم",
  "Subject": "الموضوع",
  "From": "من",
  "Status": "الحالة",
  "Last change": "آخر تغيير",
  "You haven't asked anything yet": "لم تسأل عن شيء بعد",
  "Nothing is waiting": "لا شيء بالانتظار",
  "Nothing is solved yet": "لم يُحل شيء بعد",
  "The requests couldn't be loaded": "تعذر تحميل الطلبات",
  "This request couldn't be opened": "تعذر فتح هذا الطلب",
  "Loading…": "جارٍ التحميل…",
  "Try again": "حاول مجددًا",
  "All requests": "كل الطلبات",
  "Write to MyTrade": "اكتب إلى MyTrade",
  "Writing again opens the request again.": "الكتابة من جديد تعيد فتح الطلب.",
  "Mark as solved": "تحديد كمحلول",
  "Your answer": "ردّك",
  "The person who asked reads this and is told in the bell.": "يقرأ صاحب الطلب هذا وينبّهه الجرس.",
  "Answer": "ردّ",
  "Answer and close": "ردّ وأغلق",
  "Waiting": "بالانتظار",
  "What companies asked MyTrade. Those who can't work come first, then whoever has waited longest.": "ما سألته الشركات لـ MyTrade. من توقف عملهم أولًا، ثم من انتظر أطول.",
  "{count} to answer": "{count} بانتظار ردّنا",
  "You run MyTrade: companies' requests are on the Platform page.": "أنت تدير MyTrade: طلبات الشركات في صفحة المنصة.",
  "Open Support requests": "افتح طلبات الدعم",
  "Requests to MyTrade support are for people working at a company": "طلبات دعم MyTrade للعاملين في شركة",
  "You sent 10 requests in a day; write on one of them instead": "أرسلت 10 طلبات في يوم؛ اكتب على أحدها بدلًا من ذلك",
  "This request has 200 messages; send a new one": "في هذا الطلب 200 رسالة؛ أرسل طلبًا جديدًا",
  "No such support request": "لا يوجد طلب دعم كهذا",
};

export const su = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
