import { language, t } from "../../i18n/i18n";

// The setup assistant's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "What should we set up?": "ماذا نُعدّ؟",
  "Say what your company does, and AI picks the settings to look at first. It changes nothing; you set each one on its own page.":
    "صِف عمل شركتك، ويختار الذكاء الاصطناعي الإعدادات التي تبدأ بها. لا يغيّر شيئًا؛ تضبط كل إعداد في صفحته.",
  "What does your company do?": "ما عمل شركتك؟",
  "e.g. We import tiles and sanitary ware and sell to contractors on credit and to walk-in customers from two showrooms.":
    "مثال: نستورد البلاط والأدوات الصحية ونبيع للمقاولين بالأجل وللزبائن المباشرين من صالتي عرض.",
  "Tick what applies": "حدّد ما ينطبق",
  "Sells on credit": "تبيع بالأجل",
  "Has a shop counter": "لديها محل بيع مباشر",
  "Imports goods": "تستورد بضائع",
  "Delivers with own vehicles": "توصّل بمركباتها",
  "Sells from vans": "تبيع من سيارات التوزيع",
  "Has several branches or warehouses": "لها عدة فروع أو مستودعات",
  "Goods have expiry dates or batches": "للبضائع تواريخ انتهاء أو دفعات",
  "Works on projects": "تعمل في مشاريع",
  "Installs or repairs after the sale": "تركّب أو تصلح بعد البيع",
  "Sells online": "تبيع عبر الإنترنت",
  "Pays sales commission": "تدفع عمولة مبيعات",
  "People work in shifts": "يعمل الموظفون بنظام المناوبات",
  "Suggest settings": "اقترح الإعدادات",
  "Suggest again": "اقترح من جديد",
  "Asking AI…": "جارٍ سؤال الذكاء الاصطناعي…",
  "One AI use. What you write and tick goes to the AI with your country; leave out people's names.":
    "استخدام واحد للذكاء الاصطناعي. يُرسل إليه ما تكتبه وتحدده مع بلدك؛ لا تكتب أسماء أشخاص.",
  "Before you start": "قبل أن تبدأ",
  "Can wait": "يمكن أن تنتظر",
  "Industry edition": "إصدار القطاع",
  "Why: {reason}": "السبب: {reason}",
  "Open": "افتح",
  "Vendor portal accounts": "حسابات بوابة الموردين",
  "Open {page}": "افتح {page}",
  "AI found nothing in particular to set up. Say a little more about how you buy, sell and deliver.":
    "لم يجد الذكاء الاصطناعي إعدادًا محددًا. اذكر المزيد عن طريقة الشراء والبيع والتوصيل لديك.",
  "Suggested by AI from what you wrote, and it can be wrong. Kept in this browser tab only.":
    "اقتراح من الذكاء الاصطناعي بناءً على ما كتبته، وقد يخطئ. يُحفظ في علامة تبويب المتصفح هذه فقط.",
  "You changed what you wrote; suggest again to include it.": "غيّرت ما كتبته؛ اطلب الاقتراح من جديد ليشمله.",
  "AI uses this month: {used} of {limit}.": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}.",
  "AI isn't set up on this server yet.": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد.",
  "AI features are off for your company.": "ميزات الذكاء الاصطناعي متوقفة في شركتك.",
  "This month's AI uses are all used.": "استُهلكت كل استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "AI can't be used right now; try again shortly.": "لا يمكن استخدام الذكاء الاصطناعي الآن؛ حاول بعد قليل.",
  "The settings couldn't be suggested": "تعذر اقتراح الإعدادات",
};

export const sw = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
