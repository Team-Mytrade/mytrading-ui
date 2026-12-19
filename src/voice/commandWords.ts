import { language, t } from "../i18n/i18n";

// The voice command box's own Arabic
const COMMAND_AR: Record<string, string> = {
  "Say what you want to do": "قل ما تريد أن تفعله",
  "Add a task, note a call or visit, start a quotation or ask a question. You check the draft and save it yourself.":
    "أضف مهمة، أو سجّل مكالمة أو زيارة، أو ابدأ عرض سعر، أو اطرح سؤالًا. تراجع المسودة وتحفظها بنفسك.",
  "e.g. Remind Ravi to call Al Noor tomorrow at 10 about the late payment": "مثال: ذكّر رافي أن يتصل بالنور غدًا الساعة 10 بشأن الدفعة المتأخرة",
  "What you want to do": "ما تريد أن تفعله",
  "Make a draft": "أنشئ مسودة",
  "Reading…": "جارٍ القراءة…",
  "Click Stop when you have finished speaking.": "انقر «إيقاف» عندما تنتهي من الكلام.",
  "The words are sent to Anthropic's AI. Each draft counts as one AI use.": "تُرسل الكلمات إلى الذكاء الاصطناعي من Anthropic. وتُحسب كل مسودة استخدامًا واحدًا.",
  "The draft couldn't be made. Try again.": "تعذّر إنشاء المسودة. حاول مجددًا.",
  "New task": "مهمة جديدة",
  "Something that happened": "شيء حدث",
  "New quotation": "عرض سعر جديد",
  "A question": "سؤال",
  "Not clear": "غير واضح",
  "Title": "العنوان",
  "Type": "النوع",
  "Priority": "الأولوية",
  "When": "الموعد",
  "Happened": "حدث في",
  "no day said": "لم يُذكر يوم",
  "no time said: check it": "لم يُذكر وقت: تحقق منه",
  "For": "لـ",
  "About": "بخصوص",
  "Me": "أنا",
  "Choose on the next page": "اختر في الصفحة التالية",
  "Heard “{name}”: choose who it is.": "سُمع «{name}»: اختر من المقصود.",
  "Heard “{name}”, but nobody here has that name.": "سُمع «{name}»، لكن لا أحد هنا بهذا الاسم.",
  "Heard “{name}”: choose which one.": "سُمع «{name}»: اختر أيهم المقصود.",
  "Heard “{name}”, but no customer or lead you can see has that name.": "سُمع «{name}»، لكن لا يوجد عميل أو عميل محتمل تراه بهذا الاسم.",
  "Heard “{name}”, but the list couldn't be read. Choose on the next page.": "سُمع «{name}»، لكن تعذّرت قراءة القائمة. اختر في الصفحة التالية.",
  "Customer": "عميل",
  "Lead": "عميل محتمل",
  "Also heard, not in this draft: {text}": "سُمع أيضًا، وليس في هذه المسودة: {text}",
  "Open the task to check and save": "افتح المهمة للمراجعة والحفظ",
  "Open the activity to check and save": "افتح النشاط للمراجعة والحفظ",
  "Open in Quote from a request": "افتح في «عرض سعر من طلب»",
  "Open in Ask MyTrade": "افتح في «اسأل MyTrade»",
  "Your words are put in the request there; click Read to match the products.": "توضع كلماتك في الطلب هناك؛ انقر «اقرأ» لمطابقة المنتجات.",
  "Your question is filled in there; click Ask to send it.": "يُكتب سؤالك هناك؛ انقر «اسأل» لإرساله.",
  "Say or type a task, a call or visit, a quotation or a question. Approving, paying, sending and deleting are done on their own pages.":
    "قل أو اكتب مهمة، أو مكالمة أو زيارة، أو عرض سعر، أو سؤالًا. أما الموافقة والدفع والإرسال والحذف فتتم في صفحاتها.",
  "You don't have the right to add tasks and activities.": "ليست لديك صلاحية إضافة المهام والأنشطة.",
  "You don't have the right to make quotations.": "ليست لديك صلاحية إنشاء عروض الأسعار.",
  "Call": "مكالمة", "Meeting": "اجتماع", "Email": "بريد إلكتروني", "Task": "مهمة",
  "Low": "منخفضة", "Medium": "متوسطة", "High": "عالية",
  "your spoken request": "طلبك الصوتي",
  "Close": "إغلاق",
};

export const ct = (text: string, values: Record<string, string> = {}): string => {
  const own = language() === "ar" ? COMMAND_AR[text] : undefined;
  if (!own) return t(text, values);
  return Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), own);
};
