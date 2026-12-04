// COM-5 (backlog 7.1.8): the company's own fields on its records.
import { useEffect, useState } from "react";
import axios from "axios";
import { formatDate } from "../company/format";
import { language, t } from "../i18n/i18n";

export const CUSTOM_FIELDS_API = "/v1/api/user/custom-fields";

export type CustomRecord = "CUSTOMER" | "LEAD" | "DEAL" | "QUOTATION" | "SALES_ORDER" | "INVOICE" | "PROJECT" | "BILL" | "PURCHASE_ORDER" | "VENDOR" | "PRODUCT";
export type CustomFieldType = "TEXT" | "LONG_TEXT" | "NUMBER" | "DATE" | "YES_NO" | "CHOICE";

export interface CustomField {
  id: number;
  recordType: CustomRecord;
  label: string;
  labelAr: string | null;
  type: CustomFieldType;
  choices: string[];
  helpText: string | null;
  required: boolean;
  active: boolean;
}
/** By the field's number. */
export type CustomValues = Record<string, string>;

/** Where fields can be added; module and page as the service checks them. */
export const CUSTOM_RECORDS: { record: CustomRecord; label: string; module: string; page: string }[] = [
  { record: "CUSTOMER", label: "Customers", module: "CRM", page: "/customer-management" },
  { record: "LEAD", label: "Leads", module: "CRM", page: "/leads" },
  { record: "DEAL", label: "Deals", module: "CRM", page: "/opportunities" },
  { record: "QUOTATION", label: "Quotations", module: "SALES", page: "/quotations" },
  { record: "SALES_ORDER", label: "Sales Orders", module: "SALES", page: "/sales-orders" },
  { record: "INVOICE", label: "Invoices", module: "INVOICE", page: "/invoices" },
  { record: "PROJECT", label: "Projects", module: "INVOICE", page: "/projects" },
  { record: "BILL", label: "Purchase Invoices", module: "INVOICE", page: "/purchaseInvoices" },
  { record: "PURCHASE_ORDER", label: "Purchase Orders", module: "PURCHASE", page: "/purchase-service/orders" },
  { record: "VENDOR", label: "Vendors", module: "PRODUCT_CATALOGUE", page: "/common/vendors" },
  { record: "PRODUCT", label: "Products", module: "PRODUCT_CATALOGUE", page: "/common/products" },
];

export const FIELD_TYPES: { type: CustomFieldType; label: string }[] = [
  { type: "TEXT", label: "Text" },
  { type: "LONG_TEXT", label: "Long text" },
  { type: "NUMBER", label: "Number" },
  { type: "DATE", label: "Date" },
  { type: "YES_NO", label: "Yes / No" },
  { type: "CHOICE", label: "Choice from a list" },
];

// This feature's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Custom fields": "الحقول المخصصة",
  "Customers": "العملاء",
  "Leads": "العملاء المحتملون",
  "Deals": "الصفقات",
  "Quotations": "عروض الأسعار",
  "Sales Orders": "أوامر البيع",
  "Invoices": "الفواتير",
  "Projects": "المشاريع",
  "Purchase Invoices": "فواتير الشراء",
  "Purchase Orders": "أوامر الشراء",
  "Vendors": "الموردون",
  "Products": "المنتجات",
  "Text": "نص",
  "Long text": "نص طويل",
  "Number": "رقم",
  "Date": "تاريخ",
  "Yes / No": "نعم / لا",
  "Choice from a list": "اختيار من قائمة",
  "Yes": "نعم",
  "No": "لا",
  "Your own fields on customers, documents and products. People fill them in on the record's details, and the report builder can show, filter and group by them.":
    "حقولك الخاصة على العملاء والمستندات والمنتجات. تُملأ من تفاصيل السجل، ويمكن لمنشئ التقارير عرضها والتصفية والتجميع بها.",
  "Not for personal details such as ID numbers or addresses: privacy requests don't cover these fields.":
    "ليست للبيانات الشخصية مثل أرقام الهوية أو العناوين: طلبات الخصوصية لا تشمل هذه الحقول.",
  "Records": "السجلات",
  "Add field": "إضافة حقل",
  "Edit field": "تعديل الحقل",
  "Name": "الاسم",
  "Name in Arabic": "الاسم بالعربية",
  "Holds": "يحتوي على",
  "Choices, one per line": "الخيارات، واحد في كل سطر",
  "Hint under the field": "تلميح تحت الحقل",
  "Must be filled in": "يجب ملؤه",
  "In use": "مستخدم",
  "Switched off": "متوقف",
  "Required": "إلزامي",
  "No fields on these records yet.": "لا حقول على هذه السجلات بعد.",
  "Move up": "تحريك لأعلى",
  "Move down": "تحريك لأسفل",
  "Edit": "تعديل",
  "Remove": "إزالة",
  "Remove the field {name}?": "إزالة الحقل {name}؟",
  "Field saved.": "حُفظ الحقل.",
  "Field removed.": "أُزيل الحقل.",
  "The field could not be saved": "تعذّر حفظ الحقل",
  "The field could not be removed": "تعذّرت إزالة الحقل",
  "The custom fields could not be loaded.": "تعذّر تحميل الحقول المخصصة.",
  "The custom fields could not be saved": "تعذّر حفظ الحقول المخصصة",
  "Custom fields saved.": "حُفظت الحقول المخصصة.",
  "Fill in": "املأ",
  "Still to fill in: {names}": "لم يُملأ بعد: {names}",
  "Nothing filled in yet.": "لم يُملأ شيء بعد.",
  "Save": "حفظ",
  "Cancel": "إلغاء",
  "Loading…": "جارٍ التحميل…",
  "Choose a company first.": "اختر شركة أولًا.",
};
export const tc = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** The field's name in the person's language. */
export const fieldLabel = (f: Pick<CustomField, "label" | "labelAr">) => (language() === "ar" && f.labelAr ? f.labelAr : f.label);

export const shownValue = (f: CustomField, value?: string | null): string => {
  if (value === undefined || value === null || value === "") return "";
  if (f.type === "DATE") return formatDate(value);
  if (f.type === "YES_NO") return tc(value === "true" ? "Yes" : "No");
  if (f.type === "NUMBER") return Number(value).toLocaleString(undefined, { maximumFractionDigits: 6 });
  return value;
};

let kept: Promise<CustomField[]> | null = null;
let keptFor: string | null = null;
/** The company's fields, read once per sign-in; after a change, forget them. */
export const customFields = (): Promise<CustomField[]> => {
  // Someone else signing in, or another company chosen, has other fields
  const now = `${localStorage.getItem("token") ?? sessionStorage.getItem("token") ?? ""}|${localStorage.getItem("selectedTenantId") ?? ""}`;
  if (!kept || keptFor !== now) {
    keptFor = now;
    const asked = axios
      .get<CustomField[]>(CUSTOM_FIELDS_API, { skipSessionExpiredHandling: true } as object)
      .then((r) => (Array.isArray(r.data) ? r.data : []));
    kept = asked;
    asked.catch(() => {
      if (kept === asked) kept = null;
    });
  }
  return kept;
};
export const forgetCustomFields = () => {
  kept = null;
};

/** The fields in use on a record; none when they can't be read. */
export const useCustomFields = (record: CustomRecord): CustomField[] => {
  const [list, setList] = useState<CustomField[]>([]);
  useEffect(() => {
    let live = true;
    customFields()
      .then((all) => live && setList(all.filter((f) => f.recordType === record && f.active)))
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [record]);
  return list;
};

const FIND_AT_ONCE = 5000;
/** Many records' values: record number → field number → value. */
export const findCustomValues = async (record: CustomRecord, ids: number[]): Promise<Record<string, CustomValues>> => {
  const found: Record<string, CustomValues> = {};
  for (let from = 0; from < ids.length; from += FIND_AT_ONCE) {
    const { data } = await axios.post<Record<string, CustomValues>>(
      `${CUSTOM_FIELDS_API}/values/${record}/find`, { ids: ids.slice(from, from + FIND_AT_ONCE) }, { quiet: true, skipSessionExpiredHandling: true } as object);
    Object.assign(found, data);
  }
  return found;
};
