import { language, t } from "../../i18n/i18n";

/** Shared by Settings → Adoption and Platform → Adoption (backlog 9.1.23, ADO-1). */
export const PERIODS = [4, 8, 12] as const;

// These pages' Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Adoption": "مدى الاستخدام",
  "Last {n} weeks": "آخر {n} أسابيع",
  "Period": "الفترة",
  "Adoption score": "درجة الاستخدام",
  "People": "الأشخاص",
  "Person": "الشخص",
  "Modules": "الوحدات",
  "Module": "الوحدة",
  "Weeks": "الأسابيع",
  "Score": "الدرجة",
  "Good": "جيد",
  "Partly used": "مستخدم جزئيًا",
  "Low": "منخفض",
  "before": "سابقًا",
  "of": "من",
  "active": "نشط",
  "People active": "الأشخاص النشطون",
  "Actions recorded": "الإجراءات المسجلة",
  "People score": "درجة الأشخاص",
  "Module score": "درجة الوحدات",
  "Active weeks": "الأسابيع النشطة",
  "Weeks used": "أسابيع الاستخدام",
  "Actions": "الإجراءات",
  "Sign-ins": "مرات الدخول",
  "Last active": "آخر نشاط",
  "Last used": "آخر استخدام",
  "Used by": "يستخدمها",
  "Works in": "يعمل في",
  "Not used": "غير مستخدمة",
  "Never in this period": "لا نشاط في هذه الفترة",
  "Invite not accepted": "لم تُقبل الدعوة",
  "Not measured": "غير مقيسة",
  "Week": "الأسبوع",
  "Company": "الشركة",
  "Companies": "الشركات",
  "Average score": "متوسط الدرجة",
  "Low use": "استخدام منخفض",
  "No staff": "لا موظفين",
  "Nothing to show": "لا شيء لعرضه",
  "The adoption score could not be loaded": "تعذّر تحميل درجة الاستخدام",
  "How much your company uses MyTrade, from the audit log. A person's score is the share of weeks in which they signed in or did something that is recorded; a module's, the share of 4-week periods in which somebody worked in it. The company's score is half the average of its people and half the average of its modules. Looking at pages is not recorded, so a person who stays signed in and only reads can look inactive; attendance punches are not recorded either, so Attendance has no score.":
    "مدى استخدام شركتك لـ MyTrade من سجل التدقيق. درجة الشخص هي نسبة الأسابيع التي سجّل فيها الدخول أو قام بإجراء مسجَّل؛ ودرجة الوحدة هي نسبة فترات الأربعة أسابيع التي عمل فيها أحد بها. درجة الشركة نصفها متوسط أشخاصها ونصفها متوسط وحداتها. لا يُسجَّل تصفّح الصفحات، لذا قد يبدو من يبقى مسجّل الدخول ويكتفي بالقراءة غير نشط؛ ولا تُسجَّل بصمات الحضور أيضًا، لذا لا درجة لوحدة الحضور.",
  "Every active company's adoption score, least used first. Figures come from each company's audit log and count its staff only.":
    "درجة استخدام كل شركة نشطة، الأقل استخدامًا أولًا. تأتي الأرقام من سجل تدقيق كل شركة وتحتسب موظفيها فقط.",
};

export const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

// AppModule codes in the words the menu uses
const MODULE_NAMES: Record<string, string> = {
  CRM: "CRM", PURCHASE: "Purchase", SALES: "Sales", INVOICE: "Finance", INVENTORY: "Inventory", HRM: "Payroll & HR",
  ATTENDANCE: "Attendance & leave", DELIVERY: "Delivery", PRODUCT_CATALOGUE: "Products, customers & vendors",
};
export const moduleName = (code: string) => t(MODULE_NAMES[code] ?? code);

export type Level = "Good" | "Partly used" | "Low";
export const levelOf = (score: number): Level => (score >= 70 ? "Good" : score >= 40 ? "Partly used" : "Low");
const PILL: Record<Level, string> = {
  Good: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  "Partly used": "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  Low: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
};

export const ScorePill = ({ score }: { score?: number | null }) =>
  score == null ? <span className="text-sm text-slate-400">—</span> : (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${PILL[levelOf(score)]}`}>
      {score}<span className="font-medium">{tx(levelOf(score))}</span>
    </span>
  );

export const toneOf = (score?: number | null): "green" | "red" | "slate" =>
  score == null ? "slate" : score >= 70 ? "green" : score < 40 ? "red" : "slate";

export const PeriodSelect = ({ weeks, onChange }: { weeks: number; onChange: (weeks: number) => void }) => (
  <select aria-label={tx("Period")} value={weeks} onChange={(e) => onChange(Number(e.target.value))}
    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-700 dark:border-gray-700 dark:bg-[#222222] dark:text-white">
    {PERIODS.map((n) => <option key={n} value={n}>{tx("Last {n} weeks", { n })}</option>)}
  </select>
);
