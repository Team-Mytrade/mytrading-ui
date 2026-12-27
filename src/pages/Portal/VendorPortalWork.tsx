// The vendor portal's work (PUR-1 step 3): answering requests for quotation, sending shipping notices, sending invoices
// and asking for the vendor's details to change. The vendor always comes from the sign-in; staff decide the rest.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatDate, formatDateTime, formatMoney, todayIso } from "../../company/format";
import { language } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { mv } from "./VendorPortalMoney";
import { askConfirm } from "../../Services/dialogs";

const PURCHASE = "/v1/api/purchase/portal";
const FINANCE = "/v1/api/invoice/vendor-portal";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 text-sm text-slate-700 dark:text-gray-200";
const EMPTY = "px-3 py-8 text-center text-sm text-slate-400";
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";

// This step's Arabic (kept here: the shared dictionaries are edited by other work at the same time)
const AR: Record<string, string> = {
  "Requests for quotation": "طلبات عروض الأسعار",
  "Shipping notices": "إشعارات الشحن",
  "Send an invoice": "إرسال فاتورة",
  "Our details": "بياناتنا",
  "RFQ": "طلب العرض",
  "Title": "العنوان",
  "Answer by": "الرد قبل",
  "Your quote": "عرضك",
  "Invited": "مدعو",
  "Quoted": "تم تقديم العرض",
  "Declined": "مرفوض",
  "Open for quotes": "مفتوح للعروض",
  "Awarded": "تمت الترسية",
  "Cancelled": "ملغى",
  "No requests for quotation yet.": "لا طلبات عروض أسعار بعد.",
  "Item": "الصنف",
  "Quantity": "الكمية",
  "Unit price": "سعر الوحدة",
  "Lead time (days)": "مدة التوريد (أيام)",
  "Remark": "ملاحظة",
  "Your reference": "مرجعك",
  "Valid until": "صالح حتى",
  "Currency": "العملة",
  "Note": "ملاحظة",
  "Send quote": "إرسال العرض",
  "Change quote": "تعديل العرض",
  "Decline to quote": "الاعتذار عن العرض",
  "Why do you decline?": "لماذا تعتذر؟",
  "Send": "إرسال",
  "Back": "رجوع",
  "Leave a price empty for items you don't quote.": "اترك السعر فارغًا للأصناف التي لا تقدم لها عرضًا.",
  "Your quote was sent.": "تم إرسال عرضك.",
  "You declined.": "تم تسجيل اعتذارك.",
  "Awarded to you": "تمت الترسية عليك",
  "Not awarded to you": "لم تتم الترسية عليك",
  "Purchase order": "أمر الشراء",
  "The quote could not be sent": "تعذّر إرسال العرض",
  "Enter a price for at least one item, or decline.": "أدخل سعرًا لصنف واحد على الأقل، أو اعتذر.",
  "New shipping notice": "إشعار شحن جديد",
  "Notice": "الإشعار",
  "Ships": "تاريخ الشحن",
  "Expected": "الوصول المتوقع",
  "Carrier": "شركة الشحن",
  "Tracking number": "رقم التتبع",
  "Vehicle number": "رقم المركبة",
  "Packages": "عدد الطرود",
  "Status": "الحالة",
  "Sent": "مُرسل",
  "Received": "مستلم",
  "Order": "الأمر",
  "Choose the order": "اختر الأمر",
  "Open on the order": "المتبقي في الأمر",
  "Shipping now": "يُشحن الآن",
  "Batch": "التشغيلة",
  "Expiry": "الانتهاء",
  "Send notice": "إرسال الإشعار",
  "Cancel notice": "إلغاء الإشعار",
  "Cancel this shipping notice?": "إلغاء إشعار الشحن هذا؟",
  "No shipping notices yet.": "لا إشعارات شحن بعد.",
  "Nothing is open on this order.": "لا شيء متبقٍ في هذا الأمر.",
  "The notice was sent.": "تم إرسال الإشعار.",
  "The notice could not be sent": "تعذّر إرسال الإشعار",
  "Enter how much of at least one item ships.": "أدخل كمية صنف واحد على الأقل.",
  "Give the shipping date.": "أدخل تاريخ الشحن.",
  "Invoice number": "رقم الفاتورة",
  "Invoice date": "تاريخ الفاتورة",
  "Total, tax included": "الإجمالي شاملًا الضريبة",
  "Order number (if any)": "رقم الأمر (إن وجد)",
  "Invoice file (PDF or photo, up to 10 MB)": "ملف الفاتورة (PDF أو صورة، حتى 10 ميغابايت)",
  "Choose file": "اختر ملفًا",
  "Invoices you sent": "الفواتير المرسلة",
  "Waiting": "قيد المراجعة",
  "Billed": "تمت الفوترة",
  "Rejected": "مرفوضة",
  "Our bill {number}": "فاتورتنا {number}",
  "No invoices sent yet.": "لم تُرسل فواتير بعد.",
  "The invoice was sent.": "تم إرسال الفاتورة.",
  "The invoice could not be sent": "تعذّر إرسال الفاتورة",
  "Fill in the invoice number, date and total, and choose the file.": "أدخل رقم الفاتورة وتاريخها وإجماليها، واختر الملف.",
  "The file is too large": "الملف كبير جدًا",
  "Upload a file of 10 MB or less.": "ارفع ملفًا حجمه 10 ميغابايت أو أقل.",
  "The company checks it and makes its bill; you'll see it under Bills.": "تراجع الشركة الفاتورة وتسجلها؛ ستظهر لك ضمن الفواتير.",
  "File": "الملف",
  "Contact": "جهة الاتصال",
  "Contact name": "اسم جهة الاتصال",
  "Email": "البريد الإلكتروني",
  "Phone": "الهاتف",
  "Address": "العنوان",
  "City": "المدينة",
  "State": "المنطقة",
  "Postal code": "الرمز البريدي",
  "Country": "الدولة",
  "Website": "الموقع الإلكتروني",
  "Bank": "البنك",
  "Bank name": "اسم البنك",
  "Account number or IBAN": "رقم الحساب أو IBAN",
  "Bank code (IFSC / SWIFT)": "رمز البنك (IFSC / SWIFT)",
  "Branch": "الفرع",
  "Branch code": "رمز الفرع",
  "What the company has": "ما لدى الشركة",
  "Ask for a change": "طلب تعديل",
  "Fill in only what should change; empty fields stay as they are.": "املأ ما يجب تغييره فقط؛ الحقول الفارغة تبقى كما هي.",
  "Bank changes are checked with you by phone before they are made.": "يتم التحقق من تغييرات البنك معك هاتفيًا قبل اعتمادها.",
  "Send request": "إرسال الطلب",
  "Withdraw": "سحب الطلب",
  "Waiting for the company": "بانتظار رد الشركة",
  "Approved": "معتمد",
  "Withdrawn": "مسحوب",
  "Your requests": "طلباتك",
  "No requests yet.": "لا طلبات بعد.",
  "Your request was sent.": "تم إرسال طلبك.",
  "The request could not be sent": "تعذّر إرسال الطلب",
  "Change": "التغيير",
  "Asked": "تاريخ الطلب",
  "Answer": "الرد",
  "Loading…": "جارٍ التحميل…",
};
export const wv = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return mv(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const FIELD: Record<string, string> = {
  contactName: "Contact name", contactEmail: "Email", contactPhone: "Phone", address: "Address", city: "City", state: "State",
  postalCode: "Postal code", country: "Country", website: "Website", bankName: "Bank name", bankAccountNumber: "Account number or IBAN",
  bankIfscCode: "Bank code (IFSC / SWIFT)", bankBranchName: "Branch", bankBranchCode: "Branch code",
};
export const fieldLabel = (field: string) => wv(FIELD[field] ?? field);

const num = (v: string) => (v.trim() === "" ? null : Number(v));

function useList<T>(url: string) {
  const [rows, setRows] = useState<T[] | null>(null);
  const load = useCallback(() => {
    axios.get<T[]>(url).then((r) => setRows(Array.isArray(r.data) ? r.data : [])).catch((err) => {
      setRows([]);
      ToasterService.error(mv("Could not be loaded"), errorText(err, "Please try again."));
    });
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return [rows, load] as const;
}

/* ================= Requests for quotation ================= */

interface RfqLine {
  id: number; productCode: string | null; productName: string | null; uom: string | null; quantity: number; remarks: string | null;
  unitPrice: number | null; leadTimeDays: number | null; quoteRemarks: string | null; awardedToYou: boolean | null; purchaseOrderNumber: string | null;
}
interface Rfq {
  id: number; rfqNumber: string; title: string | null; rfqDate: string; responseDueDate: string | null; status: "OPEN" | "AWARDED" | "CANCELLED";
  notes: string | null; yourStatus: "INVITED" | "QUOTED" | "DECLINED"; currency: string | null; quoteReference: string | null; quoteDate: string | null;
  validUntil: string | null; quoteNotes: string | null; answeredBy: string | null; answeredAt: string | null; answerable: boolean; lines: RfqLine[];
}
const RFQ_STATUS: Record<string, string> = { OPEN: "Open for quotes", AWARDED: "Awarded", CANCELLED: "Cancelled" };
const YOUR_STATUS: Record<string, string> = { INVITED: "Invited", QUOTED: "Quoted", DECLINED: "Declined" };

export function VendorRfqs() {
  const [rows, load] = useList<Rfq>(`${PURCHASE}/rfqs`);
  const [open, setOpen] = useState<Rfq | null>(null);
  if (open) return <RfqDetail rfq={open} onBack={() => { setOpen(null); load(); }} onSaved={setOpen} />;
  return (
    <div className={`${CARD} overflow-x-auto`}>
      <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
        <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
          <th className={TH}>{wv("RFQ")}</th><th className={TH}>{wv("Title")}</th><th className={TH}>{wv("Answer by")}</th>
          <th className={TH}>{wv("Status")}</th><th className={TH}>{wv("Your quote")}</th>
        </tr></thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {rows === null ? <tr><td colSpan={5} className={EMPTY}>{wv("Loading…")}</td></tr>
            : rows.length === 0 ? <tr><td colSpan={5} className={EMPTY}>{wv("No requests for quotation yet.")}</td></tr>
            : rows.map((r) => (
              <tr key={r.id} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#222]" onClick={() => setOpen(r)}>
                <td className={`${TD} font-medium`}>{r.rfqNumber}</td>
                <td className={TD}>{r.title ?? "—"}</td>
                <td className={`${TD} whitespace-nowrap`}>{r.responseDueDate ? formatDate(r.responseDueDate) : "—"}</td>
                <td className={TD}>{wv(RFQ_STATUS[r.status] ?? r.status)}</td>
                <td className={TD}>{wv(YOUR_STATUS[r.yourStatus] ?? r.yourStatus)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function RfqDetail({ rfq, onBack, onSaved }: { rfq: Rfq; onBack: () => void; onSaved: (r: Rfq) => void }) {
  const [prices, setPrices] = useState<Record<number, { price: string; days: string; remark: string }>>(() =>
    Object.fromEntries(rfq.lines.map((l) => [l.id, { price: l.unitPrice == null ? "" : String(l.unitPrice), days: l.leadTimeDays == null ? "" : String(l.leadTimeDays), remark: l.quoteRemarks ?? "" }])));
  const [reference, setReference] = useState(rfq.quoteReference ?? "");
  const [validUntil, setValidUntil] = useState(rfq.validUntil ?? "");
  const [currency, setCurrency] = useState(rfq.currency ?? "");
  const [notes, setNotes] = useState(rfq.quoteNotes ?? "");
  const [declining, setDeclining] = useState(false);
  const [saving, setSaving] = useState(false);
  const awarded = rfq.status === "AWARDED";

  const send = async (declined: boolean) => {
    const lines = rfq.lines.map((l) => ({ rfqLineId: l.id, unitPrice: num(prices[l.id]?.price ?? ""), leadTimeDays: num(prices[l.id]?.days ?? ""), remarks: prices[l.id]?.remark || null }))
      .filter((l) => l.unitPrice != null);
    if (!declined && lines.length === 0) return ToasterService.error(wv("Enter a price for at least one item, or decline."));
    setSaving(true);
    try {
      const { data } = await axios.post<Rfq>(`${PURCHASE}/rfqs/${rfq.id}/quote`, {
        quoteReference: reference || null, validUntil: validUntil || null, currency: currency || null, notes: notes || null, declined, lines: declined ? [] : lines,
      });
      ToasterService.success(wv(declined ? "You declined." : "Your quote was sent."));
      setDeclining(false);
      onSaved(data);
    } catch (err) {
      ToasterService.error(wv("The quote could not be sent"), errorText(err, "Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${CARD} space-y-4 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={onBack}><ArrowLeft className="h-4 w-4" /> {wv("Back")}</button>
        <div className="text-sm text-slate-500">{wv(RFQ_STATUS[rfq.status] ?? rfq.status)} · {wv(YOUR_STATUS[rfq.yourStatus] ?? rfq.yourStatus)}
          {rfq.answeredAt ? ` · ${formatDateTime(rfq.answeredAt)}` : ""}</div>
      </div>
      <div>
        <h2 className={CARD_TITLE}>{rfq.rfqNumber}{rfq.title ? ` · ${rfq.title}` : ""}</h2>
        <p className="text-xs text-slate-500">{formatDate(rfq.rfqDate)}{rfq.responseDueDate ? ` · ${wv("Answer by")} ${formatDate(rfq.responseDueDate)}` : ""}</p>
        {rfq.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-gray-200">{rfq.notes}</p>}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{wv("Item")}</th><th className={`${TH} text-end`}>{wv("Quantity")}</th><th className={TH}>{wv("Unit price")}</th>
            <th className={TH}>{wv("Lead time (days)")}</th><th className={TH}>{wv("Remark")}</th>
            {awarded && <th className={TH}>{wv("Awarded")}</th>}
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {rfq.lines.map((l) => (
              <tr key={l.id}>
                <td className={TD}><div className="font-medium">{l.productName}</div><div className="text-xs text-slate-500">{l.productCode}{l.remarks ? ` · ${l.remarks}` : ""}</div></td>
                <td className={`${TD} whitespace-nowrap text-end`}>{l.quantity} {l.uom ?? ""}</td>
                <td className={TD}>{rfq.answerable
                  ? <input className={INPUT} inputMode="decimal" aria-label={wv("Unit price")} value={prices[l.id]?.price ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [l.id]: { ...p[l.id], price: e.target.value } }))} />
                  : l.unitPrice == null ? "—" : formatMoney(l.unitPrice, { currency: rfq.currency ?? undefined })}</td>
                <td className={TD}>{rfq.answerable
                  ? <input className={INPUT} inputMode="numeric" aria-label={wv("Lead time (days)")} value={prices[l.id]?.days ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [l.id]: { ...p[l.id], days: e.target.value } }))} />
                  : l.leadTimeDays ?? "—"}</td>
                <td className={TD}>{rfq.answerable
                  ? <input className={INPUT} aria-label={wv("Remark")} value={prices[l.id]?.remark ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [l.id]: { ...p[l.id], remark: e.target.value } }))} />
                  : l.quoteRemarks ?? "—"}</td>
                {awarded && <td className={TD}>{l.awardedToYou
                  ? <span className="font-semibold text-emerald-700">{wv("Awarded to you")}{l.purchaseOrderNumber ? ` · ${wv("Purchase order")} ${l.purchaseOrderNumber}` : ""}</span>
                  : <span className="text-slate-400">{wv("Not awarded to you")}</span>}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rfq.answerable && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">{wv("Leave a price empty for items you don't quote.")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className={LABEL}>{wv("Your reference")}</span><input className={INPUT} value={reference} onChange={(e) => setReference(e.target.value)} /></label>
            <label><span className={LABEL}>{wv("Valid until")}</span><input type="date" className={INPUT} min={todayIso()} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></label>
            <label><span className={LABEL}>{wv("Currency")}</span><input className={INPUT} maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} /></label>
          </div>
          <label className="block"><span className={LABEL}>{declining ? wv("Why do you decline?") : wv("Note")}</span>
            <textarea className={INPUT} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <div className="flex flex-wrap gap-2">
            {!declining && <button type="button" className={PRIMARY_BUTTON} disabled={saving} onClick={() => void send(false)}>{wv(rfq.yourStatus === "QUOTED" ? "Change quote" : "Send quote")}</button>}
            {!declining && <button type="button" className={SECONDARY_BUTTON} disabled={saving} onClick={() => setDeclining(true)}>{wv("Decline to quote")}</button>}
            {declining && <button type="button" className={PRIMARY_BUTTON} disabled={saving || !notes.trim()} onClick={() => void send(true)}>{wv("Send")}</button>}
            {declining && <button type="button" className={SECONDARY_BUTTON} onClick={() => setDeclining(false)}>{wv("Back")}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= Shipping notices ================= */

interface NoticeLine { purchaseOrderLineItemId: number; productCode: string | null; productName: string | null; unitOfMeasure: string | null; quantity: number; batchNumber: string | null; expiryDate: string | null }
interface Notice {
  id: number; noticeNumber: string; purchaseOrderId: number; poNumber: string; shipDate: string; expectedDate: string | null; carrier: string | null;
  trackingNumber: string | null; vehicleNumber: string | null; packages: number | null; notes: string | null; status: "SENT" | "RECEIVED" | "CANCELLED";
  grnNumber: string | null; lines: NoticeLine[];
}
interface OpenLine { purchaseOrderLineItemId: number; productCode: string | null; productName: string | null; unitOfMeasure: string | null; ordered: number; received: number; onNotices: number; open: number }
interface OrderRow { id: number; poNumber: string; status: string; answer: string | null }
const NOTICE_STATUS: Record<string, string> = { SENT: "Sent", RECEIVED: "Received", CANCELLED: "Cancelled" };

export function VendorShippingNotices() {
  const [rows, load] = useList<Notice>(`${PURCHASE}/shipping-notices`);
  const [creating, setCreating] = useState(false);
  const cancel = async (n: Notice) => {
    if (!await askConfirm(wv("Cancel this shipping notice?"))) return;
    try {
      await axios.post(`${PURCHASE}/shipping-notices/${n.id}/cancel`);
      load();
    } catch (err) {
      ToasterService.error(wv("The notice could not be sent"), errorText(err, "Please try again."));
    }
  };
  if (creating) return <NoticeForm onDone={(sent) => { setCreating(false); if (sent) load(); }} />;
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><button type="button" className={PRIMARY_BUTTON} onClick={() => setCreating(true)}>{wv("New shipping notice")}</button></div>
      <div className={`${CARD} overflow-x-auto`}>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{wv("Notice")}</th><th className={TH}>{wv("Order")}</th><th className={TH}>{wv("Ships")}</th><th className={TH}>{wv("Expected")}</th>
            <th className={TH}>{wv("Carrier")}</th><th className={TH}>{wv("Item")}</th><th className={TH}>{wv("Status")}</th><th className={TH} aria-label={wv("Cancel notice")} />
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {rows === null ? <tr><td colSpan={8} className={EMPTY}>{wv("Loading…")}</td></tr>
              : rows.length === 0 ? <tr><td colSpan={8} className={EMPTY}>{wv("No shipping notices yet.")}</td></tr>
              : rows.map((n) => (
                <tr key={n.id}>
                  <td className={`${TD} font-medium`}>{n.noticeNumber}</td>
                  <td className={TD}>{n.poNumber}</td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(n.shipDate)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{n.expectedDate ? formatDate(n.expectedDate) : "—"}</td>
                  <td className={TD}>{[n.carrier, n.trackingNumber, n.vehicleNumber].filter(Boolean).join(" · ") || "—"}</td>
                  <td className={TD}>{n.lines.map((l) => <div key={l.purchaseOrderLineItemId}>{l.productName} × {l.quantity}{l.batchNumber ? ` (${l.batchNumber})` : ""}</div>)}</td>
                  <td className={TD}>{wv(NOTICE_STATUS[n.status] ?? n.status)}{n.grnNumber ? ` · ${n.grnNumber}` : ""}</td>
                  <td className={`${TD} text-end`}>{n.status === "SENT" && <button type="button" className={SECONDARY_BUTTON} onClick={() => void cancel(n)}>{wv("Cancel notice")}</button>}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function NoticeForm({ onDone }: { onDone: (sent: boolean) => void }) {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [orderId, setOrderId] = useState("");
  const [open, setOpen] = useState<OpenLine[] | null>(null);
  const [qty, setQty] = useState<Record<number, { q: string; batch: string; expiry: string }>>({});
  const [form, setForm] = useState({ shipDate: todayIso(), expectedDate: "", carrier: "", trackingNumber: "", vehicleNumber: "", packages: "", notes: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get<OrderRow[]>(`${PURCHASE}/orders`).then((r) => setOrders((Array.isArray(r.data) ? r.data : [])
      .filter((o) => ["SENT", "PARTIALLY_RECEIVED"].includes(o.status) && o.answer !== "DECLINED"))).catch(() => setOrders([]));
  }, []);
  useEffect(() => {
    setOpen(null);
    setQty({});
    if (!orderId) return;
    axios.get<OpenLine[]>(`${PURCHASE}/orders/${orderId}/open-lines`).then((r) => setOpen(r.data)).catch((err) => {
      setOpen([]);
      ToasterService.error(mv("Could not be loaded"), errorText(err, "Please try again."));
    });
  }, [orderId]);

  const send = async () => {
    if (!form.shipDate) return ToasterService.error(wv("Give the shipping date."));
    const lines = (open ?? []).map((l) => ({ purchaseOrderLineItemId: l.purchaseOrderLineItemId, quantity: num(qty[l.purchaseOrderLineItemId]?.q ?? ""),
      batchNumber: qty[l.purchaseOrderLineItemId]?.batch || null, expiryDate: qty[l.purchaseOrderLineItemId]?.expiry || null }))
      .filter((l) => l.quantity != null && l.quantity > 0);
    if (lines.length === 0) return ToasterService.error(wv("Enter how much of at least one item ships."));
    setSaving(true);
    try {
      await axios.post(`${PURCHASE}/shipping-notices`, {
        purchaseOrderId: Number(orderId), shipDate: form.shipDate, expectedDate: form.expectedDate || null, carrier: form.carrier || null,
        trackingNumber: form.trackingNumber || null, vehicleNumber: form.vehicleNumber || null, packages: num(form.packages), notes: form.notes || null, lines,
      });
      ToasterService.success(wv("The notice was sent."));
      onDone(true);
    } catch (err) {
      ToasterService.error(wv("The notice could not be sent"), errorText(err, "Please try again."));
    } finally {
      setSaving(false);
    }
  };
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className={`${CARD} space-y-4 p-4`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className={CARD_TITLE}>{wv("New shipping notice")}</h2>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => onDone(false)}><ArrowLeft className="h-4 w-4" /> {wv("Back")}</button>
      </div>
      <label className="block max-w-sm"><span className={LABEL}>{wv("Order")}</span>
        <select className={INPUT} value={orderId} onChange={(e) => setOrderId(e.target.value)}>
          <option value="">{wv("Choose the order")}</option>
          {orders.map((o) => <option key={o.id} value={o.id}>{o.poNumber}</option>)}
        </select></label>
      {open && open.every((l) => l.open === 0) && <p className="text-sm text-slate-500">{wv("Nothing is open on this order.")}</p>}
      {open && open.some((l) => l.open > 0) && (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
                <th className={TH}>{wv("Item")}</th><th className={`${TH} text-end`}>{wv("Open on the order")}</th><th className={TH}>{wv("Shipping now")}</th>
                <th className={TH}>{wv("Batch")}</th><th className={TH}>{wv("Expiry")}</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {open.filter((l) => l.open > 0).map((l) => {
                  const id = l.purchaseOrderLineItemId;
                  const v = qty[id] ?? { q: "", batch: "", expiry: "" };
                  const upd = (c: Partial<typeof v>) => setQty((q) => ({ ...q, [id]: { ...v, ...c } }));
                  return (
                    <tr key={id}>
                      <td className={TD}>{l.productName}<div className="text-xs text-slate-500">{l.productCode}</div></td>
                      <td className={`${TD} text-end`}>{l.open} {l.unitOfMeasure ?? ""}</td>
                      <td className={TD}><input className={INPUT} inputMode="numeric" aria-label={wv("Shipping now")} value={v.q} onChange={(e) => upd({ q: e.target.value })} /></td>
                      <td className={TD}><input className={INPUT} aria-label={wv("Batch")} value={v.batch} onChange={(e) => upd({ batch: e.target.value })} /></td>
                      <td className={TD}><input type="date" className={INPUT} aria-label={wv("Expiry")} value={v.expiry} onChange={(e) => upd({ expiry: e.target.value })} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className={LABEL}>{wv("Ships")}</span><input type="date" className={INPUT} value={form.shipDate} onChange={set("shipDate")} /></label>
            <label><span className={LABEL}>{wv("Expected")}</span><input type="date" className={INPUT} min={form.shipDate} value={form.expectedDate} onChange={set("expectedDate")} /></label>
            <label><span className={LABEL}>{wv("Packages")}</span><input className={INPUT} inputMode="numeric" value={form.packages} onChange={set("packages")} /></label>
            <label><span className={LABEL}>{wv("Carrier")}</span><input className={INPUT} value={form.carrier} onChange={set("carrier")} /></label>
            <label><span className={LABEL}>{wv("Tracking number")}</span><input className={INPUT} value={form.trackingNumber} onChange={set("trackingNumber")} /></label>
            <label><span className={LABEL}>{wv("Vehicle number")}</span><input className={INPUT} value={form.vehicleNumber} onChange={set("vehicleNumber")} /></label>
          </div>
          <label className="block"><span className={LABEL}>{wv("Note")}</span><textarea className={INPUT} rows={2} value={form.notes} onChange={set("notes")} /></label>
          <button type="button" className={PRIMARY_BUTTON} disabled={saving} onClick={() => void send()}>{wv("Send notice")}</button>
        </>
      )}
    </div>
  );
}

/* ================= Invoices sent ================= */

interface Upload {
  id: number; invoiceNumber: string; invoiceDate: string | null; currency: string | null; totalAmount: number | null; poNumber: string | null;
  fileName: string; status: "RECEIVED" | "BILLED" | "REJECTED"; billNumber: string | null; uploadedAt: string | null; rejectedReason: string | null;
}
const UPLOAD_STATUS: Record<string, string> = { RECEIVED: "Waiting", BILLED: "Billed", REJECTED: "Rejected" };

export function VendorInvoiceUploads() {
  const [rows, load] = useList<Upload>(`${FINANCE}/uploads`);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({ invoiceNumber: "", invoiceDate: todayIso(), totalAmount: "", currency: "", poNumber: "", note: "" });
  const [saving, setSaving] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const choose = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_BYTES) return ToasterService.error(wv("The file is too large"), wv("Upload a file of 10 MB or less."));
    setFile(f);
  };
  const send = async () => {
    if (!file || !form.invoiceNumber.trim() || !form.invoiceDate || !(Number(form.totalAmount) > 0)) {
      return ToasterService.error(wv("Fill in the invoice number, date and total, and choose the file."));
    }
    setSaving(true);
    try {
      const body = new FormData();
      body.append("file", file);
      Object.entries(form).forEach(([k, v]) => { if (v.trim()) body.append(k, v.trim()); });
      await axios.post(`${FINANCE}/uploads`, body, { headers: { "Content-Type": "multipart/form-data" } });
      ToasterService.success(wv("The invoice was sent."));
      setFile(null);
      setInputKey((k) => k + 1);
      setForm({ invoiceNumber: "", invoiceDate: todayIso(), totalAmount: "", currency: "", poNumber: "", note: "" });
      load();
    } catch (err) {
      ToasterService.error(wv("The invoice could not be sent"), errorText(err, "Please try again."));
    } finally {
      setSaving(false);
    }
  };
  const openFile = async (u: Upload) => {
    try {
      const { data } = await axios.get(`${FINANCE}/uploads/${u.id}/file`, { responseType: "blob" });
      const url = URL.createObjectURL(data);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      ToasterService.error(mv("Could not be loaded"), errorText(err, "Please try again."));
    }
  };

  return (
    <div className="space-y-4">
      <div className={`${CARD} space-y-3 p-4`}>
        <h2 className={CARD_TITLE}>{wv("Send an invoice")}</h2>
        <p className="text-xs text-slate-500">{wv("The company checks it and makes its bill; you'll see it under Bills.")}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label><span className={LABEL}>{wv("Invoice number")}</span><input className={INPUT} value={form.invoiceNumber} onChange={set("invoiceNumber")} /></label>
          <label><span className={LABEL}>{wv("Invoice date")}</span><input type="date" className={INPUT} max={todayIso()} value={form.invoiceDate} onChange={set("invoiceDate")} /></label>
          <label><span className={LABEL}>{wv("Total, tax included")}</span><input className={INPUT} inputMode="decimal" value={form.totalAmount} onChange={set("totalAmount")} /></label>
          <label><span className={LABEL}>{wv("Currency")}</span><input className={INPUT} maxLength={3} value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))} /></label>
          <label><span className={LABEL}>{wv("Order number (if any)")}</span><input className={INPUT} value={form.poNumber} onChange={set("poNumber")} /></label>
          <label><span className={LABEL}>{wv("Invoice file (PDF or photo, up to 10 MB)")}</span>
            <input key={inputKey} type="file" accept={ACCEPT} className="block w-full text-sm" onChange={(e) => choose(e.target.files?.[0])} /></label>
        </div>
        <label className="block"><span className={LABEL}>{wv("Note")}</span><textarea className={INPUT} rows={2} value={form.note} onChange={set("note")} /></label>
        <button type="button" className={PRIMARY_BUTTON} disabled={saving} onClick={() => void send()}><Upload className="h-4 w-4" /> {wv("Send")}</button>
      </div>
      <div className={`${CARD} overflow-x-auto`}>
        <div className="px-3 pt-3"><h2 className={CARD_TITLE}>{wv("Invoices you sent")}</h2></div>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{wv("Invoice number")}</th><th className={TH}>{wv("Invoice date")}</th><th className={`${TH} text-end`}>{wv("Total, tax included")}</th>
            <th className={TH}>{wv("Order")}</th><th className={TH}>{wv("Status")}</th><th className={TH}>{wv("File")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {rows === null ? <tr><td colSpan={6} className={EMPTY}>{wv("Loading…")}</td></tr>
              : rows.length === 0 ? <tr><td colSpan={6} className={EMPTY}>{wv("No invoices sent yet.")}</td></tr>
              : rows.map((u) => (
                <tr key={u.id}>
                  <td className={`${TD} font-medium`}>{u.invoiceNumber}</td>
                  <td className={`${TD} whitespace-nowrap`}>{u.invoiceDate ? formatDate(u.invoiceDate) : "—"}</td>
                  <td className={`${TD} whitespace-nowrap text-end`}>{u.totalAmount == null ? "—" : formatMoney(u.totalAmount, { currency: u.currency ?? undefined })}</td>
                  <td className={TD}>{u.poNumber ?? "—"}</td>
                  <td className={TD}>{wv(UPLOAD_STATUS[u.status] ?? u.status)}
                    {u.billNumber && <div className="text-xs text-slate-500">{wv("Our bill {number}", { number: u.billNumber })}</div>}
                    {u.rejectedReason && <div className="text-xs text-rose-600">{u.rejectedReason}</div>}</td>
                  <td className={TD}><button type="button" className={SECONDARY_BUTTON} onClick={() => void openFile(u)}><Download className="h-4 w-4" /> {u.fileName}</button></td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ================= Our details ================= */

interface FieldChange { field: string; from: string | null; to: string | null }
interface ChangeRequest {
  id: number; status: "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN"; bankChange: boolean; changes: FieldChange[]; note: string | null;
  requestedAt: string | null; decidedAt: string | null; rejectedReason: string | null;
}
interface Details {
  vendorCode: string | null; name: string | null; contactName: string | null; contactEmail: string | null; contactPhone: string | null; address: string | null;
  city: string | null; state: string | null; postalCode: string | null; country: string | null; website: string | null; bankName: string | null;
  bankAccount: string | null; bankIfscCode: string | null; bankBranchName: string | null; bankBranchCode: string | null; waiting: ChangeRequest | null;
}
export const REQUEST_STATUS: Record<string, string> = { PENDING: "Waiting for the company", APPROVED: "Approved", REJECTED: "Rejected", WITHDRAWN: "Withdrawn" };
const CONTACT_FIELDS = ["contactName", "contactEmail", "contactPhone", "address", "city", "state", "postalCode", "country", "website"] as const;
const BANK_FIELDS = ["bankName", "bankAccountNumber", "bankIfscCode", "bankBranchName", "bankBranchCode"] as const;

export function VendorDetails() {
  const [details, setDetails] = useState<Details | null>(null);
  const [requests, loadRequests] = useList<ChangeRequest>(`${PURCHASE}/change-requests`);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const loadDetails = useCallback(() => {
    axios.get<Details>(`${PURCHASE}/details`).then((r) => setDetails(r.data)).catch((err) => ToasterService.error(mv("Could not be loaded"), errorText(err, "Please try again.")));
  }, []);
  useEffect(() => { loadDetails(); }, [loadDetails]);

  const send = async () => {
    setSaving(true);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null]));
      await axios.post(`${PURCHASE}/change-requests`, body);
      ToasterService.success(wv("Your request was sent."));
      setForm({});
      loadDetails();
      loadRequests();
    } catch (err) {
      ToasterService.error(wv("The request could not be sent"), errorText(err, "Please try again."));
    } finally {
      setSaving(false);
    }
  };
  const withdraw = async (id: number) => {
    try {
      await axios.post(`${PURCHASE}/change-requests/${id}/withdraw`);
      loadDetails();
      loadRequests();
    } catch (err) {
      ToasterService.error(wv("The request could not be sent"), errorText(err, "Please try again."));
    }
  };
  const shown = (field: string): string | null => {
    if (!details) return null;
    if (field === "bankAccountNumber") return details.bankAccount;
    return (details as unknown as Record<string, string | null>)[field] ?? null;
  };
  const row = (field: string) => (
    <div key={field} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <div><span className={LABEL}>{fieldLabel(field)}</span><div className="text-sm text-slate-700 dark:text-gray-200">{shown(field) || "—"}</div></div>
      {!details?.waiting && <label><span className="sr-only">{fieldLabel(field)}</span>
        <input className={INPUT} placeholder={fieldLabel(field)} value={form[field] ?? ""} onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))} /></label>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className={`${CARD} space-y-4 p-4`}>
        <div>
          <h2 className={CARD_TITLE}>{details?.name ?? wv("Our details")}{details?.vendorCode ? ` · ${details.vendorCode}` : ""}</h2>
          <p className="text-xs text-slate-500">{details?.waiting ? wv("Waiting for the company") : wv("Fill in only what should change; empty fields stay as they are.")}</p>
        </div>
        {details === null ? <p className={EMPTY}>{wv("Loading…")}</p> : (
          <>
            <div className="space-y-3"><h3 className="text-xs font-semibold uppercase text-slate-500">{wv("Contact")}</h3>{CONTACT_FIELDS.map(row)}</div>
            <div className="space-y-3"><h3 className="text-xs font-semibold uppercase text-slate-500">{wv("Bank")}</h3>{BANK_FIELDS.map(row)}
              <p className="text-xs text-amber-700">{wv("Bank changes are checked with you by phone before they are made.")}</p></div>
            {!details.waiting && (
              <>
                <label className="block"><span className={LABEL}>{wv("Note")}</span><textarea className={INPUT} rows={2} value={form.note ?? ""} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} /></label>
                <button type="button" className={PRIMARY_BUTTON} disabled={saving || Object.entries(form).every(([k, v]) => k === "note" || !v.trim())} onClick={() => void send()}>{wv("Send request")}</button>
              </>
            )}
          </>
        )}
      </div>
      <div className={`${CARD} overflow-x-auto`}>
        <div className="px-3 pt-3"><h2 className={CARD_TITLE}>{wv("Your requests")}</h2></div>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{wv("Asked")}</th><th className={TH}>{wv("Change")}</th><th className={TH}>{wv("Status")}</th><th className={TH}>{wv("Answer")}</th><th className={TH} aria-label={wv("Withdraw")} />
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {requests === null ? <tr><td colSpan={5} className={EMPTY}>{wv("Loading…")}</td></tr>
              : requests.length === 0 ? <tr><td colSpan={5} className={EMPTY}>{wv("No requests yet.")}</td></tr>
              : requests.map((r) => (
                <tr key={r.id}>
                  <td className={`${TD} whitespace-nowrap`}>{r.requestedAt ? formatDateTime(r.requestedAt) : "—"}</td>
                  <td className={TD}>{r.changes.map((c) => <div key={c.field}>{fieldLabel(c.field)}: {c.to}</div>)}</td>
                  <td className={TD}>{wv(REQUEST_STATUS[r.status] ?? r.status)}</td>
                  <td className={TD}>{r.rejectedReason ?? (r.decidedAt ? formatDateTime(r.decidedAt) : "—")}</td>
                  <td className={`${TD} text-end`}>{r.status === "PENDING" && <button type="button" className={SECONDARY_BUTTON} onClick={() => void withdraw(r.id)}>{wv("Withdraw")}</button>}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
