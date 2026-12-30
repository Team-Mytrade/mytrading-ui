import { language, t } from "../../i18n/i18n";

// The Arabic of the help assistant (AskHelp.tsx, the Help Center); anything else falls back to the shared words
const AR: Record<string, string> = {
  "Ask AI": "اسأل الذكاء الاصطناعي",
  "Ask about this page or any other": "اسأل عن هذه الصفحة أو أي صفحة أخرى",
  "Ask about any page": "اسأل عن أي صفحة",
  "e.g. How do I approve a purchase order?": "مثال: كيف أعتمد أمر شراء؟",
  "Search, or ask a question: how do I approve a purchase order?": "ابحث أو اطرح سؤالًا: كيف أعتمد أمر شراء؟",
  "Your question and the matching help pages go to the AI, never your company's data. One AI use.":
    "يُرسل سؤالك وصفحات المساعدة المطابقة إلى الذكاء الاصطناعي، ولا تُرسل بيانات شركتك أبدًا. استخدام واحد للذكاء الاصطناعي.",
  "Looking in the help…": "جارٍ البحث في المساعدة…",
  "Answer from the help": "إجابة من المساعدة",
  "Clear the answer": "مسح الإجابة",
  "From these help pages": "من صفحات المساعدة هذه",
  "The help for the pages you can open doesn't answer this. Try other words, or ask your administrator.":
    "لا تجيب مساعدة الصفحات التي يمكنك فتحها عن هذا السؤال. جرّب كلمات أخرى أو اسأل المسؤول.",
  "No help page has these words. Try other words, in English or Arabic.": "لا توجد صفحة مساعدة بهذه الكلمات. جرّب كلمات أخرى بالعربية أو الإنجليزية.",
  "Not in the help, so check before you rely on it: {list}": "غير موجود في المساعدة، فتحقق منه قبل الاعتماد عليه: {list}",
  "Written by AI from the pages above. Your question isn't saved.": "كتبها الذكاء الاصطناعي من الصفحات أعلاه. لا يُحفظ سؤالك.",
  "AI uses this month: {used} of {limit}.": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}.",
  "The question couldn't be answered. Try again.": "تعذرت الإجابة عن السؤال. حاول مرة أخرى.",
  "Closest pages": "أقرب الصفحات",
};

export const ha = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
