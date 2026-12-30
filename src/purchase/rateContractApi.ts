// Purchase → Rate Contracts: prices agreed with a vendor for a time, and the orders placed on them (short path P4).
import axios from "axios";
import { PathTexts, Words, pathWords } from "../shortpaths/ShortPathDialog";

export const RATE_CONTRACT_BASE = "/v1/api/purchase/rate-contracts";

export type ContractState = "WAITING" | "FIRST_APPROVED" | "NOT_STARTED" | "ACTIVE" | "EXPIRED" | "ENDED";
export interface ContractLine {
  id: number; productId: number; productCode: string | null; productName: string | null; unitOfMeasure: string | null;
  quantity: number; unitPrice: number; ordered: number;
}
export interface ContractOrder {
  id: number; poNumber: string; orderDate: string; status: string; approvalStatus: string; totalAmount: number; approvedBy: string | null;
}
export interface RateContract {
  id: number; contractNumber: string; title: string | null; vendorReference: string | null; vendorId: number; vendorName: string | null;
  currency: string; validFrom: string; validTo: string; maxValue: number | null; paymentTerms: string | null; notes: string | null;
  state: ContractState; value: number; ordered: number; createdByName: string | null; firstApprovedByName: string | null;
  approvedByName: string | null; approvedAt: string | null; endedByName: string | null; endedAt: string | null; endReason: string | null;
  lines: ContractLine[]; orders: ContractOrder[];
  /** Days' notice before its last day (purchase.contract-reading); null: not said. */
  noticeDays?: number | null;
}
export interface ContractRequest {
  title: string | null; vendorReference: string | null; vendorId: number; currency: string | null; validFrom: string; validTo: string;
  maxValue: number | null; paymentTerms: string | null; notes: string | null;
  lines: { productId: number; unitOfMeasure: string | null; quantity: number; unitPrice: number }[];
}
export interface OrderRequest {
  expectedDeliveryDate: string | null; shippingAddress: string | null; notes: string | null; lines: { contractLineId: number; quantity: number }[];
}
/** The order placed; fromContract: what the rule did with it, when it is on. */
export interface PlacedOrder { id: number; poNumber: string; fromContract?: { outcome: "DONE" | "LEFT"; reason: string | null } }

export const rateContractApi = {
  list: () => axios.get<RateContract[]>(RATE_CONTRACT_BASE).then((r) => r.data),
  get: (id: number) => axios.get<RateContract>(`${RATE_CONTRACT_BASE}/${id}`).then((r) => r.data),
  save: (id: number | null, body: ContractRequest) =>
    (id ? axios.put<RateContract>(`${RATE_CONTRACT_BASE}/${id}`, body) : axios.post<RateContract>(RATE_CONTRACT_BASE, body)).then((r) => r.data),
  remove: (id: number) => axios.delete(`${RATE_CONTRACT_BASE}/${id}`).then(() => undefined),
  approve: (id: number) => axios.post<RateContract>(`${RATE_CONTRACT_BASE}/${id}/approve`).then((r) => r.data),
  end: (id: number, reason: string) => axios.post<RateContract>(`${RATE_CONTRACT_BASE}/${id}/end`, { reason }).then((r) => r.data),
  order: (id: number, body: OrderRequest) => axios.post<PlacedOrder>(`${RATE_CONTRACT_BASE}/${id}/orders`, body).then((r) => r.data),
  /** The notice the contract asks, kept for the reminders before it ends (purchase.contract-reading). */
  notice: (id: number, noticeDays: number | null) =>
    axios.put<{ noticeDays: number | null; tellBy: string | null }>(`${RATE_CONTRACT_BASE}/${id}/notice`, { noticeDays }, { quiet: true } as object).then((r) => r.data),
};

// These pages' Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Rate Contracts": "عقود الأسعار",
  "Prices agreed with a vendor for a time. Approved once; then order on it without agreeing the price again.": "أسعار متفق عليها مع مورد لمدة محددة. تُعتمد مرة واحدة، ثم تطلب عليها دون الاتفاق على السعر من جديد.",
  "New contract": "عقد جديد",
  "Edit contract": "تعديل العقد",
  "Contract": "العقد",
  "Vendor": "المورد",
  "Choose the vendor": "اختر المورد",
  "Subject": "الموضوع",
  "Vendor's contract no.": "رقم العقد لدى المورد",
  "Dates": "المدة",
  "First day": "أول يوم",
  "Last day": "آخر يوم",
  "Currency": "العملة",
  "Most to order in all, without tax (optional)": "أقصى قيمة للطلب إجمالًا دون ضريبة (اختياري)",
  "Payment terms": "شروط الدفع",
  "Notes": "ملاحظات",
  "Products and prices": "المنتجات والأسعار",
  "Add product": "إضافة منتج",
  "Product": "المنتج",
  "Unit": "الوحدة",
  "Most to order": "أقصى كمية",
  "Agreed price": "السعر المتفق عليه",
  "Ordered": "المطلوب",
  "Left": "المتبقي",
  "Order now": "اطلب الآن",
  "Value": "القيمة",
  "Status": "الحالة",
  "Actions": "إجراءات",
  "Open": "فتح",
  "Remove": "إزالة",
  "Save": "حفظ",
  "Close": "إغلاق",
  "Edit": "تعديل",
  "Copy": "نسخ",
  "Delete": "حذف",
  "Approve": "اعتماد",
  "End contract": "إنهاء العقد",
  "Order on it": "اطلب عليه",
  "Back to the list": "العودة إلى القائمة",
  "Loading...": "جارٍ التحميل...",
  "No rate contracts yet.": "لا توجد عقود أسعار بعد.",
  "Waiting for approval": "بانتظار الاعتماد",
  "1 of 2 approved": "اعتُمد 1 من 2",
  "Not started": "لم يبدأ",
  "Active": "سارٍ",
  "Expired": "منتهي المدة",
  "Ended": "أُنهي",
  "Prepared by {name}": "أعده {name}",
  "First approved by {name}": "اعتمده أولًا {name}",
  "Approved by {name}": "اعتمده {name}",
  "Ended by {name}: {reason}": "أنهاه {name}: {reason}",
  "Orders on this contract": "الأوامر على هذا العقد",
  "No orders on it yet.": "لا أوامر عليه بعد.",
  "Order": "الأمر",
  "Date": "التاريخ",
  "Total": "الإجمالي",
  "Partially received": "مستلم جزئيًا",
  "Expected delivery": "التسليم المتوقع",
  "Shipping address": "عنوان الشحن",
  "Place the order": "إصدار الأمر",
  "Without tax": "دون ضريبة",
  "More than the contract has left: an approver decides about this order.": "أكثر مما تبقى في العقد: يقرر معتمد بشأن هذا الأمر.",
  "Enter the quantity of at least one product.": "أدخل كمية منتج واحد على الأقل.",
  "Each line needs a product, a quantity and a price above zero.": "يحتاج كل سطر إلى منتج وكمية وسعر أكبر من صفر.",
  "Enter the contract's first and last day.": "أدخل أول يوم وآخر يوم في العقد.",
  "Contract saved: it waits for its approval.": "حُفظ العقد: ينتظر الاعتماد.",
  "The contract is approved: orders can be placed on it.": "اعتُمد العقد: يمكن إصدار الأوامر عليه.",
  "First approval given: a second person must approve it.": "أُعطي الاعتماد الأول: يجب أن يعتمده شخص ثانٍ.",
  "Approve {number} with {vendor}, up to {amount}? It can't be changed after that.": "اعتماد {number} مع {vendor} حتى {amount}؟ لا يمكن تعديله بعد ذلك.",
  "Delete {number}?": "حذف {number}؟",
  "Why is {number} ended? No more orders can be placed on it.": "لماذا يُنهى {number}؟ لن يمكن إصدار أوامر عليه بعد ذلك.",
  "The contract could not be saved": "تعذّر حفظ العقد",
  "The contract could not be read": "تعذّرت قراءة العقد",
  "The rate contracts could not be loaded": "تعذّر تحميل عقود الأسعار",
  "The contract could not be approved": "تعذّر اعتماد العقد",
  "The contract could not be ended": "تعذّر إنهاء العقد",
  "The contract could not be deleted": "تعذّر حذف العقد",
  "The order could not be placed": "تعذّر إصدار الأمر",
  "Order {number} is placed": "صدر الأمر {number}",
  "It waits for its approval.": "ينتظر الاعتماد.",
  // The rule
  "Approve with contract": "الاعتماد مع العقد",
  "Orders approved with their rate contract": "أوامر تُعتمد مع عقد أسعارها",
  "An approved rate contract already says what may be bought, at what price and how much. An order placed on it that stays within it is approved as it is saved. Anything else waits for an approver, as today.":
    "عقد الأسعار المعتمد يحدد أصلًا ما يجوز شراؤه وبأي سعر وكم. فالأمر الصادر عليه الذي يبقى ضمنه يُعتمد عند حفظه. وكل ما عدا ذلك ينتظر معتمدًا، كما هو الحال اليوم.",
  "Every order on a contract waits for an approver.": "ينتظر كل أمر على عقد معتمدًا.",
  "No order is approved by the rule. The list shows which ones it would have approved.": "لا تعتمد القاعدة أي أمر. تعرض القائمة الأوامر التي كانت ستعتمدها.",
  "Orders are approved as they are saved, without an approver looking at them.": "تُعتمد الأوامر عند حفظها دون أن يراجعها معتمد.",
  "Largest order, with tax ({currency})": "أكبر أمر، شاملًا الضريبة ({currency})",
  "Most orders a day": "أقصى عدد أوامر في اليوم",
  "Always left to a person: the contract itself, an order that takes all its orders together above a quantity or the value agreed, an order outside its dates, a product whose unit changed size, a vendor's first order, an order above the approval limits, and any order while a rejected one is still on the contract.":
    "يُترك دائمًا لشخص: العقد نفسه، والأمر الذي ترفع معه الأوامر مجتمعةً الكمية أو القيمة فوق المتفق عليه، والأمر خارج مدة العقد، والمنتج الذي تغيّر حجم وحدته، وأول أمر لمورد، والأمر الذي يتجاوز حدود الاعتماد، وأي أمر ما دام على العقد أمر مرفوض.",
  "Only people who may approve in purchasing can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المشتريات.",
  "Nothing yet. Orders placed on a rate contract from now on appear here.": "لا شيء بعد. تظهر هنا الأوامر الصادرة على عقود الأسعار من الآن.",
  "From now on, orders up to {amount} that stay within an approved rate contract are approved as soon as they are placed, without an approver looking at them. Switch it on?":
    "من الآن فصاعدًا تُعتمد الأوامر حتى {amount} التي تبقى ضمن عقد أسعار معتمد فور إصدارها، دون أن يراجعها معتمد. هل تريد التشغيل؟",
  "Would approve": "كانت ستُعتمد",
  "Approved": "اعتُمدت",
  "Waiting": "بالانتظار",
  "Contract {number}": "العقد {number}",
  "Open the order": "افتح الأمر",
  "It stays within its contract, so it is approved and can go to the vendor.": "يبقى ضمن عقده، فاعتُمد ويمكن إرساله إلى المورد.",
  "It waits for an approver: {reason}": "ينتظر معتمدًا: {reason}",
  // The reasons the service gives; a product or currency follows some of them after a colon
  "The contract was ended": "أُنهي العقد",
  "Its contract isn't approved": "عقده غير معتمد",
  "Outside the contract's dates": "خارج مدة العقد",
  "Another vendor or currency than the contract's": "مورد أو عملة غير ما في العقد",
  "The order is for nothing": "قيمة الأمر صفر",
  "The company's currency couldn't be read": "تعذّرت قراءة عملة الشركة",
  "There is no exchange rate": "لا يوجد سعر صرف",
  "Above the company's approval limits": "أكبر من حدود الاعتماد في الشركة",
  "The vendor's first order": "أول أمر للمورد",
  "An order on this contract was rejected": "رُفض أمر على هذا العقد",
  "Not on the contract": "غير موجود في العقد",
  "Another unit than on the contract": "وحدة غير وحدة العقد",
  "Dearer than the contract": "أغلى من العقد",
  "More than the contract has left": "أكثر مما تبقى في العقد",
  "Above the contract's value": "أكبر من قيمة العقد",
  "Something couldn't be checked": "تعذّر التحقق من شيء",
  // Reading a vendor's contract (purchase.contract-reading)
  "Filled from {source}. Check the vendor, the dates and each product and price against the contract before saving.":
    "مُلئ من {source}. راجع المورد والتواريخ وكل منتج وسعر مقابل العقد قبل الحفظ.",
  "Days' notice before it ends (optional)": "أيام الإشعار قبل انتهائه (اختياري)",
  "On the contract: {text}": "في العقد: {text}",
  "the pasted text": "النص الملصق",
  "Notice": "الإشعار",
  "{n} days: tell the vendor by {date}": "{n} يومًا: أبلغ المورد بحلول {date}",
  "Change": "تغيير",
  "Days' notice the vendor must be given before {number} ends (empty: none)": "أيام الإشعار الواجب إعطاؤها للمورد قبل انتهاء {number} (فارغ: لا شيء)",
  "Enter the notice in days, 0 to 365.": "أدخل مدة الإشعار بالأيام، من 0 إلى 365.",
  "The notice could not be kept": "تعذّر حفظ مدة الإشعار",
};
const words = pathWords(AR);
/** A reason that names a product ("Not on the contract: Steel bolts") keeps the name and translates the rest. */
export const td: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${text.slice(colon + 2)}` : words(text, vars);
};

export const CALL_OFF_TEXTS: PathTexts = {
  title: "Orders approved with their rate contract",
  intro: "An approved rate contract already says what may be bought, at what price and how much. An order placed on it that stays within it is approved as it is saved. Anything else waits for an approver, as today.",
  modes: {
    OFF: "Every order on a contract waits for an approver.",
    TRY: "No order is approved by the rule. The list shows which ones it would have approved.",
    ON: "Orders are approved as they are saved, without an approver looking at them.",
  },
  max: "Largest order, with tax ({currency})",
  perDay: "Most orders a day",
  always: "Always left to a person: the contract itself, an order that takes all its orders together above a quantity or the value agreed, an order outside its dates, a product whose unit changed size, a vendor's first order, an order above the approval limits, and any order while a rejected one is still on the contract.",
  noRight: "Only people who may approve in purchasing can change this.",
  empty: "Nothing yet. Orders placed on a rate contract from now on appear here.",
  outcomes: { WOULD: "Would approve", DONE: "Approved", WAITING: "Waiting" },
  confirm: "From now on, orders up to {amount} that stay within an approved rate contract are approved as soon as they are placed, without an approver looking at them. Switch it on?",
};
