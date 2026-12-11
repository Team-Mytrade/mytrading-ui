// What the companies of a group owe and sold each other (FIN-3 step 2): types and words.
import { language, t } from "../../../i18n/i18n";
import { tx } from "./consolidation";

export interface PartnerView {
  company: string;
  companyName: string;
  kind: "CUSTOMER" | "VENDOR";
  recordId: number;
  name: string | null;
  partner: string | null;
  suggested: string | null;
}

export interface Match {
  seller: string;
  buyer: string;
  kind: "BALANCE" | "ADVANCES" | "CHEQUES" | "CHARGES" | "TRADE";
  sellerAmount: number;
  buyerAmount: number;
  eliminated: number;
  difference: number;
}

export interface DocumentView {
  seller: string;
  buyer: string;
  problem: "NO_BILL" | "NO_INVOICE" | "AMOUNT";
  number: string | null;
  date: string;
  invoiceCurrency: string | null;
  invoiceTotal: number | null;
  billCurrency: string | null;
  billTotal: number | null;
}

export interface Between {
  currency: string;
  from: string;
  to: string;
  anyPartners: boolean;
  matches: Match[];
  documents: DocumentView[];
}

export const MATCH_LABEL: Record<Match["kind"], string> = {
  BALANCE: "Receivable and payable",
  ADVANCES: "Paid in advance",
  CHEQUES: "Post-dated cheques",
  CHARGES: "Charges between them",
  TRADE: "Sales and purchases of the period",
};

export const PROBLEM_LABEL: Record<DocumentView["problem"], string> = {
  NO_BILL: "The buyer has no bill with this number",
  NO_INVOICE: "The seller has no invoice with this number",
  AMOUNT: "The totals differ",
};

const AR: Record<string, string> = {
  "Between companies": "بين الشركات",
  "Reconciliation": "المطابقة",
  "Customers and vendors": "العملاء والموردون",
  "What the companies owe and sold each other, as each one's books have it, in {currency}. What both agree on is taken out of the consolidated statements by itself; the difference stays in the figures until the books agree. Sales go against the buyer's purchases, or its cost of sales for goods that went into stock; profit still in stock is taken out by an entry (Entries, Profit in stock).":
    "ما تدين به الشركات وما باعته لبعضها كما في دفاتر كل منها وبعملة {currency}. ما تتفق عليه الدفاتر يُستبعد تلقائيًا من القوائم الموحّدة، ويبقى الفرق ضمن الأرقام حتى تتفق الدفاتر. تُستبعد المبيعات مقابل مشتريات المشتري، أو تكلفة مبيعاته للبضاعة التي دخلت المخزون؛ ويُستبعد الربح الباقي في المخزون بقيد («القيود» ← «الربح في المخزون»).",
  "Choose which customers and vendors are companies of the group under Customers and vendors first.": "اختر أولًا في «العملاء والموردون» من منهم شركات في المجموعة.",
  "Seller": "البائع",
  "Buyer": "المشتري",
  "What": "البند",
  "Seller's books": "دفاتر البائع",
  "Buyer's books": "دفاتر المشتري",
  "Taken out": "المستبعد",
  "Difference": "الفرق",
  "Receivable and payable": "الذمم المدينة والدائنة",
  "Paid in advance": "المدفوع مقدمًا",
  "Post-dated cheques": "الشيكات الآجلة",
  "Charges between them": "المطالبات بينها",
  "Sales and purchases of the period": "مبيعات الفترة ومشترياتها",
  "Nothing between the companies in this period": "لا شيء بين الشركات في هذه الفترة",
  "Documents that don't meet": "مستندات لا تتطابق",
  "Invoices of the period whose number is on no bill (as its number or reference), bills of no invoice, and those whose totals differ. Credit notes and payments are not listed.":
    "فواتير الفترة التي لا يحمل رقمها أي فاتورة مورد (كرقم أو مرجع)، وفواتير موردين بلا فاتورة بيع، وما تختلف إجمالياته. لا تُدرج الإشعارات والدفعات.",
  "Number": "الرقم",
  "Invoice": "الفاتورة",
  "Bill": "فاتورة المورد",
  "Problem": "المشكلة",
  "The buyer has no bill with this number": "لا فاتورة مورد بهذا الرقم لدى المشتري",
  "The seller has no invoice with this number": "لا فاتورة بيع بهذا الرقم لدى البائع",
  "The totals differ": "الإجماليات مختلفة",
  "All documents meet": "كل المستندات متطابقة",
  "Customers and vendors found on each company's documents. Choose the company of the group each one is; leave outsiders as they are. A suggestion has the same name as a company.":
    "العملاء والموردون في مستندات كل شركة. اختر شركة المجموعة التي يمثلها كل منهم، واترك غيرهم كما هم. الاقتراح هو ما يحمل اسم شركة.",
  "Customer": "عميل",
  "Vendor": "مورد",
  "Kind": "النوع",
  "Company of the group": "شركة المجموعة",
  "Outside the group": "خارج المجموعة",
  "Suggested: {company}": "مقترح: {company}",
  "Accept all suggestions ({n})": "اقبل كل الاقتراحات ({n})",
  "Only those in the group or suggested": "من في المجموعة أو المقترحون فقط",
  "Partner saved": "حُفظ الاختيار",
  "The partner could not be saved": "تعذّر حفظ الاختيار",
  "The customers and vendors could not be loaded": "تعذّر تحميل العملاء والموردين",
  "The reconciliation could not be loaded": "تعذّر تحميل المطابقة",
  "{company}: {what} don't agree. See Between companies.": "{company}: {what} غير متفقة. انظر «بين الشركات».",
};

export const tb = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return language() === "ar" ? tx(text, vars) : t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** What to save when every suggestion not chosen yet is accepted. */
export const openSuggestions = (partners: PartnerView[]) => partners.filter((p) => p.suggested && !p.partner);
