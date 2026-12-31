import { language, t } from "../../i18n/i18n";

// The Arabic of From a photo on Products (ProductFromPhoto.tsx); anything else falls back to the shared words
const AR: Record<string, string> = {
  "From a photo": "من صورة",
  "Add a product from a photo": "إضافة منتج من صورة",
  "Take a photo of the product, its box or its label, or choose a page of a vendor's catalogue (a photo, or a PDF of up to 5 pages).":
    "التقط صورة للمنتج أو علبته أو ملصقه، أو اختر صفحة من كتالوج مورّد (صورة، أو ملف PDF من 5 صفحات على الأكثر).",
  "Photo or catalogue page": "صورة أو صفحة كتالوج",
  "Read with AI": "اقرأ بالذكاء الاصطناعي",
  "Reading…": "جارٍ القراءة…",
  "One AI use. The photo or page goes to the AI; nothing is saved until you save the product.":
    "استخدام واحد للذكاء الاصطناعي. تُرسل الصورة أو الصفحة إليه، ولا يُحفظ شيء حتى تحفظ المنتج.",
  "AI uses this month: {used} of {limit}.": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}.",
  "AI isn't set up on this server yet.": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد.",
  "AI features are off for your company.": "ميزات الذكاء الاصطناعي متوقفة في شركتك.",
  "This month's AI uses are all used.": "استُهلكت كل استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "AI can't be used right now; try again shortly.": "لا يمكن استخدام الذكاء الاصطناعي الآن؛ حاول بعد قليل.",
  "The photo couldn't be read; choose a JPEG, PNG or WebP photo, or a PDF.": "تعذرت قراءة الصورة؛ اختر صورة JPEG أو PNG أو WebP، أو ملف PDF.",
  "The PDF is larger than 5 MB; save only the page you need.": "ملف PDF أكبر من 5 ميغابايت؛ احفظ الصفحة التي تحتاجها فقط.",
  "The photo couldn't be read by AI": "تعذر على الذكاء الاصطناعي قراءة الصورة",
  "No product could be made out. Try a sharper photo, closer to the label.": "لم يتضح أي منتج. جرّب صورة أوضح وأقرب إلى الملصق.",
  "Products found: {n}": "المنتجات الموجودة: {n}",
  "The page shows more products than these. For the others, take a photo of that part of the page.": "في الصفحة منتجات أكثر من هذه. للبقية التقط صورة لذلك الجزء من الصفحة.",
  "Open the form": "افتح النموذج",
  "Open the form for {name}": "افتح النموذج: {name}",
  "Opened": "فُتح",
  "Check": "تحقق من",
  "Barcode (misread, left empty)": "الباركود (قُرئ خطأً فتُرك فارغًا)",
  "Unit": "الوحدة",
  "Weight": "الوزن",
  "Model": "الطراز",
  "Printed price (not filled in)": "السعر المطبوع (لا يُملأ)",
  "You have a product with this barcode: {name} ({code})": "لديك منتج بهذا الباركود: {name} ({code})",
  "You have a product with this model number: {name} ({code})": "لديك منتج برقم الطراز هذا: {name} ({code})",
  "You have a product with this name: {name} ({code})": "لديك منتج بهذا الاسم: {name} ({code})",
  "Filled in from the photo by AI. Compare each field with the product; nothing is saved yet.":
    "ملأه الذكاء الاصطناعي من الصورة. قارن كل خانة بالمنتج؛ لم يُحفظ شيء بعد.",
  "Look twice at: {parts}.": "دقّق في: {parts}.",
};

export const pw = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};