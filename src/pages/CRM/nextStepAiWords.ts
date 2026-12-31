import { language, t } from "../../i18n/i18n";

// The Arabic of "Suggest with AI" (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Suggest with AI": "اقترح بالذكاء الاصطناعي",
  "Reads this record and its history and picks one step. It changes nothing.": "يقرأ هذا السجل وتاريخه ويختار خطوة واحدة. لا يغيّر شيئًا.",
  "Reading the record and its history…": "جارٍ قراءة السجل وتاريخه…",
  "AI suggests": "يقترح الذكاء الاصطناعي",
  "AI agrees": "الذكاء الاصطناعي يوافق",
  "Not in the record, check first: {numbers}": "غير موجود في السجل، تحقق أولًا: {numbers}",
  "Written by AI; check before you rely on it.": "كتبه الذكاء الاصطناعي؛ تحقق منه قبل الاعتماد عليه.",
  "AI uses this month: {used} of {limit}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}",
  "Hide": "إخفاء",
  "Update the close date": "حدّث تاريخ الإغلاق",
  "The step couldn't be suggested": "تعذر اقتراح الخطوة",
  "AI isn't set up on this server yet: an administrator adds an Anthropic API key": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد: يضيف المسؤول مفتاح Anthropic API",
  "AI features are off for your company. An administrator can turn them on in Company Settings.": "ميزات الذكاء الاصطناعي متوقفة في شركتك. يمكن للمسؤول تشغيلها من إعدادات الشركة.",
  "Your company's AI allowance can't be checked right now; try again shortly": "لا يمكن التحقق من حصة شركتك من الذكاء الاصطناعي الآن؛ حاول بعد قليل",
  "The AI service returned no step; try again": "لم تُرجع خدمة الذكاء الاصطناعي خطوة؛ حاول مجددًا",
  "It's closed: there is nothing to do": "السجل مغلق: لا يوجد ما يُفعل",
  "Better next steps is switched off": "«خطوات تالية أفضل» متوقف",
};

export const nw = (text: string, vars?: Record<string, string>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : own;
};
