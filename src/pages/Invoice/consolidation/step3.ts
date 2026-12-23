// FIN-3 step 3: journals between group companies, profit in stock, bills from group invoices. Types and words.
import { language, t } from "../../../i18n/i18n";
import { tx } from "./consolidation";

export interface JournalView {
  id: number;
  date: string;
  kind: "CHARGE" | "SETTLEMENT" | "TAX_SHARE";
  seller: string;
  sellerName: string | null;
  buyer: string;
  buyerName: string | null;
  currency: string;
  amount: number;
  description: string;
  sellerAccount: string | null;
  buyerAccount: string | null;
  sellerAmount: number | null;
  buyerAmount: number | null;
  sellerEntry: string | null;
  buyerEntry: string | null;
  status: "POSTING" | "POSTED" | "CANCELLED";
  cancelledOn: string | null;
  cancelReason: string | null;
}

export interface StockSuggestion {
  buyerCurrency: string;
  currency: string;
  rate: number;
  margin: number | null;
  marginFrom: string;
  costLine: string;
  stockLine: string;
}

export interface IncomingRow {
  seller: string;
  sellerName: string;
  invoiceId: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string | null;
  currency: string;
  taxAmount: number;
  totalAmount: number;
  vendorId: number | null;
  vendorName: string | null;
  vendorChosen: boolean;
}

export interface Incoming {
  inGroup: boolean;
  groupName: string | null;
  invoices: IncomingRow[];
}

const AR: Record<string, string> = {
  // Journals
  "Journals": "القيود بين الشركات",
  "A journal between two companies of the group is posted in both companies' books at once, each at its own exchange rate: the seller's Due from group companies against its income, the buyer's expense against Due to group companies (a settlement: the money paid back). Choose under Between companies which customer and vendor each company is first; the consolidation then takes both sides out.":
    "يُرحَّل القيد بين شركتين من المجموعة في دفاتر الشركتين معًا، كلٌّ بسعر صرفه: «مستحق من شركات المجموعة» لدى البائع مقابل إيراده، ومصروف المشتري مقابل «مستحق لشركات المجموعة» (والتسوية هي سداد المبلغ). اختر أولًا في «بين الشركات» أي عميل ومورد تمثله كل شركة؛ وعندئذٍ تستبعد القوائم الموحّدة الطرفين.",
  "New journal": "قيد جديد بين الشركات",
  "Kind": "النوع",
  "Charge": "مطالبة",
  "Settlement": "تسوية",
  "Share of Corporate Tax, posted on the group's return": "حصة من ضريبة الشركات، مرحَّلة من إقرار المجموعة",
  "Charges (management fee, rent, recharged costs)": "مطالبة (أتعاب إدارة، إيجار، تكاليف مُعاد تحميلها)",
  "Pays what it owes": "سداد المستحق",
  "Charged by": "المطالِب",
  "Charged to": "المطالَب",
  "Paid to": "المدفوع له",
  "Paid by": "الدافع",
  "Amount": "المبلغ",
  "Income account of {company}": "حساب الإيراد لدى {company}",
  "Expense or asset account of {company}": "حساب المصروف أو الأصل لدى {company}",
  "Bank or cash account of {company}": "حساب البنك أو النقد لدى {company}",
  "Post in both books": "رحّل في الدفترين",
  "Journal posted in both books": "رُحّل القيد في الدفترين",
  "The journal could not be posted": "تعذّر ترحيل القيد",
  "The journals could not be loaded": "تعذّر تحميل القيود",
  "No journals yet": "لا قيود بعد",
  "Choose two different companies.": "اختر شركتين مختلفتين.",
  "Enter an amount more than 0.": "أدخل مبلغًا أكبر من 0.",
  "Choose both accounts.": "اختر الحسابين.",
  "Say what it is for.": "اذكر الغرض.",
  "Posted": "مُرحَّل",
  "Cancelled": "ملغى",
  "Cancelled on {date}": "أُلغي في {date}",
  "Cancel journal": "إلغاء القيد",
  "Cancel this journal?": "إلغاء هذا القيد؟",
  "Both companies' entries are reversed on the day you choose.": "تُعكس قيود الشركتين في اليوم الذي تختاره.",
  "Reason": "السبب",
  "Journal cancelled": "أُلغي القيد",
  "The journal could not be cancelled": "تعذّر إلغاء القيد",
  "Entries": "القيود",
  "In each company's currency": "بعملة كل شركة",
  // Profit in stock
  "Profit in stock": "الربح في المخزون",
  "Profit still in stock": "الربح الباقي في المخزون",
  "Goods one company sold another that the buyer still holds at a period end carry the seller's profit, which the group hasn't made yet. Enter what the buyer still holds of the seller's goods at its cost; the entry takes the seller's margin on it out of the group's cost of sales and inventory, and is reversed the next day. Other shareholders' share isn't adjusted.":
    "البضاعة التي باعتها شركة لأخرى وما زالت لدى المشتري في نهاية الفترة تحمل ربح البائع الذي لم تحققه المجموعة بعد. أدخل ما بقي لدى المشتري من بضاعة البائع بتكلفته؛ ويستبعد القيد هامش البائع عليها من تكلفة مبيعات المجموعة ومخزونها، ويُعكس في اليوم التالي. لا تُعدَّل حصة المساهمين الآخرين.",
  "Period end": "نهاية الفترة",
  "Buyer's stock of the seller's goods ({currency}, at cost)": "مخزون المشتري من بضاعة البائع ({currency}، بالتكلفة)",
  "Seller's margin (%)": "هامش البائع (%)",
  "Suggested from the seller's sales and cost of sales since {date}: {margin} %": "مقترح من مبيعات البائع وتكلفتها منذ {date}: {margin} %",
  "The seller has no sales in the last 12 months: enter its margin.": "لا مبيعات للبائع في آخر 12 شهرًا: أدخل هامشه.",
  "Entry: Dr {cost} / Cr {stock}, {amount}": "القيد: مدين {cost} / دائن {stock}، {amount}",
  "Make the entry": "أنشئ القيد",
  "Entry made": "أُنشئ القيد",
  "The entry could not be made": "تعذّر إنشاء القيد",
  "Enter the stock and a margin between 0 and 100.": "أدخل المخزون وهامشًا بين 0 و100.",
  // Bills from group companies
  "Bills from group companies": "فواتير شركات المجموعة",
  "Invoices other companies of your group made out to this company that have no bill here yet, from the day both were in the group. Making the bill saves an ordinary bill with the seller's number, so both books agree.":
    "فواتير أصدرتها شركات أخرى من مجموعتك لهذه الشركة وليست لها فاتورة مورد هنا بعد، منذ انضمام الشركتين إلى المجموعة. يحفظ «أنشئ الفاتورة» فاتورة مورد عادية برقم البائع، فتتفق الدفاتر.",
  "This company isn't in a group, so there are no invoices from group companies.": "هذه الشركة ليست ضمن مجموعة، فلا فواتير من شركات المجموعة.",
  "Nothing to bill: every invoice from the group's companies in this period has a bill.": "لا شيء: لكل فاتورة من شركات المجموعة في هذه الفترة فاتورة مورد.",
  "Only invoices to a customer the parent marked as this company (Consolidation → Between companies) are listed.":
    "لا تظهر إلا الفواتير الصادرة لعميل حددته الشركة الأم على أنه هذه الشركة (القوائم الموحّدة ← بين الشركات).",
  "From": "من",
  "To": "إلى",
  "Seller": "البائع",
  "Invoice": "الفاتورة",
  "Invoice date": "تاريخ الفاتورة",
  "Due date": "تاريخ الاستحقاق",
  "Tax": "الضريبة",
  "Total": "الإجمالي",
  "Vendor": "المورد",
  "Choose the vendor": "اختر المورد",
  "Make the bill": "أنشئ الفاتورة",
  "Bill {number} saved": "حُفظت الفاتورة {number}",
  "The bill could not be saved": "تعذّر حفظ الفاتورة",
  "The invoices could not be loaded": "تعذّر تحميل الفواتير",
  "Bill date": "تاريخ فاتورة المورد",
  "Notes": "ملاحظات",
  "Suggested by name": "مقترح بالاسم",
  "Due from group companies": "مستحق من شركات المجموعة",
  "Due to group companies": "مستحق لشركات المجموعة",
  "Charges between them": "المطالبات بينها",
  "Buyer": "المشتري",
  "Choose an account": "اختر حسابًا",
};

export const tj = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return language() === "ar" ? tx(text, vars) : t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** A plain amount typed by a person: up to 12 digits and 3 decimals, else NaN. */
export const typed = (text: string): number => (/^\d{1,12}(\.\d{1,3})?$/.test(text.trim()) ? Number(text.trim()) : NaN);
