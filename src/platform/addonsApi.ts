// Add-ons (backlog 7.3.1 step 3): what a partner describes, the platform reviews and a company installs.
import axios from "axios";
import { language, t } from "../i18n/i18n";
import { REQUEST_STATUS } from "./partnersApi";

const PLATFORM = "/v1/api/user/platform/partner-addons";
const MINE = "/v1/api/user/company/partner/addons";
const COMPANY = "/v1/api/user/company/addons";

/** What an add-on is and may do. An approved version never changes. Times are UTC. */
export interface AddonVersion {
  id: number;
  number: number;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REFUSED";
  name: string;
  summary: string;
  description: string | null;
  setup: string | null;
  websiteUrl: string | null;
  supportEmail: string;
  webhookUrl: string | null;
  permissions: string[];
  events: string[];
  submittedAt: string | null;
  decidedAt: string | null;
  answer: string | null;
}
/** live: what companies are offered; next: a version not approved yet. */
export interface Addon {
  id: number;
  partnerName: string;
  status: "LISTED" | "UNLISTED" | "STOPPED";
  live: AddonVersion | null;
  next: AddonVersion | null;
  installs: number;
}
export interface AddonForm {
  name: string;
  summary: string;
  description: string;
  setup: string;
  websiteUrl: string;
  supportEmail: string;
  webhookUrl: string;
  permissions: string[];
  events: string[];
}
/** eventNeeds: the right each event needs. */
export interface AddonChoices {
  permissions: string[];
  eventNeeds: Record<string, string>;
}
/** missing: rights the signed-in person can't give. */
export interface AddonOffer {
  id: number;
  partnerName: string;
  offered: boolean;
  version: AddonVersion;
  missing: string[];
  installed: {
    id: number;
    agreed: AddonVersion;
    updateWaiting: boolean;
    installedBy: string | null;
    installedAt: string;
    keyPrefix: string | null;
    keyActive: boolean;
    keyLastUsedAt: string | null;
    webhookActive: boolean | null;
    lastDeliveryAt: string | null;
    lastResult: string | null;
  } | null;
}
/** The key and the signing secret are told only once. */
export interface AddonInstalled {
  offer: AddonOffer;
  apiKey: string | null;
  webhookSecret: string | null;
}

const list = <T,>(url: string) => axios.get<T[]>(url).then((r) => (Array.isArray(r.data) ? r.data : []));

export const addonsApi = {
  // The platform
  all: () => list<Addon>(PLATFORM),
  approve: (id: number, versionId: number, answer: string) => axios.post(`${PLATFORM}/${id}/versions/${versionId}/approve`, { answer }),
  refuse: (id: number, versionId: number, answer: string) => axios.post(`${PLATFORM}/${id}/versions/${versionId}/refuse`, { answer }),
  stop: (id: number, answer: string) => axios.post(`${PLATFORM}/${id}/stop`, { answer }),
  // The partner
  mine: () => list<Addon>(MINE),
  choices: () => axios.get<AddonChoices>(`${MINE}/choices`).then((r) => r.data),
  save: (id: number | null, form: AddonForm) => (id ? axios.put(`${MINE}/${id}`, form) : axios.post(MINE, form)),
  submit: (id: number) => axios.post(`${MINE}/${id}/submit`),
  takeBack: (id: number) => axios.post(`${MINE}/${id}/take-back`),
  offer: (id: number, listed: boolean) => axios.post(`${MINE}/${id}/${listed ? "list" : "unlist"}`),
  discard: (id: number) => axios.delete(`${MINE}/${id}/draft`),
  // A company
  offers: () => list<AddonOffer>(COMPANY),
  install: (id: number, versionId: number) => axios.post<AddonInstalled>(`${COMPANY}/${id}/install`, { versionId }).then((r) => r.data),
  update: (id: number, versionId: number) => axios.post<AddonInstalled>(`${COMPANY}/${id}/update`, { versionId }).then((r) => r.data),
  newKey: (id: number) => axios.post<AddonInstalled>(`${COMPANY}/${id}/new-key`).then((r) => r.data),
  remove: (id: number) => axios.delete(`${COMPANY}/${id}`),
};

export const VERSION_STATUS: Record<AddonVersion["status"], { label: string; tone: string }> = {
  DRAFT: { label: "Draft", tone: REQUEST_STATUS.WITHDRAWN.tone },
  SUBMITTED: { label: "Being reviewed", tone: REQUEST_STATUS.PENDING.tone },
  APPROVED: { label: "Approved", tone: REQUEST_STATUS.APPROVED.tone },
  REFUSED: { label: "Not approved", tone: REQUEST_STATUS.REFUSED.tone },
};
export const ADDON_STATUS: Record<Addon["status"], { label: string; tone: string }> = {
  LISTED: { label: "Offered to companies", tone: REQUEST_STATUS.APPROVED.tone },
  UNLISTED: { label: "Not offered", tone: REQUEST_STATUS.WITHDRAWN.tone },
  STOPPED: { label: "Stopped by MyTrade", tone: REQUEST_STATUS.REFUSED.tone },
};

export const MODULE_WORDS: Record<string, string> = {
  PRODUCT_CATALOGUE: "Products, customers and vendors", CRM: "CRM", SALES: "Sales", PURCHASE: "Purchase", INVENTORY: "Inventory",
  INVOICE: "Finance", DELIVERY: "Delivery", HRM: "Employees and payroll", ATTENDANCE: "Attendance",
};
export const ACTION_WORDS: Record<string, string> = { VIEW: "see", CREATE: "add", UPDATE: "change", DELETE: "delete", APPROVE: "approve", EXPORT: "export" };
export const EVENT_WORDS: Record<string, string> = {
  "sales_order.confirmed": "A sales order is confirmed", "sales_order.cancelled": "A sales order is cancelled",
  "sales_order.closed_short": "A sales order is closed short", "dispatch.confirmed": "Goods are dispatched", "dispatch.cancelled": "A dispatch is cancelled",
  "sales_return.created": "A customer returns goods", "sales_return.refunded": "A return is refunded", "pos.sale": "A sale at the till", "pos.return": "A return at the till",
  "invoice.issued": "An invoice is issued", "invoice.cancelled": "An invoice is cancelled", "credit_note.issued": "A credit note is issued",
  "payment.received": "A payment is received", "payment.reversed": "A received payment is reversed", "purchase_order.created": "A purchase order is made",
  "purchase_order.cancelled": "A purchase order is cancelled", "goods_receipt.posted": "Goods are received", "goods_receipt.cancelled": "A goods receipt is cancelled",
  "customer.created": "A customer is added", "customer.updated": "A customer is changed", "customer.deleted": "A customer is deleted",
  "product.created": "A product is added", "product.updated": "A product is changed", "product.deleted": "A product is deleted", "stock.adjusted": "Stock is adjusted",
  "lead.created": "A lead is added", "lead.converted": "A lead becomes a customer", "deal.won": "A deal is won", "deal.lost": "A deal is lost", "crm.workflow": "A CRM workflow rule tells it",
};

/** Codes such as SALES:VIEW, by module in the order above. */
export const byModule = (codes: string[]): [string, string[]][] => Object.keys(MODULE_WORDS)
  .map((m): [string, string[]] => [m, Object.keys(ACTION_WORDS).filter((a) => codes.includes(`${m}:${a}`))]).filter(([, actions]) => actions.length > 0);
export const rightWords = (codes: string[]): string => byModule(codes).map(([m, actions]) => `${ax(MODULE_WORDS[m])}: ${actions.map((a) => ax(ACTION_WORDS[a])).join(", ")}`).join(" · ");

const AR: Record<string, string> = {
  "Add-ons": "الإضافات",
  "My add-ons": "إضافاتي",
  "Draft": "مسودة",
  "Being reviewed": "قيد المراجعة",
  "Approved": "معتمد",
  "Not approved": "غير معتمد",
  "Offered to companies": "معروضة على الشركات",
  "Not offered": "غير معروضة",
  "Stopped by MyTrade": "أوقفتها MyTrade",
  "Products, customers and vendors": "المنتجات والعملاء والموردون",
  "CRM": "إدارة علاقات العملاء",
  "Sales": "المبيعات",
  "Purchase": "المشتريات",
  "Inventory": "المخزون",
  "Finance": "المالية",
  "Delivery": "التوصيل",
  "Employees and payroll": "الموظفون والرواتب",
  "Attendance": "الحضور",
  "see": "عرض",
  "add": "إضافة",
  "change": "تعديل",
  "delete": "حذف",
  "approve": "اعتماد",
  "export": "تصدير",
  "A sales order is confirmed": "تأكيد أمر بيع",
  "A sales order is cancelled": "إلغاء أمر بيع",
  "A sales order is closed short": "إغلاق أمر بيع قبل اكتماله",
  "Goods are dispatched": "إرسال بضاعة",
  "A dispatch is cancelled": "إلغاء إرسال",
  "A customer returns goods": "إرجاع عميل لبضاعة",
  "A return is refunded": "رد مبلغ مرتجع",
  "A sale at the till": "بيع في نقطة البيع",
  "A return at the till": "إرجاع في نقطة البيع",
  "An invoice is issued": "إصدار فاتورة",
  "An invoice is cancelled": "إلغاء فاتورة",
  "A credit note is issued": "إصدار إشعار دائن",
  "A payment is received": "استلام دفعة",
  "A received payment is reversed": "عكس دفعة مستلمة",
  "A purchase order is made": "إنشاء أمر شراء",
  "A purchase order is cancelled": "إلغاء أمر شراء",
  "Goods are received": "استلام بضاعة",
  "A goods receipt is cancelled": "إلغاء استلام بضاعة",
  "A customer is added": "إضافة عميل",
  "A customer is changed": "تعديل عميل",
  "A customer is deleted": "حذف عميل",
  "A product is added": "إضافة منتج",
  "A product is changed": "تعديل منتج",
  "A product is deleted": "حذف منتج",
  "Stock is adjusted": "تسوية مخزون",
  "A lead is added": "إضافة عميل محتمل",
  "A lead becomes a customer": "تحوّل عميل محتمل إلى عميل",
  "A deal is won": "كسب صفقة",
  "A deal is lost": "خسارة صفقة",
  "A CRM workflow rule tells it": "إبلاغ من قاعدة سير عمل",
  "What it may do": "ما يُسمح لها به",
  "It is told when": "تُبلَّغ عند",
  "It is told about nothing": "لا تُبلَّغ بشيء",
  "Sent to {address}": "يُرسل إلى {address}",
  "by {partner}": "من {partner}",
  "Version {number}": "الإصدار {number}",
  "Website": "الموقع",
  "Help": "المساعدة",
  "After installing": "بعد التثبيت",
  "Loading...": "جارٍ التحميل...",
  "Close": "إغلاق",
  "Copy": "نسخ",
  "Copied": "تم النسخ",
  "Done": "تم",
  "Remove": "إزالة",
  "Status": "الحالة",
  "The add-ons could not be loaded": "تعذّر تحميل الإضافات",
  "Programs of MyTrade's partners that you can connect to your company. MyTrade has reviewed each one, but it runs at the partner and not inside MyTrade. It may do only what is listed here, and nothing once you remove it.":
    "برامج لشركاء MyTrade يمكنك ربطها بشركتك. راجعت MyTrade كلًا منها، لكنها تعمل لدى الشريك لا داخل MyTrade. لا يُسمح لها إلا بما هو مذكور هنا، ولا بشيء بعد إزالتها.",
  "No add-ons are offered yet": "لا توجد إضافات معروضة بعد",
  "Installed": "مثبتة",
  "Look and install": "الاطلاع والتثبيت",
  "Install {name}?": "تثبيت {name}؟",
  "Install": "تثبيت",
  "Agree": "موافقة",
  "What you agree to: {partner} gets a key that may do this at your company, until you remove the add-on. What it reads is then also at {partner}.":
    "ما توافق عليه: يحصل {partner} على مفتاح يسمح بما يلي في شركتك حتى تزيل الإضافة. وما تقرؤه يصبح لدى {partner} أيضًا.",
  "You can't give it: {rights}. Either your company doesn't have the module, or you don't have the right yourself.": "لا يمكنك منحها: {rights}. إما أن شركتك لا تملك الوحدة أو أنك لا تملك الصلاحية.",
  "{name} is installed": "ثُبتت {name}",
  "The new version is in use": "الإصدار الجديد قيد الاستخدام",
  "The old key no longer works": "لم يعد المفتاح القديم يعمل",
  "The add-on could not be installed": "تعذّر تثبيت الإضافة",
  "The add-on could not be changed": "تعذّر تغيير الإضافة",
  "Give this to {name} now": "أعطِ هذا إلى {name} الآن",
  "It is shown only this once. Enter it in the add-on's own settings; send it to nobody.": "يظهر هذه المرة فقط. أدخله في إعدادات الإضافة نفسها، ولا ترسله إلى أحد.",
  "Key": "المفتاح",
  "Signing secret": "سر التوقيع",
  "Copy it by hand: select it and copy.": "انسخه يدويًا: حدّده ثم انسخ.",
  "By {who} on {date}": "بواسطة {who} في {date}",
  "Last used {date}": "آخر استخدام {date}",
  "Not used yet": "لم تُستخدم بعد",
  "Its key was revoked": "أُلغي مفتاحها",
  "Its calls are paused": "إبلاغها موقوف مؤقتًا",
  "The last call to it failed": "فشل آخر إبلاغ لها",
  "No longer offered to new companies": "لم تعد تُعرض على شركات جديدة",
  "A new version is waiting for your answer. Until you agree, the add-on may do only what you agreed to before.": "إصدار جديد بانتظار ردك. وحتى توافق لا يُسمح للإضافة إلا بما وافقت عليه من قبل.",
  "Look at the new version": "الاطلاع على الإصدار الجديد",
  "New: {rights}": "الجديد: {rights}",
  "New key": "مفتاح جديد",
  "Make a new key for {name}? The old one stops, and the add-on works again once the new key is entered in it.": "إنشاء مفتاح جديد لـ {name}؟ يتوقف القديم، وتعمل الإضافة من جديد عند إدخال المفتاح الجديد فيها.",
  "Remove {name}? It is told nothing more, and its access ends within 15 minutes. What it already read stays with {partner}.": "إزالة {name}؟ لن تُبلَّغ بشيء بعد ذلك وينتهي وصولها خلال 15 دقيقة. وما قرأته من قبل يبقى لدى {partner}.",
  "{name} is removed": "أُزيلت {name}",
  "What it may do and its log": "ما يُسمح لها به وسجلها",
  "Everything it does is in your audit log. Its calls are under Webhooks and its key under API keys.": "كل ما تفعله مسجّل في سجل التدقيق. وإبلاغاتها في «خطافات الويب» ومفتاحها في «مفاتيح API».",
  "An add-on is a program of yours that companies connect to MyTrade. You say what it needs, MyTrade reviews it, and each company agrees before it gets a key. It works through the API and webhooks; none of your code runs inside MyTrade.":
    "الإضافة برنامج لك تربطه الشركات مع MyTrade. تحدد ما تحتاجه، وتراجعه MyTrade، وتوافق كل شركة قبل أن تحصل على مفتاح. تعمل عبر واجهة API وخطافات الويب، ولا يعمل أي من برامجك داخل MyTrade.",
  "New add-on": "إضافة جديدة",
  "Edit {name}": "تعديل {name}",
  "No add-ons yet": "لا توجد إضافات بعد",
  "Name": "الاسم",
  "In a line": "في سطر",
  "What it does, for the companies": "ماذا تفعل، للشركات",
  "After installing: where the key and the signing secret go": "بعد التثبيت: أين يوضع المفتاح وسر التوقيع",
  "Website (https)": "الموقع (https)",
  "Email for help": "بريد المساعدة",
  "Rights it needs": "الصلاحيات التي تحتاجها",
  "Ask for as little as you can: the companies read this before they agree.": "اطلب أقل ما يمكن: تقرأ الشركات هذا قبل أن توافق.",
  "Events to tell it about": "الأحداث التي تُبلَّغ بها",
  "An event can be chosen once the add-on may see that module.": "يمكن اختيار الحدث بعد السماح للإضافة بعرض وحدته.",
  "Address the events go to (https)": "العنوان الذي تُرسل إليه الأحداث (https)",
  "Save draft": "حفظ المسودة",
  "Save as version {number}": "حفظ كإصدار {number}",
  "Name the add-on and say in a line what it does.": "سمِّ الإضافة وقل في سطر ماذا تفعل.",
  "Enter the email address for help.": "أدخل بريد المساعدة.",
  "Choose at least one right.": "اختر صلاحية واحدة على الأقل.",
  "Enter the address the events go to.": "أدخل العنوان الذي تُرسل إليه الأحداث.",
  "Draft saved": "حُفظت المسودة",
  "The add-on could not be saved": "تعذّر حفظ الإضافة",
  "Send for review": "إرسال للمراجعة",
  "Sent to MyTrade": "أُرسلت إلى MyTrade",
  "Take back": "استرجاع",
  "Taken back": "تم الاسترجاع",
  "Edit": "تعديل",
  "New version": "إصدار جديد",
  "Drop the draft": "حذف المسودة",
  "Drop the draft of {name}?": "حذف مسودة {name}؟",
  "Draft dropped": "حُذفت المسودة",
  "Stop offering": "إيقاف العرض",
  "Offer again": "العرض من جديد",
  "Saved": "تم الحفظ",
  "{count} companies have it": "لدى {count} من الشركات",
  "MyTrade's answer": "رد MyTrade",
  "A change to what companies are offered is a new version: it is reviewed again, and a company that has the add-on keeps the old rights until it agrees.":
    "أي تغيير لما يُعرض على الشركات إصدار جديد: يُراجع من جديد، وتبقى الشركة التي لديها الإضافة على الصلاحيات القديمة حتى توافق.",
  "Add-ons of partners": "إضافات الشركاء",
  "Read what each one may do before you approve it: companies trust your review. A new version changes nothing at a company until it agrees.": "اقرأ ما يُسمح به لكل إضافة قبل اعتمادها، فالشركات تثق بمراجعتك. ولا يغيّر الإصدار الجديد شيئًا لدى أي شركة حتى توافق.",
  "No add-ons to review": "لا توجد إضافات للمراجعة",
  "Review": "مراجعة",
  "Show": "عرض التفاصيل",
  "Answer to the partner": "الرد على الشريك",
  "Needed when you refuse": "مطلوب عند الرفض",
  "Refuse": "رفض",
  "Approve": "اعتماد",
  "Approve {name}": "اعتماد {name}",
  "Add-on approved": "اعتُمدت الإضافة",
  "Add-on refused": "رُفضت الإضافة",
  "The add-on could not be answered": "تعذّر الرد على الإضافة",
  "Tell the partner why.": "أخبر الشريك بالسبب.",
  "Stop everywhere": "إيقاف لدى الجميع",
  "Why? The partner and the companies read it": "لماذا؟ يقرأ الشريك والشركات ذلك",
  "Stop {name}? It is removed from {count} companies at once, and its access ends within 15 minutes.": "إيقاف {name}؟ تُزال فورًا من {count} من الشركات وينتهي وصولها خلال 15 دقيقة.",
  "Say why.": "اذكر السبب.",
  "Add-on stopped": "أُوقفت الإضافة",
};
export const ax = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
