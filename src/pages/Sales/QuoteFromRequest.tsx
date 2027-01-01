import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { AlertTriangle, CheckCircle2, ClipboardCheck, FileScan, FileSpreadsheet, History, ShoppingCart, Sparkles, Type, Upload, X } from "lucide-react";
import { BoltIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import SearchableSelect from "../../components/inputfeild/SearchableSelect";
import { ToasterService } from "../../Services/ToasterService";
import { askConfirm } from "../../Services/dialogs";
import { apiError } from "../../utils/apiError";
import { usePermissions } from "../../access/usePermissions";
import { hasPermission, pageDenied } from "../../access/access";
import { AuthContext } from "../../context/AuthContext";
import { formatDate, formatMoney, formatNumber } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";
import DictateButton from "../../voice/DictateButton";
import { ActionButton } from "../Invoice/invoiceUi";
import { allowsFraction } from "../Purchase/lineNumbers";
import { useCheck } from "../../smartchecks/SmartCheckPanels";
import { BoqFileError, isSheetFile, pastedBoq, readBoqFile, type BoqColumns, type BoqSheet } from "../../sales/boqFile";
import { BOQ_AR } from "../../sales/boqWords";
import { rowText, type BoqDraft } from "../../sales/boqLines";
import { isPdf, looksLikeBoq, pageRow, pagesWanted, readPages, sheetOf, type PagesRead } from "../../sales/boqPages";
import BoqSections, { BoqProgress, type Boq, type BoqChosen, type BoqView } from "./BoqSections";
import RequestToQuote, { requestToQuoteLabel } from "./RequestToQuote";
import { ORDER_FROM_REQUEST_PATH, QuoteRequestStart, putOrderFromRequestDraft, putQuoteRequestDraft } from "../../sales/quoteRequestDraft";

// Quote from a request (10.2 LEAD-3 step 1); this feature's Arabic is kept here
const AR: Record<string, string> = {
  "Quote from a request": "عرض سعر من طلب",
  "Paste a customer's request (an email or WhatsApp message), dictate it, or upload its PDF or photo. Claude (Anthropic's AI) reads the items in English or Arabic; each one is found in your catalogue, priced as a quotation would price it and checked for stock. The AI never sets a price. Nothing is saved until you open it as a quotation and save it.":
    "الصق طلب العميل (بريد إلكتروني أو رسالة واتساب) أو أملِه صوتيًا أو ارفع ملف PDF أو صورة له. يقرأ Claude (الذكاء الاصطناعي من Anthropic) الأصناف بالعربية أو الإنجليزية، ويُعثر على كل صنف في الكتالوج ويُسعَّر كما يُسعَّر في عرض السعر ويُتحقق من المخزون. لا يضع الذكاء الاصطناعي أي سعر. لا يُحفظ شيء حتى تفتحه كعرض سعر وتحفظه.",
  "The request": "الطلب",
  "The customer's words": "كلمات العميل",
  "Paste the email or message here, or dictate it": "الصق البريد أو الرسالة هنا أو أملِها صوتيًا",
  "Or its PDF or photo": "أو ملف PDF أو صورة له",
  "Drop the PDF or photo here, or choose a file": "أفلت ملف PDF أو الصورة هنا، أو اختر ملفًا",
  "PDF, JPG, PNG or WebP, up to 10 MB": "PDF أو JPG أو PNG أو WebP، حتى 10 ميغابايت",
  "Customer (if you know it)": "العميل (إن كنت تعرفه)",
  "Find it from the request": "يُعرف من الطلب",
  "Read the request": "اقرأ الطلب",
  "Reading…": "جارٍ القراءة…",
  "What was asked": "المطلوب",
  "The lines appear here: check each product, quantity and unit, then open them as a quotation.": "تظهر الأسطر هنا: راجع كل منتج وكمية ووحدة، ثم افتحها كعرض سعر.",
  "Customer": "العميل",
  "Choose the customer": "اختر العميل",
  "On the request": "في الطلب",
  "Their reference": "مرجعهم",
  "Wanted by": "مطلوب بتاريخ",
  "Asked": "المطلوب",
  "Product": "المنتج",
  "Choose the product": "اختر المنتج",
  "Another product…": "منتج آخر…",
  "Quote as a service line": "تسعير كسطر خدمة",
  "Leave out": "استبعاد",
  "Qty": "الكمية",
  "Unit": "الوحدة",
  "Price": "السعر",
  "Stock": "المخزون",
  "In stock": "متوفر",
  "From {date}": "من {date}",
  "No date": "بلا تاريخ",
  "Short": "غير كافٍ",
  "Customer price": "سعر العميل",
  "Catalogue price": "سعر الكتالوج",
  "Price list {name}": "قائمة أسعار {name}",
  "Open as quotation": "فتح كعرض سعر",
  "Clear the request, its file and the customer?": "هل تريد مسح الطلب وملفه والعميل؟",
  "Clear the request and everything read from it? Nothing was saved, and reading it again with AI uses AI again.": "هل تريد مسح الطلب وكل ما قُرئ منه؟ لم يُحفظ شيء، وقراءته مجددًا بالذكاء الاصطناعي تستهلك استخدامًا آخر.",
  "{n} lines go to the quotation.": "{n} أسطر تُنقل إلى عرض السعر.",
  "Not found in the catalogue": "غير موجود في الكتالوج",
  "Quantity not given": "لم تُذكر الكمية",
  "No price in the books": "لا يوجد سعر في الدفاتر",
  "Not enough stock or incoming": "المخزون والوارد غير كافيين",
  "Can't be delivered by the date wanted": "لا يمكن التسليم بالتاريخ المطلوب",
  "Check which customer this is.": "تحقق من هوية العميل.",
  "The customer on the request isn't in your customers: choose one or add them first.": "العميل في الطلب غير موجود في عملائك: اختر عميلًا أو أضفه أولًا.",
  "No items were found in the request.": "لم يُعثر على أصناف في الطلب.",
  "This doesn't look like a request for prices or an order. Check the lines before using them.": "لا يبدو هذا طلب أسعار أو طلبية. راجع الأسطر قبل استخدامها.",
  "Prices couldn't be worked out right now; the quotation form will ask for them.": "تعذّر حساب الأسعار الآن؛ سيطلبها نموذج عرض السعر.",
  "Stock couldn't be checked right now.": "تعذّر التحقق من المخزون الآن.",
  "Choose a product or leave the line out: {n} lines have none.": "اختر منتجًا أو استبعد السطر: {n} أسطر بلا منتج.",
  "The request couldn't be read": "تعذّرت قراءة الطلب",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "The words and file are sent to Anthropic to be read and aren't kept in MyTrade. Dictation is turned into words by your browser.":
    "تُرسل الكلمات والملف إلى Anthropic لقراءتها ولا تُحفظ في MyTrade. يحوّل متصفحك الإملاء إلى كلمات.",
  "check": "راجع",
  "remembered": "محفوظ",
  "From {name}": "من {name}",
  "the quotation is linked to the deal": "يُربط عرض السعر بالصفقة",
  "Fetching the file they sent…": "جارٍ جلب الملف الذي أرسلوه…",
  "The file they sent couldn't be fetched; download it and drop it here.": "تعذّر جلب الملف الذي أرسلوه؛ نزّله وأفلته هنا.",
  "last quote": "العرض السابق",
  "Starts from quotation {number}, with the changes asked.": "يبدأ من عرض السعر {number} مع التغييرات المطلوبة.",
  "The request asks to repeat an earlier quotation: choose the customer and read it again.": "يطلب العميل تكرار عرض سعر سابق: اختر العميل واقرأ الطلب مجددًا.",
  "The request asks to repeat an earlier quotation, but this customer has none.": "يطلب العميل تكرار عرض سعر سابق، لكن لا توجد له عروض.",
  "The customer's purchase order, compared with quotation {number}": "أمر شراء العميل، مقارنةً بعرض السعر {number}",
  "The customer's purchase order": "أمر شراء العميل",
  "valid until {date}": "صالح حتى {date}",
  "The quotation is sent but not marked accepted: opening the order accepts it, as the order is the customer's yes.":
    "عرض السعر مُرسل لكنه غير مقبول بعد: فتح الطلب يقبله، فأمر الشراء هو موافقة العميل.",
  "{n} items aren't on the quotation and can't go on this order: revise the quotation, or open them as a new quotation.":
    "{n} أصناف ليست في عرض السعر ولا يمكن إضافتها إلى هذا الطلب: عدّل عرض السعر أو افتحها كعرض سعر جديد.",
  "On the quotation, not ordered": "في عرض السعر ولم تُطلب",
  "Against the quotation": "مقارنةً بعرض السعر",
  "As quoted": "كما في العرض",
  "on the quotation": "في عرض السعر",
  "Not on the quotation": "ليس في عرض السعر",
  "Ordered in {unit}, quoted in {quoted}": "طُلب بوحدة {unit} والعرض بوحدة {quoted}",
  "Quantity {n}, quoted {quoted}": "الكمية {n} والعرض {quoted}",
  "Their price {price}, quoted {quoted}": "سعرهم {price} والعرض {quoted}",
  "{n} lines go to the sales order.": "{n} أسطر تُنقل إلى أمر البيع.",
  "Open as sales order": "فتح كأمر بيع",
  "Accept and open as sales order": "قبول وفتح كأمر بيع",
  "The order couldn't be compared with the quotation": "تعذّرت مقارنة الطلب بعرض السعر",
  "Quotation {number} couldn't be accepted": "تعذّر قبول عرض السعر {number}",
  "AI reading isn't set up on this server yet: an administrator adds an Anthropic API key.": "لم تُعدّ القراءة بالذكاء الاصطناعي على هذا الخادم بعد: يضيف المسؤول مفتاح Anthropic API.",
  "Your plan doesn't include AI reading.": "لا تشمل خطتك القراءة بالذكاء الاصطناعي.",
  "This month's AI readings are used.": "استُنفدت قراءات الذكاء الاصطناعي لهذا الشهر.",
  // 8.5.9 step 1: an order straight from the request, and reading typed words without AI
  "Read without AI": "اقرأ بدون ذكاء اصطناعي",
  "Typed words can also be read without AI: each line's quantity, unit and product name are picked out by rules. A PDF or photo needs AI.":
    "يمكن أيضًا قراءة الكلمات المكتوبة بدون ذكاء اصطناعي: تُستخرج الكمية والوحدة واسم المنتج من كل سطر بقواعد ثابتة. يحتاج ملف PDF أو الصورة إلى الذكاء الاصطناعي.",
  "Read without AI: check each line.": "قُرئ بدون ذكاء اصطناعي: راجع كل سطر.",
  "The request was read without AI: check the lines.": "قُرئ الطلب بدون ذكاء اصطناعي: راجع الأسطر.",
  "The customer named a price. It isn't used: the lines have your own prices.": "ذكر العميل سعرًا ولم يُستخدم: الأسطر بأسعارك أنت.",
  "AI reading isn't set up here, so the request was read without AI: check the lines.": "قراءة الذكاء الاصطناعي غير مُعدّة هنا، لذا قُرئ الطلب بدونه: راجع الأسطر.",
  "Make a sales order": "إنشاء أمر بيع",
  "the order is linked to the conversation": "يُربط الطلب بالمحادثة",
  "Make the sales order": "أنشئ أمر البيع",
  "The sales order": "أمر البيع",
  "Checking the order…": "جارٍ فحص الطلب…",
  "Making the order…": "جارٍ إنشاء الطلب…",
  "Back to the lines": "العودة إلى الأسطر",
  "Subtotal": "المجموع الفرعي",
  "Tax": "الضريبة",
  "Total": "الإجمالي",
  "No credit limit is set for this customer.": "لا يوجد حد ائتمان لهذا العميل.",
  "Within the customer's credit.": "ضمن ائتمان العميل.",
  "Over the customer's credit: the order is made on credit hold until a manager releases it.": "يتجاوز ائتمان العميل: يُنشأ الطلب معلّقًا ائتمانيًا حتى يفرج عنه مدير.",
  "Credit limit {limit}, available {available}, over by {over}.": "حد الائتمان {limit}، المتاح {available}، التجاوز {over}.",
  "The order is a draft: check it on Sales Orders, then confirm it.": "الطلب مسودة: راجعه في أوامر البيع ثم أكّده.",
  "Sales order {number} made": "أُنشئ أمر البيع {number}",
  "Sales order {number} was already made from this request": "أمر البيع {number} أُنشئ من هذا الطلب سابقًا",
  "It's on credit hold.": "وهو معلّق ائتمانيًا.",
  "Open it": "افتحه",
  "The order couldn't be checked": "تعذّر فحص الطلب",
  "The sales order couldn't be made": "تعذّر إنشاء أمر البيع",
  "Every line needs a product for a sales order: choose one or leave the line out.": "يحتاج كل سطر في أمر البيع إلى منتج: اختر منتجًا أو استبعد السطر.",
  "Choose the customer first.": "اختر العميل أولًا.",
  "Choose the customer to find the quotation this order answers.": "اختر العميل للعثور على عرض السعر الذي يردّ عليه هذا الطلب.",
  "This customer has no open quotation: open the lines as a quotation, send it, then make the order from it.":
    "لا يوجد لهذا العميل عرض سعر مفتوح: افتح الأسطر كعرض سعر وأرسله، ثم أنشئ الطلب منه.",
};
// Units that don't fit, and bills of quantities (smart check edition.boq-reading)
Object.assign(AR, {
  "Not sold in the unit asked for": "لا يُباع بالوحدة المطلوبة",
  "You sell it in {unit}. How many {asked} in 1 {unit}?": "تبيعه بوحدة {unit}. كم {asked} في 1 {unit}؟",
  "You sell it in {unit}. How many {unit} in 1 {asked}?": "تبيعه بوحدة {unit}. كم {unit} في 1 {asked}؟",
  "Or type the quantity.": "أو اكتب الكمية.",
  "Asked every time? Add {unit} to this product's units.": "يُسأل كل مرة؟ أضف {unit} إلى وحدات هذا المنتج.",
  "{n} lines are asked for in a unit you don't sell in: answer how much it is, or type the quantity.":
    "{n} أسطر مطلوبة بوحدة لا تبيع بها: أجب كم تساوي، أو اكتب الكمية.",
  "rounded up": "مقرّبة للأعلى",
  "Or its Excel, PDF or photo": "أو ملف Excel أو PDF أو صورة له",
  "Drop the Excel, PDF or photo here, or choose a file": "أفلت ملف Excel أو PDF أو الصورة هنا، أو اختر ملفًا",
  "Excel, CSV, PDF, JPG, PNG or WebP, up to 10 MB": "Excel أو CSV أو PDF أو JPG أو PNG أو WebP، حتى 10 ميغابايت",
  "Read the list": "اقرأ القائمة",
  "An Excel file, or rows pasted from one, are opened in your browser and read by rules, without AI. The file isn't kept.":
    "يُفتح ملف Excel أو الصفوف الملصقة منه في متصفحك ويُقرأ بقواعد ثابتة بدون ذكاء اصطناعي. ولا يُحتفظ بالملف.",
});
Object.assign(AR, BOQ_AR);
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const API = "/v1/api/sales/quotations/from-request";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
const SHEETS = ".xlsx,.xlsm,.xls,.csv,";
const INPUT =
  "w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:bg-[#222222] dark:text-white";
const NORMAL = "border-slate-200 dark:border-gray-700";
const CHECK = "border-amber-400 dark:border-amber-500";
const TH = "px-2 py-1.5 text-start text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
// Reading and pricing save nothing: no "Saved successfully" (AuthContext)
const QUIET = { quiet: true } as object;
const SERVICE = "__service";
const LEAVE_OUT = "__out";
const OTHER = "__other";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Choice { id: number; code: string | null; name: string | null; matchedBy: string; score: number; unitCode: string | null }
interface CustomerChoice { id: number; code: string | null; name: string | null; currency: string | null; matchedBy: string; score: number }
interface Stock { free: number | null; promise: string | null; promiseDate: string | null; shortBy: number | null }
/** The quantity asked in our unit (AskedUnit.Fit): SAME, CONVERTED, or ASK when only a person can say how much it is. */
interface Fit {
  state: "SAME" | "CONVERTED" | "ASK"; unitCode: string; quantity: number | null; factor: number | null; asked: string; askedQuantity: number;
  measured: boolean; name: string | null;
}
interface ReadLine {
  line: number; asked: string | null; code: string | null; quantity: number | null; unitAsked: string | null; notes: string | null;
  product: Choice | null; sure: boolean; choices: Choice[]; unitCode: string | null; unitPrice: number | null; priceSource: string | null;
  priceListName: string | null; stock: Stock | null; warning: string | null; priceAsked: number | null;
  fit?: Fit | null;
}
/** 10.8: a customer's purchase order against the quotation it answers (CustomerOrderCheck) */
interface OrderLine {
  line: number; quotationItemId: number | null; productId: number | null; name: string | null; quotedQuantity: number | null; quotedUnit: string | null;
  quotedPrice: number | null; priceAsked: number | null; differences: string[];
}
interface OrderCheck {
  quotationId: number | null; quotationNumber: string | null; quotationStatus: string | null; validUntil: string | null; currency: string | null;
  canOrder: boolean; needsAccepting: boolean; problem: string | null; lines: OrderLine[];
  notOrdered: { quotationItemId: number; name: string | null; quantity: number | null; unitCode: string | null }[];
}
interface Reading {
  source: string; isRequest: boolean; customerName: string | null; customerEmail: string | null; customerPhone: string | null;
  customerReference: string | null; customerReferenceDate: string | null; wantedBy: string | null; currency: string | null; notes: string | null;
  customer: CustomerChoice | null; customerChoices: CustomerChoice[]; lines: ReadLine[]; unreadable: string[]; warnings: string[];
  usedThisMonth: number; monthlyLimit: number | null; repeatedFrom: string | null; model?: string | null;
  documentType: string | null; quotationReference: string | null; order: OrderCheck | null;
}
interface Priced { productId: number; unitCode: string | null; unitPrice: number | null; priceSource: string | null; priceListName: string | null; stock: Stock | null; warning: string | null; fit?: Fit | null }
interface Product { id: number; productName: string; productCode?: string; uom?: string; salesUnit?: string | null; units?: { unitCode: string }[] | null; active?: boolean }
interface Customer { id: number; customerName: string; customerCode?: string; currencyCode?: string | null }
/** 8.5.9: the order as it would be made (RequestOrderService.Check) */
interface MadeCheck {
  customerName: string | null; currencyCode: string | null; subTotal: number; discount?: number; taxAmount: number; grandTotal: number; problems: string[];
  /** Goods the customer's trade schemes add without charge (as the discount, not sent by an older sales service) */
  free?: { productName: string | null; quantity: number; unitCode: string | null; schemeCode: string }[];
  lines: { line: number; productName: string | null; quantity: number; unitCode: string | null; unitPrice: number | null; amount: number | null; warning: string | null }[];
  credit: { limitSet: boolean; within: boolean | null; figuresShown: boolean; limit: number | null; available: number | null; over: number | null };
}
interface Made { id: number; orderNumber: string; status: string; creditHold: boolean; madeBefore: boolean }
const PLAIN = "PLAIN";
const ORDERS = "/v1/api/sales/sales-orders/from-request";
const newReference = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** A line as the person is checking it. choice: a product id, SERVICE, LEAVE_OUT or OTHER (pick from the whole catalogue). */
interface Row {
  read: ReadLine; choice: string; quantity: string; unitCode: string; remarks: string;
  unitPrice: number | null; priceSource: string | null; priceListName: string | null; stock: Stock | null; warning: string | null;
  fit: Fit | null;
  /** What was typed for "How many m² in 1 BOX?" */
  answer: string;
  /** The quantity was typed over, so it no longer follows what was asked */
  typed: boolean;
  /** Being worked out again for another product or unit */
  pending: boolean;
  /** Lines added up into this one */
  merged?: number[];
}

const isProduct = (r: Row) => r.choice !== "" && r.choice !== SERVICE && r.choice !== LEAVE_OUT && r.choice !== OTHER;
/** Asked for in a unit it isn't sold in, and nobody has said yet how much that is */
const unanswered = (r: Row) => isProduct(r) && (r.pending || (r.fit?.state === "ASK" && !(Number(r.quantity) > 0)));
const isWhole = (n: number) => Math.abs(n - Math.round(n)) < 1e-6;
/** Things sold whole are rounded up */
const roundedUp = (n: number, unit: string) => (allowsFraction(unit) ? Math.round(n * 1000) / 1000 : isWhole(n) ? Math.round(n) : Math.ceil(n));
/** How many of our unit one of the asked unit is; null when it isn't known */
const factorOf = (r: Row): number | null => {
  if (!r.fit) return 1;
  if (r.fit.state !== "ASK") return Number(r.fit.factor) || 1;
  const answer = Number(r.answer);
  return answer > 0 ? (r.fit.measured ? 1 / answer : answer) : null;
};
/** Their price in our unit: a price per ton is a thousandth of it per kilogram */
const priceOurs = (r: Row): number | null => {
  const factor = factorOf(r);
  return r.read.priceAsked == null || !factor ? null : factor === 1 ? r.read.priceAsked : Math.round((r.read.priceAsked / factor) * 1000) / 1000;
};
/** A bill of quantities stays at hand in this tab while its sections are quoted one after another */
let boqAtHand: Boq | null = null;

export default function QuoteFromRequest() {
  const navigate = useNavigate();
  const { canCreate, canApprove } = usePermissions("SALES");
  const [ruleOpen, setRuleOpen] = useState(false);
  // A sales order needs the right to make one on the Sales Orders page too
  const { access } = useContext(AuthContext);
  const canOrder = (hasPermission(access, "SALES:CREATE") || hasPermission(access, "SALES:ADMIN")) && !pageDenied(access, "/sales-orders", "CREATE");
  const [madeCheck, setMadeCheck] = useState<MadeCheck | null>(null);
  const [making, setMaking] = useState(false);
  const orderReference = useRef("");
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [order, setOrder] = useState<OrderCheck | null>(null);
  const [opening, setOpening] = useState(false);
  const orderTimer = useRef<number | undefined>(undefined);
  const [quoteCustomer, setQuoteCustomer] = useState("");
  const [reference, setReference] = useState("");
  const [referenceDate, setReferenceDate] = useState("");
  const [wantedBy, setWantedBy] = useState("");
  const priceTimer = useRef<number | undefined>(undefined);
  const location = useLocation();
  // Step 3: started from a WhatsApp message, an email or a deal; a deal is linked while its customer is the one quoted
  // 8.5.9 step 2: started with Make an order from a chat: the order is the way out, linked to that conversation
  const [started, setStarted] = useState<{ from: string; dealId: number | null; dealCustomer: string; mode?: "QUOTE" | "ORDER";
    conversation?: QuoteRequestStart["conversation"] } | null>(null);
  const [fetchingFile, setFetchingFile] = useState(false);
  // Smart check edition.boq-reading: an Excel, CSV or pasted bill of quantities; first its sections, then their lines
  const boqState = useCheck<{ on: boolean; mostRows: number; mostLines: number }>(`${API}/boq`);
  const [boq, setBoq] = useState<Boq | null>(null);
  const [boqVersion, setBoqVersion] = useState(0);
  const [atHand, setAtHand] = useState<Boq | null>(boqAtHand);
  /** The lines being checked, as in the bill of quantities, and the sections they are */
  const [boqLines, setBoqLines] = useState<{ lines: BoqChosen[]; keys: string[] } | null>(null);
  // A PDF or photo can hold a bill of quantities too: then its table is copied with AI, some pages at a time
  const [asList, setAsList] = useState(false);
  const [pagesText, setPagesText] = useState("");
  const [pagesNow, setPagesNow] = useState<{ done: number; all: number } | null>(null);
  const [stopping, setStopping] = useState(false);
  const stop = useRef(false);
  useEffect(() => { setAsList(looksLikeBoq(file)); setPagesText(""); }, [file]);
  // Leaving the page uses no more of the company's AI readings
  useEffect(() => { stop.current = false; return () => { stop.current = true; }; }, []);
  const [filter, setFilter] = useState<"ALL" | "CHOOSE" | "UNIT">("ALL");
  const [apart, setApart] = useState<Row[] | null>(null);
  const rowsNow = useRef<Row[]>([]);
  useEffect(() => { rowsNow.current = rows; }, [rows]);

  useEffect(() => {
    const start = (location.state as { quoteRequestStart?: QuoteRequestStart } | null)?.quoteRequestStart;
    if (!start) return;
    // Taken once: a reload or Back doesn't start it again
    navigate(location.pathname, { replace: true, state: null });
    setText(start.text ?? "");
    setStarted({ from: start.from, dealId: null, dealCustomer: "", mode: start.mode, conversation: start.conversation ?? null });
    if (start.record === "CUSTOMER") setCustomerId(String(start.id));
    // A spoken request with no customer found (LEAD-28): not the one chosen for an earlier request
    if (start.record === "NONE") setCustomerId("");
    if (start.record === "DEAL") {
      axios.get<{ id: number; customer?: { id: number } | null }>(`/v1/api/crm/deals/${start.id}`, QUIET)
        .then((r) => {
          const customer = r.data?.customer?.id ? String(r.data.customer.id) : "";
          if (customer) setCustomerId(customer);
          setStarted({ from: start.from, dealId: start.id, dealCustomer: customer, mode: start.mode, conversation: start.conversation ?? null });
        })
        .catch(() => undefined);
    }
    if (start.file) {
      setFetchingFile(true);
      axios.get(start.file.url, { ...QUIET, responseType: "blob" })
        .then((r) => setFile(new File([r.data as Blob], start.file!.name, { type: start.file!.type || (r.data as Blob).type })))
        .catch(() => ToasterService.error(qt("The file they sent couldn't be fetched; download it and drop it here.")))
        .finally(() => setFetchingFile(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  useEffect(() => {
    axios.get<Status>(`${API}/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
    axios.get<Customer[]>("/v1/api/sales/quotations/getCustomers").then((r) => setCustomers(Array.isArray(r.data) ? r.data : [])).catch(() => setCustomers([]));
    axios.get<Product[]>("/v1/api/common/products").then((r) => setProducts(Array.isArray(r.data) ? r.data.filter((p) => p.active !== false) : [])).catch(() => setProducts([]));
  }, []);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const customerOptions = useMemo(() => customers.map((c) => ({ value: String(c.id), label: c.customerCode ? `${c.customerName} · ${c.customerCode}` : c.customerName })), [customers]);
  const productOptions = useMemo(() => products.map((p) => ({ value: String(p.id), label: p.productCode ? `${p.productName} · ${p.productCode}` : p.productName })), [products]);

  /* ---------------- Reading ---------------- */

  const choose = (f: File | undefined) => {
    if (f) setFile(f);
  };

  /** A reading, from AI or rules, laid out for checking */
  const take = (data: Reading) => {
    setReading(data);
    setMadeCheck(null);
    setFilter("ALL");
    setApart(null);
    orderReference.current = newReference();
    setOrder(data.order ?? null);
    setQuoteCustomer(data.customer ? String(data.customer.id) : "");
    setReference(data.customerReference ?? "");
    setReferenceDate(data.customerReferenceDate ?? "");
    setWantedBy(data.wantedBy ?? "");
    setRows(data.lines.map((l) => ({
      read: l,
      choice: l.product ? String(l.product.id) : l.choices.length === 0 ? SERVICE : "",
      quantity: l.fit ? (l.fit.quantity != null ? String(l.fit.quantity) : "") : l.quantity != null ? String(l.quantity) : "",
      unitCode: l.unitCode ?? "",
      remarks: l.notes ?? "",
      unitPrice: l.unitPrice, priceSource: l.priceSource, priceListName: l.priceListName, stock: l.stock, warning: l.warning,
      fit: l.fit ?? null, answer: "", typed: false, pending: false,
    })));
  };

  /* ---------------- A bill of quantities ---------------- */

  const table = useMemo(() => (boqState?.on && !file ? pastedBoq(text, qt("Pasted rows")) : null), [boqState?.on, file, text]);
  const isBoq = !!boqState?.on && (isSheetFile(file) || !!table);
  const canBeList = !!boqState?.on && !!file && !isSheetFile(file);
  const isPages = canBeList && asList;

  const readSheets = async (name: string, sheets: BoqSheet[], hidden: string[], ai: PagesRead | null = null, done: string[] = []) => {
    const { data } = await axios.post<BoqView>(`${API}/boq`, { sheets }, QUIET);
    setBoq({ name, sheets, hidden, view: data, done, ai });
    setBoqVersion((v) => v + 1);
  };
  const boqProblem = (err: unknown) =>
    ToasterService.error(qt("The list couldn't be read"), err instanceof BoqFileError ? qt(err.message) : qt(apiError(err, t("Please try again."))));
  const readBoq = async () => {
    setBusy(true);
    try {
      if (file) {
        const { sheets, hidden } = await readBoqFile(file, boqState?.mostRows ?? 2000);
        await readSheets(file.name, sheets, hidden);
      } else if (table) {
        await readSheets(table.name, [table], []);
      }
    } catch (err) {
      boqProblem(err);
    } finally {
      setBusy(false);
    }
  };
  /** A PDF or photo; before: the pages read already, to go on with the others */
  const readBoqPages = async (before?: PagesRead) => {
    const from = before?.file ?? file;
    if (!from) return;
    setBusy(true);
    setStopping(false);
    stop.current = false;
    try {
      const wanted = before || !isPdf(from) ? null : pagesWanted(pagesText);
      setPagesNow({ done: 0, all: 0 });
      const got = await readPages(from, wanted, boqState?.mostRows ?? 2000, () => stop.current, (done, all, used) => {
        setPagesNow({ done, all });
        setStatus((s) => (s ? { ...s, usedThisMonth: Math.max(s.usedThisMonth, used) } : s));
      }, before);
      // Sections opened before stay marked when the new pages come after them; the last one may have grown
      const lastSection = `0-${(boq?.view.sections.length ?? 0) - 1}-`;
      const after = !!before && Math.min(...got.read.filter((n) => !before.read.includes(n)), Infinity) > Math.max(...before.read);
      await readSheets(from.name, [sheetOf(got)], [], got, after ? boq?.done.filter((k) => !k.startsWith(lastSection)) ?? [] : []);
    } catch (err) {
      boqProblem(err);
    } finally {
      setPagesNow(null);
      setBusy(false);
    }
  };
  const boqColumns = async (sheet: number, columns: BoqColumns) => {
    if (!boq) return;
    setBusy(true);
    try {
      await readSheets(boq.name, boq.sheets.map((s, i) => (i === sheet ? { ...s, columns } : s)), boq.hidden, boq.ai);
    } catch (err) {
      boqProblem(err);
    } finally {
      setBusy(false);
    }
  };
  const boqShow = async (lines: BoqChosen[], keys: string[]) => {
    if (!boq) return;
    setBusy(true);
    try {
      const { data } = await axios.post<Reading>(`${API}/boq/lines`, {
        source: boq.name, customerId: customerId ? Number(customerId) : null,
        lines: lines.map(({ line, reference: ref }) => ({
          description: line.description, unit: line.unit, quantity: line.quantity, theirRate: line.theirRate, heading: line.heading, ditto: line.ditto, reference: ref,
        })),
      }, QUIET);
      setBoqLines({ lines, keys });
      take(data);
    } catch (err) {
      boqProblem(err);
    } finally {
      setBusy(false);
    }
  };
  const boqLineOf = (r: Row) => boqLines?.lines[r.read.line - 1]?.line ?? null;
  const toSections = () => { setReading(null); setMadeCheck(null); setOrder(null); setRows([]); setBoqLines(null); setBoqVersion((v) => v + 1); };

  const read = async (plain = false) => {
    if (!text.trim() && !file) return;
    if (plain && file) return;
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      if (customerId) body.append("customerId", customerId);
      if (plain) body.append("plain", "true");
      const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      take(data);
      if (data.model !== PLAIN) setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      ToasterService.error(qt("The request couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    setReading(null);
    setMadeCheck(null);
    setOrder(null);
    setRows([]);
    setText("");
    setFile(null);
    setCustomerId("");
    setStarted(null);
    setBoq(null);
    setBoqLines(null);
    boqAtHand = null;
    setAtHand(null);
  };

  // Before reading: a list left open earlier can still be continued
  const clearRequest = () => {
    setText("");
    setFile(null);
    setCustomerId("");
    setStarted(null);
    setAsList(false);
    setPagesText("");
  };
  const resetAll = async () => {
    if (await askConfirm(qt("Clear the request and everything read from it? Nothing was saved, and reading it again with AI uses AI again."), "Reset")) clear();
  };

  /* ---------------- Checking the lines ---------------- */

  const productRow = isProduct;

  // Prices and stock again after a change (no AI): the customer, a product, a quantity or a unit
  const reprice = (next: Row[], customer: string, wanted: string) => {
    window.clearTimeout(priceTimer.current);
    priceTimer.current = window.setTimeout(async () => {
      const lines = next.map((r, i) => ({ r, i })).filter(({ r }) => productRow(r));
      if (lines.length === 0) return;
      try {
        const { data } = await axios.post<Priced[]>(`${API}/price`, {
          customerId: customer ? Number(customer) : null, currencyCode: reading?.currency ?? null, wantedBy: wanted || null,
          // Worked out again from what was asked while pending: another product or unit was picked
          lines: lines.map(({ r }) => r.pending
            ? { productId: Number(r.choice), unitCode: r.unitCode || null, unitAsked: r.read.unitAsked, quantityAsked: r.read.quantity }
            : { productId: Number(r.choice), quantity: Number(r.quantity) > 0 ? Number(r.quantity) : 1, unitCode: r.unitCode || null }),
        }, QUIET);
        const answered = rowsNow.current.map((row, i) => {
          const at = lines.findIndex((l) => l.i === i);
          const p = at >= 0 ? data[at] : undefined;
          if (!p || String(p.productId) !== row.choice || lines[at].r.unitCode !== row.unitCode) return row;
          const priced = { ...row, unitPrice: p.unitPrice, priceSource: p.priceSource, priceListName: p.priceListName, stock: p.stock };
          if (row.pending && lines[at].r.pending) {
            const usual = productById.get(p.productId);
            const quantity = p.fit ? p.fit.quantity : row.read.quantity;
            return { ...priced, pending: false, fit: p.fit ?? null, answer: "", quantity: quantity != null ? String(quantity) : "",
              unitCode: p.fit?.unitCode ?? (row.unitCode || usual?.salesUnit || usual?.uom || ""), warning: p.warning };
          }
          return { ...priced, warning: unanswered(row) ? "Not sold in the unit asked for" : Number(row.quantity) > 0 ? p.warning : "Quantity not given" };
        });
        setRows(answered);
        if (next.some((r) => r.pending)) recheck(answered, customer);
      } catch {
        // The quotation form prices the lines again anyway; a quantity that couldn't be worked out is typed
        setRows((current) => current.map((row) => !row.pending ? row : { ...row, pending: false, answer: "", quantity: "", fit: {
          state: "ASK", unitCode: row.unitCode, quantity: null, factor: null, asked: row.read.unitAsked ?? "", askedQuantity: row.read.quantity ?? 0, measured: false, name: null } }));
      }
    }, 400);
  };

  // 10.8: a purchase order compared with the quotation again after another customer or product is chosen (no AI)
  const isOrder = reading?.documentType === "PURCHASE_ORDER" && !reading.repeatedFrom;
  const recheck = (next: Row[], customer: string) => {
    if (!isOrder) return;
    window.clearTimeout(orderTimer.current);
    orderTimer.current = window.setTimeout(async () => {
      try {
        const { data } = await axios.post<OrderCheck>(`${API}/order-check`, {
          customerId: customer ? Number(customer) : null, quotationReference: reading?.quotationReference ?? null, currency: reading?.currency ?? null,
          lines: next.filter((r) => r.choice !== LEAVE_OUT && r.choice !== SERVICE).map((r) => ({
            line: r.read.line, productId: productRow(r) ? Number(r.choice) : null,
            maybe: productRow(r) ? [] : r.read.choices.map((c) => c.id),
            quantity: Number(r.quantity) > 0 ? Number(r.quantity) : null, unitCode: productRow(r) ? r.unitCode || null : null, priceAsked: priceOurs(r),
          })),
        }, QUIET);
        setOrder(data);
      } catch (err) {
        ToasterService.error(qt("The order couldn't be compared with the quotation"), apiError(err, t("Please try again.")));
      }
    }, 300);
  };

  const change = (index: number, patch: Partial<Row>) => {
    // "1.44 m² in 1 BOX" is as true for the same tile on the other lines
    const one = rows[index];
    const sameQuestion = (r: Row) => patch.answer !== undefined && !r.typed && !r.pending && r.fit?.state === "ASK" && r.choice === one.choice
      && r.unitCode === one.unitCode && r.fit.asked.toLowerCase() === one.fit?.asked.toLowerCase();
    const next = rows.map((r, i) => {
      if (i !== index && !sameQuestion(r)) return r;
      const row = { ...r, ...patch };
      if (patch.choice !== undefined && patch.choice !== r.choice) {
        const p = productById.get(Number(patch.choice));
        row.unitCode = p ? (p.units?.length ? p.salesUnit ?? p.uom ?? "" : p.uom ?? "") : "";
        // The quantity asked in this product's units, worked out by the server; a typed one stays
        if (r.fit) row.quantity = r.typed ? r.quantity : r.read.quantity != null ? String(r.read.quantity) : "";
        row.fit = null;
        row.answer = "";
        row.pending = isProduct(row) && !row.typed && !!r.read.unitAsked && Number(r.read.quantity) > 0;
        if (row.pending) row.unitCode = "";
        row.unitPrice = null;
        row.stock = null;
        row.warning = productRow(row) ? null : patch.choice === SERVICE || patch.choice === LEAVE_OUT ? null : "Choose the product";
      } else if (patch.unitCode !== undefined && isProduct(row) && !row.typed && !!r.read.unitAsked && Number(r.read.quantity) > 0) {
        row.pending = true;
        row.fit = null;
      } else if (patch.answer !== undefined && row.fit) {
        const factor = factorOf(row);
        row.quantity = factor ? String(roundedUp(row.fit.askedQuantity * factor, row.unitCode)) : "";
        row.typed = false;
      } else if (patch.quantity !== undefined) {
        row.typed = true;
        row.answer = "";
      }
      return row;
    });
    setRows(next);
    setMadeCheck(null);
    setApart(null);
    if (patch.choice !== undefined || patch.quantity !== undefined || patch.unitCode !== undefined || patch.answer !== undefined) reprice(next, quoteCustomer, wantedBy);
    if (patch.choice !== undefined || patch.unitCode !== undefined || patch.answer !== undefined) recheck(next, quoteCustomer);
  };

  const unitsOf = (r: Row) => {
    const p = productById.get(Number(r.choice));
    const codes = [p?.uom, ...(p?.units ?? []).map((u) => u.unitCode)].filter((c): c is string => !!c);
    return Array.from(new Set(r.unitCode ? [r.unitCode, ...codes] : codes));
  };

  const included = rows.filter((r) => r.choice !== LEAVE_OUT);
  const toChoose = (r: Row) => r.choice === "" || r.choice === OTHER;
  const undecided = included.filter(toChoose).length;
  const unitsToAnswer = included.filter(unanswered).length;
  const answerFirst = () => {
    if (unitsToAnswer === 0) return false;
    setFilter("UNIT");
    ToasterService.error(qt("{n} lines are asked for in a unit you don't sell in: answer how much it is, or type the quantity.", { n: unitsToAnswer }));
    return true;
  };

  // The same product in several sections: separate lines, or added up when the total reaches a better price
  const sameKey = (r: Row) => `${r.choice}|${r.unitCode}`;
  const repeated = (() => {
    const seen = new Map<string, number>();
    included.filter((r) => productRow(r) && !unanswered(r) && Number(r.quantity) > 0).forEach((r) => seen.set(sameKey(r), (seen.get(sameKey(r)) ?? 0) + 1));
    return new Set([...seen].filter(([, n]) => n > 1).map(([key]) => key));
  })();
  const addUp = () => {
    const first = new Map<string, number>();
    const next = rows.map((r) => ({ ...r }));
    const totals = new Map<string, number>();
    next.forEach((r, i) => {
      const key = sameKey(r);
      if (!productRow(r) || !repeated.has(key) || !(Number(r.quantity) > 0)) return;
      // Whole boxes are rounded once, on the total
      const factor = factorOf(r);
      totals.set(key, (totals.get(key) ?? 0) + (!r.typed && r.fit && factor ? r.fit.askedQuantity * factor : Number(r.quantity)));
      const at = first.get(key);
      if (at === undefined) { first.set(key, i); return; }
      next[at].remarks = [next[at].remarks, r.remarks].filter(Boolean).join(" + ").slice(0, 250);
      next[at].merged = [...(next[at].merged ?? []), r.read.line];
      r.choice = LEAVE_OUT;
    });
    first.forEach((i, key) => { next[i].quantity = String(roundedUp(Math.round((totals.get(key) ?? 0) * 1e6) / 1e6, next[i].unitCode)); next[i].typed = true; next[i].answer = ""; });
    setApart(rows);
    setRows(next);
    setMadeCheck(null);
    reprice(next, quoteCustomer, wantedBy);
  };
  const separate = () => { if (apart) { setRows(apart); reprice(apart, quoteCustomer, wantedBy); } setApart(null); setMadeCheck(null); };

  const notSold = included.filter((r) => !productRow(r));
  const copyNotSold = async () => {
    try {
      await navigator.clipboard.writeText(notSold.map((r) => [r.read.notes, r.read.asked, r.read.quantity, r.read.unitAsked].map((v) => v ?? "").join("\t")).join("\n"));
      ToasterService.success(qt("Copied: paste it in an email or a message."));
    } catch {
      ToasterService.error(qt("It couldn't be copied."));
    }
  };

  // The customer's words for the products chosen, remembered for next time (no AI; a failure only means nothing is learned)
  const learnWords = () => {
    const learn = included.filter((r) => productRow(r) && r.read.asked && r.read.product?.matchedBy !== "REPEAT")
      .map((r) => ({ asked: r.read.asked, quantity: r.read.quantity, productId: Number(r.choice), unitCode: r.unitCode || null }));
    if (learn.length > 0) {
      axios.post(`${API}/learn`, { customerId: quoteCustomer ? Number(quoteCustomer) : null, lines: learn }, QUIET).catch(() => undefined);
    }
  };

  // Each ordered line against its quotation line, with the quantity and unit as now checked
  const orderLineOf = (r: Row) => order?.lines.find((l) => l.line === r.read.line) ?? null;
  const sameUnit = (r: Row, l: OrderLine) => !l.quotedUnit || !r.unitCode || r.unitCode.toUpperCase() === l.quotedUnit.toUpperCase();
  const differences = (r: Row, l: OrderLine): string[] => {
    if (l.quotationItemId == null) return [qt("Not on the quotation")];
    const out: string[] = [];
    const quantity = Number(r.quantity);
    if (!sameUnit(r, l)) out.push(qt("Ordered in {unit}, quoted in {quoted}", { unit: r.unitCode, quoted: l.quotedUnit ?? "" }));
    else if (quantity > 0 && l.quotedQuantity != null && quantity !== l.quotedQuantity) out.push(qt("Quantity {n}, quoted {quoted}", { n: quantity, quoted: l.quotedQuantity }));
    if (sameUnit(r, l) && l.priceAsked != null && l.quotedPrice != null && Math.abs(l.priceAsked - l.quotedPrice) > 0.01) {
      out.push(qt("Their price {price}, quoted {quoted}", { price: formatMoney(l.priceAsked, { currency: order?.currency ?? undefined }), quoted: formatMoney(l.quotedPrice, { currency: order?.currency ?? undefined }) }));
    }
    return out;
  };
  const onOrder = included.filter((r) => orderLineOf(r)?.quotationItemId != null);
  const offQuotation = included.filter((r) => { const l = orderLineOf(r); return !!l && l.quotationItemId == null; });

  const openOrder = async () => {
    if (!order?.canOrder || order.quotationId == null || onOrder.length === 0) return;
    setOpening(true);
    try {
      // The order is the customer's yes: a sent quotation is accepted first (a sales order is made only from an accepted one)
      if (order.needsAccepting) await axios.post(`/v1/api/sales/quotations/${order.quotationId}/accept?orderByHand=true`, {});
      putOrderFromRequestDraft({
        quotationId: order.quotationId,
        customerReference: reference.trim(),
        notes: [reading?.notes, wantedBy ? `${qt("Wanted by")}: ${formatDate(wantedBy)}` : null].filter(Boolean).join("\n"),
        lines: onOrder.map((r) => {
          const l = orderLineOf(r)!;
          // Ordered in another unit: the quoted quantity stays, to be checked on the form
          return { quotationItemId: l.quotationItemId!, quantity: sameUnit(r, l) && Number(r.quantity) > 0 ? Number(r.quantity) : null };
        }),
      });
      learnWords();
      navigate(ORDER_FROM_REQUEST_PATH);
    } catch (err) {
      ToasterService.error(qt("Quotation {number} couldn't be accepted", { number: order.quotationNumber ?? "" }), apiError(err, t("Please try again.")));
    } finally {
      setOpening(false);
    }
  };

  // What the line keeps of the bill of quantities: its section and item number, and the rows of the client's file it answers
  const boqOf = (r: Row): BoqDraft | null => {
    if (!boq || !boqLines) return null;
    const added = (r.merged ?? []).filter((n) => rows.find((x) => x.read.line === n)?.choice === LEAVE_OUT);
    const parts = [r.read.line, ...added].flatMap((n) => {
      const chosen = boqLines.lines[n - 1];
      const row = (added.length > 0 ? apart : null)?.find((x) => x.read.line === n) ?? rows.find((x) => x.read.line === n);
      return chosen && row ? [{ chosen, row }] : [];
    });
    if (parts.length === 0) return null;
    // How much of our unit each row is, before whole boxes are rounded up on the total
    const exact = parts.map(({ chosen, row }) => {
      if (row.unitCode !== r.unitCode || row.choice !== r.choice) return null;
      if (!productRow(row) || !row.fit) return chosen.line.quantity;
      const factor = factorOf(row);
      return factor ? row.fit.askedQuantity * factor : Number(row.quantity) || null;
    });
    const total = exact.reduce<number>((sum, n) => sum + (n ?? 0), 0);
    const up = productRow(r) && total > 0 ? roundedUp(Math.round(total * 1e6) / 1e6, r.unitCode) / total : 1;
    const sections = [...new Set(parts.map((p) => p.chosen.section ?? null))];
    const auto = parts.map((p) => p.row.read.notes).filter(Boolean).join(" + ").slice(0, 250);
    return {
      section: sections.length === 1 ? sections[0] : null,
      // From several sections "A" says too little: "3/A, 5/D"
      item: [...new Set(parts.map((p) => (sections.length > 1 ? p.chosen.reference?.split(" · ")[0] : null) ?? p.chosen.item ?? p.chosen.line.item).filter(Boolean))].join(", ") || null,
      auto: auto && auto === r.remarks.trim() ? auto : null,
      rows: parts.map(({ chosen }, i) => ({
        sheet: chosen.sheet == null ? null : boq.sheets[chosen.sheet]?.name ?? null, row: chosen.line.row, text: rowText(chosen.line.description),
        ...(chosen.why ? { quantity: null, why: chosen.why } : { quantity: chosen.line.quantity, ours: exact[i] == null ? null : Math.round(exact[i]! * up * 1e6) / 1e6 }),
        ...(chosen.sheet != null && boq.sheets[chosen.sheet]?.columns ? { columns: boq.sheets[chosen.sheet].columns } : {}),
      })),
    };
  };

  /** Lines of one section together: lump sums were added after the rest. Lines without one stay last. */
  const bySection = (list: Row[]) => {
    const boqs = new Map(list.map((r) => [r, boqOf(r)]));
    const order: string[] = [];
    const key = (r: Row) => boqs.get(r)?.section ?? "";
    list.forEach((r) => { if (key(r) && !order.includes(key(r))) order.push(key(r)); });
    const place = (r: Row) => (key(r) ? order.indexOf(key(r)) : order.length);
    return [...list].sort((a, b) => place(a) - place(b)).map((r) => ({ r, boq: boqs.get(r) ?? null }));
  };

  const openQuotation = () => {
    if (undecided > 0) {
      ToasterService.error(qt("Choose a product or leave the line out: {n} lines have none.", { n: undecided }));
      return;
    }
    if (answerFirst()) return;
    putQuoteRequestDraft({
      customerId: quoteCustomer ? Number(quoteCustomer) : null,
      dealId: started?.dealId && started.dealCustomer === quoteCustomer ? started.dealId : null,
      customerReference: reference.trim(),
      customerReferenceDate: referenceDate,
      notes: [reading?.notes, wantedBy ? `${qt("Wanted by")}: ${formatDate(wantedBy)}` : null].filter(Boolean).join("\n"),
      lines: bySection(included).map(({ r, boq: theirs }) => ({
        productId: productRow(r) ? Number(r.choice) : null,
        name: r.read.asked ?? "",
        quantity: Number(r.quantity) > 0 ? Number(r.quantity) : 1,
        unitCode: productRow(r) ? r.unitCode || null : null,
        unitPrice: productRow(r) ? r.unitPrice : null,
        remarks: r.remarks.trim(),
        ...(theirs ? { boq: theirs } : {}),
      })),
    });
    // Step 2: what was chosen for the customer's words, remembered for next time
    learnWords();
    if (boq) boqAtHand = { ...boq, done: [...new Set([...boq.done, ...(boqLines?.keys ?? [])])] };
    navigate("/quotations?fromRequest=1");
  };

  /* ---------------- 8.5.9: a sales order straight from the request ---------------- */

  const orderRequest = () => ({
    customerId: quoteCustomer ? Number(quoteCustomer) : null,
    currencyCode: reading?.currency ?? null,
    customerReference: reference.trim() || null,
    reference: orderReference.current,
    source: started?.from ?? null,
    conversation: started?.conversation ?? null,
    note: [reading?.notes, wantedBy ? `${qt("Wanted by")}: ${formatDate(wantedBy)}` : null].filter(Boolean).join("\n") || null,
    lines: included.map((r) => ({
      productId: productRow(r) ? Number(r.choice) : null,
      quantity: Number(r.quantity) > 0 ? Number(r.quantity) : null,
      unitCode: productRow(r) ? r.unitCode || null : null,
      // Only a price the customer named is kept as typed; otherwise the sales price is worked out again
      unitPrice: priceOurs(r),
      asked: r.read.asked,
    })),
  });

  const checkOrder = async () => {
    if (!quoteCustomer) { ToasterService.error(qt("Choose the customer first.")); return; }
    if (included.some((r) => !productRow(r))) { ToasterService.error(qt("Every line needs a product for a sales order: choose one or leave the line out.")); return; }
    if (answerFirst()) return;
    setMaking(true);
    try {
      const { data } = await axios.post<MadeCheck>(`${ORDERS}/check`, orderRequest(), QUIET);
      setMadeCheck(data);
    } catch (err) {
      ToasterService.error(qt("The order couldn't be checked"), apiError(err, t("Please try again.")));
    } finally {
      setMaking(false);
    }
  };

  const makeOrder = async () => {
    setMaking(true);
    try {
      const { data } = await axios.post<Made>(ORDERS, orderRequest(), QUIET);
      learnWords();
      const title = data.madeBefore ? qt("Sales order {number} was already made from this request", { number: data.orderNumber })
        : qt("Sales order {number} made", { number: data.orderNumber });
      ToasterService.success(title, data.creditHold ? qt("It's on credit hold.") : qt("The order is a draft: check it on Sales Orders, then confirm it."));
      clear();
      navigate("/sales-orders");
    } catch (err) {
      ToasterService.error(qt("The sales order couldn't be made"), apiError(err, t("Please try again.")));
    } finally {
      setMaking(false);
    }
  };

  /* ---------------- Page ---------------- */

  const ready = status?.configured && status.enabled && !status.message;
  // Make an order from a chat: the sales order is the main way out (a purchase order against a quotation keeps its own)
  const orderFirst = started?.mode === "ORDER" && canOrder && !(isOrder && order);
  const currency = customers.find((c) => String(c.id) === quoteCustomer)?.currencyCode ?? reading?.currency ?? undefined;
  const priceNote = (r: Row) => r.priceSource === "CUSTOMER" ? qt("Customer price") : r.priceSource === "PRICE_LIST" ? qt("Price list {name}", { name: r.priceListName ?? "" })
    : r.priceSource === "CATALOGUE" ? qt("Catalogue price") : "";
  const stockNote = (s: Stock | null) => !s ? "—" : s.promise === "NOW" ? qt("In stock")
    : s.promise === "ON_DATE" && s.promiseDate ? qt("From {date}", { date: formatDate(s.promiseDate) }) : s.promise === "SHORT" ? qt("Short") : qt("No date");

  return (
    <>
      <PageMeta title={qt("Quote from a request")} description="A customer's request read with AI into a draft quotation" />
      <PageBreadcrumb pageTitle="Quote from a request" actions={<ActionButton icon={BoltIcon} label={requestToQuoteLabel()} onClick={() => setRuleOpen(true)} />} />
      <RequestToQuote open={ruleOpen} canChange={canApprove} onClose={() => setRuleOpen(false)} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <p className="text-sm text-slate-600 dark:text-gray-300">
          {qt("Paste a customer's request (an email or WhatsApp message), dictate it, or upload its PDF or photo. Claude (Anthropic's AI) reads the items in English or Arabic; each one is found in your catalogue, priced as a quotation would price it and checked for stock. The AI never sets a price. Nothing is saved until you open it as a quotation and save it.")}
        </p>

        {status && (
          <div className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm ${ready
            ? "border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200"
            : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"}`}>
            {ready ? <Sparkles className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            {ready
              ? status.monthlyLimit != null
                ? qt("{used} of {limit} AI uses this month.", { used: status.usedThisMonth, limit: status.monthlyLimit })
                : qt("{used} AI uses this month.", { used: status.usedThisMonth })
              : qt(status.message ?? "AI bill reading isn't available.")}
          </div>
        )}

        {!reading && !boq && atHand && boqState?.on && (
          <div data-boq-at-hand className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-800 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200">
            <FileSpreadsheet className="h-4 w-4 flex-none" />
            <span className="me-auto">{qt("{n} sections are opened as quotations already.", { n: atHand.done.length })}</span>
            <button type="button" className={SECONDARY_BUTTON} onClick={() => { setBoq(atHand); setBoqVersion((v) => v + 1); }}><bdi>{qt("Continue with {name}", { name: atHand.name })}</bdi></button>
            <button type="button" className="text-xs underline decoration-dotted" onClick={() => { boqAtHand = null; setAtHand(null); }}>{qt("Forget it")}</button>
          </div>
        )}

        {!reading && pagesNow && <BoqProgress now={pagesNow} stopping={stopping} say={qt} onStop={() => { stop.current = true; setStopping(true); }} />}
        {!reading && boq && (
          <BoqSections key={boqVersion} boq={boq} most={boqState?.mostLines ?? 200} busy={busy} say={qt} onColumns={boqColumns} onLines={boqShow} onClose={clear}
            onRest={boq.ai && canCreate ? () => readBoqPages(boq.ai!) : undefined} />
        )}

        {!reading && !boq && (
          <section className={`${CARD} space-y-3 p-4`}>
            <h2 className={`${CARD_TITLE} flex items-center gap-1.5`}><FileScan className="h-4 w-4 text-slate-400" />{qt("The request")}</h2>
            {started && (
              <div data-started className="flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs text-cyan-800 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200">
                <span dir="auto">{qt("From {name}", { name: started.from })}</span>
                {started.dealId && started.mode !== "ORDER" && <span>· {qt("the quotation is linked to the deal")}</span>}
                {started.conversation && <span data-linked-conversation>· {qt("the order is linked to the conversation")}</span>}
                {fetchingFile && <span className="animate-pulse">· {qt("Fetching the file they sent…")}</span>}
              </div>
            )}
            <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
              {qt("The customer's words")}
              <textarea className={`${INPUT} ${NORMAL} mt-1 min-h-[9rem]`} dir="auto" value={text} maxLength={boqState?.on ? 400000 : 20000} disabled={!canCreate}
                placeholder={qt("Paste the email or message here, or dictate it")} onChange={(e) => setText(e.target.value)} />
            </label>
            <DictateButton value={text} onChange={setText} maxLength={20000} separator={"\n"} disabled={!canCreate || busy || fetchingFile}
              canReset={!!text || !!file || !!customerId} resetQuestion={qt("Clear the request, its file and the customer?")} onReset={clearRequest} />

            <div className="text-xs font-semibold text-slate-600 dark:text-gray-300">{qt(boqState?.on ? "Or its Excel, PDF or photo" : "Or its PDF or photo")}</div>
            <label
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}
              className={`sales-upload flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm ${dragging
                ? "border-cyan-500 bg-cyan-50 dark:bg-cyan-950/20" : "border-slate-200 text-slate-500 dark:border-gray-700 dark:text-gray-400"}`}>
              <Upload className="h-10 w-10 rounded-xl bg-cyan-100 p-2 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200" />
              <span className="max-w-full break-words font-semibold">{file ? file.name : qt(boqState?.on ? "Drop the Excel, PDF or photo here, or choose a file" : "Drop the PDF or photo here, or choose a file")}</span>
              <span className="text-xs text-slate-400">{qt(boqState?.on ? "Excel, CSV, PDF, JPG, PNG or WebP, up to 10 MB" : "PDF, JPG, PNG or WebP, up to 10 MB")}</span>
              <input type="file" accept={boqState?.on ? SHEETS + ACCEPT : ACCEPT} className="sr-only" disabled={!canCreate}
                onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {file && (
              <button type="button" className="flex items-center gap-1 text-xs text-slate-500 underline decoration-dotted" onClick={() => setFile(null)}>
                <X className="h-3 w-3" />{file.name}
              </button>
            )}

            {canBeList && (
              <fieldset data-file-kind disabled={busy} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-700 dark:text-gray-200">
                <legend className="mb-1 text-xs font-semibold text-slate-600 dark:text-gray-300">{qt("What is in the file?")}</legend>
                <label className="flex cursor-pointer items-center gap-1.5"><input type="radio" name="file-kind" checked={!asList} onChange={() => setAsList(false)} />{qt("A request or an order")}</label>
                <label className="flex cursor-pointer items-center gap-1.5"><input type="radio" name="file-kind" checked={asList} onChange={() => setAsList(true)} />{qt("A bill of quantities (BOQ), with its sections")}</label>
                {isPages && isPdf(file) && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-gray-300">{qt("Pages (empty: all)")}
                    <input dir="ltr" className={`${INPUT} ${NORMAL} !w-28 !py-1 text-xs`} value={pagesText} maxLength={60} placeholder={qt("such as 5-18")} onChange={(e) => setPagesText(e.target.value)} /></label>
                )}
              </fieldset>
            )}

            <div className="max-w-md">
              <SearchableSelect label={qt("Customer (if you know it)")} value={customerId} options={customerOptions}
                emptyOptionLabel={qt("Find it from the request")} onChange={setCustomerId} />
            </div>
            {isBoq && (
              <div className="flex flex-wrap items-center justify-between gap-2" data-boq-start>
                <p className="min-w-0 flex-1 text-xs text-slate-500">{qt("An Excel file, or rows pasted from one, are opened in your browser and read by rules, without AI. The file isn't kept.")}</p>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy || fetchingFile || !canCreate} onClick={readBoq}>
                  <FileSpreadsheet className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read the list")}
                </button>
              </div>
            )}
            {isPages && (
              <div className="flex flex-wrap items-center justify-between gap-2" data-boq-pages-start>
                <p className="min-w-48 flex-1 text-xs text-slate-500">{qt("Claude copies the table out of the file, up to 3 pages at a time; each time is one AI use. The same rules as for Excel then sort it into sections. The file is sent to Anthropic and isn't kept in MyTrade.")}</p>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy || fetchingFile || !canCreate || !ready} onClick={() => readBoqPages()}>
                  <Sparkles className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read the list")}
                </button>
              </div>
            )}
            {!isBoq && !isPages && <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400">{qt("The words and file are sent to Anthropic to be read and aren't kept in MyTrade. Dictation is turned into words by your browser.")}</p>
              <button type="button" className={SECONDARY_BUTTON} disabled={busy || fetchingFile || !canCreate || !!file || !text.trim()} onClick={() => read(true)}
                title={qt("Typed words can also be read without AI: each line's quantity, unit and product name are picked out by rules. A PDF or photo needs AI.")}>
                <Type className="h-4 w-4" /> {qt("Read without AI")}
              </button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy || fetchingFile || !canCreate || (!text.trim() && !file) || (!ready && !!file)} onClick={() => read()}>
                <Sparkles className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read the request")}
              </button>
            </div>}
          </section>
        )}

        {reading && (
          <section className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{qt("What was asked")}</h2>
            {reading.model === PLAIN && (
              <div data-plain className="flex items-center gap-1.5 text-xs text-slate-500">{boq?.ai ? <Sparkles className="h-3.5 w-3.5" /> : <Type className="h-3.5 w-3.5" />}
                {qt(boq?.ai ? "Read with AI: compare each line with the file." : "Read without AI: check each line.")}</div>
            )}
            {reading.repeatedFrom && (
              <div className="flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-800 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200">
                <History className="h-3.5 w-3.5" />{qt("Starts from quotation {number}, with the changes asked.", { number: reading.repeatedFrom })}
              </div>
            )}
            {isOrder && order && (
              <div data-order-check className={`space-y-1 rounded-lg border px-3 py-2 text-xs ${order.canOrder
                ? "border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200"
                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"}`}>
                <div className="flex items-center gap-1.5 font-semibold">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  {order.quotationNumber
                    ? qt("The customer's purchase order, compared with quotation {number}", { number: order.quotationNumber })
                    : qt("The customer's purchase order")}
                  {order.quotationStatus && <span className="font-normal opacity-75">· {t(order.quotationStatus)}{order.validUntil ? ` · ${qt("valid until {date}", { date: formatDate(order.validUntil) })}` : ""}</span>}
                </div>
                {order.problem && <div className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" />{qt(order.problem)}</div>}
                {order.canOrder && order.needsAccepting && <div>{qt("The quotation is sent but not marked accepted: opening the order accepts it, as the order is the customer's yes.")}</div>}
                {offQuotation.length > 0 && <div>{qt("{n} items aren't on the quotation and can't go on this order: revise the quotation, or open them as a new quotation.", { n: offQuotation.length })}</div>}
                {order.notOrdered.length > 0 && (
                  <div>{qt("On the quotation, not ordered")}: {order.notOrdered.map((n) => `${n.name ?? ""}${n.quantity != null ? ` (${n.quantity}${n.unitCode ? ` ${n.unitCode}` : ""})` : ""}`).join(", ")}</div>
                )}
              </div>
            )}
            {reading.warnings.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                {reading.warnings.map((w) => <li key={w} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" />{qt(w)}</li>)}
              </ul>
            )}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="md:col-span-2">
                <SearchableSelect label={qt("Customer")} value={quoteCustomer} emptyOptionLabel={qt("Choose the customer")}
                  options={[...reading.customerChoices.map((c) => ({ value: String(c.id), label: `★ ${c.name ?? ""}` })),
                    ...customerOptions.filter((o) => !reading.customerChoices.some((c) => String(c.id) === o.value))]}
                  onChange={(v) => { setQuoteCustomer(v); setMadeCheck(null); reprice(rows, v, wantedBy); recheck(rows, v); }} />
                {(reading.customerName || reading.customerEmail || reading.customerPhone) && (
                  <span className="mt-0.5 block text-xs text-slate-400" dir="auto">
                    {qt("On the request")}: {[reading.customerName, reading.customerEmail, reading.customerPhone].filter(Boolean).join(" · ")}
                  </span>
                )}
              </div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                {qt("Their reference")}
                <input className={`${INPUT} ${NORMAL} mt-1`} value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
              </label>
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                {qt("Wanted by")}
                <input type="date" className={`${INPUT} ${NORMAL} mt-1`} value={wantedBy}
                  onChange={(e) => { setWantedBy(e.target.value); reprice(rows, quoteCustomer, e.target.value); }} />
              </label>
            </div>

            {(boqLines || rows.length > 8) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-gray-300" data-line-filter>
                <span>{qt("Show only")}:</span>
                {([["ALL", "All ({n})", rows.length], ["CHOOSE", "To choose ({n})", undecided], ["UNIT", "Unit to answer ({n})", unitsToAnswer]] as const).map(([key, label, n]) => (
                  <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                    className={`filter-button rounded-full border px-2.5 py-0.5 ${filter === key ? "border-cyan-600 bg-cyan-50 font-semibold text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-slate-200 dark:border-gray-700"}`}>
                    {qt(label, { n })}
                  </button>
                ))}
                {repeated.size > 0 && !apart && <button type="button" data-add-up className="text-cyan-700 underline decoration-dotted dark:text-cyan-300" onClick={addUp}>{qt("Add up the same products")}</button>}
                {apart && <button type="button" className="text-cyan-700 underline decoration-dotted dark:text-cyan-300" onClick={separate}>{qt("Separate them again")}</button>}
                {notSold.length > 0 && <button type="button" className="text-cyan-700 underline decoration-dotted dark:text-cyan-300" onClick={copyNotSold}>{qt("Copy what we don't sell ({n})", { n: notSold.length })}</button>}
              </div>
            )}

            <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-gray-800">
              <table data-lines className="w-full divide-y divide-slate-100 dark:divide-gray-800 sm:min-w-[56rem] max-sm:block max-sm:[&_tbody]:block max-sm:[&_td]:block max-sm:[&_td]:!w-auto max-sm:[&_td]:!py-1 max-sm:[&_thead]:hidden max-sm:[&_tr]:block max-sm:[&_tr]:py-2">
                <thead className="bg-slate-50 dark:bg-[#222222]">
                  <tr>
                    <th className={TH}>#</th><th className={TH}>{qt("Asked")}</th><th className={`${TH} w-72`}>{qt("Product")}</th>
                    <th className={`${TH} w-24`}>{qt("Qty")}</th><th className={`${TH} w-28`}>{qt("Unit")}</th>
                    <th className={`${TH} text-end`}>{qt("Price")}</th><th className={TH}>{qt("Stock")}</th>
                    {isOrder && order && <th className={TH}>{qt("Against the quotation")}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {rows.map((r, i) => {
                    const out = r.choice === LEAVE_OUT;
                    const product = productRow(r);
                    if (filter === "CHOOSE" && (out || !toChoose(r)) || filter === "UNIT" && r.fit?.state !== "ASK" && !unanswered(r)) return null;
                    const theirs = boqLineOf(r);
                    const doubtful = !!theirs && !out && !!pageRow(boq?.ai, theirs.row)?.check;
                    const fit = product && !r.pending ? r.fit : null;
                    const asks = fit?.state === "ASK" && (!r.typed || !(Number(r.quantity) > 0));
                    const askedText = fit ? `${formatNumber(fit.askedQuantity)} ${fit.asked}` : "";
                    const factor = factorOf(r);
                    const exact = fit && !r.typed && factor ? Math.round(fit.askedQuantity * factor * 1000) / 1000 : null;
                    const worked = fit && exact != null && Number(r.quantity) > 0 && (fit.state !== "SAME" || exact !== Number(r.quantity));
                    return (
                      <tr key={r.read.line} className={out ? "opacity-50" : ""}>
                        <td className={TD}>{r.read.line}</td>
                        <td className={TD}>
                          {boqLines && r.read.notes && <div className="text-[11px] font-semibold text-slate-500" dir="auto">{r.read.notes}</div>}
                          <div className="font-medium" dir="auto">{r.read.asked ?? "—"}</div>
                          {theirs?.work && <span className="me-1 inline-block rounded bg-slate-100 px-1.5 text-[11px] text-slate-600 dark:bg-gray-800 dark:text-gray-300" title={qt("Their text asks for laying or installing too; your price is for the goods only.")}>{qt("Includes work")}</span>}
                          {(r.read.code || r.read.quantity != null || r.read.unitAsked) && (
                            <div className="text-[11px] text-slate-400">{[r.read.code, r.read.quantity != null ? `\u2068${r.read.quantity} ${r.read.unitAsked ?? ""}\u2069` : r.read.unitAsked].filter(Boolean).join(" · ")}{theirs?.theirRate != null ? ` · ${qt("Their rate")} ${formatNumber(theirs.theirRate)}` : ""}</div>
                          )}
                          {asks && fit && (
                            <div data-unit-question className="mt-1 max-w-sm rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                              <label className="flex flex-wrap items-center gap-1.5">
                                <span>{qt(fit.measured ? "You sell it in {unit}. How many {asked} in 1 {unit}?" : "You sell it in {unit}. How many {unit} in 1 {asked}?", { unit: r.unitCode, asked: `\u2068${fit.asked}\u2069` })}</span>
                                <input type="number" min="0" step="any" className={`${INPUT} ${r.answer ? NORMAL : CHECK} !w-20 !px-2 !py-0.5 text-xs`} value={r.answer} onChange={(e) => change(i, { answer: e.target.value })} />
                              </label>
                              {!r.answer && <div className="mt-0.5">{qt("Or type the quantity.")}</div>}
                              {fit.measured && fit.name && <div className="mt-0.5 opacity-80">{qt("Asked every time? Add {unit} to this product's units.", { unit: fit.name })}</div>}
                            </div>
                          )}
                          {worked && exact != null && (
                            <div data-worked className="mt-0.5 text-[11px] text-slate-600 dark:text-gray-300"><bdi>{askedText} = {formatNumber(exact)} {r.unitCode}</bdi>
                              {exact !== Number(r.quantity) && <span> · {qt("rounded up")}: <bdi>{formatNumber(Number(r.quantity))}</bdi></span>}</div>
                          )}
                          {doubtful && <div data-doubtful className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3 w-3 flex-none" />{qt("Page {n}", { n: pageRow(boq?.ai, theirs.row)!.page })}: {qt("This quantity isn't in the text of its page: check it.")}</div>}
                          {r.warning && !out && !(asks && !r.answer) && <div className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3 w-3" />{qt(r.warning)}</div>}
                        </td>
                        <td className={TD}>
                          <select className={`${INPUT} ${r.choice === "" || r.choice === OTHER || (!r.read.sure && product && r.read.product?.id !== Number(r.choice)) ? CHECK : NORMAL} py-1 text-xs`}
                            value={productOptions.some((o) => o.value === r.choice) && !r.read.choices.some((c) => String(c.id) === r.choice) ? OTHER : r.choice}
                            onChange={(e) => change(i, { choice: e.target.value })}>
                            <option value="">{qt("Choose the product")}</option>
                            {r.read.choices.map((c) => <option key={c.id} value={String(c.id)}>{c.name}{c.code ? ` · ${c.code}` : ""}{r.read.product?.matchedBy === "QUOTATION" && r.read.product.id === c.id ? ` (${qt("on the quotation")})` : c.matchedBy === "NAME" ? ` (${c.score}%)` : c.matchedBy === "REMEMBERED" ? ` (${qt("remembered")})` : c.matchedBy === "REPEAT" ? ` (${qt("last quote")})` : ""}</option>)}
                            <option value={OTHER}>{qt("Another product…")}</option>
                            <option value={SERVICE}>{qt("Quote as a service line")}</option>
                            <option value={LEAVE_OUT}>{qt("Leave out")}</option>
                          </select>
                          {(r.choice === OTHER || (product && !r.read.choices.some((c) => String(c.id) === r.choice))) && (
                            <div className="mt-1">
                              <SearchableSelect label={qt("Product")} value={r.choice === OTHER ? "" : r.choice} options={productOptions}
                                onChange={(v) => change(i, { choice: v || OTHER })} />
                            </div>
                          )}
                        </td>
                        <td className={`${TD} max-sm:!inline-block max-sm:!w-1/2`}>
                          <input type="number" min="0" step="any" aria-label={qt("Qty")} className={`${INPUT} ${Number(r.quantity) > 0 && !r.pending ? NORMAL : CHECK} py-1 text-xs`} value={r.pending ? "" : r.quantity}
                            disabled={out || r.pending} onChange={(e) => change(i, { quantity: e.target.value })} />
                        </td>
                        <td className={`${TD} max-sm:!inline-block max-sm:!w-1/2`}>
                          {product ? (
                            <select aria-label={qt("Unit")} className={`${INPUT} ${NORMAL} py-1 text-xs`} value={r.unitCode} onChange={(e) => change(i, { unitCode: e.target.value })}>
                              {unitsOf(r).map((u) => <option key={u} value={u}>{u}</option>)}
                            </select>
                          ) : <span className="text-slate-400">—</span>}
                        </td>
                        <td className={`${TD} text-end`}>
                          {product && r.unitPrice != null ? (
                            <>
                              <div>{formatMoney(r.unitPrice, { currency })}</div>
                              <div className="text-[11px] text-slate-400">{priceNote(r)}</div>
                            </>
                          ) : "—"}
                        </td>
                        <td className={TD}>
                          {product ? (
                            <span className={r.stock?.promise === "SHORT" ? "text-rose-600" : r.stock?.promise === "NOW" ? "text-emerald-700 dark:text-emerald-300" : ""}>
                              {stockNote(r.stock)}
                            </span>
                          ) : "—"}
                        </td>
                        {isOrder && order && (() => {
                          const l = orderLineOf(r);
                          const found = l && !out ? differences(r, l) : [];
                          return (
                            <td className={TD} data-against>
                              {!l || out ? "—" : found.length === 0
                                ? <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />{qt("As quoted")}</span>
                                : found.map((d) => <div key={d} className="text-amber-700 dark:text-amber-300">{d}</div>)}
                            </td>
                          );
                        })()}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-gray-800">
              <span className="me-auto text-xs text-slate-500">
                {isOrder && order ? qt("{n} lines go to the sales order.", { n: onOrder.length })
                  : orderFirst ? qt("{n} lines go to the sales order.", { n: included.length }) : qt("{n} lines go to the quotation.", { n: included.length })}
              </span>
              {boqLines && <button type="button" className={SECONDARY_BUTTON} onClick={toSections}>{qt("Back to the sections")}</button>}
              <button type="button" className={SECONDARY_BUTTON} disabled={making || opening} onClick={() => void resetAll()} data-reset>{t("Reset")}</button>
              <button type="button" className={(isOrder && order) || orderFirst ? SECONDARY_BUTTON : PRIMARY_BUTTON} disabled={!canCreate || included.length === 0} onClick={openQuotation}>{qt("Open as quotation")}</button>
              {!(isOrder && order) && canOrder && !madeCheck && (
                <button type="button" data-make-order className={orderFirst ? PRIMARY_BUTTON : SECONDARY_BUTTON} disabled={making || included.length === 0} onClick={checkOrder}>
                  <ShoppingCart className="h-4 w-4" /> {making ? qt("Checking the order…") : qt("Make a sales order")}
                </button>
              )}
              {isOrder && order && (
                <button type="button" className={PRIMARY_BUTTON} disabled={!canCreate || opening || !order.canOrder || onOrder.length === 0} onClick={openOrder}>
                  {order.canOrder && order.needsAccepting ? qt("Accept and open as sales order") : qt("Open as sales order")}
                </button>
              )}
            </div>
          </section>
        )}
        {reading && madeCheck && (
          <section data-order-confirm className={`${CARD} space-y-3 p-4`}>
            <h2 className={`${CARD_TITLE} flex items-center gap-1.5`}><ShoppingCart className="h-4 w-4 text-slate-400" />{qt("The sales order")}{madeCheck.customerName ? ` · ${madeCheck.customerName}` : ""}</h2>
            <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-gray-800">
              <table className="w-full divide-y divide-slate-100 dark:divide-gray-800">
                <thead className="bg-slate-50 dark:bg-[#222222]">
                  <tr><th className={TH}>#</th><th className={TH}>{qt("Product")}</th><th className={`${TH} text-end`}>{qt("Qty")}</th><th className={`${TH} text-end`}>{qt("Price")}</th><th className={`${TH} text-end`}>{t("Amount")}</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {madeCheck.lines.map((l) => (
                    <tr key={l.line}>
                      <td className={TD}>{l.line}</td>
                      <td className={TD}><div dir="auto">{l.productName}</div>{l.warning && <div className="text-[11px] text-amber-700 dark:text-amber-300">{qt(l.warning)}</div>}</td>
                      <td className={`${TD} text-end`}>{l.quantity} {l.unitCode ?? ""}</td>
                      <td className={`${TD} text-end`}>{l.unitPrice != null ? formatMoney(l.unitPrice, { currency: madeCheck.currencyCode ?? undefined }) : "—"}</td>
                      <td className={`${TD} text-end`}>{l.amount != null ? formatMoney(l.amount, { currency: madeCheck.currencyCode ?? undefined }) : "—"}</td>
                    </tr>
                  ))}
                  {madeCheck.free?.map((f, i) => (
                    <tr key={`free-${i}`} data-free>
                      <td className={TD}></td>
                      <td className={TD}><div dir="auto">{f.productName}</div><div className="text-[11px] text-emerald-700 dark:text-emerald-300">{t("Free: scheme {code}", { code: f.schemeCode })}</div></td>
                      <td className={`${TD} text-end`}>{f.quantity} {f.unitCode ?? ""}</td>
                      <td className={`${TD} text-end`}>—</td>
                      <td className={`${TD} text-end`}>—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="ms-auto grid w-full max-w-xs grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className="text-slate-500">{qt("Subtotal")}</dt><dd className="text-end">{formatMoney(madeCheck.subTotal, { currency: madeCheck.currencyCode ?? undefined })}</dd>
              {!!madeCheck.discount && madeCheck.discount > 0 && (<>
                <dt className="text-slate-500">{t("Discount")}</dt><dd data-order-discount className="text-end">− {formatMoney(madeCheck.discount, { currency: madeCheck.currencyCode ?? undefined })}</dd>
              </>)}
              <dt className="text-slate-500">{qt("Tax")}</dt><dd className="text-end">{formatMoney(madeCheck.taxAmount, { currency: madeCheck.currencyCode ?? undefined })}</dd>
              <dt className="font-semibold">{qt("Total")}</dt><dd data-order-total className="text-end font-semibold">{formatMoney(madeCheck.grandTotal, { currency: madeCheck.currencyCode ?? undefined })}</dd>
            </dl>
            <div data-credit className={`rounded-lg border px-3 py-2 text-xs ${madeCheck.credit.within === false
              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
              : "border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200"}`}>
              {!madeCheck.credit.limitSet ? qt("No credit limit is set for this customer.")
                : madeCheck.credit.within ? qt("Within the customer's credit.")
                : qt("Over the customer's credit: the order is made on credit hold until a manager releases it.")}
              {madeCheck.credit.figuresShown && madeCheck.credit.limit != null && (
                <span className="ms-1">{qt("Credit limit {limit}, available {available}, over by {over}.", {
                  limit: formatMoney(madeCheck.credit.limit, { currency: madeCheck.currencyCode ?? undefined }),
                  available: formatMoney(madeCheck.credit.available ?? 0, { currency: madeCheck.currencyCode ?? undefined }),
                  over: formatMoney(madeCheck.credit.over ?? 0, { currency: madeCheck.currencyCode ?? undefined }) })}</span>
              )}
            </div>
            {madeCheck.problems.length > 0 && (
              <ul className="space-y-1 text-xs text-rose-700 dark:text-rose-300">
                {madeCheck.problems.map((p) => <li key={p} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" />{qt(p)}</li>)}
              </ul>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-gray-800">
              <span className="me-auto text-xs text-slate-500">{qt("The order is a draft: check it on Sales Orders, then confirm it.")}</span>
              <button type="button" className={SECONDARY_BUTTON} disabled={making} onClick={() => setMadeCheck(null)}>{qt("Back to the lines")}</button>
              <button type="button" data-make-confirm className={PRIMARY_BUTTON} disabled={making || madeCheck.problems.length > 0} onClick={makeOrder}>
                {making ? qt("Making the order…") : qt("Make the sales order")}
              </button>
            </div>
          </section>
        )}
        {!reading && rows.length === 0 && !busy && (
          <p className="text-xs text-slate-400">{qt("The lines appear here: check each product, quantity and unit, then open them as a quotation.")}</p>
        )}
      </div>
    </>
  );
}
