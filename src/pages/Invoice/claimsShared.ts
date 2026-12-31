// Expense claims (FIN-6): what employees paid for the company. Shared by My Expenses (the employee's own claims) and
// Expense Claims (finance): shapes, words in both languages, and how receipts are opened.
import axios from "axios";
import { language, t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";

export const MY_CLAIMS_API = "/v1/api/invoice/my-expense-claims";
export const CLAIMS_API = "/v1/api/invoice/expense-claims";
/** The pages show their own messages. */
export const QUIET = { quiet: true } as object;

export type ClaimStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REFUSED" | "PAID";

export interface Claim {
  id: number;
  number?: string | null;
  employeeId: number;
  employeeCode?: string | null;
  employeeName?: string | null;
  purpose: string;
  status: ClaimStatus;
  currency?: string | null;
  total?: number | null;
  approvedTotal?: number | null;
  submittedAt?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  answer?: string | null;
  paidOn?: string | null;
  paymentMethod?: string | null;
  bankAccountId?: number | null;
  paymentReference?: string | null;
  own: boolean;
}

export interface ClaimFlag {
  code: string;
  reference?: string | null;
}

export interface ClaimLine {
  id: number;
  date?: string | null;
  category?: string | null;
  description?: string | null;
  currency?: string | null;
  amount?: number | null;
  rate?: number | null;
  companyAmount?: number | null;
  approvedAmount?: number | null;
  accountId?: number | null;
  fileId?: number | null;
  flags: ClaimFlag[];
  /** What doesn't fit the expense policy (policyShared.ts). */
  policy?: { code: string; limit?: number | null; spent?: number | null; days?: number | null; day?: string | null }[];
}

export interface ClaimFile {
  id: number;
  fileName: string;
  mediaType: string;
  fileSize: number;
}

export interface ClaimDetail {
  claim: Claim;
  lines: ClaimLine[];
  files: ClaimFile[];
}

export interface MyClaims {
  currency: string;
  categories: string[];
  canRead: boolean;
  claims: Claim[];
}

export interface ReadLine {
  date?: string | null;
  category?: string | null;
  description?: string | null;
  currency?: string | null;
  amount?: number | null;
  fileId: number;
  notes: string[];
}

const AR: Record<string, string> = {
  "My Expenses": "مصروفاتي",
  "Expense Claims": "مطالبات المصروفات",
  "What you paid for the company, and what is paid back to you": "ما دفعته عن الشركة وما يُسدَّد لك",
  "What employees paid for the company: approve it, then pay it back": "ما دفعه الموظفون عن الشركة: اعتمده ثم سدّده لهم",
  "New claim": "مطالبة جديدة",
  "Add a photo of each receipt, say what it was for, and send it to finance.": "أضف صورة لكل إيصال، واكتب الغرض منه، ثم أرسلها إلى المالية.",
  "No claims yet": "لا توجد مطالبات بعد",
  "No claims here": "لا توجد مطالبات هنا",
  "Your claims could not be loaded": "تعذّر تحميل مطالباتك",
  "The claims could not be loaded": "تعذّر تحميل المطالبات",
  "The claim could not be opened": "تعذّر فتح المطالبة",
  Draft: "مسودة",
  "With finance": "لدى المالية",
  Approved: "معتمدة",
  "Not approved": "غير معتمدة",
  Paid: "مدفوعة",
  "To decide": "بانتظار القرار",
  "To pay": "بانتظار الدفع",
  All: "الكل",
  "Expenses, {month}": "مصروفات {month}",
  "What the claim is for": "الغرض من المطالبة",
  "Add receipts": "إضافة إيصالات",
  "Photos or PDFs, up to 10 MB each": "صور أو ملفات PDF، حتى 10 ميغابايت لكل ملف",
  "Fill in from the receipts": "تعبئة من الإيصالات",
  "Reading receipt {n} of {total}…": "قراءة الإيصال {n} من {total}…",
  "Claude (Anthropic's AI) reads the date, amount and shop. Check each one before you send it.": "يقرأ Claude (الذكاء الاصطناعي من Anthropic) التاريخ والمبلغ والمتجر. راجع كل إيصال قبل الإرسال.",
  "Add without a receipt": "إضافة بلا إيصال",
  "Expense {n}": "المصروف {n}",
  Date: "التاريخ",
  "Kind of expense": "نوع المصروف",
  "Choose…": "اختر…",
  "What it was for": "الغرض",
  "Amount on the receipt": "المبلغ في الإيصال",
  Currency: "العملة",
  "Charged to you in {currency}": "المبلغ المحمَّل عليك بعملة {currency}",
  "Leave empty to use the company's rate of that day": "اتركه فارغًا لاستخدام سعر الصرف لدى الشركة في ذلك اليوم",
  "Open the receipt": "فتح الإيصال",
  "No receipt": "بلا إيصال",
  "Remove this expense": "حذف هذا المصروف",
  Receipt: "الإيصال",
  Total: "الإجمالي",
  "Save draft": "حفظ المسودة",
  "Send to finance": "إرسال إلى المالية",
  "Delete claim": "حذف المطالبة",
  "Delete this claim and its receipts? This can't be undone.": "حذف هذه المطالبة وإيصالاتها؟ لا يمكن التراجع عن ذلك.",
  Delete: "حذف",
  "Take it back": "سحب المطالبة",
  "Change and send again": "تعديل وإعادة إرسال",
  "Saved as a draft": "حُفظت كمسودة",
  "Sent to finance": "أُرسلت إلى المالية",
  "Taken back: you can change it": "سُحبت: يمكنك تعديلها",
  "The claim was deleted": "حُذفت المطالبة",
  "The claim was not saved": "لم تُحفظ المطالبة",
  "The claim was not sent": "لم تُرسل المطالبة",
  "The claim was not deleted": "لم تُحذف المطالبة",
  "The claim was not taken back": "لم تُسحب المطالبة",
  "The receipt was not added": "لم يُضف الإيصال",
  "The receipt was not removed": "لم يُحذف الإيصال",
  "The receipt could not be read": "تعذّرت قراءة الإيصال",
  "The receipt could not be opened": "تعذّر فتح الإيصال",
  "No receipt was found on it: fill it in yourself": "لم يُعثر على إيصال فيه: عبّئه بنفسك",
  "This looks like a bill that isn't paid yet. Only claim what you paid.": "يبدو أنها فاتورة لم تُدفع بعد. طالب فقط بما دفعته.",
  "This looks like a refund: money that came back.": "يبدو أنه استرداد: مبلغ عاد إليك.",
  "This doesn't look like a receipt.": "لا يبدو هذا إيصالًا.",
  "Only the card slip: the receipt itself shows what was bought.": "قسيمة البطاقة فقط: الإيصال نفسه يبيّن ما اشتُري.",
  "The date couldn't be read: enter it.": "تعذّرت قراءة التاريخ: أدخله.",
  "The date hasn't come yet: check the day and month.": "التاريخ لم يحن بعد: راجع اليوم والشهر.",
  "The amount couldn't be read: enter it.": "تعذّرت قراءة المبلغ: أدخله.",
  "The amounts on it don't add up: check the total.": "المبالغ فيه لا تتطابق: راجع الإجمالي.",
  "Finance: {answer}": "المالية: {answer}",
  "{amount} of {total} approved": "اعتُمد {amount} من {total}",
  "{amount} is owed to you": "لك مبلغ {amount}",
  "Paid back on {date}": "سُدّد في {date}",
  "Sent on {date}": "أُرسلت في {date}",
  "Not sent yet": "لم تُرسل بعد",
  "Your login isn't linked to an employee record; ask HR.": "حسابك غير مرتبط بسجل موظف؛ راجع الموارد البشرية.",
  Back: "رجوع",
  Employee: "الموظف",
  Claim: "المطالبة",
  Sent: "تاريخ الإرسال",
  Claimed: "المطالَب به",
  Status: "الحالة",
  "Waiting for a decision": "بانتظار القرار",
  "Approved, to be paid": "معتمدة وبانتظار الدفع",
  "Paid in the last 30 days": "دُفعت خلال آخر 30 يومًا",
  "Someone else has to decide and pay your own claim.": "يجب أن يقرّر غيرك في مطالبتك وأن يدفعها.",
  "Expense account": "حساب المصروف",
  "Purchases and expenses": "المشتريات والمصروفات",
  "Pay back": "المبلغ المسدَّد",
  "Say why less is paid back; the employee sees it": "اذكر سبب تسديد مبلغ أقل؛ يراه الموظف",
  "A note to the employee (optional)": "ملاحظة للموظف (اختياري)",
  "Why? The employee sees it": "ما السبب؟ يراه الموظف",
  Refuse: "رفض",
  "Refuse the claim": "رفض المطالبة",
  "Approve {amount}": "اعتماد {amount}",
  "Claim approved": "اعتُمدت المطالبة",
  "Claim refused": "رُفضت المطالبة",
  "The claim was not approved": "لم تُعتمد المطالبة",
  "The claim was not refused": "لم تُرفض المطالبة",
  "Approving books it as an expense and as money owed to the employee.": "الاعتماد يقيّدها مصروفًا ومبلغًا مستحقًا للموظف.",
  "Paid on": "تاريخ الدفع",
  "Paid by": "طريقة الدفع",
  "Paid from": "الدفع من",
  Reference: "المرجع",
  "Record payment of {amount}": "تسجيل دفع {amount}",
  "Records a payment you made; no money is sent from here.": "يسجّل دفعة أجريتها؛ لا يُرسل أي مال من هنا.",
  "Payment recorded": "سُجّلت الدفعة",
  "The payment was not recorded": "لم تُسجّل الدفعة",
  "Undo the approval": "التراجع عن الاعتماد",
  "Undo the payment": "التراجع عن الدفع",
  "Undone": "تم التراجع",
  "It was not undone": "لم يتم التراجع",
  "The booking is reversed and the claim waits for a decision again.": "يُعكس القيد وتعود المطالبة بانتظار القرار.",
  "The booking of the payment is reversed and the claim waits to be paid again.": "يُعكس قيد الدفع وتعود المطالبة بانتظار الدفع.",
  "Approved by {name} on {date}": "اعتمدها {name} في {date}",
  "Refused by {name} on {date}": "رفضها {name} في {date}",
  "Nobody has claimed anything yet. Employees send their claims from My Expenses.": "لم يطالب أحد بشيء بعد. يرسل الموظفون مطالباتهم من صفحة «مصروفاتي».",
  "Older than 90 days when it was sent": "مضى عليه أكثر من 90 يومًا عند الإرسال",
  "Twice on this claim: same day and amount": "مكرر في هذه المطالبة: اليوم والمبلغ نفساهما",
  "The same receipt file is on {number}": "ملف الإيصال نفسه موجود في {number}",
  "{number} has an expense of the same day and amount": "في {number} مصروف باليوم والمبلغ نفسيهما",
  "Expenses & Revenue has {number} with the same day and amount": "في المصروفات والإيرادات قيد {number} باليوم والمبلغ نفسيهما",
  "rate {rate}": "السعر {rate}",
  // What the server answers
  "Say what the claim is for": "اكتب الغرض من المطالبة",
  "Add at least one expense first": "أضف مصروفًا واحدًا على الأقل أولًا",
  "This file is on the claim already": "هذا الملف مضاف إلى المطالبة بالفعل",
  "Enter an amount greater than zero": "أدخل مبلغًا أكبر من صفر",
  "It is with finance; take it back first to change it": "المطالبة لدى المالية؛ اسحبها أولًا لتعديلها",
  "It is approved and can't be changed": "المطالبة معتمدة ولا يمكن تعديلها",
  "This claim is waiting for a decision": "هذه المطالبة بانتظار القرار",
  "This claim is already approved": "هذه المطالبة معتمدة بالفعل",
  "This claim is already paid": "هذه المطالبة مدفوعة بالفعل",
  "This claim was refused": "رُفضت هذه المطالبة",
  "The employee took this claim back": "سحب الموظف هذه المطالبة",
  "The claim has changed; open it again": "تغيّرت المطالبة؛ افتحها من جديد",
  "Pay back between nothing and what was claimed": "أدخل مبلغًا بين صفر والمبلغ المطالَب به",
  "Nothing would be paid back; refuse the claim instead": "لن يُسدَّد شيء؛ ارفض المطالبة بدلًا من ذلك",
  "Someone else has to decide and pay your own claim": "يجب أن يقرّر غيرك في مطالبتك وأن يدفعها",
  "The payment date can't be in the future": "لا يمكن أن يكون تاريخ الدفع في المستقبل",
};

/** The page's own words in Arabic, else the app's. */
export const say = (text: string, values?: Record<string, string>): string => {
  const arabic = language() === "ar" ? AR[text] : undefined;
  if (!arabic) return t(text, values);
  return Object.entries(values ?? {}).reduce((s, [key, value]) => s.split(`{${key}}`).join(value), arabic);
};

export const problem = (error: unknown, fallback: string): string => say(apiError(error, say(fallback)));

export const STATUS: Record<ClaimStatus, { label: string; tone: string }> = {
  DRAFT: { label: "Draft", tone: "border-slate-200 bg-slate-50 text-slate-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" },
  SUBMITTED: { label: "With finance", tone: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200" },
  APPROVED: { label: "Approved", tone: "border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-200" },
  REFUSED: { label: "Not approved", tone: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200" },
  PAID: { label: "Paid", tone: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" },
};

/** What the reading noticed, in words the employee can act on. */
export const READ_NOTES: Record<string, string> = {
  NOT_PAID: "This looks like a bill that isn't paid yet. Only claim what you paid.",
  REFUND: "This looks like a refund: money that came back.",
  NOT_A_RECEIPT: "This doesn't look like a receipt.",
  CARD_SLIP: "Only the card slip: the receipt itself shows what was bought.",
  NO_DATE: "The date couldn't be read: enter it.",
  FUTURE: "The date hasn't come yet: check the day and month.",
  NO_AMOUNT: "The amount couldn't be read: enter it.",
  TOTAL_DIFFERS: "The amounts on it don't add up: check the total.",
};

const FLAGS: Record<string, string> = {
  NO_RECEIPT: "No receipt",
  OLD: "Older than 90 days when it was sent",
  TWICE: "Twice on this claim: same day and amount",
  SAME_FILE: "The same receipt file is on {number}",
  SAME_EXPENSE: "{number} has an expense of the same day and amount",
  IN_EXPENSES: "Expenses & Revenue has {number} with the same day and amount",
};
export const flagText = (flag: ClaimFlag): string => say(FLAGS[flag.code] ?? flag.code, { number: flag.reference ?? "" });

/** A receipt's file; its address must be given back with URL.revokeObjectURL. */
export const openFile = async (api: string, claimId: number, fileId: number): Promise<{ url: string; pdf: boolean }> => {
  const { data } = await axios.get<Blob>(`${api}/${claimId}/files/${fileId}`, { ...QUIET, responseType: "blob" });
  return { url: URL.createObjectURL(data), pdf: data.type.includes("pdf") };
};
