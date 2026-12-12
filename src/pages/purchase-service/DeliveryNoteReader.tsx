// 10.8 LEAD-9 step 3: a vendor's delivery note read with AI into a goods receipt. The reading is matched to the
// purchase order still waiting for the goods (purchase-service); nothing is saved until the receipt is saved.
import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowUpTrayIcon, ExclamationTriangleIcon, SparklesIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Read a delivery note": "قراءة إشعار تسليم",
  "Paste the vendor's delivery note or packing list, or upload its PDF or photo. Claude (Anthropic's AI) reads the items, quantities, batches and expiry dates; each line is matched to the purchase order still waiting for the goods. Nothing is saved until you open it as a goods receipt and save it.":
    "الصق إشعار التسليم أو قائمة التعبئة من المورد، أو ارفع ملف PDF أو صورة له. يقرأ Claude (الذكاء الاصطناعي من Anthropic) الأصناف والكميات والدفعات وتواريخ الانتهاء، ويُطابق كل سطر بأمر الشراء الذي ينتظر البضاعة. لا يُحفظ شيء حتى تفتحه كإيصال استلام وتحفظه.",
  "The delivery note": "إشعار التسليم",
  "Paste the delivery note here": "الصق إشعار التسليم هنا",
  "Drop the PDF or photo here, or choose a file": "أفلت ملف PDF أو الصورة هنا، أو اختر ملفًا",
  "Read the note": "اقرأ الإشعار",
  "Reading…": "جارٍ القراءة…",
  "The words and file are sent to Anthropic to be read and aren't kept in MyTrade.": "تُرسل الكلمات والملف إلى Anthropic لقراءتها ولا تُحفظ في MyTrade.",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "From": "من",
  "Note no.": "رقم الإشعار",
  "PO on the note": "أمر الشراء في الإشعار",
  "Purchase order": "أمر الشراء",
  "Choose the purchase order": "اختر أمر الشراء",
  "On the note": "في الإشعار",
  "On the order": "في الأمر",
  "Still to come": "المتبقي",
  "Receive": "الاستلام",
  "All that's left": "كل المتبقي",
  "Part": "جزء",
  "More than ordered": "أكثر من المطلوب",
  "Already received": "مستلم مسبقًا",
  "Not on the order": "ليس في الأمر",
  "Still to come, not on the note": "متبقٍ وليس في الإشعار",
  "Start again": "البدء من جديد",
  "Open as goods receipt": "فتح كإيصال استلام",
  "Choose the purchase order and at least one line to receive.": "اختر أمر الشراء وسطرًا واحدًا على الأقل للاستلام.",
  "The delivery note couldn't be read": "تعذّرت قراءة إشعار التسليم",
  "The delivery note couldn't be matched to the order": "تعذّرت مطابقة إشعار التسليم بالأمر",
  "Batch": "الدفعة",
  "Expiry": "الانتهاء",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const API = "/v1/api/purchase/grns/from-delivery-note";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
// Reading and matching save nothing: no "Saved successfully"
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface NoteLine { productCode: string | null; description: string | null; quantity: number | null; unit: string | null; batchNumber: string | null;
  manufacturingDate: string | null; expiryDate: string | null }
interface LineMatch {
  line: number; asked: string; quantity: number | null; unit: string | null; purchaseOrderLineItemId: number | null; productCode: string | null;
  productName: string | null; orderUnit: string | null; ordered: number | null; pending: number | null; inOrderUnit: number | null; receive: number;
  batchNumber: string | null; manufacturingDate: string | null; expiryDate: string | null; result: string;
}
interface Missing { purchaseOrderLineItemId: number; productCode: string | null; productName: string | null; unit: string | null; pending: number }
interface OrderOption { id: number; poNumber: string; vendorName: string | null; orderDate: string | null }
interface Match {
  vendor: { id: number; name: string; matchedBy: string } | null;
  order: { id: number; poNumber: string; vendorName: string | null; matchedBy: string } | null;
  orders: OrderOption[]; lines: LineMatch[]; missing: Missing[]; draft: { remarks: string } | null; warnings: string[];
}
interface Reading {
  source: string; vendorName: string | null; vendorTaxNumber: string | null; noteNumber: string | null; noteDate: string | null;
  purchaseOrderNumber: string | null; lines: NoteLine[]; match: Match; warnings: string[]; usedThisMonth: number;
}

/** What the goods receipt form is filled with: only the lines that came, with their batch and dates. */
export interface DeliveryNoteDraft {
  purchaseOrderId: number;
  remarks: string;
  items: { purchaseOrderLineItemId: number; quantity: number; batchNumber: string | null; manufacturingDate: string | null; expiryDate: string | null }[];
}

export default function DeliveryNoteReader({ isOpen, onClose, onOpen }: {
  isOpen: boolean;
  onClose: () => void;
  onOpen: (draft: DeliveryNoteDraft) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [receive, setReceive] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!isOpen || status) return;
    axios.get<Status>(`${API}/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, [isOpen, status]);

  const showMatch = (m: Match) => {
    setMatch(m);
    setReceive(Object.fromEntries(m.lines.filter((l) => l.purchaseOrderLineItemId != null).map((l) => [l.line, String(l.receive)])));
  };

  const read = async () => {
    if (!text.trim() && !file) return;
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      setReading(data);
      showMatch(data.match);
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      ToasterService.error(qt("The delivery note couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  // Another order: matched again, no AI
  const chooseOrder = async (orderId: string) => {
    if (!reading || !orderId) return;
    try {
      const { data } = await axios.post<Match>(`${API}/match`, {
        purchaseOrderId: Number(orderId), vendorName: reading.vendorName, vendorTaxNumber: reading.vendorTaxNumber,
        purchaseOrderNumber: reading.purchaseOrderNumber, noteNumber: reading.noteNumber, noteDate: reading.noteDate, source: reading.source,
        lines: reading.lines,
      }, QUIET);
      // Keep the list of orders to choose from as it was
      showMatch({ ...data, orders: data.orders.length ? data.orders : match?.orders ?? [] });
    } catch (err) {
      ToasterService.error(qt("The delivery note couldn't be matched to the order"), apiError(err, t("Please try again.")));
    }
  };

  const reset = () => {
    setReading(null);
    setMatch(null);
    setText("");
    setFile(null);
    setReceive({});
  };
  const close = () => {
    reset();
    onClose();
  };

  const resultNote = (l: LineMatch) => {
    switch (l.result) {
      case "FULL": return <span className="text-emerald-700">{qt("All that's left")}</span>;
      case "PART": return <span className="text-slate-600">{qt("Part")}</span>;
      case "OVER": return <span className="text-amber-700">{qt("More than ordered")}</span>;
      case "ALREADY_RECEIVED": return <span className="text-rose-600">{qt("Already received")}</span>;
      default: return <span className="text-rose-600">{qt("Not on the order")}</span>;
    }
  };

  const items = (match?.lines ?? []).filter((l) => l.purchaseOrderLineItemId != null && (Number(receive[l.line]) || 0) > 0);
  const openReceipt = () => {
    if (!match?.order || items.length === 0) {
      ToasterService.error(qt("Choose the purchase order and at least one line to receive."));
      return;
    }
    onOpen({
      purchaseOrderId: match.order.id,
      remarks: match.draft?.remarks ?? "",
      items: items.map((l) => ({
        purchaseOrderLineItemId: l.purchaseOrderLineItemId as number,
        // Never more than is still to come (the receipt refuses more)
        quantity: Math.min(Math.floor(Number(receive[l.line])), l.pending ?? Number.MAX_SAFE_INTEGER),
        batchNumber: l.batchNumber, manufacturingDate: l.manufacturingDate, expiryDate: l.expiryDate,
      })),
    });
    reset();
  };

  const ready = status?.configured && status.enabled && !status.message;
  const warnings = [...(reading?.warnings ?? []), ...(match?.warnings ?? [])];
  const quantity = (n: number | null, unit: string | null) => (n == null ? "—" : `${formatNumber(n)}${unit ? ` ${unit}` : ""}`);

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={qt("Read a delivery note")}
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
                <p className="text-sm text-slate-600 dark:text-gray-300">{qt("Paste the vendor's delivery note or packing list, or upload its PDF or photo. Claude (Anthropic's AI) reads the items, quantities, batches and expiry dates; each line is matched to the purchase order still waiting for the goods. Nothing is saved until you open it as a goods receipt and save it.")}</p>
                <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {qt("The delivery note")}
                  <textarea className={`${INPUT} mt-1 min-h-[8rem]`} dir="auto" maxLength={20000} value={text} placeholder={qt("Paste the delivery note here")}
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
                  <div><dt className="text-xs text-slate-500">{qt("From")}</dt><dd dir="auto">{reading.vendorName ?? "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Note no.")}</dt><dd>{reading.noteNumber ?? "—"}{reading.noteDate ? ` · ${formatDate(reading.noteDate)}` : ""}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("PO on the note")}</dt><dd>{reading.purchaseOrderNumber ?? "—"}</dd></div>
                  <div>
                    <dt className="text-xs text-slate-500">{qt("Purchase order")}</dt>
                    <dd>
                      <select className={`${INPUT} py-1 ${match.order ? "" : "border-amber-400"}`} value={match.order ? String(match.order.id) : ""}
                        aria-label={qt("Purchase order")} onChange={(e) => chooseOrder(e.target.value)}>
                        <option value="">{qt("Choose the purchase order")}</option>
                        {match.order && !match.orders.some((o) => o.id === match.order!.id) && <option value={String(match.order.id)}>{match.order.poNumber}</option>}
                        {match.orders.map((o) => <option key={o.id} value={String(o.id)}>{o.poNumber}{o.vendorName ? ` · ${o.vendorName}` : ""}</option>)}
                      </select>
                    </dd>
                  </div>
                </dl>

                {warnings.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {warnings.map((w) => <li key={w} className="flex gap-1.5"><ExclamationTriangleIcon className="mt-0.5 h-3.5 w-3.5 flex-none" />{qt(w)}</li>)}
                  </ul>
                )}

                <table className="w-full text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5 text-start">{qt("On the note")}</th>
                      <th className="px-2 py-1.5 text-start">{qt("On the order")}</th>
                      <th className="px-2 py-1.5 text-end">{qt("Still to come")}</th>
                      <th className="px-2 py-1.5 text-start" />
                      <th className="w-28 px-2 py-1.5 text-end">{qt("Receive")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {match.lines.map((l) => (
                      <tr key={l.line} data-line={l.result}>
                        <td className="px-2 py-1.5" dir="auto">
                          {l.asked}
                          <span className="block text-xs text-slate-400">
                            {quantity(l.quantity, l.unit)}
                            {l.batchNumber ? ` · ${qt("Batch")} ${l.batchNumber}` : ""}
                            {l.expiryDate ? ` · ${qt("Expiry")} ${formatDate(l.expiryDate)}` : ""}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 font-medium">{l.productName ? `${l.productCode ?? ""} ${l.productName}`.trim() : "—"}</td>
                        <td className="px-2 py-1.5 text-end">{l.pending != null ? quantity(l.pending, l.orderUnit) : "—"}</td>
                        <td className="px-2 py-1.5 text-xs">{resultNote(l)}</td>
                        <td className="px-2 py-1.5 text-end">
                          {l.purchaseOrderLineItemId != null && (l.pending ?? 0) > 0 ? (
                            <input type="number" min={0} max={l.pending ?? undefined} step="1"
                              className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-right text-sm focus:border-cyan-500 focus:outline-none"
                              value={receive[l.line] ?? ""} aria-label={`${qt("Receive")} ${l.productName ?? ""}`}
                              onChange={(e) => setReceive((current) => ({ ...current, [l.line]: e.target.value }))} />
                          ) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {match.missing.length > 0 && (
                  <div className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">
                    <div className="mb-1 font-semibold">{qt("Still to come, not on the note")}</div>
                    {match.missing.map((m) => (
                      <div key={m.purchaseOrderLineItemId}>{`${m.productCode ?? ""} ${m.productName ?? ""}`.trim()} · {quantity(m.pending, m.unit)}</div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            {reading ? (
              <>
                <button type="button" onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">{qt("Start again")}</button>
                <button type="button" onClick={openReceipt} disabled={!match?.order || items.length === 0}
                  className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">{qt("Open as goods receipt")}</button>
              </>
            ) : (
              <button type="button" onClick={read} disabled={busy || !ready || (!text.trim() && !file)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read the note")}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
