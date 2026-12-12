import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { AlertTriangle, CheckCircle2, ClipboardCheck, FileScan, History, Mic, MicOff, Sparkles, Upload, X } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import SearchableSelect from "../../components/inputfeild/SearchableSelect";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { usePermissions } from "../../access/usePermissions";
import { formatDate, formatMoney } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";
import { ORDER_FROM_REQUEST_PATH, QuoteRequestStart, putOrderFromRequestDraft, putQuoteRequestDraft } from "../../sales/quoteRequestDraft";

// Quote from a request (10.2 LEAD-3 step 1); this feature's Arabic is kept here
const AR: Record<string, string> = {
  "Quote from a request": "عرض سعر من طلب",
  "Paste a customer's request (an email or WhatsApp message), dictate it, or upload its PDF or photo. Claude (Anthropic's AI) reads the items in English or Arabic; each one is found in your catalogue, priced as a quotation would price it and checked for stock. The AI never sets a price. Nothing is saved until you open it as a quotation and save it.":
    "الصق طلب العميل (بريد إلكتروني أو رسالة واتساب) أو أملِه صوتيًا أو ارفع ملف PDF أو صورة له. يقرأ Claude (الذكاء الاصطناعي من Anthropic) الأصناف بالعربية أو الإنجليزية، ويُعثر على كل صنف في الكتالوج ويُسعَّر كما يُسعَّر في عرض السعر ويُتحقق من المخزون. لا يضع الذكاء الاصطناعي أي سعر. لا يُحفظ شيء حتى تفتحه كعرض سعر وتحفظه.",
  "The request": "الطلب",
  "The customer's words": "كلمات العميل",
  "Paste the email or message here, or dictate it": "الصق البريد أو الرسالة هنا أو أملِها صوتيًا",
  "Dictate": "إملاء",
  "Stop": "إيقاف",
  "Listening… speak the request": "أستمع… قل الطلب",
  "Dictation in": "لغة الإملاء",
  "Arabic": "العربية",
  "English": "الإنجليزية",
  "Dictation isn't available in this browser; use Chrome or Edge, or type the request.": "الإملاء غير متاح في هذا المتصفح؛ استخدم Chrome أو Edge أو اكتب الطلب.",
  "Dictation stopped: allow the microphone for this site and try again.": "توقف الإملاء: اسمح باستخدام الميكروفون لهذا الموقع وحاول مجددًا.",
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
  "Start again": "البدء من جديد",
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
  "Choose the customer to find the quotation this order answers.": "اختر العميل للعثور على عرض السعر الذي يردّ عليه هذا الطلب.",
  "This customer has no open quotation: open the lines as a quotation, send it, then make the order from it.":
    "لا يوجد لهذا العميل عرض سعر مفتوح: افتح الأسطر كعرض سعر وأرسله، ثم أنشئ الطلب منه.",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const API = "/v1/api/sales/quotations/from-request";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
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
interface ReadLine {
  line: number; asked: string | null; code: string | null; quantity: number | null; unitAsked: string | null; notes: string | null;
  product: Choice | null; sure: boolean; choices: Choice[]; unitCode: string | null; unitPrice: number | null; priceSource: string | null;
  priceListName: string | null; stock: Stock | null; warning: string | null; priceAsked: number | null;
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
  usedThisMonth: number; monthlyLimit: number | null; repeatedFrom: string | null;
  documentType: string | null; quotationReference: string | null; order: OrderCheck | null;
}
interface Priced { productId: number; unitCode: string | null; unitPrice: number | null; priceSource: string | null; priceListName: string | null; stock: Stock | null; warning: string | null }
interface Product { id: number; productName: string; productCode?: string; uom?: string; salesUnit?: string | null; units?: { unitCode: string }[] | null; active?: boolean }
interface Customer { id: number; customerName: string; customerCode?: string; currencyCode?: string | null }

/** A line as the person is checking it. choice: a product id, SERVICE, LEAVE_OUT or OTHER (pick from the whole catalogue). */
interface Row {
  read: ReadLine; choice: string; quantity: string; unitCode: string; remarks: string;
  unitPrice: number | null; priceSource: string | null; priceListName: string | null; stock: Stock | null; warning: string | null;
}

// The browser's own speech-to-text (Chrome, Edge, Safari); nothing is recorded or sent by MyTrade
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
};
const speechApi = (): (new () => Recognition) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export default function QuoteFromRequest() {
  const navigate = useNavigate();
  const { canCreate } = usePermissions("SALES");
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
  const [speechLang, setSpeechLang] = useState(language() === "ar" ? "ar-AE" : "en-US");
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const priceTimer = useRef<number | undefined>(undefined);
  const canDictate = useMemo(() => speechApi() !== null, []);
  const location = useLocation();
  // Step 3: started from a WhatsApp message, an email or a deal; a deal is linked while its customer is the one quoted
  const [started, setStarted] = useState<{ from: string; dealId: number | null; dealCustomer: string } | null>(null);
  const [fetchingFile, setFetchingFile] = useState(false);

  useEffect(() => {
    const start = (location.state as { quoteRequestStart?: QuoteRequestStart } | null)?.quoteRequestStart;
    if (!start) return;
    // Taken once: a reload or Back doesn't start it again
    navigate(location.pathname, { replace: true, state: null });
    setText(start.text ?? "");
    setStarted({ from: start.from, dealId: null, dealCustomer: "" });
    if (start.record === "CUSTOMER") setCustomerId(String(start.id));
    if (start.record === "DEAL") {
      axios.get<{ id: number; customer?: { id: number } | null }>(`/v1/api/crm/deals/${start.id}`, QUIET)
        .then((r) => {
          const customer = r.data?.customer?.id ? String(r.data.customer.id) : "";
          if (customer) setCustomerId(customer);
          setStarted({ from: start.from, dealId: start.id, dealCustomer: customer });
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
    return () => recognition.current?.stop();
  }, []);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const customerOptions = useMemo(() => customers.map((c) => ({ value: String(c.id), label: c.customerCode ? `${c.customerName} · ${c.customerCode}` : c.customerName })), [customers]);
  const productOptions = useMemo(() => products.map((p) => ({ value: String(p.id), label: p.productCode ? `${p.productName} · ${p.productCode}` : p.productName })), [products]);

  /* ---------------- Dictation ---------------- */

  const dictate = () => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Api = speechApi();
    if (!Api) {
      ToasterService.error(qt("Dictation isn't available in this browser; use Chrome or Edge, or type the request."));
      return;
    }
    const r = new Api();
    r.lang = speechLang;
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      let said = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) said += e.results[i][0].transcript;
      }
      if (said.trim()) setText((current) => (current.trim() ? `${current.trimEnd()}\n${said.trim()}` : said.trim()));
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") ToasterService.error(qt("Dictation stopped: allow the microphone for this site and try again."));
    };
    r.onend = () => setListening(false);
    recognition.current = r;
    r.start();
    setListening(true);
  };

  /* ---------------- Reading ---------------- */

  const choose = (f: File | undefined) => {
    if (f) setFile(f);
  };

  const read = async () => {
    if (!text.trim() && !file) return;
    recognition.current?.stop();
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      if (customerId) body.append("customerId", customerId);
      const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      setReading(data);
      setOrder(data.order ?? null);
      setQuoteCustomer(data.customer ? String(data.customer.id) : "");
      setReference(data.customerReference ?? "");
      setReferenceDate(data.customerReferenceDate ?? "");
      setWantedBy(data.wantedBy ?? "");
      setRows(data.lines.map((l) => ({
        read: l,
        choice: l.product ? String(l.product.id) : l.choices.length === 0 ? SERVICE : "",
        quantity: l.quantity != null ? String(l.quantity) : "",
        unitCode: l.unitCode ?? "",
        remarks: l.notes ?? "",
        unitPrice: l.unitPrice, priceSource: l.priceSource, priceListName: l.priceListName, stock: l.stock, warning: l.warning,
      })));
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      ToasterService.error(qt("The request couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    setReading(null);
    setOrder(null);
    setRows([]);
    setText("");
    setFile(null);
    setCustomerId("");
    setStarted(null);
  };

  /* ---------------- Checking the lines ---------------- */

  const productRow = (r: Row) => r.choice !== "" && r.choice !== SERVICE && r.choice !== LEAVE_OUT && r.choice !== OTHER;

  // Prices and stock again after a change (no AI): the customer, a product, a quantity or a unit
  const reprice = useCallback((next: Row[], customer: string, wanted: string) => {
    window.clearTimeout(priceTimer.current);
    priceTimer.current = window.setTimeout(async () => {
      const lines = next.map((r, i) => ({ r, i })).filter(({ r }) => productRow(r));
      if (lines.length === 0) return;
      try {
        const { data } = await axios.post<Priced[]>(`${API}/price`, {
          customerId: customer ? Number(customer) : null, currencyCode: reading?.currency ?? null, wantedBy: wanted || null,
          lines: lines.map(({ r }) => ({ productId: Number(r.choice), quantity: Number(r.quantity) > 0 ? Number(r.quantity) : 1, unitCode: r.unitCode || null })),
        }, QUIET);
        setRows((current) => current.map((row, i) => {
          const at = lines.findIndex((l) => l.i === i);
          const p = at >= 0 ? data[at] : undefined;
          if (!p || String(p.productId) !== row.choice) return row;
          return { ...row, unitPrice: p.unitPrice, priceSource: p.priceSource, priceListName: p.priceListName, stock: p.stock,
            warning: Number(row.quantity) > 0 ? p.warning : "Quantity not given" };
        }));
      } catch {
        // the quotation form prices the lines again anyway
      }
    }, 400);
  }, [reading?.currency]);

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
            quantity: Number(r.quantity) > 0 ? Number(r.quantity) : null, unitCode: productRow(r) ? r.unitCode || null : null, priceAsked: r.read.priceAsked,
          })),
        }, QUIET);
        setOrder(data);
      } catch (err) {
        ToasterService.error(qt("The order couldn't be compared with the quotation"), apiError(err, t("Please try again.")));
      }
    }, 300);
  };

  const change = (index: number, patch: Partial<Row>) => {
    const next = rows.map((r, i) => {
      if (i !== index) return r;
      const row = { ...r, ...patch };
      if (patch.choice !== undefined && patch.choice !== r.choice) {
        const p = productById.get(Number(patch.choice));
        row.unitCode = p ? (p.units?.length ? p.salesUnit ?? p.uom ?? "" : p.uom ?? "") : "";
        row.unitPrice = null;
        row.stock = null;
        row.warning = productRow(row) ? null : patch.choice === SERVICE || patch.choice === LEAVE_OUT ? null : "Choose the product";
      }
      return row;
    });
    setRows(next);
    if (patch.choice !== undefined || patch.quantity !== undefined || patch.unitCode !== undefined) reprice(next, quoteCustomer, wantedBy);
    if (patch.choice !== undefined || patch.unitCode !== undefined) recheck(next, quoteCustomer);
  };

  const unitsOf = (r: Row) => {
    const p = productById.get(Number(r.choice));
    const codes = [p?.uom, ...(p?.units ?? []).map((u) => u.unitCode)].filter((c): c is string => !!c);
    return Array.from(new Set(r.unitCode ? [r.unitCode, ...codes] : codes));
  };

  const included = rows.filter((r) => r.choice !== LEAVE_OUT);
  const undecided = included.filter((r) => r.choice === "" || r.choice === OTHER).length;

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
      if (order.needsAccepting) await axios.post(`/v1/api/sales/quotations/${order.quotationId}/accept`, {});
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

  const openQuotation = () => {
    if (undecided > 0) {
      ToasterService.error(qt("Choose a product or leave the line out: {n} lines have none.", { n: undecided }));
      return;
    }
    putQuoteRequestDraft({
      customerId: quoteCustomer ? Number(quoteCustomer) : null,
      dealId: started?.dealId && started.dealCustomer === quoteCustomer ? started.dealId : null,
      customerReference: reference.trim(),
      customerReferenceDate: referenceDate,
      notes: [reading?.notes, wantedBy ? `${qt("Wanted by")}: ${formatDate(wantedBy)}` : null].filter(Boolean).join("\n"),
      lines: included.map((r) => ({
        productId: productRow(r) ? Number(r.choice) : null,
        name: r.read.asked ?? "",
        quantity: Number(r.quantity) > 0 ? Number(r.quantity) : 1,
        unitCode: productRow(r) ? r.unitCode || null : null,
        unitPrice: productRow(r) ? r.unitPrice : null,
        remarks: r.remarks.trim(),
      })),
    });
    // Step 2: what was chosen for the customer's words, remembered for next time
    learnWords();
    navigate("/quotations?fromRequest=1");
  };

  /* ---------------- Page ---------------- */

  const ready = status?.configured && status.enabled && !status.message;
  const currency = customers.find((c) => String(c.id) === quoteCustomer)?.currencyCode ?? reading?.currency ?? undefined;
  const priceNote = (r: Row) => r.priceSource === "CUSTOMER" ? qt("Customer price") : r.priceSource === "PRICE_LIST" ? qt("Price list {name}", { name: r.priceListName ?? "" })
    : r.priceSource === "CATALOGUE" ? qt("Catalogue price") : "";
  const stockNote = (s: Stock | null) => !s ? "—" : s.promise === "NOW" ? qt("In stock")
    : s.promise === "ON_DATE" && s.promiseDate ? qt("From {date}", { date: formatDate(s.promiseDate) }) : s.promise === "SHORT" ? qt("Short") : qt("No date");

  return (
    <>
      <PageMeta title={qt("Quote from a request")} description="A customer's request read with AI into a draft quotation" />
      <PageBreadcrumb pageTitle="Quote from a request" />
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
              : t(status.message ?? "AI bill reading isn't available.")}
          </div>
        )}

        {!reading && (
          <section className={`${CARD} space-y-3 p-4`}>
            <h2 className={`${CARD_TITLE} flex items-center gap-1.5`}><FileScan className="h-4 w-4 text-slate-400" />{qt("The request")}</h2>
            {started && (
              <div data-started className="flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs text-cyan-800 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200">
                <span dir="auto">{qt("From {name}", { name: started.from })}</span>
                {started.dealId && <span>· {qt("the quotation is linked to the deal")}</span>}
                {fetchingFile && <span className="animate-pulse">· {qt("Fetching the file they sent…")}</span>}
              </div>
            )}
            <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
              {qt("The customer's words")}
              <textarea className={`${INPUT} ${NORMAL} mt-1 min-h-[9rem]`} dir="auto" value={text} maxLength={20000} disabled={!canCreate}
                placeholder={qt("Paste the email or message here, or dictate it")} onChange={(e) => setText(e.target.value)} />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={listening ? PRIMARY_BUTTON : SECONDARY_BUTTON} disabled={!canCreate || !canDictate} onClick={dictate}
                title={canDictate ? undefined : qt("Dictation isn't available in this browser; use Chrome or Edge, or type the request.")}>
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {listening ? qt("Stop") : qt("Dictate")}
              </button>
              <label className="flex items-center gap-1.5 text-xs text-slate-500">
                {qt("Dictation in")}
                <select className={`${INPUT} ${NORMAL} w-auto py-1`} value={speechLang} disabled={listening} onChange={(e) => setSpeechLang(e.target.value)}>
                  <option value="ar-AE">{qt("Arabic")}</option>
                  <option value="en-US">{qt("English")}</option>
                </select>
              </label>
              {listening && <span className="animate-pulse text-xs text-cyan-700 dark:text-cyan-300">{qt("Listening… speak the request")}</span>}
            </div>

            <div className="text-xs font-semibold text-slate-600 dark:text-gray-300">{qt("Or its PDF or photo")}</div>
            <label
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-4 text-center text-sm ${dragging
                ? "border-cyan-500 bg-cyan-50 dark:bg-cyan-950/20" : "border-slate-200 text-slate-500 dark:border-gray-700 dark:text-gray-400"}`}>
              <Upload className="h-5 w-5" />
              <span>{file ? file.name : qt("Drop the PDF or photo here, or choose a file")}</span>
              <span className="text-xs text-slate-400">{qt("PDF, JPG, PNG or WebP, up to 10 MB")}</span>
              <input type="file" accept={ACCEPT} className="sr-only" disabled={!canCreate} onChange={(e) => choose(e.target.files?.[0])} />
            </label>
            {file && (
              <button type="button" className="flex items-center gap-1 text-xs text-slate-500 underline decoration-dotted" onClick={() => setFile(null)}>
                <X className="h-3 w-3" />{file.name}
              </button>
            )}

            <div className="max-w-md">
              <SearchableSelect label={qt("Customer (if you know it)")} value={customerId} options={customerOptions}
                emptyOptionLabel={qt("Find it from the request")} onChange={setCustomerId} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400">{qt("The words and file are sent to Anthropic to be read and aren't kept in MyTrade. Dictation is turned into words by your browser.")}</p>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy || fetchingFile || !ready || !canCreate || (!text.trim() && !file)} onClick={read}>
                <Sparkles className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read the request")}
              </button>
            </div>
          </section>
        )}

        {reading && (
          <section className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{qt("What was asked")}</h2>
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
                  onChange={(v) => { setQuoteCustomer(v); reprice(rows, v, wantedBy); recheck(rows, v); }} />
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

            <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-gray-800">
              <table className="w-full min-w-[56rem] divide-y divide-slate-100 dark:divide-gray-800">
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
                    return (
                      <tr key={r.read.line} className={out ? "opacity-50" : ""}>
                        <td className={TD}>{r.read.line}</td>
                        <td className={TD}>
                          <div className="font-medium" dir="auto">{r.read.asked ?? "—"}</div>
                          {(r.read.code || r.read.quantity != null || r.read.unitAsked) && (
                            <div className="text-[11px] text-slate-400">{[r.read.code, r.read.quantity != null ? `${r.read.quantity} ${r.read.unitAsked ?? ""}` : r.read.unitAsked].filter(Boolean).join(" · ")}</div>
                          )}
                          {r.warning && !out && <div className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3 w-3" />{qt(r.warning)}</div>}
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
                        <td className={TD}>
                          <input type="number" min="0" step="any" className={`${INPUT} ${Number(r.quantity) > 0 ? NORMAL : CHECK} py-1 text-xs`} value={r.quantity}
                            disabled={out} onChange={(e) => change(i, { quantity: e.target.value })} />
                        </td>
                        <td className={TD}>
                          {product ? (
                            <select className={`${INPUT} ${NORMAL} py-1 text-xs`} value={r.unitCode} onChange={(e) => change(i, { unitCode: e.target.value })}>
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
                {isOrder && order ? qt("{n} lines go to the sales order.", { n: onOrder.length }) : qt("{n} lines go to the quotation.", { n: included.length })}
              </span>
              <button type="button" className={SECONDARY_BUTTON} onClick={clear}>{qt("Start again")}</button>
              <button type="button" className={isOrder && order ? SECONDARY_BUTTON : PRIMARY_BUTTON} disabled={!canCreate || included.length === 0} onClick={openQuotation}>{qt("Open as quotation")}</button>
              {isOrder && order && (
                <button type="button" className={PRIMARY_BUTTON} disabled={!canCreate || opening || !order.canOrder || onOrder.length === 0} onClick={openOrder}>
                  {order.canOrder && order.needsAccepting ? qt("Accept and open as sales order") : qt("Open as sales order")}
                </button>
              )}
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
