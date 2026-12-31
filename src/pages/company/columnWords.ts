import { language, t } from "../../i18n/i18n";

// The Arabic of Match the columns on Data Import (ColumnMatching.tsx, ColumnHelp.tsx); anything else falls back to the shared words
const AR: Record<string, string> = {
  "Match the columns": "مطابقة الأعمدة",
  "The file's own headers, matched to MyTrade's columns. Check the suggestions, choose a column for the rest or ignore them.":
    "رؤوس أعمدة الملف مطابَقة مع أعمدة MyTrade. راجع الاقتراحات، واختر عمودًا للبقية أو تجاهلها.",
  "In your file": "في ملفك",
  "MyTrade column": "عمود MyTrade",
  "Found by": "وُجد عن طريق",
  "Ignore this column": "تجاهل هذا العمود",
  "Column for {header}": "العمود المقابل لـ {header}",
  "Same name": "الاسم نفسه",
  "Known name": "اسم معروف",
  "Similar spelling: check it": "كتابة مشابهة: راجعه",
  "Your choice": "اختيارك",
  "Not matched": "بلا مقابل",
  "AI": "الذكاء الاصطناعي",
  "AI, not sure: check it": "الذكاء الاصطناعي، غير متأكد: راجعه",
  "Still needed: {columns}": "ما زال مطلوبًا: {columns}",
  "A column is chosen twice: {columns}": "عمود مختار مرتين: {columns}",
  "Values that aren't in MyTrade's list": "قيم ليست في قائمة MyTrade",
  "Choose what each one means. Those left as they are will be listed as problems.": "اختر معنى كل قيمة. ما يُترك كما هو سيظهر ضمن المشكلات.",
  "Leave as it is": "اتركها كما هي",
  "Meaning of {word}": "معنى {word}",
  "{n} rows": "{n} صفوف",
  "1 row": "صف واحد",
  "And {n} more in this column; correct those in the file.": "و{n} قيم أخرى في هذا العمود؛ صحّحها في الملف.",
  "Suggested by AI": "اقتراح الذكاء الاصطناعي",
  "Check with these columns": "افحص بهذه الأعمدة",
  "Cancel": "إلغاء",
  "Suggest with AI": "اقترح بالذكاء الاصطناعي",
  "Asking AI…": "جارٍ سؤال الذكاء الاصطناعي…",
  "One AI use. The headers go to the AI, with what the values look like (letters and digits masked) and short words that repeat, such as units; not the rows.":
    "استخدام واحد للذكاء الاصطناعي. تُرسل إليه رؤوس الأعمدة وشكل القيم (مع إخفاء الحروف والأرقام) والكلمات القصيرة المتكررة مثل الوحدات، لا الصفوف.",
  "One AI use. Only the headers go to the AI, nothing about employees.": "استخدام واحد للذكاء الاصطناعي. تُرسل إليه رؤوس الأعمدة فقط، ولا شيء عن الموظفين.",
  "Everything is matched; there is nothing to ask AI.": "كل شيء مطابَق؛ لا يوجد ما يُسأل عنه الذكاء الاصطناعي.",
  "AI suggested {n}. Check each one before you go on.": "اقترح الذكاء الاصطناعي {n}. راجع كل اقتراح قبل المتابعة.",
  "AI found nothing more to match.": "لم يجد الذكاء الاصطناعي ما يطابقه أكثر.",
  "AI uses this month: {used} of {limit}.": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}.",
  "AI isn't set up on this server yet.": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد.",
  "AI features are off for your company.": "ميزات الذكاء الاصطناعي متوقفة في شركتك.",
  "This month's AI uses are all used.": "استُهلكت كل استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "AI can't be used right now; try again shortly.": "لا يمكن استخدام الذكاء الاصطناعي الآن؛ حاول بعد قليل.",
  "The columns couldn't be matched by AI": "تعذر على الذكاء الاصطناعي مطابقة الأعمدة",
};

export const cw = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
