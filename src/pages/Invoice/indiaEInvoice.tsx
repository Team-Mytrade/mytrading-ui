// India's e-invoice of a sales invoice (TAX-4, backlog 9.2.2): its IRN, or what is missing for it.
import React, { useEffect, useState } from "react";
import axios from "axios";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { language, t } from "../../i18n/i18n";
import { INVOICE_API, apiError, saveBlob } from "./invoiceShared";

export const INDIA_API = `${INVOICE_API}/india-einvoices`;

export interface IndiaDoc {
  id: number;
  invoiceId: number;
  documentType?: string;
  documentNumber: string;
  documentDate?: string | null;
  status: string;
  problems: string[];
  irn?: string | null;
  ackNo?: string | null;
  ackDate?: string | null;
  response?: string | null;
}

export const INDIA_STATUS: Record<string, string> = {
  INCOMPLETE: "Details missing",
  READY: "Waiting for the portal",
  GENERATED: "IRN received",
  REJECTED: "Rejected by the portal",
  CANCELLED: "Cancelled",
};

export const INDIA_TONE: Record<string, string> = {
  INCOMPLETE: "text-amber-700",
  READY: "text-amber-700",
  GENERATED: "text-emerald-700",
  REJECTED: "text-rose-700",
  CANCELLED: "text-slate-500",
};

const AR: Record<string, string> = {
  "Details missing": "بيانات ناقصة",
  "Waiting for the portal": "بانتظار البوابة",
  "IRN received": "استُلم رقم IRN",
  "Rejected by the portal": "رفضتها البوابة",
  Cancelled: "ملغاة",
  "Credit note": "إشعار دائن",
  "India e-invoice": "الفاتورة الإلكترونية (الهند)",
  "India e-invoicing": "الفوترة الإلكترونية (الهند)",
  "Make e-invoice": "إنشاء الفاتورة الإلكترونية",
  "Fill in and check again": "أكمل البيانات وافحص مجددًا",
  "Check again": "افحص مجددًا",
  "Send now": "أرسل الآن",
  "Buyer's address": "عنوان المشتري",
  City: "المدينة",
  "PIN code": "الرمز البريدي (PIN)",
  "HSN / SAC of": "رمز HSN / SAC لـ",
  "Only filled fields change; amounts stay as issued.": "لا تتغير إلا الحقول المعبأة، وتبقى المبالغ كما صدرت.",
  "Ack No": "رقم الإقرار",
  "Could not update the e-invoice": "تعذر تحديث الفاتورة الإلكترونية",
  "Could not download the JSON": "تعذر تنزيل ملف JSON",
  "For GST companies in India: once connected, invoices to registered businesses, exports and SEZ supplies, and their credit notes, are sent to the invoice registration portal when issued, and get their IRN and signed QR code.":
    "للشركات الهندية المسجلة في GST: بعد الربط تُرسَل الفواتير إلى الشركات المسجلة والصادرات وتوريدات المناطق الاقتصادية الخاصة وإشعاراتها الدائنة إلى بوابة تسجيل الفواتير عند إصدارها، وتحصل على رقم IRN ورمز QR موقّع.",
  "Invoice registration portal": "بوابة تسجيل الفواتير",
  Connection: "الاتصال",
  Connected: "متصل",
  "Not connected: no e-invoices are made": "غير متصل: لا تُنشأ فواتير إلكترونية",
  Provider: "المزوّد",
  "Mock (local, nothing is sent outside; the IRN is not real)": "تجريبي (محلي، لا يُرسَل شيء إلى الخارج، ورقم IRN غير حقيقي)",
  "E-invoices from": "الفواتير الإلكترونية ابتداءً من",
  Connect: "اتصال",
  "Save start date": "حفظ تاريخ البدء",
  "Only a finance administrator can connect the portal.": "لا يربط البوابة إلا مدير مالي.",
  "Company details for e-invoices": "بيانات الشركة للفواتير الإلكترونية",
  "Address and PIN code": "العنوان والرمز البريدي",
  "Enter the 15-character GSTIN in Company Settings": "أدخل رقم GSTIN المكوّن من 15 خانة في إعدادات الشركة",
  "Enter the address, city and 6-digit PIN code in Company Settings": "أدخل العنوان والمدينة والرمز البريدي من 6 أرقام في إعدادات الشركة",
  "Not finished": "غير مكتملة",
  "Nothing is waiting.": "لا شيء في الانتظار.",
  "Open invoice": "فتح الفاتورة",
  "Could not load India e-invoicing": "تعذر تحميل الفوترة الإلكترونية (الهند)",
  "Connected to the portal": "تم الاتصال بالبوابة",
  "Could not connect to the portal": "تعذر الاتصال بالبوابة",
};
export const ti = (text: string) => (language() === "ar" && AR[text]) || t(text);

interface Line {
  id?: number;
  productName?: string;
  hsCode?: string | null;
}

interface Props {
  invoiceId: number;
  /** A sale that gets an e-invoice: a registered buyer, an export or an SEZ supply. */
  eligible: boolean;
  lines: Line[];
  /** Changes when the list should be read again (a credit note was issued, the invoice cancelled). */
  version: string;
  canEdit: boolean;
  canExport: boolean;
}

export const IndiaEInvoicePanel: React.FC<Props> = ({ invoiceId, eligible, lines, version, canEdit, canExport }) => {
  const [docs, setDocs] = useState<IndiaDoc[]>([]);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ address: "", city: "", postalCode: "" });
  const [codes, setCodes] = useState<Record<number, string>>({});

  useEffect(() => {
    let live = true;
    setDocs([]);
    setForm({ address: "", city: "", postalCode: "" });
    setCodes({});
    axios.get<IndiaDoc[]>(INDIA_API, { params: { invoiceId } }).then((res) => live && setDocs(Array.isArray(res.data) ? res.data : [])).catch(() => undefined);
    axios.get<{ connected?: boolean }>(`${INDIA_API}/account`).then((res) => live && setConnected(res.data?.connected === true)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [invoiceId, version]);

  const act = async (call: () => Promise<{ data: IndiaDoc }>) => {
    setBusy(true);
    try {
      const { data } = await call();
      setDocs((list) => [...list.filter((d) => d.id !== data.id), data]);
      const label = ti(INDIA_STATUS[data.status] ?? data.status);
      if (data.status === "INCOMPLETE" || data.status === "REJECTED") ToasterService.error(label);
      else ToasterService.success(label);
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not update the e-invoice")));
    } finally {
      setBusy(false);
    }
  };

  const download = async (doc: IndiaDoc) => {
    try {
      const file = await axios.get(`${INDIA_API}/${doc.id}/json`, { responseType: "blob" });
      saveBlob(file.data, `${doc.documentNumber}.json`);
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not download the JSON")));
    }
  };

  if (docs.length === 0 && !(eligible && connected && canEdit)) return null;
  const link = "text-xs font-medium text-cyan-700 hover:underline disabled:opacity-50";

  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{ti("India e-invoice")}</div>
      {docs.length === 0 && (
        <button type="button" className={`mt-1 ${link}`} disabled={busy} onClick={() => act(() => axios.post(INDIA_API, null, { params: { invoiceId } }))}>
          {ti("Make e-invoice")}
        </button>
      )}
      <ul className="mt-1 space-y-2">
        {docs.map((doc) => {
          const open = doc.status === "INCOMPLETE" || doc.status === "REJECTED";
          const wants = (text: string) => doc.status === "REJECTED" || doc.problems.some((p) => p.startsWith("Buyer") && p.includes(text));
          const lineWants = (index: number) => doc.status === "REJECTED" || doc.problems.some((p) => p.startsWith(`Line ${index + 1} `));
          return (
            <li key={doc.id} className="text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {doc.documentNumber} · {doc.documentType === "CREDIT_NOTE" && `${ti("Credit note")} · `}<span className={`font-medium ${INDIA_TONE[doc.status] ?? ""}`}>{ti(INDIA_STATUS[doc.status] ?? doc.status)}</span>
                </span>
                <span className="flex items-center gap-2">
                  {doc.status === "READY" && canEdit && (
                    <button type="button" className={link} disabled={busy} onClick={() => act(() => axios.post(`${INDIA_API}/${doc.id}/send`))}>{ti("Send now")}</button>
                  )}
                  {canExport && <button type="button" className={link} onClick={() => download(doc)}>JSON</button>}
                </span>
              </div>
              {doc.irn && (
                <p className="text-xs text-slate-500">
                  <span className="break-all" dir="ltr">IRN {doc.irn}</span>
                  <span className="block">{ti("Ack No")} <span dir="ltr">{doc.ackNo} · {doc.ackDate?.replace("T", " ").slice(0, 16)}</span></span>
                </p>
              )}
              {doc.problems.length > 0 && (
                <ul className="mt-0.5 list-disc ps-4 text-xs text-amber-700">
                  {doc.problems.map((problem) => <li key={problem}>{problem}</li>)}
                </ul>
              )}
              {doc.response && <p className={`whitespace-pre-line text-xs ${doc.status === "REJECTED" ? "text-rose-700" : "text-slate-500"}`}>{doc.response}</p>}
              {open && canEdit && (
                <div className="mt-2 space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {wants("address") && <FloatingInput label={ti("Buyer's address")} value={form.address} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, address: e.target.value })} />}
                    {wants("city") && <FloatingInput label={ti("City")} value={form.city} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, city: e.target.value })} />}
                    {wants("PIN") && <FloatingInput label={ti("PIN code")} value={form.postalCode} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, postalCode: e.target.value })} />}
                    {lines.map((line, index) => line.id != null && lineWants(index) && (
                      <FloatingInput key={line.id} label={`${ti("HSN / SAC of")} ${line.productName ?? ""}`} value={codes[line.id] ?? line.hsCode ?? ""}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCodes({ ...codes, [line.id as number]: e.target.value })} />
                    ))}
                  </div>
                  <p className="text-xs text-slate-500">{ti("Only filled fields change; amounts stay as issued.")}</p>
                  <button type="button" className={link} disabled={busy} onClick={() => act(() => axios.post(`${INDIA_API}/${doc.id}/rebuild`, { ...form, hsnCodes: codes }))}>
                    {ti("Fill in and check again")}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
