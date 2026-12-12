// 10.8 LEAD-9 step 2: a customer's payment advice or the bank's credit advice read with AI into a draft receipt.
// The reading is checked against the books (invoice-service); nothing is saved until the receipt form is saved.
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ArrowUpTrayIcon, ExclamationTriangleIcon, SparklesIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { INVOICE_API, apiError, dateLabel, money, paymentMethodLabel } from "./invoiceShared";
import { companyCurrency } from "../../company/format";
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Read a payment advice": "قراءة إشعار دفع",
  "Paste the customer's remittance advice or the bank's credit email, or upload its PDF or photo. Claude (Anthropic's AI) reads who paid, how much, the deductions and the invoices it settles; each invoice is matched to the customer's open invoices. Nothing is saved until you open it as a receipt and save it.":
    "الصق إشعار التحويل من العميل أو رسالة البنك بالإيداع، أو ارفع ملف PDF أو صورة له. يقرأ Claude (الذكاء الاصطناعي من Anthropic) من دفع وكم والخصومات والفواتير التي يسددها، وتُطابق كل فاتورة بفواتير العميل المفتوحة. لا يُحفظ شيء حتى تفتحه كسند قبض وتحفظه.",
  "The advice": "الإشعار",
  "Paste the advice or the bank's email here": "الصق الإشعار أو رسالة البنك هنا",
  "Drop the PDF or photo here, or choose a file": "أفلت ملف PDF أو الصورة هنا، أو اختر ملفًا",
  "Customer (if you know it)": "العميل (إن كنت تعرفه)",
  "Find it from the advice": "يُعرف من الإشعار",
  "Read the advice": "اقرأ الإشعار",
  "Reading…": "جارٍ القراءة…",
  "The words and file are sent to Anthropic to be read and aren't kept in MyTrade.": "تُرسل الكلمات والملف إلى Anthropic لقراءتها ولا تُحفظ في MyTrade.",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "Customer's advice": "إشعار العميل",
  "Bank credit": "إيداع بنكي",
  "Cheque": "شيك",
  "Other document": "مستند آخر",
  "Paid by": "الدافع",
  "Received": "المستلم",
  "Gross": "الإجمالي",
  "Bank charges": "رسوم البنك",
  "Tax withheld": "الضريبة المقتطعة",
  "Reference": "المرجع",
  "Customer": "العميل",
  "Choose the customer": "اختر العميل",
  "Invoice on the advice": "الفاتورة في الإشعار",
  "Our invoice": "فاتورتنا",
  "Due": "المستحق",
  "Paid": "المدفوع",
  "Allocate": "التخصيص",
  "In full": "بالكامل",
  "Short by {n}": "أقل بمقدار {n}",
  "Over by {n}": "أكثر بمقدار {n}",
  "Already paid": "مدفوعة مسبقًا",
  "Another customer's": "لعميل آخر",
  "Not found": "غير موجودة",
  "Allocated": "المخصص",
  "Kept as advance": "يُحفظ كدفعة مقدمة",
  "Start again": "البدء من جديد",
  "Open as receipt": "فتح كسند قبض",
  "No invoices are named: the receipt form opens with the money, to allocate there.": "لم تُذكر فواتير: يفتح نموذج سند القبض بالمبلغ لتخصيصه هناك.",
  "Choose the customer and enter the amount before opening the receipt.": "اختر العميل وأدخل المبلغ قبل فتح سند القبض.",
  "The allocations add up to more than was received.": "التخصيصات أكثر من المبلغ المستلم.",
  "The advice couldn't be read": "تعذّرت قراءة الإشعار",
  "The advice couldn't be matched to the invoices": "تعذّرت مطابقة الإشعار بالفواتير",
  "Bank charges {n}": "رسوم البنك {n}",
  "Tax withheld {n}": "الضريبة المقتطعة {n}",
  "Read from {name} with AI": "مقروء من {name} بالذكاء الاصطناعي",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const API = `${INVOICE_API}/receipts/advice`;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
// Reading and matching save nothing: no "Saved successfully"
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface CustomerMatch { id: number; code: string | null; name: string | null; currency: string | null; matchedBy: string }
interface Asked { invoiceNumber: string | null; amount: number | null; deducted: number | null }
interface LineMatch {
  line: number; invoiceAsked: string | null; amount: number | null; deducted: number | null; invoiceId: number | null; invoiceNumber: string | null;
  dueDate: string | null; currency: string | null; outstanding: number | null; allocate: number | null; result: string; difference: number | null;
}
interface Match {
  customer: CustomerMatch | null; lines: LineMatch[]; allocated: number; unallocated: number | null; duplicateReceipt: string | null; warnings: string[];
}
interface Reading {
  source: string; kind: string; payerName: string | null; payerTaxNumber: string | null; payerEmail: string | null; paymentDate: string | null;
  currency: string | null; amountPaid: number | null; grossAmount: number | null; bankCharges: number | null; withholdingTax: number | null;
  paymentMethod: string; reference: string | null; chequeDate: string | null; chequeBank: string | null; notes: string | null; asked: Asked[];
  match: Match; unreadable: string[]; warnings: string[]; usedThisMonth: number; monthlyLimit: number | null;
}

/** What the receipt form is filled with (PaymentReceipts). allocations: invoice id → amount. */
export interface AdviceDraft {
  customerId: number;
  paymentDate: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  referenceNumber: string;
  chequeDate: string;
  chequeBank: string;
  tdsAmount: number | null;
  notes: string;
  allocations: Record<number, number>;
}

const KIND: Record<string, string> = { PAYMENT_ADVICE: "Customer's advice", BANK_CREDIT: "Bank credit", CHEQUE: "Cheque", OTHER: "Other document" };

export default function PaymentAdviceReader({ isOpen, onClose, customers, onOpen }: {
  isOpen: boolean;
  onClose: () => void;
  customers: { id: string; name: string }[];
  onOpen: (draft: AdviceDraft) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [chosenCustomer, setChosenCustomer] = useState("");
  const [amount, setAmount] = useState("");
  const [allocate, setAllocate] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!isOpen || status) return;
    axios.get<Status>(`${API}/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, [isOpen, status]);

  const showMatch = (m: Match) => {
    setMatch(m);
    setChosenCustomer(m.customer ? String(m.customer.id) : "");
    setAllocate(Object.fromEntries(m.lines.filter((l) => l.invoiceId != null && l.allocate != null && l.outstanding != null)
      .map((l) => [l.line, String(l.allocate)])));
  };

  const read = async () => {
    if (!text.trim() && !file) return;
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      if (customerId) body.append("customerId", customerId);
      const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      setReading(data);
      setAmount(data.amountPaid != null ? String(data.amountPaid) : "");
      showMatch(data.match);
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      ToasterService.error(qt("The advice couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  // Another customer (or another amount): matched again, no AI
  const rematch = async (customer: string, paid: string) => {
    if (!reading) return;
    try {
      const { data } = await axios.post<Match>(`${API}/match`, {
        customerId: customer ? Number(customer) : null, currency: reading.currency, amountPaid: Number(paid) > 0 ? Number(paid) : null,
        withholdingTax: reading.withholdingTax, reference: reading.reference, lines: reading.asked,
      }, QUIET);
      showMatch(data);
      if (!customer) setChosenCustomer("");
    } catch (err) {
      ToasterService.error(qt("The advice couldn't be matched to the invoices"), apiError(err, t("Please try again.")));
    }
  };

  const reset = () => {
    setReading(null);
    setMatch(null);
    setText("");
    setFile(null);
    setCustomerId("");
    setAllocate({});
  };
  const close = () => {
    reset();
    onClose();
  };

  const currency = reading?.currency ?? match?.customer?.currency ?? companyCurrency();
  // India, rupee receipts: the tax the customer kept back settles the invoices too (TAX-6)
  const tdsAllowed = companyCurrency() === "INR" && (reading?.currency ?? "INR").toUpperCase() === "INR";
  const tds = tdsAllowed ? Number(reading?.withholdingTax) || 0 : 0;
  const settles = (Number(amount) || 0) + tds;
  const allocated = useMemo(() => Object.values(allocate).reduce((sum, v) => sum + (Number(v) || 0), 0), [allocate]);
  const left = Math.max(0, settles - allocated);

  const resultNote = (l: LineMatch) => {
    switch (l.result) {
      case "FULL": return <span className="text-emerald-700">{qt("In full")}</span>;
      case "SHORT": return <span className="text-amber-700">{qt("Short by {n}", { n: money(l.difference, l.currency) })}</span>;
      case "OVER": return <span className="text-amber-700">{qt("Over by {n}", { n: money(l.difference, l.currency) })}</span>;
      case "ALREADY_PAID": return <span className="text-rose-600">{qt("Already paid")}</span>;
      case "OTHER_CUSTOMER": return <span className="text-rose-600">{qt("Another customer's")}</span>;
      default: return <span className="text-rose-600">{qt("Not found")}</span>;
    }
  };

  const openReceipt = () => {
    if (!reading || !match) return;
    if (!chosenCustomer || !(Number(amount) > 0)) {
      ToasterService.error(qt("Choose the customer and enter the amount before opening the receipt."));
      return;
    }
    if (allocated - settles > 0.001) {
      ToasterService.error(qt("The allocations add up to more than was received."));
      return;
    }
    const allocations: Record<number, number> = {};
    match.lines.forEach((l) => {
      const value = Number(allocate[l.line]) || 0;
      if (l.invoiceId != null && l.outstanding != null && value > 0) allocations[l.invoiceId] = (allocations[l.invoiceId] ?? 0) + value;
    });
    const notes = [
      reading.notes,
      reading.bankCharges ? qt("Bank charges {n}", { n: money(reading.bankCharges, currency) }) : null,
      reading.withholdingTax && !tdsAllowed ? qt("Tax withheld {n}", { n: money(reading.withholdingTax, currency) }) : null,
      qt("Read from {name} with AI", { name: reading.source }),
    ].filter(Boolean).join(" · ");
    onOpen({
      customerId: Number(chosenCustomer),
      paymentDate: reading.paymentDate ?? "",
      amount: Number(amount),
      currency: (reading.currency ?? "").toUpperCase(),
      paymentMethod: reading.paymentMethod,
      referenceNumber: reading.reference ?? "",
      chequeDate: reading.chequeDate ?? "",
      chequeBank: reading.chequeBank ?? "",
      tdsAmount: tds > 0 ? tds : null,
      notes: notes.slice(0, 500),
      allocations,
    });
    reset();
  };

  const ready = status?.configured && status.enabled && !status.message;
  const warnings = [...(reading?.warnings ?? []), ...(match?.warnings ?? [])];

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={qt("Read a payment advice")}
      onClose={close}
      maxWidthClassName="max-w-4xl"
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
                <p className="text-sm text-slate-600 dark:text-gray-300">{qt("Paste the customer's remittance advice or the bank's credit email, or upload its PDF or photo. Claude (Anthropic's AI) reads who paid, how much, the deductions and the invoices it settles; each invoice is matched to the customer's open invoices. Nothing is saved until you open it as a receipt and save it.")}</p>
                <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {qt("The advice")}
                  <textarea className={`${INPUT} mt-1 min-h-[8rem]`} dir="auto" maxLength={20000} value={text} placeholder={qt("Paste the advice or the bank's email here")}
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
                <label className="block max-w-md text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {qt("Customer (if you know it)")}
                  <select className={`${INPUT} mt-1`} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                    <option value="">{qt("Find it from the advice")}</option>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <p className="text-xs text-slate-400">{qt("The words and file are sent to Anthropic to be read and aren't kept in MyTrade.")}</p>
              </>
            )}

            {reading && match && (
              <>
                <dl data-advice className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-slate-200 px-3 py-2 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-slate-500">{qt(KIND[reading.kind] ?? "Other document")}</dt><dd>{dateLabel(reading.paymentDate)} · {t(paymentMethodLabel(reading.paymentMethod))}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Paid by")}</dt><dd dir="auto">{reading.payerName ?? "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{qt("Reference")}</dt><dd>{reading.reference ?? "—"}</dd></div>
                  <div>
                    <dt className="text-xs text-slate-500">{qt("Received")} ({currency})</dt>
                    <dd><input type="number" min={0} step="0.01" className={`${INPUT} py-1`} value={amount} aria-label={qt("Received")}
                      onChange={(e) => setAmount(e.target.value)} onBlur={() => rematch(chosenCustomer, amount)} /></dd>
                  </div>
                  {reading.grossAmount != null && <div><dt className="text-xs text-slate-500">{qt("Gross")}</dt><dd>{money(reading.grossAmount, currency)}</dd></div>}
                  {reading.bankCharges != null && <div><dt className="text-xs text-slate-500">{qt("Bank charges")}</dt><dd>{money(reading.bankCharges, currency)}</dd></div>}
                  {reading.withholdingTax != null && <div><dt className="text-xs text-slate-500">{qt("Tax withheld")}</dt><dd>{money(reading.withholdingTax, currency)}</dd></div>}
                </dl>

                {warnings.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {warnings.map((w) => <li key={w} className="flex gap-1.5"><ExclamationTriangleIcon className="mt-0.5 h-3.5 w-3.5 flex-none" />{qt(w)}</li>)}
                  </ul>
                )}

                <label className="block max-w-md text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {qt("Customer")}
                  <select className={`${INPUT} mt-1 ${chosenCustomer ? "" : "border-amber-400"}`} value={chosenCustomer}
                    onChange={(e) => { setChosenCustomer(e.target.value); rematch(e.target.value, amount); }}>
                    <option value="">{qt("Choose the customer")}</option>
                    {match.customer && !customers.some((c) => c.id === String(match.customer!.id)) && (
                      <option value={String(match.customer.id)}>{match.customer.name}</option>
                    )}
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>

                {match.lines.length === 0 ? (
                  <p className="text-sm text-slate-500">{qt("No invoices are named: the receipt form opens with the money, to allocate there.")}</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-2 py-1.5 text-start">{qt("Invoice on the advice")}</th>
                        <th className="px-2 py-1.5 text-start">{qt("Our invoice")}</th>
                        <th className="px-2 py-1.5 text-end">{qt("Due")}</th>
                        <th className="px-2 py-1.5 text-end">{qt("Paid")}</th>
                        <th className="px-2 py-1.5 text-start" />
                        <th className="w-32 px-2 py-1.5 text-end">{qt("Allocate")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {match.lines.map((l) => (
                        <tr key={l.line} data-line={l.result}>
                          <td className="px-2 py-1.5">{l.invoiceAsked ?? "—"}</td>
                          <td className="px-2 py-1.5 font-medium">{l.invoiceNumber ?? "—"}{l.dueDate && <span className="block text-xs font-normal text-slate-400">{dateLabel(l.dueDate)}</span>}</td>
                          <td className="px-2 py-1.5 text-end">{l.outstanding != null ? money(l.outstanding, l.currency ?? currency) : "—"}</td>
                          <td className="px-2 py-1.5 text-end">{l.amount != null ? money(l.amount, currency) : "—"}{l.deducted ? <span className="block text-xs text-slate-400">+ {money(l.deducted, currency)}</span> : null}</td>
                          <td className="px-2 py-1.5 text-xs">{resultNote(l)}</td>
                          <td className="px-2 py-1.5 text-end">
                            {l.invoiceId != null && l.outstanding != null ? (
                              <input type="number" min={0} step="0.01" className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-right text-sm focus:border-cyan-500 focus:outline-none"
                                value={allocate[l.line] ?? ""} aria-label={`${qt("Allocate")} ${l.invoiceNumber}`}
                                onChange={(e) => setAllocate((current) => ({ ...current, [l.line]: e.target.value }))} />
                            ) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <div className="flex flex-wrap justify-end gap-x-6 text-sm">
                  <span className="text-slate-500">{qt("Allocated")} <strong className={allocated > settles + 0.001 ? "text-red-600" : "text-slate-800"}>{money(allocated, currency)}</strong></span>
                  <span className="text-slate-500">{qt("Kept as advance")} <strong className="text-slate-800">{money(left, currency)}</strong></span>
                </div>
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            {reading ? (
              <>
                <button type="button" onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">{qt("Start again")}</button>
                <button type="button" onClick={openReceipt} disabled={!chosenCustomer || !(Number(amount) > 0)}
                  className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">{qt("Open as receipt")}</button>
              </>
            ) : (
              <button type="button" onClick={read} disabled={busy || !ready || (!text.trim() && !file)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read the advice")}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
