import { language, t } from "../i18n/i18n";

// The Arabic of "Addresses to tidy up" (AddressCheck.tsx); anything else falls back to the shared words
const AR: Record<string, string> = {
  "Addresses to tidy up": "عناوين تحتاج إلى ترتيب",
  "suggested changes: {n}": "تغييرات مقترحة: {n}",
  "to look at: {n}": "للمراجعة: {n}",
  "without a map pin: {n}": "دون دبوس على الخريطة: {n}",
  "Nothing left to tidy up.": "لم يبقَ ما يحتاج إلى ترتيب.",
  "Suggested changes": "تغييرات مقترحة",
  "To look at": "للمراجعة",
  "Tick the addresses to change and save; nothing changes by itself. If only part of a suggestion is right, open the record and change it there. Documents already made keep the address they were made with.":
    "حدّد العناوين المراد تغييرها واحفظ؛ لا يتغير شيء من تلقاء نفسه. إذا كان جزء من الاقتراح فقط صحيحًا فافتح السجل وغيّره هناك. وتحتفظ المستندات المنشأة من قبل بالعنوان الذي أُنشئت به.",
  "These lack something, or their parts contradict each other. Open the record and correct it.": "هذه العناوين ينقصها شيء أو تتعارض أجزاؤها. افتح السجل وصحّحه.",
  "Routes and arrival times leave out an address without a map pin. Set the pin on the stop in Delivery Runs; otherwise the first proof of delivery with a location sets it.":
    "لا تشمل المسارات وأوقات الوصول العناوين التي بلا دبوس على الخريطة. ضع الدبوس على المحطة في «جولات التوصيل»، وإلا فيضعه أول إثبات تسليم يحمل موقعًا.",
  "Street": "الشارع",
  "Address line 2": "سطر العنوان 2",
  "City": "المدينة",
  "State or emirate": "الولاية أو الإمارة",
  "Country": "الدولة",
  "Postal code or P.O. Box": "الرمز البريدي أو صندوق البريد",
  "empty": "فارغ",
  "extra spaces or commas": "مسافات أو فواصل زائدة",
  "the name the forms use": "الاسم المستخدم في النماذج",
  "your usual spelling": "الكتابة المعتادة لديكم",
  "another name of the city; you use this one most": "اسم آخر للمدينة؛ وهذا هو الأكثر استخدامًا لديكم",
  "the format used there": "الصيغة المستخدمة هناك",
  "was written in the city": "كان مكتوبًا في المدينة",
  "state, country or code taken out": "أُخرجت منه الولاية أو الدولة أو الرمز",
  "follows from the rest of the address": "يُفهم من بقية العنوان",
  "looks like a typing slip": "يبدو خطأً في الكتابة",
  "check this one": "تحقق منه",
  "Change the address of {name}": "تغيير عنوان {name}",
  "No country": "لا توجد دولة",
  "No street": "لا يوجد شارع",
  "No city": "لا توجد مدينة",
  "No state or emirate": "لا توجد ولاية أو إمارة",
  "No postal code": "لا يوجد رمز بريدي",
  "No 4-digit building number in front of the street": "لا يوجد رقم مبنى من 4 أرقام قبل الشارع",
  "No 4-digit building number": "لا يوجد رقم مبنى من 4 أرقام",
  "State or emirate isn't one of the country's": "الولاية أو الإمارة ليست من ولايات الدولة",
  "Postal code isn't in the country's format": "الرمز البريدي ليس بصيغة الدولة",
  "City or state is in another country": "المدينة أو الولاية في دولة أخرى",
  "City is in another state or emirate": "المدينة في ولاية أو إمارة أخرى",
  "PIN code belongs to another state": "رمز PIN يتبع ولاية أخرى",
  "Tick every sure one ({n})": "تحديد كل المؤكدة ({n})",
  "Untick all": "إلغاء التحديد",
  "Change ticked addresses ({n})": "تغيير العناوين المحددة ({n})",
  "Saving…": "جارٍ الحفظ…",
  "{from} to {to} of {n}": "{from} إلى {to} من {n}",
  "Only the first {n} are listed; the others follow once these are done.": "تُعرض أول {n} فقط؛ وتظهر البقية بعد الانتهاء منها.",
  "Addresses changed: {n}.": "عناوين تم تغييرها: {n}.",
  "Addresses changed: {n}. Left alone, as someone changed them meanwhile: {m}.": "عناوين تم تغييرها: {n}. عناوين تُركت كما هي لأن شخصًا عدّلها في هذه الأثناء: {m}.",
  "The addresses couldn't be read. Try again.": "تعذرت قراءة العناوين. حاول مرة أخرى.",
  "The addresses couldn't be changed. Try again.": "تعذر تغيير العناوين. حاول مرة أخرى.",
};

export const adt = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
