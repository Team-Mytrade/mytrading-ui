import { language, t } from "../i18n/i18n";

// The Arabic of "Explain with AI" on an approval (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Explain with AI": "اشرح بالذكاء الاصطناعي",
  "Weighing the points…": "جارٍ موازنة النقاط…",
  "Ask first": "اسأل أولًا",
  "Not in the points above, check first: {what}": "غير موجود في النقاط أعلاه، تحقق أولًا: {what}",
  "Written by AI from the points above; it decides nothing.": "كتبه الذكاء الاصطناعي من النقاط أعلاه؛ وهو لا يقرر شيئًا.",
  "AI uses this month: {used} of {limit}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}",
  "Hide": "إخفاء",
  "It couldn't be explained right now": "تعذر الشرح الآن",
  "AI isn't set up on this server yet: an administrator adds an Anthropic API key": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد: يضيف المسؤول مفتاح Anthropic API",
  "AI features are off for your company. An administrator can turn them on in Company Settings.": "ميزات الذكاء الاصطناعي متوقفة في شركتك. يمكن للمسؤول تشغيلها من إعدادات الشركة.",
  "Your company's AI allowance can't be checked right now; try again shortly": "لا يمكن التحقق من حصة شركتك من الذكاء الاصطناعي الآن؛ حاول بعد قليل",
  "The AI service returned no answer; try again": "لم تُرجع خدمة الذكاء الاصطناعي إجابة؛ حاول مجددًا",
};

export const aw = (text: string, vars?: Record<string, string>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : own;
};
