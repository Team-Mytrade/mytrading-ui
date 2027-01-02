// What the AI usage panel (Company Settings) and the AI usage dashboard share.
import { pathWords } from "../../shortpaths/ShortPathDialog";

// Its own Arabic (the shared dictionary is edited by other work at the same time)
export const aiWords = pathWords({
  "AI uses this month": "استخدامات الذكاء الاصطناعي هذا الشهر",
  "{used} of {limit} ({percent}%)": "{used} من {limit} ({percent}%)",
  "{used} · no limit": "{used} · بلا حد",
  "Your plan doesn't include AI features.": "لا تتضمن خطتك ميزات الذكاء الاصطناعي.",
  "{percent}% of this month's AI uses are used.": "استُخدم {percent}% من استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "All of this month's AI uses are used. AI features work again after the reset, or ask your provider for a larger allowance.":
    "استُنفدت كل استخدامات الذكاء الاصطناعي لهذا الشهر. تعود الميزات للعمل بعد التجديد، أو اطلب من مزوّدك حدًا أكبر.",
  "Resets on {date}": "يتجدد في {date}",
  "Tokens by service this month": "الرموز حسب الخدمة هذا الشهر",
  "Service": "الخدمة",
  "Uses": "الاستخدامات",
  "Failed": "فشلت",
  "Input tokens": "رموز الإدخال",
  "Output tokens": "رموز الإخراج",
  "Total": "الإجمالي",
  "Finance": "المالية",
  "Sales": "المبيعات",
  "Purchase": "المشتريات",
  "CRM": "إدارة علاقات العملاء",
  "Payroll": "الرواتب",
  "Questions, products and names": "الأسئلة والمنتجات والأسماء",
  "Other": "أخرى",
  "No AI uses yet this month.": "لا استخدامات للذكاء الاصطناعي هذا الشهر بعد.",
  "Could not load the tokens by service.": "تعذّر تحميل الرموز حسب الخدمة.",
  "The limit counts uses, not tokens. Failed calls don't count, and their tokens may be missing here.":
    "يُحسب الحد بالاستخدامات لا بالرموز. لا تُحسب المحاولات الفاشلة، وقد لا تظهر رموزها هنا.",
  "AI usage": "استخدام الذكاء الاصطناعي",
  "Tokens this month": "الرموز هذا الشهر",
  "Failed calls": "المحاولات الفاشلة",
  "Average tokens per use": "متوسط الرموز لكل استخدام",
  "No limit": "بلا حد",
  "of {limit} ({percent}%)": "من {limit} ({percent}%)",
  "{input} in · {output} out": "{input} إدخال · {output} إخراج",
  "{percent}% of all calls": "{percent}% من كل المحاولات",
  "Input and output together": "الإدخال والإخراج معًا",
  "Tokens by service": "الرموز حسب الخدمة",
  "Where this month's tokens went": "أين ذهبت رموز هذا الشهر",
  "Details by service": "التفاصيل حسب الخدمة",
  "Uses, failed calls and tokens this month": "الاستخدامات والمحاولات الفاشلة والرموز هذا الشهر",
  "Input": "إدخال",
  "Output": "إخراج",
  "Share": "الحصة",
  "AI features are off for your company.": "ميزات الذكاء الاصطناعي متوقفة في شركتك.",
  "Open Company Settings": "افتح إعدادات الشركة",
  "AI settings": "إعدادات الذكاء الاصطناعي",
});

/** One service's AI calls this month: GET /v1/api/user/company/ai/usage/month (administrators). */
export interface ServiceTotal { service: string; uses: number; failed: number; inputTokens: number; outputTokens: number }

export const SERVICE_NAMES: Record<string, string> = {
  INVOICE: "Finance", SALES: "Sales", PURCHASE: "Purchase", CRM: "CRM", PAYROLL: "Payroll", COMMON: "Questions, products and names",
};
/** From this share of the allowance on, a warning. */
export const WARN_AT = 80;
