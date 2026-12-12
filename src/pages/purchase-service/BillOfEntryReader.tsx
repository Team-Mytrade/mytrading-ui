// 10.8 LEAD-9 step 3: a bill of entry (customs import declaration) read with AI into a customs declaration. The reading
// is matched to the arrived shipment (purchase-service); nothing is saved until the declaration is saved.
import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowUpTrayIcon, ExclamationTriangleIcon, SparklesIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { companyCurrency, formatDate, formatMoney, formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Read a bill of entry": "قراءة بيان جمركي",
  "Paste the bill of entry or customs declaration, or upload its PDF or photo. Claude (Anthropic's AI) reads the entry number, exchange rate, freight and insurance, and each item's HS code and duty; it is matched to the arrived shipment by its containers, bill of lading or orders. Nothing is saved until you open it as a declaration and save it.":
    "الصق البيان الجمركي أو ارفع ملف PDF أو صورة له. يقرأ Claude (الذكاء الاصطناعي من Anthropic) رقم البيان وسعر الصرف والشحن والتأمين ورمز HS والرسوم لكل صنف، ويُطابقه بالشحنة الواصلة عبر الحاويات أو بوليصة الشحن أو الأوامر. لا يُحفظ شيء حتى تفتحه كبيان وتحفظه.",
  "The bill of entry": "البيان الجمركي",
  "Paste the bill of entry here": "الصق البيان الجمركي هنا",
  "Drop the PDF or photo here, or choose a file": "أفلت ملف PDF أو الصورة هنا، أو اختر ملفًا",
  "Read the bill of entry": "اقرأ البيان",
  "Reading…": "جارٍ القراءة…",
  "The words and file are sent to Anthropic to be read and aren't kept in MyTrade.": "تُرسل الكلمات والملف إلى Anthropic لقراءتها ولا تُحفظ في MyTrade.",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "Entry no.": "رقم البيان",
  "Exporter": "المصدّر",
  "Bill of lading / AWB": "بوليصة الشحن / بوليصة الشحن الجوي",
  "Containers": "الحاويات",
  "Shipment": "الشحنة",
  "Choose the shipment": "اختر الشحنة",
  "Customs exchange rate": "سعر الصرف الجمركي",
  "Freight": "الشحن",
  "Insurance": "التأمين",
  "Other costs": "تكاليف أخرى",
  "Import VAT %": "ضريبة الاستيراد %",
  "Product": "المنتج",
  "HS code on file": "رمز HS المسجل",
  "HS code on the entry": "رمز HS في البيان",
  "Duty %": "الرسوم %",
  "Not on the entry": "ليس في البيان",
  "What customs worked out": "ما احتسبته الجمارك",
  "Customs value": "القيمة الجمركية",
  "Duty": "الرسوم",
  "Import VAT": "ضريبة الاستيراد",
  "Total payable": "الإجمالي المستحق",
  "Start again": "البدء من جديد",
  "Open as declaration": "فتح كبيان جمركي",
  "Choose the shipment before opening the declaration.": "اختر الشحنة قبل فتح البيان.",
  "The bill of entry couldn't be read": "تعذّرت قراءة البيان الجمركي",
  "The bill of entry couldn't be matched to the shipment": "تعذّرت مطابقة البيان بالشحنة",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const API = "/v1/api/purchase/customs/from-bill-of-entry";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
// Reading and matching save nothing: no "Saved successfully"
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface EntryLine { description: string | null; hsCode: string | null; quantity: number | null; customsValue: number | null; dutyRate: number | null; dutyAmount: number | null }
interface ProductLine {
  purchaseOrderLineItemId: number; poNumber: string | null; productCode: string | null; productName: string | null; quantity: number | null;
  productHsCode: string | null; entryLine: number | null; hsCode: string | null; dutyRate: number | null; matchedBy: string | null;
}
interface Draft {
  shipmentId: number | null; entryNumber: string | null; declarationDate: string | null; customsOffice: string | null; exchangeRate: number | null;
  freightAmount: number | null; insuranceAmount: number | null; otherAmount: number | null; importVatRate: number | null;
  lines: { purchaseOrderLineItemId: number; hsCode: string | null; dutyRate: number | null }[];
}
interface Match {
  shipment: { id: number; shipmentNumber: string; vendorName: string | null; status: string; matchedBy: string } | null;
  shipments: { id: number; shipmentNumber: string; vendorName: string | null; status: string }[];
  products: ProductLine[]; draft: Draft; warnings: string[];
}
export interface EntryTotals { currency: string | null; customsValue: number | null; duty: number | null; vat: number | null; totalPayable: number | null }
interface Reading {
  source: string; entryNumber: string | null; entryDate: string | null; customsOffice: string | null; exporterName: string | null;
  transportDocument: string | null; containerNumbers: string[]; purchaseOrderNumbers: string[]; currency: string | null; exchangeRate: number | null;
  chargesCurrency: string | null; freightAmount: number | null; insuranceAmount: number | null; otherAmount: number | null; importVatRate: number | null;
  totals: EntryTotals; lines: EntryLine[]; match: Match; warnings: string[]; usedThisMonth: number;
}

/** What the declaration form is filled with, and what the bill of entry says customs worked out (to compare after saving). */
export interface BillOfEntryDraft extends Draft {
  shipmentId: number;
  source: string;
  totals: EntryTotals;
}

export default function BillOfEntryReader({ isOpen, onClose, onOpen }: {
  isOpen: boolean;
  onClose: () => void;
  onOpen: (draft: BillOfEntryDraft) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [match, setMatch] = useState<Match | null>(null);

  useEffect(() => {
    if (!isOpen || status) return;
    axios.get<Status>(`${API}/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, [isOpen, status]);

  const read = async () => {
    if (!text.trim() && !file) return;
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      setReading(data);
      setMatch(data.match);
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      ToasterService.error(qt("The bill of entry couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  // Another shipment: matched again, no AI
  const chooseShipment = async (shipmentId: string) => {
    if (!reading || !shipmentId) return;
    try {
      const { data } = await axios.post<Match>(`${API}/match`, {
        shipmentId: Number(shipmentId), entryNumber: reading.entryNumber, entryDate: reading.entryDate, customsOffice: reading.customsOffice,
        exporterName: reading.exporterName, transportDocument: reading.transportDocument, containerNumbers: reading.containerNumbers,
        purchaseOrderNumbers: reading.purchaseOrderNumbers, currency: reading.currency, exchangeRate: reading.exchangeRate,
        chargesCurrency: reading.chargesCurrency, freightAmount: reading.freightAmount, insuranceAmount: reading.insuranceAmount,
        otherAmount: reading.otherAmount, importVatRate: reading.importVatRate, lines: reading.lines,
      }, QUIET);
      setMatch(data);
    } catch (err) {
      ToasterService.error(qt("The bill of entry couldn't be matched to the shipment"), apiError(err, t("Please try again.")));
    }
  };

  const reset = () => {
    setReading(null);
    setMatch(null);
    setText("");
    setFile(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  const openDeclaration = () => {
    if (!reading || !match?.draft.shipmentId) {
      ToasterService.error(qt("Choose the shipment before opening the declaration."));
      return;
    }
    onOpen({ ...match.draft, shipmentId: match.draft.shipmentId, source: reading.source, totals: reading.totals });
    reset();
  };

  const ready = status?.configured && status.enabled && !status.message;
  const warnings = [...(reading?.warnings ?? []), ...(match?.warnings ?? [])];
  const own = (v: number | null) => (v == null ? "—" : formatMoney(v, { currency: companyCurrency() }));
  const local = (v: number | null) => (v == null ? "—" : formatMoney(v, { currency: reading?.totals.currency ?? companyCurrency() }));

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={qt("Read a bill of entry")}
      onClose={close}
      maxWidthClassName="max-w-5xl"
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
                <p className="text-sm text-slate-600 dark:text-gray-300">{qt("Paste the bill of entry or customs declaration, or upload its PDF or photo. Claude (Anthropic's AI) reads the entry number, exchange rate, freight and insurance, and each item's HS code and duty; it is matched to the arrived shipment by its containers, bill of lading or orders. Nothing is saved until you open it as a declaration and save it.")}</p>
                <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {qt("The bill of entry")}
                  <textarea className={`${INPUT} mt-1 min-h-[8rem]`} dir="auto" maxLength={20000} value={text} placeholder={qt("Paste the bill of entry here")}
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

            {reading && match && (
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-slate-200 px-3 py-2 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-slate-500">{qt("Entry no.")}</dt><dd>{reading.entryNumber ?? "—"}{reading.entryDate ? ` · ${formatDate(reading.entryDate)}` : ""}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Exporter")}</dt><dd dir="auto">{reading.exporterName ?? "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Bill of lading / AWB")}</dt><dd>{reading.transportDocument ?? "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Containers")}</dt><dd>{reading.containerNumbers.join(", ") || "—"}</dd></div>
                  <div className="col-span-2">
                    <dt className="text-xs text-slate-500">{qt("Shipment")}</dt>
                    <dd>
                      <select className={`${INPUT} py-1 ${match.shipment ? "" : "border-amber-400"}`} value={match.shipment ? String(match.shipment.id) : ""}
                        aria-label={qt("Shipment")} onChange={(e) => chooseShipment(e.target.value)}>
                        <option value="">{qt("Choose the shipment")}</option>
                        {match.shipment && !match.shipments.some((s) => s.id === match.shipment!.id) && (
                          <option value={String(match.shipment.id)}>{match.shipment.shipmentNumber}</option>
                        )}
                        {match.shipments.map((s) => <option key={s.id} value={String(s.id)}>{s.shipmentNumber}{s.vendorName ? ` · ${s.vendorName}` : ""}</option>)}
                      </select>
                    </dd>
                  </div>
                  <div><dt className="text-xs text-slate-500">{qt("Customs exchange rate")}</dt><dd>{match.draft.exchangeRate != null ? `1 ${reading.currency ?? ""} = ${formatNumber(match.draft.exchangeRate, 6)}` : "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Import VAT %")}</dt><dd>{match.draft.importVatRate != null ? `${formatNumber(match.draft.importVatRate, 3)}%` : "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Freight")}</dt><dd>{own(match.draft.freightAmount)}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Insurance")}</dt><dd>{own(match.draft.insuranceAmount)}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Other costs")}</dt><dd>{own(match.draft.otherAmount)}</dd></div>
                </dl>

                {warnings.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {warnings.map((w) => <li key={w} className="flex gap-1.5"><ExclamationTriangleIcon className="mt-0.5 h-3.5 w-3.5 flex-none" />{qt(w)}</li>)}
                  </ul>
                )}

                {match.products.length > 0 && (
                  <table className="w-full text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-2 py-1.5 text-start">{qt("Product")}</th>
                        <th className="px-2 py-1.5 text-start">{qt("HS code on file")}</th>
                        <th className="px-2 py-1.5 text-start">{qt("HS code on the entry")}</th>
                        <th className="px-2 py-1.5 text-end">{qt("Duty %")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {match.products.map((p) => (
                        <tr key={p.purchaseOrderLineItemId} data-product={p.matchedBy ?? "NONE"}>
                          <td className="px-2 py-1.5 font-medium">{`${p.productCode ?? ""} ${p.productName ?? ""}`.trim()}<span className="block text-xs font-normal text-slate-400">{p.poNumber} · {p.quantity}</span></td>
                          <td className="px-2 py-1.5">{p.productHsCode ?? "—"}</td>
                          <td className="px-2 py-1.5">{p.entryLine == null ? <span className="text-rose-600">{qt("Not on the entry")}</span> : p.hsCode ?? "—"}</td>
                          <td className="px-2 py-1.5 text-end">{p.dutyRate != null ? `${formatNumber(p.dutyRate, 3)}%` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {(reading.totals.duty != null || reading.totals.vat != null) && (
                  <div className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                    <div className="mb-1 text-xs font-semibold text-slate-500">{qt("What customs worked out")}</div>
                    <div className="flex flex-wrap gap-x-6 gap-y-1">
                      <span>{qt("Customs value")} <strong>{local(reading.totals.customsValue)}</strong></span>
                      <span>{qt("Duty")} <strong>{local(reading.totals.duty)}</strong></span>
                      <span>{qt("Import VAT")} <strong>{local(reading.totals.vat)}</strong></span>
                      <span>{qt("Total payable")} <strong>{local(reading.totals.totalPayable)}</strong></span>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            {reading ? (
              <>
                <button type="button" onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">{qt("Start again")}</button>
                <button type="button" onClick={openDeclaration} disabled={!match?.draft.shipmentId}
                  className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">{qt("Open as declaration")}</button>
              </>
            ) : (
              <button type="button" onClick={read} disabled={busy || !ready || (!text.trim() && !file)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read the bill of entry")}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
