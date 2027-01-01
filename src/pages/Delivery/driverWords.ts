// Driver Mode's own words: English is the key. The Arabic is here so the shared dictionary stays untouched.
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Sharing location": "تتم مشاركة الموقع",
  "Starting GPS…": "جارٍ تشغيل GPS…",
  "Location isn't shared": "لا تتم مشاركة الموقع",
  "To deliver": "للتسليم",
  "Done today": "تم اليوم",
  "Next:": "التالي:",
  "Nothing left to deliver": "لا شيء متبقٍ للتسليم",
  "{done} of {all} deliveries": "{done} من {all} توصيلات",
  "By GPS, since {time}": "حسب GPS، منذ {time}",
  "GPS within {m} m": "دقة GPS ‏{m} م",
  "No position yet": "لا موقع بعد",
  "{n} s ago": "قبل {n} ث",
  "{n} min ago": "قبل {n} د",
  "Waiting": "بالانتظار",
  "Due {date}": "موعدها {date}",
  "On a trip with {name}": "في رحلة مع {name}",
  "At the customer, tap Delivered, Partly or Not delivered.": "عند العميل انقر «تم التسليم» أو «جزئيًا» أو «لم يُسلَّم».",
  "No vehicles are set up yet": "لا توجد مركبات بعد",
  "Add your delivery vehicles first. Drivers then choose theirs here.": "أضف مركبات التوصيل أولًا، ثم يختار كل سائق مركبته هنا.",
  "Add a vehicle": "إضافة مركبة",
  "Choose a vehicle to see its deliveries.": "اختر مركبة لعرض توصيلاتها.",
  "{n} position(s) are kept on this phone and sent when you are back online.": "مواقع محفوظة على هذا الهاتف ({n}) وتُرسل عند عودة الاتصال.",
  "The list may be out of date: it couldn't be read again.": "قد تكون القائمة قديمة: تعذّرت قراءتها مجددًا.",
  "{plate} stops sharing its location.": "تتوقف {plate} عن مشاركة موقعها.",
  "Deliveries still open: {n}.": "توصيلات ما زالت مفتوحة: {n}.",
  "This trip was ended. Start a new trip to keep sharing your location.": "انتهت هذه الرحلة. ابدأ رحلة جديدة لمواصلة مشاركة موقعك.",
  "Trip ended. {km} km recorded.": "انتهت الرحلة. سُجّل {km} كم.",
  "Say why the delivery did not go through": "اذكر سبب عدم إتمام التسليم",
  "e.g. Signed by store manager": "مثال: وقّعه مدير المتجر",
  "Could not load your vehicles": "تعذّر تحميل مركباتك",
  "Could not load your deliveries": "تعذّر تحميل توصيلاتك",
  "Could not start the trip": "تعذّر بدء الرحلة",
  "Could not end the trip": "تعذّر إنهاء الرحلة",
  "Could not update the delivery": "تعذّر تحديث التوصيل",
  "Could not send the code": "تعذّر إرسال الرمز",
};

/** The text in the screen language: this page's Arabic first, then the shared dictionary. */
export const td = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** How long ago something was sent, in the words of a phone screen. */
export const ago = (at: number): string => {
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  return seconds < 60 ? td("{n} s ago", { n: seconds }) : td("{n} min ago", { n: Math.round(seconds / 60) });
};
