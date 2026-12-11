// What both portals share (PUR-1): this feature's Arabic, and the person's own account (password and two-step sign-in).
import { useContext, useState } from "react";
import axios from "axios";
import { KeyRound } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON } from "../Payroll/hrmsUi";
import TwoStepSignInCard from "../profile/TwoStepSignInCard";
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Vendor portal": "بوابة الموردين",
  "Vendor portal accounts": "حسابات بوابة الموردين",
  "My account": "حسابي",
  "Orders": "الطلبات",
  "Change password": "تغيير كلمة المرور",
  "Current password": "كلمة المرور الحالية",
  "New password": "كلمة المرور الجديدة",
  "Type it again": "أعد كتابتها",
  "At least 8 characters, with a capital letter, a number and a symbol.": "8 أحرف على الأقل، مع حرف كبير ورقم ورمز.",
  "The two new passwords are not the same.": "كلمتا المرور الجديدتان غير متطابقتين.",
  "Password changed": "تم تغيير كلمة المرور",
  "You've been signed out on your other devices.": "تم تسجيل خروجك من أجهزتك الأخرى.",
  "Please sign in again with your new password.": "يرجى تسجيل الدخول مجددًا بكلمة المرور الجديدة.",
  "The password could not be changed": "تعذّر تغيير كلمة المرور",
  "Saving…": "جارٍ الحفظ…",
  "Purchase order": "أمر الشراء",
  "Order date": "تاريخ الطلب",
  "Wanted by": "مطلوب بحلول",
  "Status": "الحالة",
  "Total": "الإجمالي",
  "Your answer": "ردك",
  "Not answered": "لم يُرد عليه",
  "Accepted": "مقبول",
  "Declined": "مرفوض",
  "Sent": "مُرسل",
  "Partly received": "مستلم جزئيًا",
  "Received": "مستلم",
  "Cancelled": "ملغى",
  "No orders yet.": "لا طلبات بعد.",
  "Loading…": "جارٍ التحميل…",
  "Your orders could not be loaded": "تعذّر تحميل طلباتك",
  "The order could not be loaded": "تعذّر تحميل الطلب",
  "Open": "فتح",
  "Back to orders": "العودة إلى الطلبات",
  "Download PDF": "تنزيل PDF",
  "The PDF could not be made": "تعذّر إنشاء ملف PDF",
  "Product": "المنتج",
  "Quantity": "الكمية",
  "Unit price": "سعر الوحدة",
  "Received so far": "المستلم حتى الآن",
  "Promised for": "موعد التسليم الموعود",
  "Deliver to": "التسليم إلى",
  "Payment terms": "شروط الدفع",
  "Notes": "ملاحظات",
  "Terms": "الشروط",
  "Accept the order": "قبول الطلب",
  "Decline the order": "رفض الطلب",
  "Change your answer": "تغيير ردك",
  "Give the date you will deliver each line.": "أدخل تاريخ تسليم كل سطر.",
  "Same date for every line": "التاريخ نفسه لكل الأسطر",
  "Note (optional)": "ملاحظة (اختيارية)",
  "Why do you decline it?": "لماذا ترفضه؟",
  "Prices and quantities can't be changed here. If they are wrong, decline the order and say why.":
    "لا يمكن تغيير الأسعار والكميات هنا. إن كانت خاطئة فارفض الطلب واذكر السبب.",
  "Send your answer": "أرسل ردك",
  "Answer sent. The buyer has been told.": "أُرسل ردك وأُبلغ المشتري.",
  "Your answer could not be sent": "تعذّر إرسال ردك",
  "Answered by {who} on {when}": "ردّ {who} في {when}",
  "This order can no longer be answered.": "لم يعد بالإمكان الرد على هذا الطلب.",
  "Questions about an order? Please contact {company}.": "أسئلة عن طلب؟ يرجى التواصل مع {company}.",
  "Sign out": "تسجيل الخروج",
  "Vendor": "المورد",
  "Person": "الشخص",
  "Email": "البريد الإلكتروني",
  "Invite a person": "دعوة شخص",
  "First name": "الاسم الأول",
  "Last name": "اسم العائلة",
  "Send invitation": "إرسال الدعوة",
  "Close": "إغلاق",
  "Invited": "مدعو",
  "Active": "نشط",
  "Stopped": "موقوف",
  "Send the invitation again": "إعادة إرسال الدعوة",
  "Stop access": "إيقاف الوصول",
  "Restore access": "استعادة الوصول",
  "No vendor portal accounts yet.": "لا حسابات في بوابة الموردين بعد.",
  "Invite people at a vendor to see the purchase orders sent to that vendor and accept or decline each with delivery dates, and to follow their deliveries, bills, payments and statement. They can't see anything else or change prices or quantities.":
    "ادعُ أشخاصًا لدى مورد لرؤية أوامر الشراء المرسلة إليه وقبول كل منها أو رفضه مع مواعيد التسليم، ومتابعة تسليماتهم وفواتيرهم ومدفوعاتهم وكشف حسابهم. لا يرون شيئًا آخر ولا يغيّرون الأسعار أو الكميات.",
  "Choose the vendor and enter the person's name and email.": "اختر المورد وأدخل اسم الشخص وبريده الإلكتروني.",
  "Invitation sent to {email}.": "أُرسلت الدعوة إلى {email}.",
  "The account is ready but the email could not be sent": "الحساب جاهز لكن تعذّر إرسال البريد",
  "Check the mail settings, then send the invitation again.": "تحقق من إعدادات البريد ثم أعد إرسال الدعوة.",
  "The account could not be created": "تعذّر إنشاء الحساب",
  "The email could not be sent": "تعذّر إرسال البريد",
  "Check the mail settings.": "تحقق من إعدادات البريد.",
  "Stop portal access for {email}?": "إيقاف وصول {email} إلى البوابة؟",
  "The account could not be changed": "تعذّر تغيير الحساب",
  "Portal accounts could not be loaded": "تعذّر تحميل حسابات البوابة",
  "Vendor's answer": "رد المورد",
  "The vendor hasn't answered in the vendor portal yet.": "لم يرد المورد في بوابة الموردين بعد.",
  "Accepted by the vendor": "قبله المورد",
  "Declined by the vendor": "رفضه المورد",
  "All lines by {date}": "كل الأسطر بحلول {date}",
};

/** This feature's words in the person's language (the shared dictionary is edited by other work at the same time). */
export const tv = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const STRONG = (p: string) => p.length >= 8 && /[A-Z]/.test(p) && /[0-9]/.test(p) && /[^A-Za-z0-9]/.test(p);

/** A portal person's own password: the current one, then the new one twice. Other devices are signed out. */
function ChangePasswordCard() {
  const { reauthenticate } = useContext(AuthContext);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const weak = next.length > 0 && !STRONG(next);
  const different = again.length > 0 && again !== next;

  const save = async () => {
    if (!current || !STRONG(next) || next !== again) return;
    setBusy(true);
    try {
      await axios.post("/v1/api/user/access/change-password", { currentPassword: current, newPassword: next });
      try {
        await reauthenticate(next);
        ToasterService.success(tv("Password changed"), tv("You've been signed out on your other devices."));
      } catch {
        ToasterService.success(tv("Password changed"), tv("Please sign in again with your new password."));
      }
      setCurrent("");
      setNext("");
      setAgain("");
    } catch (err) {
      ToasterService.error(tv("The password could not be changed"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <h2 className={`${CARD_TITLE} flex items-center gap-2`}><KeyRound className="h-4 w-4" /> {tv("Change password")}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={LABEL} htmlFor="pp-current">{tv("Current password")}</label>
          <input id="pp-current" type="password" autoComplete="current-password" className={INPUT} value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-new">{tv("New password")}</label>
          <input id="pp-new" type="password" autoComplete="new-password" className={INPUT} value={next} onChange={(e) => setNext(e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-again">{tv("Type it again")}</label>
          <input id="pp-again" type="password" autoComplete="new-password" className={INPUT} value={again} onChange={(e) => setAgain(e.target.value)} />
        </div>
      </div>
      <p className={`text-xs ${weak ? "text-rose-600" : "text-slate-500"}`}>{tv("At least 8 characters, with a capital letter, a number and a symbol.")}</p>
      {different && <p className="text-xs text-rose-600">{tv("The two new passwords are not the same.")}</p>}
      <div className="flex justify-end">
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || !current || !STRONG(next) || next !== again} onClick={() => void save()}>
          {busy ? tv("Saving…") : tv("Change password")}
        </button>
      </div>
    </div>
  );
}

/** Both portals' My account tab: the password and the authenticator app. */
export function PortalAccountSettings() {
  return (
    <div className="space-y-4">
      <ChangePasswordCard />
      <TwoStepSignInCard />
    </div>
  );
}
