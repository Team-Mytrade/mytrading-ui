// trade.document-reading: an inbound shipment's papers (bill of lading, waybill, commercial invoice, packing list,
// certificate of origin) read with AI and put next to the booking form. Reading and checking save nothing; the person
// ticks what to take, it goes into the form, and the form is saved as always (purchase-service ShippingDocumentReader).
import { Fragment, useEffect, useRef, useState } from "react";
import axios from "axios";
import { ArrowUpTrayIcon, ExclamationTriangleIcon, InformationCircleIcon, NoSymbolIcon, SparklesIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { CONTAINER_TYPES, ShipmentRequest, shipmentStatusLabel, statusLabel } from "../../purchase/shipmentApi";

const AR: Record<string, string> = {
  "Fill from documents": "التعبئة من المستندات",
  "Fill the shipment from its documents": "تعبئة الشحنة من مستنداتها",
  "Upload the bill of lading or waybill, commercial invoice, packing list or certificate of origin, one file at a time or all in one PDF. Claude (Anthropic's AI) reads them; they are compared with each other, with the form and with the vendor's orders. Tick what to take: it goes into the form, and nothing is saved until you save the shipment.":
    "ارفع بوليصة الشحن أو الفاتورة التجارية أو قائمة التعبئة أو شهادة المنشأ، ملفًا بعد ملف أو كلها في ملف PDF واحد. يقرؤها Claude (الذكاء الاصطناعي من Anthropic)، وتُقارن ببعضها وبالنموذج وبأوامر المورد. حدّد ما تأخذه فينتقل إلى النموذج، ولا يُحفظ شيء حتى تحفظ الشحنة.",
  "Drop the PDF or photo here, or choose a file": "أفلت ملف PDF أو الصورة هنا، أو اختر ملفًا",
  "Or paste the document's text": "أو الصق نص المستند",
  "Paste one document's text here": "الصق نص مستند واحد هنا",
  "The file and words are sent to Anthropic to be read and aren't kept in MyTrade.": "يُرسل الملف والنص إلى Anthropic لقراءتهما ولا يُحفظان في MyTrade.",
  "Read it": "اقرأه",
  "Reading…": "جارٍ القراءة…",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "Documents read": "المستندات المقروءة",
  "Read another document": "قراءة مستند آخر",
  "Leave this document out": "استبعاد هذا المستند",
  "Couldn't be read: {list}. Check these on the document.": "تعذّرت قراءة: {list}. تحقق منها في المستند.",
  "Bill of lading": "بوليصة الشحن",
  "Air waybill": "بوليصة الشحن الجوي",
  "Road waybill": "بوليصة النقل البري",
  "Arrival notice": "إشعار الوصول",
  "Booking confirmation": "تأكيد الحجز",
  "Commercial invoice": "الفاتورة التجارية",
  "Packing list": "قائمة التعبئة",
  "Certificate of origin": "شهادة المنشأ",
  "Other document": "مستند آخر",
  "Details": "البيانات",
  "On the form": "في النموذج",
  "On the documents": "في المستندات",
  "Bill of lading or waybill number": "رقم بوليصة الشحن",
  "Already the same on the form: {list}.": "مطابق أصلًا في النموذج: {list}.",
  "Containers already the same on the form: {n}.": "الحاويات المطابقة أصلًا في النموذج: {n}.",
  "Containers go by sea or rail: take the mode first.": "الحاويات للنقل البحري أو بالسكك الحديدية: خذ وسيلة النقل أولًا.",
  "Choose the type": "اختر النوع",
  "on the form": "في النموذج",
  "Goods": "البضاعة",
  "Packing list / invoice": "قائمة التعبئة / الفاتورة",
  "To take": "ما يُؤخذ",
  "Already on the form": "موجود في النموذج",
  "As shipped": "كما شُحن",
  "The shipment has left, so its goods are only compared.": "غادرت الشحنة، لذلك تُقارن بضاعتها فقط.",
  "On the documents, not on an order": "في المستندات وليس في أي أمر",
  "On the documents, not on this shipment": "في المستندات وليس في هذه الشحنة",
  "The documents and the form agree; there is nothing to take.": "المستندات والنموذج متطابقان؛ لا شيء لأخذه.",
  "Take into the form": "أخذه إلى النموذج",
  "Filled in from the documents": "تمت التعبئة من المستندات",
  "Details: {details}. Containers: {containers}. Order lines: {lines}. Look them over, then save the shipment.":
    "البيانات: {details}. الحاويات: {containers}. أسطر الأوامر: {lines}. راجعها ثم احفظ الشحنة.",
  "Choose the type of container {number}, or untick it.": "اختر نوع الحاوية {number} أو ألغِ تحديدها.",
  "The document couldn't be read": "تعذّرت قراءة المستند",
  "The documents couldn't be compared": "تعذّرت مقارنة المستندات",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** The button's label on the shipment form. */
export const fillFromDocumentsLabel = () => qt("Fill from documents");

const API = "/v1/api/purchase/shipments/documents";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
// Reading and checking save nothing: no "Saved successfully"
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const BOX = "rounded-lg border border-slate-200 px-3 py-2 dark:border-gray-700";
const HEAD = "mb-1 text-sm font-semibold text-slate-700 dark:text-gray-200";
const TH = "px-1 py-1.5 sm:px-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-1 py-1.5 sm:px-2 align-top text-sm text-slate-700 dark:text-gray-200";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Doc { documentType: string; documentNumber: string | null; documentDate: string | null; shipperName: string | null }
interface Reading { source: string; documents: Doc[]; unreadable: string[]; usedThisMonth: number }
interface Check { code: string; level: "BLOCK" | "WARN" | "INFO"; message: string; values: Record<string, string> }
interface FieldProposal { field: string; current: string | null; proposed: string; from: string; take: boolean; checks: Check[] }
interface ContainerProposal { containerNumber: string; containerType: string | null; sealNumber: string | null; onForm: boolean; take: boolean; checks: Check[] }
interface LineProposal {
  purchaseOrderLineItemId: number; poNumber: string | null; productCode: string | null; productName: string | null; unit: string | null; open: number;
  current: number | null; packed: number | null; invoiced: number | null; proposed: number | null; same: boolean; take: boolean; checks: Check[];
}
interface Checked {
  vendor: { id: number; name: string | null; matchedBy: string } | null; fields: FieldProposal[]; matching: string[]; containers: ContainerProposal[];
  containersMatching: number; lines: LineProposal[]; notOnOrder: { documentType: string; asked: string; quantity: number | null; unit: string | null }[];
  linesLocked: boolean; departedOn: string | null; checks: Check[];
}
/** A document as read, with the file it came from. */
interface Paper { key: number; source: string; doc: Doc }

/** What the person took; quantities by order line. departedOn: the day the documents say the goods left. */
export interface Taken {
  vendorId: number | null;
  fields: Partial<Record<"mode" | "incoterm" | "carrier" | "transportDocument" | "vesselVoyage" | "portOfLoading" | "portOfDischarge" | "originCountry" | "etd" | "eta", string>>;
  containers: { containerNumber: string; containerType: string; sealNumber: string | null }[];
  quantities: Record<number, number>;
  departedOn: string | null;
}

const TYPE_LABEL: Record<string, string> = {
  BILL_OF_LADING: "Bill of lading", AIR_WAYBILL: "Air waybill", ROAD_WAYBILL: "Road waybill", ARRIVAL_NOTICE: "Arrival notice",
  BOOKING_CONFIRMATION: "Booking confirmation", COMMERCIAL_INVOICE: "Commercial invoice", PACKING_LIST: "Packing list", CERTIFICATE_OF_ORIGIN: "Certificate of origin",
};
const typeLabel = (type: string) => qt(TYPE_LABEL[type] ?? "Other document");
const FIELD_LABEL: Record<string, string> = {
  mode: "Mode", incoterm: "Incoterm", carrier: "Carrier", transportDocument: "Bill of lading or waybill number", vesselVoyage: "Vessel / voyage",
  portOfLoading: "Port of loading", portOfDischarge: "Port of discharge", originCountry: "Country of origin", etd: "Expected departure (ETD)", eta: "Expected arrival (ETA)",
};
const listComma = () => (language() === "ar" ? "، " : ", ");
// Dates in the server's own words, the way the company writes them
const withDates = (message: string) => message.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (date) => formatDate(date));
const byContainer = (mode: string | null | undefined) => mode === "SEA" || mode === "RAIL";

/** A check in Arabic, from its own values (the server's English for a code this page doesn't know). */
function arabic(check: Check): string | null {
  const v = check.values ?? {};
  const doc = typeLabel(v.doc ?? "");
  const d = (value: string | undefined) => formatDate(value ?? "");
  const n = (value: string | undefined) => formatNumber(Number(value ?? 0), 3);
  switch (check.code) {
    case "READ_TWICE": return `قُرئ المستند ${v.number} (${doc}) مرتين؛ يُحسب مرة واحدة.`;
    case "NOT_SHIPPING": return "لا يبدو هذا مستند شحن (قد يكون عرض سعر أو أمرًا أو بيانًا جمركيًا).";
    case "OTHERS_LEFT_OUT": return `استُبعد لأنه ليس من مستندات الشحن: ${v.n}.`;
    case "CLOSED": return `الشحنة ${v.number}: ${t(shipmentStatusLabel(v.status ?? ""))}؛ لا شيء يتغير عليها.`;
    case "DEPARTED": return `غادرت البضاعة في ${d(v.date)}. بعد الحفظ سجّل المغادرة.`;
    case "NO_VENDOR": return "لا يوجد مورد له بضاعة متبقية يطابق المستندات. اختر المورد لمطابقة البضاعة.";
    case "VENDOR_DIFFERS": return `المستندات من ${v.shipper} لكن الشحنة من ${v.vendor}. تحقق أنها تخصها.`;
    case "OTHER_VENDOR": return `الأمر ${v.number} في المستندات مع ${v.vendor} وليس مع مورد هذه الشحنة.`;
    case "ORDER_NOT_OPEN": return `الأمر ${v.number} في المستندات ليس أمرًا معتمدًا له بضاعة متبقية.`;
    case "DATE_FAR": return `التاريخ ${d(v.date)} (${doc}) يبعد أكثر من سنة فاستُبعد؛ تحقق منه.`;
    case "PAPERS_DIFFER": return `${doc}: ${v.value}.`;
    case "ALREADY_ON": return `الشحنة ${v.number} تحمل هذا الرقم أصلًا.`;
    case "DATES": return `الوصول (${d(v.eta)}) قبل المغادرة (${d(v.etd)})؛ تحقق من التاريخين قبل أخذهما.`;
    case "TYPE_DIFFERS": return `نوعها في النموذج ${v.type}.`;
    case "SEAL_DIFFERS": return `ختمها في النموذج ${v.seal}.`;
    case "CONTAINER_NUMBER": return `${v.number} ليس رقم حاوية صحيحًا، فربما قُرئ حرف خطأ؛ تحقق منه في المستند.`;
    case "NO_TYPE": return "لا تذكر المستندات حجمها؛ اختر النوع.";
    case "SHARED": return `هي على الشحنة ${v.number} أيضًا: صحيح فقط إن كانتا تتشاركان الحاوية.`;
    case "QUANTITIES_DIFFER": return `في قائمة التعبئة ${n(v.packed)} وفي الفاتورة ${n(v.invoiced)}.`;
    case "NOT_PACKED": return "في الفاتورة وليس في قائمة التعبئة.";
    case "NOT_INVOICED": return "في قائمة التعبئة وليس في الفاتورة.";
    case "NOT_ON_PAPERS": return check.message.includes("this shipment") ? "على هذه الشحنة وليس في المستندات." : "في النموذج وليس في المستندات؛ أزله إن لم يكن قادمًا.";
    case "NOT_WHOLE": return `أُخذت الكمية ${n(v.quantity)} كـ ${n(v.whole)}.`;
    case "LEFT_DIFFERENT": return `في المستندات ${n(v.quantity)} والشحنة تحمل ${n(v.carried)}. لقد غادرت، فعُدّ البضاعة عند وصولها.`;
    case "MORE": return `في المستندات ${n(v.quantity)} والمتبقي في الأمر ${n(v.open)} فقط؛ اسأل المورد عن الباقي.`;
    case "NO_QUANTITY": return `تعذّرت قراءة الكمية (${doc}).`;
    case "UNIT": return `الوحدة ${v.unit} (${doc}) وفي الأمر ${v.orderUnit}؛ أدخل الكمية بنفسك.`;
    case "CURRENCY": return `الفاتورة بعملة ${v.currency} والأمر بعملة ${v.orderCurrency}، فلا يُقارن السعر.`;
    case "PRICE": return `سعر الفاتورة ${n(v.price)} للوحدة وفي الأمر ${n(v.orderPrice)}؛ راجع المورد.`;
    case "NOT_ON_ORDER": return check.message.includes("this shipment") ? `أصناف في المستندات ليست على هذه الشحنة: ${v.n}.` : `أصناف في المستندات بلا سطر أمر له بضاعة متبقية: ${v.n}.`;
    default: return null;
  }
}

const LEVEL = {
  BLOCK: { tone: "text-rose-700 dark:text-rose-300", icon: NoSymbolIcon },
  WARN: { tone: "text-amber-700 dark:text-amber-300", icon: ExclamationTriangleIcon },
  INFO: { tone: "text-slate-500 dark:text-gray-400", icon: InformationCircleIcon },
} as const;

const Checks = ({ list, className = "mt-0.5" }: { list: Check[]; className?: string }) =>
  list.length === 0 ? null : (
    <ul className={`space-y-0.5 text-xs ${className}`}>
      {list.map((c) => {
        const Icon = LEVEL[c.level].icon;
        return (
          <li key={`${c.code}-${c.message}`} data-check={c.code} className={`flex gap-1.5 ${LEVEL[c.level].tone}`}>
            <Icon className="mt-0.5 h-3.5 w-3.5 flex-none" /><span>{(language() === "ar" ? arabic(c) : null) ?? withDates(c.message)}</span>
          </li>
        );
      })}
    </ul>
  );

export default function ShippingDocumentReader({ isOpen, onClose, shipmentId, form, vendors, onTake }: {
  isOpen: boolean;
  onClose: () => void;
  /** The shipment being changed; null for a new booking. */
  shipmentId: number | null;
  /** The form as it stands, saved or not. */
  form: ShipmentRequest;
  vendors: { id: number; name?: string; vendorCode?: string }[];
  onTake: (taken: Taken) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [adding, setAdding] = useState(true);
  const [busy, setBusy] = useState(false);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [unreadable, setUnreadable] = useState<string[]>([]);
  const [vendorId, setVendorId] = useState<number | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [fieldOn, setFieldOn] = useState<Record<string, boolean>>({});
  const [boxOn, setBoxOn] = useState<Record<string, boolean>>({});
  const [boxType, setBoxType] = useState<Record<string, string>>({});
  const [lineOn, setLineOn] = useState<Record<number, boolean>>({});
  // A slower answer to an earlier check doesn't replace a later one
  const asked = useRef(0);

  useEffect(() => {
    if (!isOpen || status) return;
    axios.get<Status>(`${API}/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, [isOpen, status]);

  const compare = async (all: Paper[], vendor: number | null) => {
    const mine = ++asked.current;
    if (all.length === 0) {
      setChecked(null);
      return;
    }
    try {
      const { data } = await axios.post<Checked>(`${API}/check`, { form: { ...form, vendorId: vendor }, documents: all.map((p) => p.doc) }, { ...QUIET, params: { shipmentId: shipmentId ?? undefined } });
      if (mine !== asked.current) return;
      setChecked(data);
      setVendorId(data.vendor?.id ?? null);
      setFieldOn(Object.fromEntries(data.fields.map((f) => [f.field, f.take])));
      setBoxOn(Object.fromEntries(data.containers.map((c) => [c.containerNumber, c.take])));
      setBoxType(Object.fromEntries(data.containers.map((c) => [c.containerNumber, c.containerType ?? ""])));
      setLineOn(Object.fromEntries(data.lines.map((l) => [l.purchaseOrderLineItemId, l.take])));
    } catch (err) {
      if (mine === asked.current) ToasterService.error(qt("The documents couldn't be compared"), apiError(err, t("Please try again.")));
    }
  };

  // Opened again: what was read stays, compared with the form as it is now
  const compareNow = useRef(compare);
  compareNow.current = compare;
  const kept = useRef({ papers, vendor: form.vendorId });
  kept.current = { papers, vendor: form.vendorId };
  useEffect(() => {
    if (isOpen && kept.current.papers.length > 0) compareNow.current(kept.current.papers, kept.current.vendor);
  }, [isOpen]);

  const read = async () => {
    if (!text.trim() && !file) return;
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      if (shipmentId) body.append("shipmentId", String(shipmentId));
      const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      const next = Math.max(0, ...papers.map((p) => p.key)) + 1;
      const all = [...papers, ...data.documents.map((doc, i) => ({ key: next + i, source: data.source, doc }))];
      setPapers(all);
      setUnreadable((u) => [...new Set([...u, ...data.unreadable])]);
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
      setFile(null);
      setText("");
      setAdding(all.length === 0);
      if (data.documents.length === 0) ToasterService.error(qt("The document couldn't be read"), t("Please try again."));
      await compare(all, vendorId ?? form.vendorId);
    } catch (err) {
      ToasterService.error(qt("The document couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const leaveOut = (key: number) => {
    const all = papers.filter((p) => p.key !== key);
    setPapers(all);
    if (all.length === 0) {
      setAdding(true);
      setUnreadable([]);
    }
    compare(all, vendorId ?? form.vendorId);
  };

  const proposedMode = checked?.fields.find((f) => f.field === "mode")?.proposed;
  const mode = fieldOn.mode && proposedMode ? proposedMode : form.mode;
  const boxes = byContainer(mode);
  const takenFields = (checked?.fields ?? []).filter((f) => fieldOn[f.field]);
  const takenBoxes = boxes ? (checked?.containers ?? []).filter((c) => boxOn[c.containerNumber]) : [];
  const takenLines = (checked?.lines ?? []).filter((l) => lineOn[l.purchaseOrderLineItemId] && l.proposed != null);
  const vendorChanged = checked?.vendor != null && !checked.linesLocked && checked.vendor.id !== form.vendorId;
  const anything = takenFields.length + takenBoxes.length + takenLines.length > 0 || vendorChanged;
  const blocked = (checked?.checks ?? []).some((c) => c.level === "BLOCK");

  const take = () => {
    if (!checked) return;
    const untyped = takenBoxes.find((c) => !boxType[c.containerNumber]);
    if (untyped) {
      ToasterService.error(qt("Choose the type of container {number}, or untick it.", { number: untyped.containerNumber }));
      return;
    }
    onTake({
      vendorId: vendorChanged ? checked.vendor!.id : null,
      fields: Object.fromEntries(takenFields.map((f) => [f.field, f.proposed])),
      containers: takenBoxes.map((c) => ({ containerNumber: c.containerNumber, containerType: boxType[c.containerNumber], sealNumber: c.sealNumber })),
      quantities: Object.fromEntries(takenLines.map((l) => [l.purchaseOrderLineItemId, l.proposed!])),
      departedOn: checked.departedOn,
    });
    ToasterService.success(qt("Filled in from the documents"),
      qt("Details: {details}. Containers: {containers}. Order lines: {lines}. Look them over, then save the shipment.",
        { details: takenFields.length, containers: takenBoxes.length, lines: takenLines.length }));
    onClose();
  };

  const ready = status?.configured && status.enabled && !status.message;
  const shownValue = (field: string, value: string | null) =>
    value == null ? "—" : field === "mode" ? t(statusLabel(value)) : field === "etd" || field === "eta" ? formatDate(value) : value;
  const qty = (n: number | null) => (n == null ? "—" : formatNumber(n, 3));
  // What the reader names by our own field names is shown by the form's
  const unread = unreadable.map((u) => (FIELD_LABEL[u] ? qt(FIELD_LABEL[u]) : u));

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={qt("Fill the shipment from its documents")}
      onClose={onClose}
      maxWidthClassName="max-w-6xl"
      content={
        <div className="flex flex-col">
          <div className="max-h-[70dvh] space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
            {status && (
              <div className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${ready ? "border-cyan-200 bg-cyan-50 text-cyan-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                {ready ? <SparklesIcon className="h-4 w-4 flex-none" /> : <ExclamationTriangleIcon className="h-4 w-4 flex-none" />}
                {ready
                  ? status.monthlyLimit != null
                    ? qt("{used} of {limit} AI uses this month.", { used: status.usedThisMonth, limit: status.monthlyLimit })
                    : qt("{used} AI uses this month.", { used: status.usedThisMonth })
                  : t(status.message ?? "AI reading isn't available.")}
              </div>
            )}

            {papers.length > 0 && (
              <div className={BOX}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={HEAD}>{qt("Documents read")}</span>
                  {!adding && (
                    <button type="button" className="text-xs font-medium text-cyan-700 underline decoration-dotted dark:text-cyan-300" onClick={() => setAdding(true)}>{qt("Read another document")}</button>
                  )}
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {papers.map(({ key, source, doc }) => (
                    <li key={key} data-paper={doc.documentType} title={source}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:bg-gray-800 dark:text-gray-200">
                      <span>{typeLabel(doc.documentType)}{doc.documentNumber ? <> <bdi>{doc.documentNumber}</bdi></> : null}{doc.shipperName ? <> · <bdi>{doc.shipperName}</bdi></> : null}</span>
                      <button type="button" title={qt("Leave this document out")} aria-label={`${qt("Leave this document out")}: ${typeLabel(doc.documentType)} ${doc.documentNumber ?? ""}`}
                        onClick={() => leaveOut(key)}><XMarkIcon className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ul>
                {unread.length > 0 && (
                  <p className="mt-1.5 flex gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                    <ExclamationTriangleIcon className="mt-0.5 h-3.5 w-3.5 flex-none" />{qt("Couldn't be read: {list}. Check these on the document.", { list: unread.join(listComma()) })}
                  </p>
                )}
              </div>
            )}

            {adding && (
              <>
                {papers.length === 0 && (
                  <p className="text-sm text-slate-600 dark:text-gray-300">{qt("Upload the bill of lading or waybill, commercial invoice, packing list or certificate of origin, one file at a time or all in one PDF. Claude (Anthropic's AI) reads them; they are compared with each other, with the form and with the vendor's orders. Tick what to take: it goes into the form, and nothing is saved until you save the shipment.")}</p>
                )}
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-200 px-4 py-4 text-center text-sm text-slate-500 focus-within:border-cyan-500 dark:border-gray-700 dark:text-gray-400"
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }}>
                  <ArrowUpTrayIcon className="h-5 w-5" />
                  <span className="max-w-full break-words">{file ? file.name : qt("Drop the PDF or photo here, or choose a file")}</span>
                  <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); e.target.value = ""; }} />
                </label>
                {file && (
                  <button type="button" className="flex items-center gap-1 text-xs text-slate-500 underline decoration-dotted dark:text-gray-400" onClick={() => setFile(null)}>
                    <XMarkIcon className="h-3 w-3" />{t("Remove")}
                  </button>
                )}
                <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {qt("Or paste the document's text")}
                  <textarea className={`${INPUT} mt-1 min-h-[5rem] font-normal`} dir="auto" maxLength={40000} value={text} placeholder={qt("Paste one document's text here")}
                    onChange={(e) => setText(e.target.value)} />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-gray-400">{qt("The file and words are sent to Anthropic to be read and aren't kept in MyTrade.")}</p>
                  <button type="button" onClick={read} disabled={busy || !ready || (!text.trim() && !file)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                    <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read it")}
                  </button>
                </div>
              </>
            )}

            {checked && (
              <>
                <Checks list={checked.checks} className={`${BOX} bg-slate-50 dark:bg-[#222222]`} />

                {!blocked && (
                  <label className="block text-xs font-semibold text-slate-600 sm:max-w-sm dark:text-gray-300">
                    {t("Vendor")}
                    <select className={`${INPUT} mt-1 font-normal ${checked.vendor ? "" : "border-amber-400"}`} value={vendorId ?? ""} disabled={checked.linesLocked}
                      onChange={(e) => compare(papers, Number(e.target.value) || null)}>
                      <option value="">{t("Choose…")}</option>
                      {checked.vendor && !vendors.some((v) => v.id === checked.vendor!.id) && <option value={checked.vendor.id}>{checked.vendor.name ?? checked.vendor.id}</option>}
                      {vendors.map((v) => <option key={v.id} value={v.id}>{v.name || v.vendorCode}</option>)}
                    </select>
                  </label>
                )}

                {(checked.fields.length > 0 || checked.matching.length > 0) && (
                  <section className={BOX}>
                    <div className={HEAD}>{qt("Details")}</div>
                    {checked.fields.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead><tr><th className={`${TH} w-8`} /><th className={TH} /><th className={TH}>{qt("On the documents")}</th><th className={TH}>{qt("On the form")}</th></tr></thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                            {checked.fields.map((f) => (
                              <tr key={f.field} data-field={f.field}>
                                <td className={TD}><input type="checkbox" checked={!!fieldOn[f.field]} aria-label={qt(FIELD_LABEL[f.field] ?? f.field)}
                                  onChange={(e) => setFieldOn((s) => ({ ...s, [f.field]: e.target.checked }))} /></td>
                                <td className={`${TD} text-slate-500 dark:text-gray-400`}>{qt(FIELD_LABEL[f.field] ?? f.field)}</td>
                                <td className={TD}>
                                  <bdi className="font-medium">{shownValue(f.field, f.proposed)}</bdi> <span className="text-xs text-slate-400">{typeLabel(f.from)}</span>
                                  <Checks list={f.checks} />
                                </td>
                                <td className={TD}><bdi>{shownValue(f.field, f.current)}</bdi></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {checked.matching.length > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{qt("Already the same on the form: {list}.", { list: checked.matching.map((f) => qt(FIELD_LABEL[f] ?? f)).join(listComma()) })}</p>}
                  </section>
                )}

                {(checked.containers.length > 0 || checked.containersMatching > 0) && (
                  <section className={BOX}>
                    <div className={HEAD}>{t("Containers")}</div>
                    {!boxes && <p className="text-xs text-amber-700 dark:text-amber-300">{qt("Containers go by sea or rail: take the mode first.")}</p>}
                    <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                      {checked.containers.map((c) => (
                        <li key={c.containerNumber} data-container={c.containerNumber} className="py-1.5 text-sm text-slate-700 dark:text-gray-200">
                          <div className="flex flex-wrap items-center gap-2">
                            <input type="checkbox" checked={boxes && !!boxOn[c.containerNumber]} disabled={!boxes} aria-label={`${t("Container number")} ${c.containerNumber}`}
                              onChange={(e) => setBoxOn((s) => ({ ...s, [c.containerNumber]: e.target.checked }))} />
                            <bdi className="font-medium">{c.containerNumber}</bdi>
                            <select className="w-40 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm focus:border-cyan-500 focus:outline-none disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white" aria-label={`${t("Type")} ${c.containerNumber}`} value={boxType[c.containerNumber] ?? ""} disabled={!boxes}
                              onChange={(e) => setBoxType((s) => ({ ...s, [c.containerNumber]: e.target.value }))}>
                              <option value="">{qt("Choose the type")}</option>
                              {CONTAINER_TYPES.map((type) => <option key={type} value={type}>{type === "LCL" ? t("LCL (shared)") : type}</option>)}
                            </select>
                            {c.sealNumber && <span className="text-xs text-slate-500 dark:text-gray-400">{t("Seal number")} <bdi>{c.sealNumber}</bdi></span>}
                            {c.onForm && <span className="text-xs text-slate-400">{qt("on the form")}</span>}
                          </div>
                          <Checks list={c.checks} className="ms-6 mt-0.5" />
                        </li>
                      ))}
                    </ul>
                    {checked.containersMatching > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{qt("Containers already the same on the form: {n}.", { n: checked.containersMatching })}</p>}
                  </section>
                )}

                {(checked.lines.length > 0 || checked.notOnOrder.length > 0) && (
                  <section className={BOX}>
                    <div className={HEAD}>{qt("Goods")}</div>
                    {checked.linesLocked && <p className="text-xs text-slate-500 dark:text-gray-400">{qt("The shipment has left, so its goods are only compared.")}</p>}
                    {checked.lines.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr>
                              <th className={`${TH} w-8`} />
                              <th className={TH}>{t("Product")}</th>
                              <th className={`${TH} text-end`}>{qt("Packing list / invoice")}</th>
                              <th className={`${TH} text-end`}>{t(checked.linesLocked ? "On this shipment" : "Still to come")}</th>
                              <th className={`${TH} text-end`}>{checked.linesLocked ? "" : qt("To take")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {checked.lines.map((l) => {
                              const id = l.purchaseOrderLineItemId;
                              const label = `${l.productCode ?? ""} ${l.productName ?? ""}`.trim();
                              return (
                                <Fragment key={id}>
                                <tr data-line={id} className="border-t border-slate-100 dark:border-gray-800">
                                  <td className={TD}>{l.proposed != null && (
                                    <input type="checkbox" checked={!!lineOn[id]} aria-label={`${l.poNumber ?? ""} ${label}`} onChange={(e) => setLineOn((s) => ({ ...s, [id]: e.target.checked }))} />
                                  )}</td>
                                  <td className={TD}>
                                    <bdi className="font-medium">{label}</bdi> <span className="whitespace-nowrap text-xs text-slate-400"><bdi>{l.poNumber}</bdi></span>
                                  </td>
                                  <td className={`${TD} text-end sm:whitespace-nowrap`}>{qty(l.packed)} / {qty(l.invoiced)}</td>
                                  <td className={`${TD} text-end sm:whitespace-nowrap`}>{formatNumber(l.open)}{l.unit ? <span className="text-xs text-slate-400"> {t(l.unit)}</span> : null}</td>
                                  <td className={`${TD} whitespace-nowrap text-end`}>
                                    {l.proposed != null ? <span className="font-medium">{formatNumber(l.proposed)}</span>
                                      : l.same ? <span className="text-xs text-emerald-600 dark:text-emerald-400">{qt(checked.linesLocked ? "As shipped" : "Already on the form")}</span> : null}
                                    {l.current != null && !l.same && !checked.linesLocked && <span className="block text-xs text-slate-400">{qt("On the form")}: {formatNumber(l.current)}</span>}
                                  </td>
                                </tr>
                                {l.checks.length > 0 && <tr><td /><td colSpan={4} className="px-1 pb-1.5 sm:px-2"><Checks list={l.checks} className="-mt-0.5" /></td></tr>}
                                </Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {checked.notOnOrder.length > 0 && (
                      <div className="mt-2 text-xs text-slate-600 dark:text-gray-300">
                        <div className="font-semibold">{qt(checked.linesLocked ? "On the documents, not on this shipment" : "On the documents, not on an order")}</div>
                        {checked.notOnOrder.map((n, i) => <div key={i}><bdi>{n.asked}</bdi> · {qty(n.quantity)} <bdi>{n.unit ?? ""}</bdi></div>)}
                      </div>
                    )}
                  </section>
                )}

                {!blocked && !anything && checked.fields.length + checked.containers.length + checked.lines.filter((l) => l.proposed != null).length === 0
                  && checked.matching.length > 0 && (
                  <p className="text-sm text-slate-600 dark:text-gray-300">{qt("The documents and the form agree; there is nothing to take.")}</p>
                )}
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5 dark:border-gray-800">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">{t("Close")}</button>
            {checked && !blocked && (
              <button type="button" onClick={take} disabled={busy || !anything}
                className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">{qt("Take into the form")}</button>
            )}
          </div>
        </div>
      }
    />
  );
}
