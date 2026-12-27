// purchase.confirmations: a vendor's order confirmation or shipping notice read with AI and taken onto the purchase
// order. Reading and checking save nothing; the person ticks the promised dates, lower quantities and the vendor's
// answer to take, and only that is saved (purchase-service VendorConfirmationReader).
import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowUpTrayIcon, ExclamationTriangleIcon, InformationCircleIcon, NoSymbolIcon, SparklesIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Read vendor confirmation": "قراءة تأكيد المورد",
  "Read a vendor's confirmation": "قراءة تأكيد أو إشعار شحن من المورد",
  "Paste the vendor's order confirmation or shipping notice, or upload its PDF or photo. Claude (Anthropic's AI) reads the dates, quantities and prices; each line is checked against the open purchase order. Nothing is saved until you tick what to take and take it onto the order.":
    "الصق تأكيد الأمر أو إشعار الشحن من المورد، أو ارفع ملف PDF أو صورة له. يقرأ Claude (الذكاء الاصطناعي من Anthropic) التواريخ والكميات والأسعار، ويُفحص كل سطر مقابل أمر الشراء المفتوح. لا يُحفظ شيء حتى تختار ما تأخذه وتأخذه على الأمر.",
  "The vendor's document": "مستند المورد",
  "Paste the confirmation or shipping notice here": "الصق التأكيد أو إشعار الشحن هنا",
  "Drop the PDF or photo here, or choose a file": "أفلت ملف PDF أو الصورة هنا، أو اختر ملفًا",
  "Read it": "اقرأه",
  "Reading…": "جارٍ القراءة…",
  "The words and file are sent to Anthropic to be read and aren't kept in MyTrade.": "تُرسل الكلمات والملف إلى Anthropic لقراءتها ولا تُحفظ في MyTrade.",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "From": "من",
  "Document": "المستند",
  "PO on the document": "أمر الشراء في المستند",
  "Purchase order": "أمر الشراء",
  "Choose the purchase order": "اختر أمر الشراء",
  "Order confirmation": "تأكيد أمر",
  "Shipping notice": "إشعار شحن",
  "Other document": "مستند آخر",
  "Mark the order accepted by the vendor": "اعتبار الأمر مقبولًا من المورد",
  "Mark the order declined by the vendor": "اعتبار الأمر مرفوضًا من المورد",
  "Why the vendor declined": "سبب رفض المورد",
  "Note (optional)": "ملاحظة (اختياري)",
  "Product": "الصنف",
  "Ordered": "المطلوب",
  "Received {n}": "المستلم {n}",
  "On its way {n}": "في الطريق {n}",
  "Asked for": "المطلوب في",
  "Promised": "الموعود",
  "Vendor says": "يقول المورد",
  "New promised date": "تاريخ موعود جديد",
  "New quantity": "كمية جديدة",
  "Not on the order": "ليس في الأمر",
  "Start again": "البدء من جديد",
  "Take onto the order": "أخذه على الأمر",
  "Taking…": "جارٍ الأخذ…",
  "Tick at least one date, quantity or the vendor's answer.": "اختر تاريخًا أو كمية أو إجابة المورد على الأقل.",
  "Say why the vendor declined the order.": "اذكر سبب رفض المورد للأمر.",
  "{name}: the quantity is a whole number from {min} to {max}.": "{name}: الكمية عدد صحيح من {min} إلى {max}.",
  "The vendor's document couldn't be read": "تعذّرت قراءة مستند المورد",
  "The document couldn't be checked against the order": "تعذّر فحص المستند مقابل الأمر",
  "The vendor's document couldn't be taken onto the order": "تعذّر أخذ مستند المورد على الأمر",
  "{po} updated": "تم تحديث {po}",
  "{dates} promised dates and {quantities} quantities changed.": "تغيّرت {dates} تواريخ موعودة و{quantities} كميات.",
  "The order's quantities changed: send the vendor the changed order if they need it.": "تغيّرت كميات الأمر: أرسل للمورد الأمر المعدّل إن احتاجه.",
  "The vendor's answer was noted.": "سُجّلت إجابة المورد.",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** The button's label on the purchase orders page. */
export const readConfirmationLabel = () => qt("Read vendor confirmation");

const API = "/v1/api/purchase/purchase-orders";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
// Reading and checking save nothing: no "Saved successfully"
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface DocLine { productCode: string | null; description: string | null; quantity: number | null; unit: string | null; unitPrice: number | null; deliveryDate: string | null }
interface Doc {
  documentType: string; vendorName: string | null; documentNumber: string | null; documentDate: string | null; purchaseOrderNumber: string | null;
  declined: boolean | null; deliveryDate: string | null; shipDate: string | null; finalShipment: boolean | null; carrier: string | null;
  trackingNumber: string | null; currency: string | null; notes: string | null; lines: DocLine[];
}
interface Check { code: string; level: "BLOCK" | "WARN" | "INFO"; message: string }
interface LineProposal {
  purchaseOrderLineItemId: number; productCode: string | null; productName: string | null; unit: string | null; ordered: number; received: number;
  onTheWay: number; minimum: number; askedFor: string | null; promised: string | null; docLines: number[]; docQuantity: number | null;
  inOrderUnit: number | null; docPrice: number | null; orderPrice: number | null; docDate: string | null; proposedDate: string | null;
  proposedQuantity: number | null; checks: Check[];
}
interface OrderMatch {
  id: number; poNumber: string; vendorName: string | null; status: string | null; orderDate: string | null; expectedDeliveryDate: string | null;
  currency: string | null; vendorAnswer: string | null; vendorAnsweredBy: string | null; matchedBy: string | null;
}
interface Checked {
  order: OrderMatch | null; orders: { id: number; poNumber: string; vendorName: string | null }[]; proposedAnswer: string | null;
  proposedNote: string | null; lines: LineProposal[]; notOnOrder: { line: number; asked: string; quantity: number | null; unit: string | null }[];
  checks: Check[]; canApply: boolean;
}
interface Reading { source: string; document: Doc; checked: Checked; unreadable: string[]; usedThisMonth: number }
interface Applied { purchaseOrderId: number; poNumber: string; answer: string | null; datesChanged: number; quantitiesChanged: number; changes: string[] }

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** A check in Arabic, from the line's and order's own values (the server's English otherwise). */
function arabic(check: Check, line: LineProposal | null, checked: Checked, doc: Doc): string | null {
  const name = line ? line.productName ?? line.productCode ?? "" : "";
  const po = checked.order?.poNumber ?? "";
  const confirmed = line?.inOrderUnit != null ? Math.ceil(line.inOrderUnit) : null;
  const d = (v: string | null | undefined) => formatDate(v ?? "");
  switch (check.code) {
    case "SPLIT": return `${name} في ${line?.docLines.length ?? 2} أسطر في المستند؛ جُمعت الكميات وأُخذ آخر تاريخ.`;
    case "UNIT": return `${name} بوحدة مختلفة في المستند والأمر؛ لا تُقارن كميته.`;
    case "RECEIVED": return `${name} مستلم بالكامل.`;
    case "NOT_CONFIRMED": return `${name} غير مذكور في تأكيد المورد؛ اسأل المورد عنه.`;
    case "PART_SHIPPED": return `${name}: يشحن الإشعار جزءًا فقط من المتبقي (${formatNumber(line?.inOrderUnit ?? 0)})؛ يبقى التاريخ الموعود للباقي.`;
    case "BEFORE_ORDER": return `${name}: التاريخ ${d(line?.docDate)} قبل تاريخ الأمر؛ تحقق من التاريخ.`;
    case "TOO_FAR": return `${name}: التاريخ ${d(line?.docDate)} بعد أكثر من سنتين؛ تحقق منه.`;
    case "PAST": return `${name}: التاريخ ${d(line?.docDate)} مضى.`;
    case "LATER_THAN_ASKED": return line?.docDate && line.askedFor
      ? `${name} يصل بعد ${formatNumber(daysBetween(line.askedFor, line.docDate))} يومًا من التاريخ الذي طلبته (${d(line.askedFor)}).` : null;
    case "LATER_THAN_PROMISED": return line?.docDate && line.promised
      ? `${name} يصل بعد ${formatNumber(daysBetween(line.promised, line.docDate))} يومًا من الموعد الذي وعد به المورد سابقًا (${d(line.promised)}).` : null;
    case "SHIPS_MORE": return `${name}: يشحن الإشعار ${formatNumber(line?.inOrderUnit ?? 0)} وهو أكثر من المتبقي في الأمر.`;
    case "FINAL_SHORT": return `${name}: يقول المورد إن هذه آخر شحنة، فلن يصل الباقي. أغلق الأمر بنقص بعد استلام البضاعة.`;
    case "NOT_WHOLE": return `${name}: أُخذت الكمية ${formatNumber(line?.inOrderUnit ?? 0, 3)} كـ ${formatNumber(confirmed ?? 0)}.`;
    case "MORE": return `${name}: يؤكد المورد ${formatNumber(confirmed ?? 0)} لكن المطلوب ${formatNumber(line?.ordered ?? 0)}. لا تُرفع كمية أمر معتمد هنا؛ أنشئ أمرًا جديدًا للزيادة.`;
    case "ON_ITS_WAY": return `${name}: يؤكد المورد ${formatNumber(confirmed ?? 0)} من ${formatNumber(line?.ordered ?? 0)}، لكن الكمية كلها مستلمة أو في الطريق؛ تبقى الكمية.`;
    case "LESS": return `${name}: يؤكد المورد ${formatNumber(confirmed ?? 0)} من ${formatNumber(line?.ordered ?? 0)}؛ يمكن تخفيض السطر إلى ${formatNumber(line?.proposedQuantity ?? 0)}.`;
    case "NONE": return `${name}: لا يستطيع المورد توريده. أغلق الأمر بنقص بعد استلام الباقي، أو ألغِ الأمر إن لم يصل شيء.`;
    case "PRICE": return `${name}: سعر المورد ${formatNumber(line?.docPrice ?? 0, 3)} وفي الأمر ${formatNumber(line?.orderPrice ?? 0, 3)}؛ يبقى سعر الأمر. راجع المورد.`;
    case "DRAFT_RECEIPT": return line ? `${name}: يوجد إيصال استلام قيد الإعداد على الأمر؛ أكمله أو ألغه قبل تخفيض الكمية.` : `يوجد إيصال استلام قيد الإعداد على ${po}.`;
    case "NOT_A_CONFIRMATION": return "لا يبدو هذا تأكيد أمر أو إشعار شحن (قد يكون عرض سعر أو فاتورة أو إشعار تسليم). تحقق قبل استخدامه.";
    case "NO_ORDER": return "لم يُعثر على أمر الشراء؛ اختر الأمر.";
    case "PO_NOT_FOUND": return `أمر الشراء ${doc.purchaseOrderNumber ?? ""} في المستند غير مفتوح أو غير موجود؛ اختر الأمر.`;
    case "SEVERAL_ORDERS": return "لدى المورد عدة أوامر مفتوحة بهذه الأصناف والمستند بلا رقم أمر؛ اختر الأمر.";
    case "NOT_OPEN": return `أمر الشراء ${po} لم يعد مفتوحًا؛ لا شيء يتغير عليه.`;
    case "VENDOR_DIFFERS": return `المستند من ${doc.vendorName ?? ""} لكن ${po} مع ${checked.order?.vendorName ?? ""}. تحقق أنه الأمر الصحيح.`;
    case "CURRENCY": return `المستند بعملة ${doc.currency ?? ""} والأمر بعملة ${checked.order?.currency ?? ""}؛ لا تُقارن الأسعار.`;
    case "ALREADY_ANSWERED": return "سبق أن أجاب المورد على الأمر؛ ما تأخذه هنا يحل محله.";
    case "ALREADY_TAKEN": return `سبق أخذ مستند المورد ${doc.documentNumber ?? ""} على ${po}.`;
    case "DECLINED": return `يرفض المورد الأمر ${po} في هذا المستند. أخذه يجعل الأمر مرفوضًا ويمسح التواريخ الموعودة.`;
    case "NO_ARRIVAL": return "لا يذكر إشعار الشحن موعد وصول البضاعة؛ لا يُقترح تاريخ موعود.";
    case "NOT_ON_ORDER": return `أسطر في المستند ليست في ${po}.`;
    case "FUTURE_DOCUMENT": return `المستند مؤرخ ${d(doc.documentDate)} وهو في المستقبل.`;
    default: return null;
  }
}

const LEVEL = {
  BLOCK: { box: "text-rose-700", icon: NoSymbolIcon },
  WARN: { box: "text-amber-700", icon: ExclamationTriangleIcon },
  INFO: { box: "text-slate-500", icon: InformationCircleIcon },
} as const;

export default function VendorConfirmationReader({ isOpen, onClose, onApplied }: {
  isOpen: boolean;
  onClose: () => void;
  onApplied?: (purchaseOrderId: number, poNumber: string) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [dateOn, setDateOn] = useState<Record<number, boolean>>({});
  const [dates, setDates] = useState<Record<number, string>>({});
  const [qtyOn, setQtyOn] = useState<Record<number, boolean>>({});
  const [qtys, setQtys] = useState<Record<number, string>>({});
  const [answerOn, setAnswerOn] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!isOpen || status) return;
    axios.get<Status>(`${API}/vendor-confirmation/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, [isOpen, status]);

  const showChecked = (c: Checked) => {
    setChecked(c);
    setDateOn(Object.fromEntries(c.lines.map((l) => [l.purchaseOrderLineItemId, l.proposedDate != null])));
    setDates(Object.fromEntries(c.lines.map((l) => [l.purchaseOrderLineItemId, l.proposedDate ?? l.docDate ?? ""])));
    setQtyOn(Object.fromEntries(c.lines.map((l) => [l.purchaseOrderLineItemId, l.proposedQuantity != null])));
    setQtys(Object.fromEntries(c.lines.map((l) => [l.purchaseOrderLineItemId, l.proposedQuantity != null ? String(l.proposedQuantity) : ""])));
    setAnswerOn(c.proposedAnswer != null);
    setNote(c.proposedNote ?? "");
  };

  const read = async () => {
    if (!text.trim() && !file) return;
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      const { data } = await axios.post<Reading>(`${API}/vendor-confirmation/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      setReading(data);
      showChecked(data.checked);
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      ToasterService.error(qt("The vendor's document couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  // Another order: checked again, no AI
  const chooseOrder = async (orderId: string) => {
    if (!reading || !orderId) return;
    try {
      const { data } = await axios.post<Checked>(`${API}/vendor-confirmation/check`, { purchaseOrderId: Number(orderId), document: reading.document }, QUIET);
      showChecked({ ...data, orders: data.orders.length ? data.orders : checked?.orders ?? [] });
    } catch (err) {
      ToasterService.error(qt("The document couldn't be checked against the order"), apiError(err, t("Please try again.")));
    }
  };

  const reset = () => {
    setReading(null);
    setChecked(null);
    setText("");
    setFile(null);
    setDateOn({});
    setDates({});
    setQtyOn({});
    setQtys({});
    setAnswerOn(false);
    setNote("");
  };
  const close = () => {
    reset();
    onClose();
  };

  const take = async () => {
    if (!reading || !checked?.order) return;
    const promisedDates: Record<number, string> = {};
    const quantities: Record<number, number> = {};
    for (const l of checked.lines) {
      const id = l.purchaseOrderLineItemId;
      if (dateOn[id] && dates[id]) promisedDates[id] = dates[id];
      if (qtyOn[id] && qtys[id] !== "") {
        const q = Number(qtys[id]);
        if (!Number.isInteger(q) || q < l.minimum || q > l.ordered) {
          ToasterService.error(qt("{name}: the quantity is a whole number from {min} to {max}.", { name: l.productName ?? l.productCode ?? "", min: l.minimum, max: l.ordered }));
          return;
        }
        if (q !== l.ordered) quantities[id] = q;
      }
    }
    const answer = answerOn ? checked.proposedAnswer : null;
    if (answer === "DECLINED" && !note.trim()) {
      ToasterService.error(qt("Say why the vendor declined the order."));
      return;
    }
    if (!answer && Object.keys(promisedDates).length === 0 && Object.keys(quantities).length === 0) {
      ToasterService.error(qt("Tick at least one date, quantity or the vendor's answer."));
      return;
    }
    setSaving(true);
    try {
      const d = reading.document;
      const { data } = await axios.put<Applied>(`${API}/${checked.order.id}/vendor-confirmation`, {
        answer, note: note.trim() || null, documentType: d.documentType, documentNumber: d.documentNumber, documentDate: d.documentDate,
        source: reading.source, promisedDates: answer === "DECLINED" ? {} : promisedDates, quantities: answer === "DECLINED" ? {} : quantities,
      }, QUIET);
      const lines = [qt("{dates} promised dates and {quantities} quantities changed.", { dates: data.datesChanged, quantities: data.quantitiesChanged })];
      if (data.answer && data.datesChanged === 0 && data.quantitiesChanged === 0) lines.splice(0, 1, qt("The vendor's answer was noted."));
      if (data.quantitiesChanged > 0) lines.push(qt("The order's quantities changed: send the vendor the changed order if they need it."));
      ToasterService.success(qt("{po} updated", { po: data.poNumber }), lines.join(" "));
      window.dispatchEvent(new Event("reusable-table:refresh"));
      onApplied?.(data.purchaseOrderId, data.poNumber);
      close();
    } catch (err) {
      ToasterService.error(qt("The vendor's document couldn't be taken onto the order"), apiError(err, t("Please try again.")));
    } finally {
      setSaving(false);
    }
  };

  const ready = status?.configured && status.enabled && !status.message;
  const doc = reading?.document;
  const typeLabel = (type: string | undefined) => (type === "ORDER_CONFIRMATION" ? qt("Order confirmation") : type === "SHIPPING_NOTICE" ? qt("Shipping notice") : qt("Other document"));
  const checkText = (c: Check, line: LineProposal | null) => (language() === "ar" && checked && doc ? arabic(c, line, checked, doc) ?? c.message : c.message);
  const blocked = (checked?.checks ?? []).some((c) => c.level === "BLOCK");
  const anyTicked = answerOn || checked?.lines.some((l) => dateOn[l.purchaseOrderLineItemId] || qtyOn[l.purchaseOrderLineItemId]);
  const qty = (n: number | null, unit: string | null) => (n == null ? "—" : `${formatNumber(n, 3)}${unit ? ` ${unit}` : ""}`);

  const checkList = (list: Check[], line: LineProposal | null) => list.map((c) => {
    const Icon = LEVEL[c.level].icon;
    return (
      <li key={`${c.code}-${c.message}`} data-check={c.code} className={`flex gap-1.5 ${LEVEL[c.level].box}`}>
        <Icon className="mt-0.5 h-3.5 w-3.5 flex-none" />{checkText(c, line)}
      </li>
    );
  });

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={qt("Read a vendor's confirmation")}
      onClose={close}
      maxWidthClassName="max-w-6xl"
      content={
        <div className="flex flex-col">
          <div className="max-h-[70dvh] space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
            {status && (
              <div className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${ready ? "border-cyan-200 bg-cyan-50 text-cyan-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                {ready ? <SparklesIcon className="h-4 w-4" /> : <ExclamationTriangleIcon className="h-4 w-4" />}
                {ready
                  ? status.monthlyLimit != null
                    ? qt("{used} of {limit} AI uses this month.", { used: status.usedThisMonth, limit: status.monthlyLimit })
                    : qt("{used} AI uses this month.", { used: status.usedThisMonth })
                  : t(status.message ?? "AI reading isn't available.")}
              </div>
            )}

            {!reading && (
              <>
                <p className="text-sm text-slate-600 dark:text-gray-300">{qt("Paste the vendor's order confirmation or shipping notice, or upload its PDF or photo. Claude (Anthropic's AI) reads the dates, quantities and prices; each line is checked against the open purchase order. Nothing is saved until you tick what to take and take it onto the order.")}</p>
                <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {qt("The vendor's document")}
                  <textarea className={`${INPUT} mt-1 min-h-[8rem]`} dir="auto" maxLength={20000} value={text} placeholder={qt("Paste the confirmation or shipping notice here")}
                    onChange={(e) => setText(e.target.value)} />
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-200 px-4 py-3 text-center text-sm text-slate-500"
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }}>
                  <ArrowUpTrayIcon className="h-5 w-5" />
                  <span>{file ? file.name : qt("Drop the PDF or photo here, or choose a file")}</span>
                  <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); }} />
                </label>
                {file && (
                  <button type="button" className="flex items-center gap-1 text-xs text-slate-500 underline decoration-dotted" onClick={() => setFile(null)}>
                    <XMarkIcon className="h-3 w-3" />{file.name}
                  </button>
                )}
                <p className="text-xs text-slate-400">{qt("The words and file are sent to Anthropic to be read and aren't kept in MyTrade.")}</p>
              </>
            )}

            {reading && checked && doc && (
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-slate-200 px-3 py-2 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-slate-500">{qt("From")}</dt><dd dir="auto">{doc.vendorName ?? "—"}</dd></div>
                  <div>
                    <dt className="text-xs text-slate-500">{qt("Document")}</dt>
                    <dd>{typeLabel(doc.documentType)}{doc.documentNumber ? ` ${doc.documentNumber}` : ""}{doc.documentDate ? ` · ${formatDate(doc.documentDate)}` : ""}</dd>
                  </div>
                  <div><dt className="text-xs text-slate-500">{qt("PO on the document")}</dt><dd>{doc.purchaseOrderNumber ?? "—"}</dd></div>
                  <div>
                    <dt className="text-xs text-slate-500">{qt("Purchase order")}</dt>
                    <dd>
                      <select className={`${INPUT} py-1 ${checked.order ? "" : "border-amber-400"}`} value={checked.order ? String(checked.order.id) : ""}
                        aria-label={qt("Purchase order")} onChange={(e) => chooseOrder(e.target.value)}>
                        <option value="">{qt("Choose the purchase order")}</option>
                        {checked.order && !checked.orders.some((o) => o.id === checked.order!.id) && <option value={String(checked.order.id)}>{checked.order.poNumber}</option>}
                        {checked.orders.map((o) => <option key={o.id} value={String(o.id)}>{o.poNumber}{o.vendorName ? ` · ${o.vendorName}` : ""}</option>)}
                      </select>
                    </dd>
                  </div>
                </dl>

                {checked.checks.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">{checkList(checked.checks, null)}</ul>
                )}

                {checked.order && checked.proposedAnswer && (
                  <div className="space-y-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                    <label className="flex items-center gap-2 font-medium">
                      <input type="checkbox" checked={answerOn} onChange={(e) => setAnswerOn(e.target.checked)} disabled={blocked} />
                      {checked.proposedAnswer === "DECLINED" ? qt("Mark the order declined by the vendor") : qt("Mark the order accepted by the vendor")}
                    </label>
                    {answerOn && (
                      <input className={INPUT} dir="auto" maxLength={900} value={note} aria-label={checked.proposedAnswer === "DECLINED" ? qt("Why the vendor declined") : qt("Note (optional)")}
                        placeholder={checked.proposedAnswer === "DECLINED" ? qt("Why the vendor declined") : qt("Note (optional)")} onChange={(e) => setNote(e.target.value)} />
                    )}
                  </div>
                )}

                {checked.order && checked.lines.length > 0 && !(answerOn && checked.proposedAnswer === "DECLINED") && (
                  <table className="w-full text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-2 py-1.5 text-start">{qt("Product")}</th>
                        <th className="px-2 py-1.5 text-end">{qt("Ordered")}</th>
                        <th className="px-2 py-1.5 text-start">{qt("Asked for")} / {qt("Promised")}</th>
                        <th className="px-2 py-1.5 text-start">{qt("Vendor says")}</th>
                        <th className="px-2 py-1.5 text-start">{qt("New promised date")}</th>
                        <th className="px-2 py-1.5 text-start">{qt("New quantity")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {checked.lines.map((l) => {
                        const id = l.purchaseOrderLineItemId;
                        const label = `${l.productCode ?? ""} ${l.productName ?? ""}`.trim();
                        return (
                          <tr key={id} data-line={id} className="align-top">
                            <td className="px-2 py-1.5">
                              <div className="font-medium">{label}</div>
                              {l.checks.length > 0 && <ul className="mt-1 space-y-0.5 text-xs">{checkList(l.checks, l)}</ul>}
                            </td>
                            <td className="whitespace-nowrap px-2 py-1.5 text-end">
                              {qty(l.ordered, l.unit)}
                              {l.received > 0 && <span className="block text-xs text-slate-400">{qt("Received {n}", { n: formatNumber(l.received) })}</span>}
                              {l.onTheWay > 0 && <span className="block text-xs text-slate-400">{qt("On its way {n}", { n: formatNumber(l.onTheWay) })}</span>}
                            </td>
                            <td className="whitespace-nowrap px-2 py-1.5 text-xs">
                              {formatDate(l.askedFor ?? "")}<span className="block text-slate-400">{l.promised ? formatDate(l.promised) : "—"}</span>
                            </td>
                            <td className="whitespace-nowrap px-2 py-1.5 text-xs">
                              {l.docLines.length === 0 && l.docDate == null ? "—" : (
                                <>
                                  {l.inOrderUnit != null ? qty(l.inOrderUnit, l.unit) : l.docQuantity != null ? qty(l.docQuantity, null) : ""}
                                  {l.docDate && <span className="block">{formatDate(l.docDate)}</span>}
                                  {l.docPrice != null && <span className="block text-slate-400">@ {formatNumber(l.docPrice, 3)}</span>}
                                </>
                              )}
                            </td>
                            <td className="px-2 py-1.5">
                              {(l.proposedDate != null || dateOn[id]) && (
                                <div className="flex items-center gap-1.5">
                                  <input type="checkbox" checked={!!dateOn[id]} aria-label={`${qt("New promised date")} ${label}`}
                                    onChange={(e) => setDateOn((s) => ({ ...s, [id]: e.target.checked }))} />
                                  <input type="date" className="rounded-lg border border-slate-300 px-2 py-1 text-sm focus:border-cyan-500 focus:outline-none"
                                    value={dates[id] ?? ""} min={checked.order?.orderDate ?? undefined} disabled={!dateOn[id]}
                                    onChange={(e) => setDates((s) => ({ ...s, [id]: e.target.value }))} />
                                </div>
                              )}
                            </td>
                            <td className="px-2 py-1.5">
                              {(l.proposedQuantity != null || qtyOn[id]) && (
                                <div className="flex items-center gap-1.5">
                                  <input type="checkbox" checked={!!qtyOn[id]} aria-label={`${qt("New quantity")} ${label}`}
                                    onChange={(e) => setQtyOn((s) => ({ ...s, [id]: e.target.checked }))} />
                                  <input type="number" min={l.minimum} max={l.ordered} step="1" disabled={!qtyOn[id]}
                                    className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right text-sm focus:border-cyan-500 focus:outline-none"
                                    value={qtys[id] ?? ""} aria-label={`${qt("New quantity")} ${label} (${l.minimum}–${l.ordered})`}
                                    onChange={(e) => setQtys((s) => ({ ...s, [id]: e.target.value }))} />
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {checked.notOnOrder.length > 0 && (
                  <div className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">
                    <div className="mb-1 font-semibold">{qt("Not on the order")}</div>
                    {checked.notOnOrder.map((n) => <div key={n.line} dir="auto">{n.line}. {n.asked} · {qty(n.quantity, n.unit)}</div>)}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            {reading ? (
              <>
                <button type="button" onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">{qt("Start again")}</button>
                {checked?.order && !blocked && (
                  <button type="button" onClick={take} disabled={saving || !anyTicked}
                    className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                    {saving ? qt("Taking…") : qt("Take onto the order")}
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={read} disabled={busy || !ready || (!text.trim() && !file)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read it")}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
