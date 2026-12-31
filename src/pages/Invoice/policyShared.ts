// The expense policy (ap.expense-policy): what the company pays back on expense claims. Shapes, words in both languages, and
// how a note on an expense is said. Shared by My Expenses, Expense Claims and the policy form.
import { language } from "../../i18n/i18n";
import { formatMoney, weekdayName } from "../../company/format";
import { CLAIMS_API, MY_CLAIMS_API, say } from "./claimsShared";

export const POLICY_API = `${CLAIMS_API}/policy`;
export const MY_POLICY_API = `${MY_CLAIMS_API}/policy`;

export interface PolicyLimit {
  category: string;
  perExpense?: number | null;
  perDay?: number | null;
}

export interface ExpensePolicy {
  set: boolean;
  currency?: string | null;
  outdated: boolean;
  receiptAbove?: number | null;
  mostDays?: number | null;
  daysOff: string[];
  note?: string | null;
  limits: PolicyLimit[];
  categories: string[];
}

export interface PolicyNote {
  code: string;
  limit?: number | null;
  spent?: number | null;
  days?: number | null;
  day?: string | null;
}

const AR: Record<string, string> = {
  "Expense policy": "سياسة المصروفات",
  "What the company pays back on expense claims. Employees see it, and both of you see what doesn't fit. Nothing is refused by itself.":
    "ما تسدّده الشركة في مطالبات المصروفات. يراها الموظفون، ويظهر لكم ولهم ما لا يوافقها. لا يُرفض شيء تلقائيًا.",
  "Limits": "الحدود",
  "Leave a field empty for no limit. Amounts in {currency}.": "اترك الخانة فارغة إن لم يكن هناك حد. المبالغ بعملة {currency}.",
  "Most per expense": "الحد الأقصى للمصروف الواحد",
  "Most per day": "الحد الأقصى لليوم",
  "Receipt needed above": "يلزم إيصال لما يزيد على",
  "0 means every expense needs one": "الصفر يعني أن كل مصروف يحتاج إلى إيصال",
  "Send within (days)": "الإرسال خلال (أيام)",
  "Counted from the day of the expense": "تُحسب من يوم المصروف",
  "Days off": "أيام العطلة",
  "Expenses on these days are marked, so someone asks what they were for.": "تُعلَّم مصروفات هذه الأيام ليُسأل عن غرضها.",
  "A note to employees (optional)": "ملاحظة للموظفين (اختياري)",
  "Save policy": "حفظ السياسة",
  Cancel: "إلغاء",
  Close: "إغلاق",
  "Expense policy saved": "حُفظت سياسة المصروفات",
  "The expense policy was not saved": "لم تُحفظ سياسة المصروفات",
  "The expense policy could not be loaded": "تعذّر تحميل سياسة المصروفات",
  "These amounts are in {old}, but the company now uses {now}. They aren't checked until you save them again.":
    "هذه المبالغ بعملة {old} بينما تستخدم الشركة الآن {now}. لن يُتحقق منها حتى تحفظها من جديد.",
  "No policy has been written yet.": "لم تُكتب سياسة بعد.",
  "What the company pays back": "ما تسدّده الشركة",
  "up to {amount} each": "حتى {amount} لكل مصروف",
  "up to {amount} a day": "حتى {amount} في اليوم",
  "Every expense needs a receipt.": "كل مصروف يحتاج إلى إيصال.",
  "An expense above {amount} needs a receipt.": "كل مصروف يزيد على {amount} يحتاج إلى إيصال.",
  "Send expenses within {days} days.": "أرسل المصروفات خلال {days} يومًا.",
  "Policy: up to {limit} for one expense": "السياسة: حتى {limit} للمصروف الواحد",
  "Policy: up to {limit} a day; that day comes to {spent}": "السياسة: حتى {limit} في اليوم؛ ومجموع ذلك اليوم {spent}",
  "Policy: every expense needs a receipt": "السياسة: كل مصروف يحتاج إلى إيصال",
  "Policy: a receipt is needed above {limit}": "السياسة: يلزم إيصال لما يزيد على {limit}",
  "Policy: to be sent within {days} days": "السياسة: يُرسل خلال {days} يومًا",
  "Policy: it was on a day off ({day})": "السياسة: كان في يوم عطلة ({day})",
  "Some of it doesn't fit the expense policy. Correct it, or send it as it is: finance sees the same notes and decides.":
    "بعض ما فيها لا يوافق سياسة المصروفات. صحّحه، أو أرسلها كما هي: ترى المالية الملاحظات نفسها وتقرّر.",
  "Send anyway": "إرسال على أي حال",
  // What the server answers
  "Enter 0 or more": "أدخل صفرًا أو أكثر",
  "From 1 to 730 days": "من يوم واحد إلى 730 يومًا",
  "Leave at least one working day": "اترك يوم عمل واحدًا على الأقل",
  "The limit for a day can't be less than for one expense": "لا يمكن أن يكون حد اليوم أقل من حد المصروف الواحد",
};

/** The policy's own words in Arabic, else those of the claims pages. */
export const sayPolicy = (text: string, values?: Record<string, string>): string => {
  const arabic = language() === "ar" ? AR[text] : undefined;
  if (!arabic) return say(text, values);
  return Object.entries(values ?? {}).reduce((s, [key, value]) => s.split(`{${key}}`).join(value), arabic);
};

export const policyNoteText = (note: PolicyNote, currency?: string | null): string => {
  const money = (v?: number | null) => formatMoney(v ?? 0, currency ?? undefined);
  switch (note.code) {
    case "OVER_EXPENSE": return sayPolicy("Policy: up to {limit} for one expense", { limit: money(note.limit) });
    case "OVER_DAY": return sayPolicy("Policy: up to {limit} a day; that day comes to {spent}", { limit: money(note.limit), spent: money(note.spent) });
    case "RECEIPT": return Number(note.limit) === 0 ? sayPolicy("Policy: every expense needs a receipt") : sayPolicy("Policy: a receipt is needed above {limit}", { limit: money(note.limit) });
    case "LATE": return sayPolicy("Policy: to be sent within {days} days", { days: String(note.days) });
    case "DAY_OFF": return sayPolicy("Policy: it was on a day off ({day})", { day: weekdayName(note.day ?? "", "long") });
    default: return note.code;
  }
};
