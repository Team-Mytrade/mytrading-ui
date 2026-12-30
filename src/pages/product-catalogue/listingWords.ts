import { language, t } from "../../i18n/i18n";

// The Arabic of the listing text dialog on Products (ListingText.tsx); anything else falls back to the shared words
const AR: Record<string, string> = {
  "Listing text": "نص العرض في المتجر",
  "Listing text for {name}": "نص العرض في المتجر: {name}",
  "Sold on": "يُباع على",
  "Own online store": "متجر الشركة الإلكتروني",
  "What the record doesn't say (optional)": "ما لا يذكره السجل (اختياري)",
  "For example: stainless steel, black, 2200 W, box holds kettle and base": "مثال: فولاذ مقاوم للصدأ، أسود، 2200 واط، العلبة تحتوي الغلاية والقاعدة",
  "Also in Arabic": "بالعربية أيضًا",
  "Send the product's photo": "إرسال صورة المنتج",
  "Send a photo": "إرسال صورة",
  "Write with AI": "اكتب بالذكاء الاصطناعي",
  "Write again": "اكتب من جديد",
  "Writing…": "تجري الكتابة…",
  "One AI use. The product's names, brand, model, category, description, unit and weight, your notes and the photo go to the AI; never costs or prices.":
    "استخدام واحد للذكاء الاصطناعي. يُرسل إليه اسما المنتج وعلامته وطرازه وفئته ووصفه ووحدته ووزنه وملاحظاتك والصورة، ولا تُرسل التكاليف أو الأسعار أبدًا.",
  "AI uses this month: {used} of {limit}.": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}.",
  "AI isn't set up on this server yet.": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد.",
  "AI features are off for your company.": "ميزات الذكاء الاصطناعي متوقفة لشركتك.",
  "This month's AI uses are all used.": "استُنفدت استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "AI can't be used right now; try again shortly.": "يتعذر استخدام الذكاء الاصطناعي الآن؛ حاول بعد قليل.",
  "English": "الإنجليزية",
  "Arabic": "العربية",
  "Title": "العنوان",
  "Bullet points, one a line": "النقاط، كل نقطة في سطر",
  "Description": "الوصف",
  "Search words (buyers don't see them)": "كلمات البحث (لا يراها المشترون)",
  "Copy": "نسخ",
  "Copied": "تم النسخ",
  "{n} of {most} letters": "{n} من {most} حرفًا",
  "{n} of {most} bytes": "{n} من {most} بايت",
  "{n} of {most} lines": "{n} من {most} أسطر",
  "Line {line} has {n} letters; at most {most}.": "في السطر {line} عدد {n} حرفًا؛ الحد {most}.",
  "At least {n} letters.": "{n} حرفًا على الأقل.",
  "Not allowed in the title: {signs}": "غير مسموح في العنوان: {signs}",
  "More than twice in the title: {words}": "أكثر من مرتين في العنوان: {words}",
  "Check these numbers: they aren't in the record or your notes.": "راجع هذه الأرقام: ليست في السجل ولا في ملاحظاتك.",
  "Only seen in the photo, so check it": "شوهد في الصورة فقط، فتحقق منه",
  "Buyers will also ask for": "سيسأل المشترون أيضًا عن",
  "Add what you know to the notes and write again (another AI use).": "أضف ما تعرفه إلى الملاحظات واكتب من جديد (استخدام آخر للذكاء الاصطناعي).",
  "Written by AI: check every fact, then copy it into the marketplace's own page. It isn't saved here or sent anywhere.":
    "كتبه الذكاء الاصطناعي: تحقق من كل معلومة، ثم انسخه إلى صفحة المتجر. لا يُحفظ هنا ولا يُرسل إلى أي مكان.",
  "The text couldn't be written": "تعذرت كتابة النص",
  "The photo couldn't be read; choose a JPEG, PNG or WebP photo.": "تعذرت قراءة الصورة؛ اختر صورة JPEG أو PNG أو WebP.",
  "The text couldn't be copied; select it and copy it yourself.": "تعذر النسخ؛ حدّد النص وانسخه بنفسك.",
  "Close and lose this text? It isn't saved here.": "أتريد الإغلاق وفقدان هذا النص؟ لا يُحفظ هنا.",
  "Write again and replace your changes?": "أتريد الكتابة من جديد واستبدال تعديلاتك؟",
};

export const lw = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};