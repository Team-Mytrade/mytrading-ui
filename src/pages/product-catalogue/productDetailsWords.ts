import { language, t } from "../../i18n/i18n";

// The Arabic of "Suggested details" in the product form (ProductDetailsHelp.tsx); anything else falls back to the shared words
const AR: Record<string, string> = {
  "Suggested details": "تفاصيل مقترحة",
  "Use all {n}": "استخدام الكل ({n})",
  "Use": "استخدام",
  "Use {value} for {field}": "استخدام {value} في {field}",
  "Filled in": "تم الإدخال",
  "as {name}": "مثل {name}",
  "as {name} and {n} more": "مثل {name} و{n} غيره",
  "the only tax code your company has": "رمز الضريبة الوحيد لدى شركتك",
  "AI: {about}.": "الذكاء الاصطناعي: {about}.",
  "Suggested by AI.": "اقترحه الذكاء الاصطناعي.",
  "Suggested by AI": "اقترحه الذكاء الاصطناعي",
  "Suggested by AI: check it": "اقترحه الذكاء الاصطناعي: تحقق منه",
  "Check the code: it decides the duty.": "تحقق من الرمز: فهو يحدد الرسوم الجمركية.",
  "AI had no suggestion for: {fields}.": "لا اقتراح من الذكاء الاصطناعي لـ: {fields}.",
  "The unit PIECES fits.": "الوحدة PIECES مناسبة.",
  "AI couldn't be asked. Try again.": "تعذر سؤال الذكاء الاصطناعي. حاول مرة أخرى.",
  "Asking AI…": "جارٍ سؤال الذكاء الاصطناعي…",
  "Suggest the rest with AI": "اقتراح الباقي بالذكاء الاصطناعي",
  "Suggest with AI": "اقتراح بالذكاء الاصطناعي",
  "One AI use. The name, brand and description go to the AI, with your lists of categories and tax codes; never prices.":
    "استخدام واحد للذكاء الاصطناعي. يُرسل إليه الاسم والعلامة التجارية والوصف مع قائمتي فئاتك ورموز ضرائبك، ولا تُرسل الأسعار أبدًا.",
  "One AI use. Only the name, brand and description go to the AI.": "استخدام واحد للذكاء الاصطناعي. لا يُرسل إليه سوى الاسم والعلامة التجارية والوصف.",
  "AI uses this month: {used} of {limit}.": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}.",
};

export const pd = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
