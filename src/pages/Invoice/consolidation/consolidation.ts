// Consolidated statements of a group of companies (FIN-3, backlog 9.3.1): what the pages share.
import { formatDate } from "../../../company/format";
import { language, t } from "../../../i18n/i18n";
import { INVOICE_API, apiError } from "../invoiceShared";

export const GROUP_API = `${INVOICE_API}/group`;
export const EARLIER_PROFIT = "S:EARLIER_PROFIT";

export type Section = "REVENUE" | "COST_OF_SALES" | "EXPENSES" | "ASSETS" | "LIABILITIES" | "EQUITY" | "UNCLASSIFIED";
type Amounts = Record<string, number>;

export interface Row {
  key: string;
  code: string;
  name: string;
  section: Section;
  /** The company of a line of its own. */
  company: string | null;
  amounts: Amounts;
  eliminations: number;
  total: number;
}

export interface Sum {
  amounts: Amounts;
  eliminations: number;
  total: number;
}

export interface GroupCompany {
  tenantId: string;
  name: string;
  currency: string;
  ownershipPercent: number;
  joinedOn: string | null;
  parent: boolean;
  included: boolean;
  closingRate: number | null;
  minorityProfit: number;
  minorityEquity: number;
  difference: number;
}

export interface Warning {
  kind: string;
  company: string | null;
  detail: string | null;
}

export interface Statements {
  groupName: string;
  currency: string;
  from: string;
  to: string;
  companies: GroupCompany[];
  rows: Row[];
  revenue: Sum;
  costOfSales: Sum;
  grossProfit: Sum;
  expenses: Sum;
  netProfit: Sum;
  minorityProfit: number;
  ownersProfit: number;
  assets: Sum;
  liabilities: Sum;
  earlierProfit: Sum;
  translation: Sum;
  equity: Sum;
  minorityEquity: number;
  ownersEquity: number;
  unclassified: Sum;
  difference: Sum;
  warnings: Warning[];
}

export interface GroupStatus {
  role: "NONE" | "MEMBER" | "PARENT";
  groupName: string | null;
  parentName: string | null;
  currency: string | null;
  members: { tenantId: string; name: string; currency: string; ownershipPercent: number; joinedOn: string | null; parent: boolean }[];
}

export interface AccountView {
  company: string;
  companyName: string;
  accountId: number;
  code: string;
  name: string;
  type: string;
  how: "CHOSEN" | "ROLE" | "CODE" | "NONE";
  parentAccountId: number | null;
}

export interface LineView {
  key: string;
  parentAccountId: number | null;
  code: string;
  name: string;
  type: string;
  companyName: string | null;
}

export interface Accounts {
  accounts: AccountView[];
  lines: LineView[];
}

export interface Entry {
  id: number;
  date: string;
  reverseOn: string | null;
  description: string;
  lines: { key: string; code: string | null; name: string | null; companyName: string | null; debit: number; credit: number }[];
}

/* ================= Statement tables ================= */

/** A line of a printed statement. total null: a heading. amounts null on lines that have no figure per company. */
export interface Printed {
  id: string;
  kind: "head" | "row" | "sum" | "grand" | "note";
  label: string;
  code?: string;
  amounts: Amounts | null;
  eliminations: number | null;
  total: number | null;
}

const head = (id: string, label: string): Printed => ({ id, kind: "head", label, amounts: null, eliminations: null, total: null });
const line = (id: string, kind: Printed["kind"], label: string, sum: Sum, code?: string): Printed => ({ id, kind, label, code, ...sum });
const single = (id: string, kind: Printed["kind"], label: string, total: number, amounts: Amounts | null = null): Printed => ({
  id, kind, label, amounts, eliminations: null, total,
});

const companyName = (s: Statements, tenantId: string) => s.companies.find((c) => c.tenantId === tenantId)?.name ?? tenantId;

const section = (s: Statements, name: Section): Printed[] =>
  s.rows.filter((r) => r.section === name)
    .map((r) => line(r.key, "row", r.company ? `${r.name} (${companyName(s, r.company)})` : r.key.startsWith("P:") ? r.name : tx(r.name), r, r.code));

export const hasMinority = (s: Statements) => s.companies.some((c) => !c.parent && c.included && Number(c.ownershipPercent) < 100);

const minority = (s: Statements, of: "minorityProfit" | "minorityEquity"): Amounts =>
  Object.fromEntries(s.companies.filter((c) => c.included).map((c) => [c.tenantId, c[of]]));

export const profitLines = (s: Statements): Printed[] => [
  head("h-rev", tx("Revenue")),
  ...section(s, "REVENUE"),
  line("rev", "sum", tx("Total revenue"), s.revenue),
  head("h-cos", tx("Cost of sales")),
  ...section(s, "COST_OF_SALES"),
  line("cos", "sum", tx("Total cost of sales"), s.costOfSales),
  line("gross", "grand", tx("Gross profit"), s.grossProfit),
  head("h-exp", tx("Expenses")),
  ...section(s, "EXPENSES"),
  line("exp", "sum", tx("Total expenses"), s.expenses),
  line("net", "grand", tx("Net profit"), s.netProfit),
  ...(hasMinority(s)
    ? [
        single("min", "note", tx("Of which other shareholders"), s.minorityProfit, minority(s, "minorityProfit")),
        single("own", "note", tx("Of which the parent's owners"), s.ownersProfit),
      ]
    : []),
];

const add = (a: Sum, b: Sum): Sum => {
  const amounts: Amounts = { ...a.amounts };
  Object.entries(b.amounts).forEach(([k, v]) => (amounts[k] = Number(amounts[k] ?? 0) + Number(v)));
  return { amounts, eliminations: Number(a.eliminations) + Number(b.eliminations), total: Number(a.total) + Number(b.total) };
};

const nothing = (sum: Sum) => Number(sum.total) === 0 && Number(sum.eliminations) === 0 && Object.values(sum.amounts).every((v) => Number(v) === 0);

export const sheetLines = (s: Statements): Printed[] => {
  const unclassified = section(s, "UNCLASSIFIED");
  return [
    head("h-ass", tx("Assets")),
    ...section(s, "ASSETS"),
    line("ass", "grand", tx("Total assets"), s.assets),
    ...(unclassified.length > 0 ? [head("h-unc", tx("Without a type (counted with the assets)")), ...unclassified, line("unc", "sum", tx("Total without a type"), s.unclassified)] : []),
    head("h-lia", tx("Liabilities")),
    ...section(s, "LIABILITIES"),
    line("lia", "sum", tx("Total liabilities"), s.liabilities),
    head("h-equ", tx("Equity")),
    ...section(s, "EQUITY"),
    line("earlier", "row", tx("Profit of earlier periods"), s.earlierProfit),
    line("profit", "row", tx("Profit of this period"), s.netProfit),
    ...(nothing(s.translation) ? [] : [line("fx", "row", tx("Translation difference"), s.translation)]),
    line("equ", "sum", tx("Total equity"), s.equity),
    ...(hasMinority(s)
      ? [
          single("min", "note", tx("Of which other shareholders"), s.minorityEquity, minority(s, "minorityEquity")),
          single("own", "note", tx("Of which the parent's owners"), s.ownersEquity),
        ]
      : []),
    line("le", "grand", tx("Total liabilities and equity"), add(s.liabilities, s.equity)),
    ...(nothing(s.difference) ? [] : [line("diff", "grand", tx("Does not balance by"), s.difference)]),
  ];
};

export const warningText = (w: Warning): string => {
  const vars = { company: w.company ?? "", detail: w.detail ?? "" };
  switch (w.kind) {
    case "NOT_YET":
      return tx("{company} joins the group on {detail} and is left out of this period.", { ...vars, detail: formatDate(w.detail) });
    case "OLD_RATE":
      return tx("The latest {detail} rate ({company}) is more than 45 days old.", vars);
    case "RATE_BEFORE_FIRST":
      return tx("Some {detail} entries are older than the first {detail} rate; that first rate was used for them.", vars);
    case "OWN_LINE":
      return tx("{detail} of {company} has no account of the parent: it is on a line of its own. Choose one under Accounts.", vars);
    case "NOT_BALANCED":
      return tx("The books of {company} don't balance by {detail} (opening balances typed on accounts).", vars);
    case "REMOVED_ACCOUNT":
      return tx("The entry \"{detail}\" names an account that is gone. Open it under Entries and choose another.", vars);
    default:
      return w.detail ?? w.kind;
  }
};

/* ================= Entries ================= */

export interface DraftLine {
  id: number;
  key: string;
  debit: string;
  credit: string;
}

const thousandths = (text: string): number => {
  const clean = text.trim();
  if (clean === "") return 0;
  return /^\d{1,12}(\.\d{1,3})?$/.test(clean) ? Math.round(Number(clean) * 1000) : NaN;
};

/** Debits, credits and what is missing, or the first mistake; whole thousandths so sums don't drift. */
export const checkDraft = (lines: DraftLine[]): { debit: number; credit: number; problem: string | null } => {
  let debit = 0;
  let credit = 0;
  let problem: string | null = null;
  const used = lines.filter((l) => l.key || l.debit.trim() || l.credit.trim());
  for (const l of used) {
    const d = thousandths(l.debit);
    const c = thousandths(l.credit);
    if (Number.isNaN(d) || Number.isNaN(c)) problem ??= tx("Enter amounts as numbers with at most 3 decimals.");
    else {
      debit += d;
      credit += c;
      if (!l.key) problem ??= tx("Choose the account of every line.");
      else if ((d > 0) === (c > 0)) problem ??= tx("Enter a debit or a credit on every line.");
    }
  }
  if (!problem && used.length < 2) problem = tx("Enter at least two lines.");
  if (!problem && debit !== credit) problem = tx("Debits and credits must be equal.");
  return { debit: debit / 1000, credit: credit / 1000, problem };
};

/** What goes to the server: empty lines left out. */
export const draftBody = (lines: DraftLine[]) =>
  lines.filter((l) => l.key).map((l) => ({ key: l.key, debit: l.debit.trim() ? Number(l.debit) : null, credit: l.credit.trim() ? Number(l.credit) : null }));

/* ================= Words ================= */

/** Server messages start with the field they are about. */
export const groupError = (err: unknown, fallback: string) => apiError(err, fallback).replace(/^[a-zA-Z]+: /, "");

// These pages' Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Consolidation": "القوائم الموحّدة",
  "The consolidated statements could not be loaded": "تعذّر تحميل القوائم الموحّدة",
  "This company isn't in a group": "هذه الشركة ليست ضمن مجموعة",
  "Consolidated statements add up the books of a parent company and the companies it owns. The platform team sets up groups: ask them to add yours.":
    "تجمع القوائم الموحّدة دفاتر الشركة الأم والشركات التي تملكها. فريق المنصة هو من يُنشئ المجموعات: اطلب منه إضافة مجموعتك.",
  "{company} is part of {group}": "{company} جزء من {group}",
  "This company is part of {group}": "هذه الشركة جزء من {group}",
  "Only the parent company, {parent}, sees the consolidated statements.": "لا يرى القوائم الموحّدة إلا الشركة الأم، {parent}.",
  "Profit & loss": "الأرباح والخسائر",
  "Balance sheet": "الميزانية العمومية",
  "Accounts": "الحسابات",
  "Entries": "القيود",
  "Companies": "الشركات",
  "Company": "الشركة",
  "Currency": "العملة",
  "Share": "الحصة",
  "In the group since": "في المجموعة منذ",
  "Closing rate": "سعر الإقفال",
  "Always": "دائمًا",
  "Parent": "الشركة الأم",
  "Group": "المجموعة",
  "Eliminations": "الاستبعادات",
  "Account": "الحساب",
  "Code": "الرمز",
  "Revenue": "الإيرادات",
  "Total revenue": "إجمالي الإيرادات",
  "Cost of sales": "تكلفة المبيعات",
  "Total cost of sales": "إجمالي تكلفة المبيعات",
  "Gross profit": "مجمل الربح",
  "Expenses": "المصاريف",
  "Total expenses": "إجمالي المصاريف",
  "Net profit": "صافي الربح",
  "Of which other shareholders": "منه للمساهمين الآخرين",
  "Of which the parent's owners": "منه لمالكي الشركة الأم",
  "Owners' profit": "ربح المالكين",
  "Owners' equity": "حقوق المالكين",
  "Other shareholders": "المساهمون الآخرون",
  "Assets": "الأصول",
  "Total assets": "إجمالي الأصول",
  "Without a type (counted with the assets)": "بلا نوع (تُحتسب مع الأصول)",
  "Total without a type": "إجمالي ما هو بلا نوع",
  "Liabilities": "الالتزامات",
  "Total liabilities": "إجمالي الالتزامات",
  "Equity": "حقوق الملكية",
  "Profit of earlier periods": "أرباح الفترات السابقة",
  "Profit of this period": "ربح هذه الفترة",
  "Translation difference": "فرق ترجمة العملات",
  "Total equity": "إجمالي حقوق الملكية",
  "Total liabilities and equity": "إجمالي الالتزامات وحقوق الملكية",
  "Does not balance by": "غير متوازنة بمقدار",
  "Removed account": "حساب محذوف",
  "{company} joins the group on {detail} and is left out of this period.": "تنضم {company} إلى المجموعة في {detail} ولا تُحتسب في هذه الفترة.",
  "The latest {detail} rate ({company}) is more than 45 days old.": "آخر سعر لعملة {detail} ({company}) أقدم من 45 يومًا.",
  "Some {detail} entries are older than the first {detail} rate; that first rate was used for them.":
    "بعض قيود {detail} أقدم من أول سعر لها، فاستُخدم ذلك السعر الأول.",
  "{detail} of {company} has no account of the parent: it is on a line of its own. Choose one under Accounts.":
    "ليس للحساب {detail} لدى {company} حساب مقابل في الشركة الأم: يظهر في سطر مستقل. اختر له حسابًا في «الحسابات».",
  "The books of {company} don't balance by {detail} (opening balances typed on accounts).":
    "دفاتر {company} غير متوازنة بمقدار {detail} (أرصدة افتتاحية مُدخلة على الحسابات).",
  "The entry \"{detail}\" names an account that is gone. Open it under Entries and choose another.":
    "يذكر القيد «{detail}» حسابًا لم يعد موجودًا. افتحه في «القيود» واختر حسابًا آخر.",
  "and {n} more": "و{n} أخرى",
  "Every company counts in full, in {currency}. Balances are translated at the rate of the last day; income, expenses and equity at the rate of each entry's day. What the companies owe and sold each other is taken out as far as their books agree (Between companies).":
    "تُحتسب كل شركة بالكامل وبعملة {currency}. تُترجم الأرصدة بسعر اليوم الأخير، والإيرادات والمصاريف وحقوق الملكية بسعر يوم كل قيد. ويُستبعد ما تدين به الشركات وما باعته لبعضها بقدر ما تتفق دفاترها («بين الشركات»).",
  "Exchange Rates": "أسعار الصرف",
  "Where each account of the group's companies goes on the parent's statements: the account you choose, else the one automatic postings use for the same thing, else the one with the same code and type. Choose an account for those on a line of their own.":
    "أين يظهر كل حساب من حسابات شركات المجموعة في قوائم الشركة الأم: الحساب الذي تختاره، وإلا الحساب الذي تستخدمه القيود الآلية للغرض نفسه، وإلا الحساب ذو الرمز والنوع نفسيهما. اختر حسابًا لما يظهر في سطر مستقل.",
  "All companies": "كل الشركات",
  "Only those on a line of their own": "ما يظهر في سطر مستقل فقط",
  "Goes to": "يظهر في",
  "How": "السبب",
  "Chosen": "مختار",
  "Same use": "الاستخدام نفسه",
  "Same code": "الرمز نفسه",
  "Line of its own": "سطر مستقل",
  "Worked out: {account}": "محدَّد تلقائيًا: {account}",
  "Work out": "تحديد تلقائي",
  "No accounts": "لا حسابات",
  "Account saved": "حُفظ الحساب",
  "The account could not be saved": "تعذّر حفظ الحساب",
  "The accounts could not be loaded": "تعذّر تحميل الحسابات",
  "Entries are for what isn't taken out by itself (see Between companies): the parent's investment against a company's capital, profit still in stock, hand-made journals between companies. They are on these statements only, in no company's books. Amounts are in {currency}; an entry counts from its date on, and income or expenses of an earlier period go to the profit of earlier periods.":
    "القيود لما لا يُستبعد تلقائيًا (انظر «بين الشركات»): استثمار الشركة الأم مقابل رأس مال الشركة، والربح الباقي في المخزون، والقيود اليدوية بين الشركات. تظهر في هذه القوائم فقط لا في دفاتر أي شركة. المبالغ بعملة {currency}؛ ويسري القيد من تاريخه، وتُنقل إيرادات ومصاريف الفترات السابقة إلى أرباح الفترات السابقة.",
  "New entry": "قيد جديد",
  "Edit entry": "تعديل القيد",
  "Date": "التاريخ",
  "Reverse on": "يُعكس في",
  "Reversed on {date}": "يُعكس في {date}",
  "Optional": "اختياري",
  "Description": "الوصف",
  "Debit": "مدين",
  "Credit": "دائن",
  "Total": "الإجمالي",
  "Add line": "أضف بندًا",
  "Remove line": "احذف البند",
  "Save": "حفظ",
  "Close": "إغلاق",
  "Edit": "تعديل",
  "Delete": "حذف",
  "Delete this entry?": "حذف هذا القيد؟",
  "It will no longer count on any consolidated statement.": "لن يُحتسب بعد ذلك في أي قائمة موحّدة.",
  "Entry saved": "حُفظ القيد",
  "Entry deleted": "حُذف القيد",
  "The entry could not be saved": "تعذّر حفظ القيد",
  "The entry could not be deleted": "تعذّر حذف القيد",
  "The entries could not be loaded": "تعذّر تحميل القيود",
  "No entries yet": "لا قيود بعد",
  "Choose an account": "اختر حسابًا",
  "Choose the date.": "اختر التاريخ.",
  "The reversal must be after the entry's date.": "يجب أن يكون العكس بعد تاريخ القيد.",
  "Say what the entry is for.": "اذكر الغرض من القيد.",
  "Enter amounts as numbers with at most 3 decimals.": "أدخل المبالغ أرقامًا بثلاث خانات عشرية على الأكثر.",
  "Choose the account of every line.": "اختر حساب كل بند.",
  "Enter a debit or a credit on every line.": "أدخل مدينًا أو دائنًا في كل بند.",
  "Enter at least two lines.": "أدخل بندين على الأقل.",
  "Debits and credits must be equal.": "يجب أن يتساوى المدين والدائن.",
  "Loading...": "جارٍ التحميل...",
  // Platform → Company Groups
  "Company Groups": "مجموعات الشركات",
  "A group is a parent company and the companies it owns more than half of. People of the parent with finance approval rights in every branch then read the books of every company in it as consolidated statements, so set one up only when all of them agree.":
    "المجموعة هي شركة أم والشركات التي تملك أكثر من نصفها. عندئذٍ يقرأ موظفو الشركة الأم ممن لهم صلاحية الاعتماد المالي في كل الفروع دفاتر كل شركة فيها كقوائم موحّدة، فلا تُنشئ مجموعة إلا بموافقة الجميع.",
  "New group": "مجموعة جديدة",
  "Edit group": "تعديل المجموعة",
  "Group name": "اسم المجموعة",
  "Parent company": "الشركة الأم",
  "Companies it owns": "الشركات التي تملكها",
  "Share owned (%)": "الحصة المملوكة (%)",
  "Add company": "أضف شركة",
  "Remove company": "أزل الشركة",
  "Choose a company": "اختر شركة",
  "No groups yet": "لا مجموعات بعد",
  "Group saved": "حُفظت المجموعة",
  "Group deleted": "حُذفت المجموعة",
  "The group could not be saved": "تعذّر حفظ المجموعة",
  "The group could not be deleted": "تعذّر حذف المجموعة",
  "The groups could not be loaded": "تعذّر تحميل المجموعات",
  "Delete this group?": "حذف هذه المجموعة؟",
  "Its consolidated statements can no longer be read. The entries made on them are kept, and come back if the same parent has a group again.":
    "لن يمكن قراءة قوائمها الموحّدة. تُحفظ القيود عليها وتعود إذا صارت للشركة الأم نفسها مجموعة من جديد.",
  "Enter the group's name.": "أدخل اسم المجموعة.",
  "Choose the parent company.": "اختر الشركة الأم.",
  "Add at least one company.": "أضف شركة واحدة على الأقل.",
  "The share must be more than 50 and at most 100.": "يجب أن تكون الحصة أكثر من 50 وألا تزيد على 100.",
  "A company can be listed once.": "تُدرج الشركة مرة واحدة.",
  "Empty: always": "فارغ: دائمًا",
};

export const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

export const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
export const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
export const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
export const TD = "px-3 py-2 text-sm text-slate-700 dark:text-gray-200";
