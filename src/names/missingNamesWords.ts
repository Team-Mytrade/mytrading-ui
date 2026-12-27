import { language, t } from "../i18n/i18n";

// The Arabic of "Names in one language only" (MissingNames.tsx); anything else falls back to the shared words
const AR: Record<string, string> = {
  "Names in one language only": "أسماء بلغة واحدة فقط",
  "without Arabic: {n}": "دون العربية: {n}",
  "without English: {n}": "دون الإنجليزية: {n}",
  "Every record has both names.": "لكل السجلات اسم باللغتين.",
  "Fill in": "إكمال الأسماء",
  "Without Arabic": "دون العربية",
  "Without English": "دون الإنجليزية",
  "Type the Arabic name, or have it suggested, then tick what is right and save. It prints under the usual name on documents.":
    "اكتب الاسم بالعربية أو اطلب اقتراحه، ثم حدّد الصحيح واحفظ. يُطبع تحت الاسم المعتاد في المستندات.",
  "Type the Arabic name and save. It prints under the usual name on documents.": "اكتب الاسم بالعربية واحفظ. يُطبع تحت الاسم المعتاد في المستندات.",
  "The English name becomes the usual name, and the Arabic one moves to Name in Arabic. Documents already made don't change.":
    "يصبح الاسم الإنجليزي هو الاسم المعتاد، وينتقل الاسم العربي إلى «الاسم بالعربية». لا تتغير المستندات المنشأة من قبل.",
  "A company's legal name is on its trade licence or tax certificate: check it there.": "الاسم القانوني للشركة مدوّن في رخصتها التجارية أو شهادتها الضريبية: تحقق منه هناك.",
  "AI isn't set up on this server, so names are typed by hand.": "الذكاء الاصطناعي غير معدّ على هذا الخادم، لذلك تُكتب الأسماء يدويًا.",
  "AI features are off for your company (Company Settings), so names are typed by hand.":
    "ميزات الذكاء الاصطناعي متوقفة في شركتك (إعدادات الشركة)، لذلك تُكتب الأسماء يدويًا.",
  "This month's AI uses are used up, so names are typed by hand.": "استُنفدت استخدامات الذكاء الاصطناعي لهذا الشهر، لذلك تُكتب الأسماء يدويًا.",
  "Whether AI can be used can't be checked right now.": "يتعذر الآن التحقق من إمكانية استخدام الذكاء الاصطناعي.",
  "Name in Arabic": "الاسم بالعربية",
  "Name in English": "الاسم بالإنجليزية",
  "Save the name of {name}": "حفظ اسم {name}",
  "Suggested by AI": "اقترحه الذكاء الاصطناعي",
  "Suggested by AI: check the spelling": "اقترحه الذكاء الاصطناعي: تحقق من الكتابة",
  "No suggestion": "لا اقتراح",
  "Not saved: write it in Arabic letters": "لم يُحفظ: اكتبه بالأحرف العربية",
  "Not saved: write it in English letters only": "لم يُحفظ: اكتبه بالأحرف الإنجليزية فقط",
  "Not saved: too long": "لم يُحفظ: الاسم طويل جدًا",
  "Not saved: the Arabic name is empty": "لم يُحفظ: الاسم العربي فارغ",
  "Not saved: the English name is empty": "لم يُحفظ: الاسم الإنجليزي فارغ",
  "Not saved: someone changed this record meanwhile": "لم يُحفظ: عدّل شخص آخر هذا السجل في هذه الأثناء",
  "{from} to {to} of {n}": "{from} إلى {to} من {n}",
  "Saving…": "جارٍ الحفظ…",
  "Save ticked names ({n})": "حفظ الأسماء المحددة ({n})",
  "Looking for names…": "جارٍ البحث عن الأسماء…",
  "Suggest with AI ({n})": "اقتراح بالذكاء الاصطناعي ({n})",
  "One AI use. Only the names shown here, their category and brand go to the AI.":
    "استخدام واحد للذكاء الاصطناعي. لا يُرسل إليه سوى الأسماء المعروضة هنا وفئتها وعلامتها التجارية.",
  "One AI use. Only the names shown here and their country go to the AI.": "استخدام واحد للذكاء الاصطناعي. لا يُرسل إليه سوى الأسماء المعروضة هنا ودولتها.",
  "One AI use. Only the names shown here go to the AI.": "استخدام واحد للذكاء الاصطناعي. لا يُرسل إليه سوى الأسماء المعروضة هنا.",
  "Saved: {n}.": "تم حفظ: {n}.",
  "Saved: {n}. Not saved: {m}.": "تم حفظ: {n}. لم يُحفظ: {m}.",
  "The names couldn't be read. Try again.": "تعذرت قراءة الأسماء. حاول مرة أخرى.",
  "The names couldn't be suggested. Try again.": "تعذر اقتراح الأسماء. حاول مرة أخرى.",
  "The names couldn't be saved. Try again.": "تعذر حفظ الأسماء. حاول مرة أخرى.",
};

export const mt = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
