// COM-5 (backlog 7.1.8): what the report builder and the dashboards share.
import { useContext } from "react";
import axios from "axios";
import { AuthContext } from "../../../context/AuthContext";
import { hasPermission } from "../../../access/access";
import { formatDate } from "../../../company/format";
import { money } from "../../Invoice/invoiceShared";
import { language, t } from "../../../i18n/i18n";
import type { Column, Design } from "./engine";
import type { Row, Source } from "./sources";

export const CUSTOM_REPORTS_API = "/v1/api/user/custom-reports";

export interface SavedDesign<D> {
  id: number;
  kind: "REPORT" | "DASHBOARD";
  name: string;
  design: D;
  shared: boolean;
  ownerName: string | null;
  mine: boolean;
  removable: boolean;
}
export type SavedReport = SavedDesign<Design>;
export interface Tile {
  reportId: number;
  show: "number" | "bars" | "table";
}
export type SavedDashboard = SavedDesign<{ tiles: Tile[] }>;

export const loadDesigns = () =>
  axios.get<SavedDesign<unknown>[]>(CUSTOM_REPORTS_API).then((r) => (Array.isArray(r.data) ? r.data : []));

/** Sources the person can read. */
export const useCanRead = () => {
  const { access } = useContext(AuthContext);
  return (source: Source) => source.rights.split("|").some((p) => hasPermission(access, p));
};

/** A cell as shown on screen. */
export const cellText = (column: Column, row: Row): string => {
  const v = column.value(row);
  if (v === null || v === undefined || v === "") return "";
  if (column.kind === "money") return money(Number(v), column.currency ? column.currency(row) || undefined : undefined);
  if (column.kind === "number") return Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (column.kind === "date" && /^\d{4}-\d{2}-\d{2}/.test(String(v))) return formatDate(String(v));
  return tb(String(v));
};

// This feature's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Report builder": "منشئ التقارير",
  "My dashboards": "لوحاتي",
  "Reports": "التقارير",
  "Dashboards": "اللوحات",
  "New report": "تقرير جديد",
  "New dashboard": "لوحة جديدة",
  "Shared": "مشترك",
  "by {name}": "من {name}",
  "Design your own report from the lists you can open, with your custom fields. Everyone sees only what their own rights show.":
    "صمّم تقريرك من القوائم التي يمكنك فتحها، مع حقولك المخصصة. يرى كل شخص ما تسمح به صلاحياته فقط.",
  "Put your reports side by side: a figure, bars or the top rows of each.": "ضع تقاريرك جنبًا إلى جنب: رقم أو أعمدة أو أول صفوف كل تقرير.",
  "Nothing saved yet.": "لم يُحفظ شيء بعد.",
  "Pick one on the left, or start a new one.": "اختر واحدًا من اليسار، أو ابدأ جديدًا.",
  "None of these lists is open to you.": "لا شيء من هذه القوائم متاح لك.",
  "Data": "البيانات",
  "Columns": "الأعمدة",
  "Filters": "عوامل التصفية",
  "Add filter": "إضافة عامل تصفية",
  "Group by": "تجميع حسب",
  "No grouping: one line per record": "دون تجميع: سطر لكل سجل",
  "By day": "حسب اليوم",
  "By month": "حسب الشهر",
  "By year": "حسب السنة",
  "Figures": "الأرقام",
  "Add figure": "إضافة رقم",
  "Count": "العدد",
  "Total": "المجموع",
  "Average": "المتوسط",
  "Lowest": "الأدنى",
  "Highest": "الأعلى",
  "Sort by": "ترتيب حسب",
  "Largest first": "الأكبر أولًا",
  "Show at most": "اعرض بحد أقصى",
  "rows": "صفوف",
  "Bar chart": "رسم بالأعمدة",
  "Name": "الاسم",
  "Share with everyone in the company": "مشاركة مع كل من في الشركة",
  "They see only what their own rights show.": "ويرون فقط ما تسمح به صلاحياتهم.",
  "Save": "حفظ",
  "Save as new": "حفظ كجديد",
  "Remove": "إزالة",
  "Cancel": "إلغاء",
  "Edit": "تعديل",
  "Done": "تم",
  "Move up": "نقل لأعلى",
  "Move down": "نقل لأسفل",
  "Saved.": "تم الحفظ.",
  "Removed.": "تمت الإزالة.",
  "It could not be saved": "تعذّر الحفظ",
  "It could not be removed": "تعذّرت الإزالة",
  "Remove {name}?": "إزالة {name}؟",
  "Remove {name}? Everyone in the company loses it.": "إزالة {name}؟ سيفقده كل من في الشركة.",
  "The data could not be loaded": "تعذّر تحميل البيانات",
  "The saved reports could not be loaded.": "تعذّر تحميل التقارير المحفوظة.",
  "Loading…": "جارٍ التحميل…",
  "{count} records": "{count} سجل",
  "Amounts in different currencies are on lines of their own.": "المبالغ بعملات مختلفة في أسطر خاصة بها.",
  "Totals of amounts in several currencies are left out.": "مجاميع المبالغ بعدة عملات غير معروضة.",
  "Nothing matches.": "لا شيء مطابق.",
  "Custom dates aren't kept: the report opens with this month.": "التواريخ المخصصة لا تُحفظ: يفتح التقرير على هذا الشهر.",
  "contains": "يحتوي",
  "is": "يساوي",
  "is not": "لا يساوي",
  "is empty": "فارغ",
  "is filled in": "معبأ",
  "before": "قبل",
  "after": "بعد",
  "on": "في",
  "Add tile": "إضافة مربع",
  "Show as": "اعرض كـ",
  "A figure": "رقم",
  "Bars": "أعمدة",
  "Top rows": "أول الصفوف",
  "This report isn't shared with you.": "هذا التقرير غير مشترك معك.",
  "You can't open these records.": "لا يمكنك فتح هذه السجلات.",
  "No tiles yet. Click Edit and add your saved reports.": "لا مربعات بعد. انقر تعديل وأضف تقاريرك المحفوظة.",
  "Save a report in the report builder first.": "احفظ تقريرًا في منشئ التقارير أولًا.",
  "Open in the report builder": "افتح في منشئ التقارير",
  "Only the person who made it can change it. Save as new to keep your own copy.": "لا يغيّره إلا من أنشأه. احفظه كجديد لتحتفظ بنسختك.",
  "Invoices and credit notes": "الفواتير والإشعارات الدائنة",
  "Vendor bills and debit notes": "فواتير الموردين وإشعارات الخصم",
  "Quotations": "عروض الأسعار",
  "Sales orders": "أوامر البيع",
  "Purchase orders": "أوامر الشراء",
  "Leads": "العملاء المحتملون",
  "Deals": "الصفقات",
  "Customers": "العملاء",
  "Vendors": "الموردون",
  "Products": "المنتجات",
  "Document total": "إجمالي المستند",
  "Bill": "الفاتورة",
  "Goods receipt": "إيصال الاستلام",
  "Valid until": "صالح حتى",
  "Expected delivery": "التسليم المتوقع",
  "Approval": "الاعتماد",
  "Company": "الشركة",
  "Campaign": "الحملة",
  "Interest": "الاهتمام",
  "Lost reason": "سبب الخسارة",
  "Expected value": "القيمة المتوقعة",
  "Created": "أُنشئ",
  "Probability %": "الاحتمال %",
  "Amount in company currency": "المبلغ بعملة الشركة",
  "Expected close": "الإغلاق المتوقع",
  "Closed on": "أُغلق في",
  "Outstanding": "المستحق",
  "Added": "أُضيف",
  "HS code": "رمز HS",
  "Kept in stock": "يُحفظ في المخزون",
  "Credit note": "إشعار دائن",
  "Debit note": "إشعار خصم",
  // reports.from-question
  "Ask for a report": "اطلب تقريرًا",
  "For example: confirmed sales orders by customer this quarter, largest first": "مثلًا: أوامر البيع المؤكدة حسب العميل هذا الربع، الأكبر أولًا",
  "Designing…": "جارٍ التصميم…",
  "Design it": "صمّمه",
  "AI is switched off for your company.": "الذكاء الاصطناعي متوقف لشركتك.",
  "None of the lists you can open holds what was asked.": "لا تحتوي أي من القوائم التي يمكنك فتحها على ما طُلب.",
  "A condition on {name} couldn't be used and was left out.": "تعذّر استخدام شرط على «{name}» فتُرك.",
  "{name} isn't a number, so it can't be added up.": "«{name}» ليس رقمًا، فلا يمكن جمعه.",
  "The period asked for isn't one the builder offers, so it opens with this month.": "الفترة المطلوبة ليست من فترات المصمم، لذا يُفتح التقرير على هذا الشهر.",
  "Columns the AI named that aren't in the list were left out: {n}.": "تُركت أعمدة ذكرها الذكاء الاصطناعي وليست في القائمة: {n}.",
  "Only your question and the names of the lists and columns you can open go to the AI, never your data. The report opens below for you to check, change and save; each design counts as one AI use.":
    "لا يُرسل إلى الذكاء الاصطناعي إلا سؤالك وأسماء القوائم والأعمدة التي يمكنك فتحها، ولا تُرسل بياناتك أبدًا. يُفتح التقرير أدناه لتراجعه وتعدّله وتحفظه؛ وكل تصميم يُحسب استخدامًا واحدًا للذكاء الاصطناعي.",
};
export const tb = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
