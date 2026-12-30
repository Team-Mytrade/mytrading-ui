// purchase.contract-reading: a vendor's contract or price agreement read with AI into the rate contract form. Reading
// saves nothing: the person checks the form it fills, corrects it and saves it as always (purchase-service ContractReader).
import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowUpTrayIcon, ExclamationTriangleIcon, InformationCircleIcon, NoSymbolIcon, SparklesIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { RATE_CONTRACT_BASE } from "../../purchase/rateContractApi";

const AR: Record<string, string> = {
  "Read a contract": "قراءة عقد",
  "Read a vendor's contract": "قراءة عقد من المورد",
  "Upload the vendor's contract or price agreement, or paste its text. Claude (Anthropic's AI) reads the vendor, dates, prices, notice and penalties; the vendor and products are matched to those you bought, and each price is compared with what you last paid. Nothing is saved: the contract form is filled for you to check and save.":
    "ارفع عقد المورد أو اتفاقية الأسعار، أو الصق نصها. يقرأ Claude (الذكاء الاصطناعي من Anthropic) المورد والتواريخ والأسعار ومدة الإشعار والغرامات، ويُطابَق المورد والمنتجات بما اشتريته سابقًا، ويُقارن كل سعر بآخر سعر دفعته. لا يُحفظ شيء: يُملأ نموذج العقد لتراجعه وتحفظه.",
  "The vendor's contract": "عقد المورد",
  "Paste the contract or its price schedule here": "الصق العقد أو جدول أسعاره هنا",
  "Drop the PDF or photo here, or choose a file": "أفلت ملف PDF أو الصورة هنا، أو اختر ملفًا",
  "Read it": "اقرأه",
  "Reading…": "جارٍ القراءة…",
  "The words and file are sent to Anthropic to be read and aren't kept in MyTrade.": "تُرسل الكلمات والملف إلى Anthropic لقراءتها ولا تُحفظ في MyTrade.",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "Vendor": "المورد",
  "Not found: choose it": "غير موجود: اختره",
  "Vendor's contract no.": "رقم العقد لدى المورد",
  "Dates": "المدة",
  "Currency": "العملة",
  "Payment terms": "شروط الدفع",
  "Notice": "الإشعار",
  "{n} days before the last day": "{n} يومًا قبل آخر يوم",
  "Renews by itself": "يتجدد تلقائيًا",
  "Penalties": "الغرامات",
  "On the contract": "في العقد",
  "Product": "المنتج",
  "Most to order": "أقصى كمية",
  "Agreed price": "السعر المتفق عليه",
  "Last paid": "آخر سعر مدفوع",
  "Choose it in the form": "اختره في النموذج",
  "Couldn't be read: {fields}": "تعذّرت قراءة: {fields}",
  "Start again": "البدء من جديد",
  "Fill the contract form": "املأ نموذج العقد",
  "The vendor's contract couldn't be read": "تعذّرت قراءة عقد المورد",
  "Late delivery": "تأخر التسليم",
  "Short delivery": "نقص التسليم",
  "Quality": "الجودة",
  "Late payment": "تأخر الدفع",
  "Ending early": "الإنهاء المبكر",
  "Other": "أخرى",
};
const ct = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** The button's label on the rate contracts page. */
export const readContractLabel = () => ct("Read a contract");

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
// Reading saves nothing: no "Saved successfully"
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
export interface ContractCheck { code: string; level: "BLOCK" | "WARN" | "INFO"; message: string }
interface Penalty { kind: string; text: string }
interface Doc {
  vendorName: string | null; vendorReference: string | null; title: string | null; documentDate: string | null; validFrom: string | null; validTo: string | null;
  currency: string | null; paymentTerms: string | null; maxValue: number | null; noticeDays: number | null; autoRenews: boolean | null;
  penalties: Penalty[]; notes: string | null;
}
export interface ContractLineProposal {
  line: number; productCode: string | null; description: string | null; unit: string | null; quantity: number | null; unitPrice: number | null;
  productId: number | null; productName: string | null; matchedBy: string | null; lastPrice: number | null; lastPriceDate: string | null;
  contractPrice: number | null; contractNumber: string | null; checks: ContractCheck[];
}
export interface ContractProposal {
  title: string | null; vendorReference: string | null; vendor: { id: number; name: string | null; matchedBy: string | null } | null; currency: string | null;
  validFrom: string | null; validTo: string | null; maxValue: number | null; paymentTerms: string | null; notes: string | null; noticeDays: number | null;
  lines: ContractLineProposal[];
}
export interface ContractReading {
  source: string; document: Doc; checked: { proposal: ContractProposal; checks: ContractCheck[]; canSave: boolean }; unreadable: string[];
  usedThisMonth: number;
}

const PENALTY: Record<string, string> = {
  LATE_DELIVERY: "Late delivery", SHORT_DELIVERY: "Short delivery", QUALITY: "Quality", LATE_PAYMENT: "Late payment", EARLY_END: "Ending early", OTHER: "Other",
};
const FIELDS: Record<string, string> = {
  vendorName: "المورد", vendorReference: "رقم العقد", documentDate: "تاريخ العقد", validFrom: "أول يوم", validTo: "آخر يوم", currency: "العملة",
  maxValue: "أقصى قيمة", noticeDays: "مدة الإشعار", lines: "المنتجات",
};

/** A check in Arabic, from the reading's own values (the server's English otherwise). */
export function contractCheckArabic(check: ContractCheck, line: ContractLineProposal | null, reading: ContractReading): string | null {
  const d = reading.document;
  const p = reading.checked.proposal;
  const name = line ? line.productName ?? line.description ?? line.productCode ?? `${line.line}` : "";
  const n = (v: number | null | undefined, digits = 3) => formatNumber(v ?? 0, digits);
  const day = (v: string | null | undefined) => formatDate(v ?? "");
  const tellBy = d.validTo && d.noticeDays != null ? new Date(Date.parse(d.validTo) - d.noticeDays * 86_400_000).toISOString().slice(0, 10) : null;
  const pct = line?.lastPrice && line.unitPrice ? formatNumber(((line.unitPrice - line.lastPrice) * 100) / line.lastPrice, 1) : "";
  const count = Number(check.message.match(/^\d+/)?.[0] ?? 1);
  switch (check.code) {
    case "VENDOR": return d.vendorName ? `لا يوجد مورد اشتريت منه باسم ${d.vendorName}، أو يوجد أكثر من مورد بهذا الاسم؛ اختر المورد.` : "تعذّرت قراءة المورد؛ اختر المورد.";
    case "DATES": return d.validFrom && d.validTo ? `آخر يوم (${day(d.validTo)}) قبل أول يوم (${day(d.validFrom)})؛ تحقق من التواريخ.` : "أول يوم أو آخر يوم في العقد غير مذكور؛ أدخله.";
    case "ENDED": return `انتهى العقد في ${day(d.validTo)}؛ لا يمكن اعتماد عقد منتهٍ. تأكد أنه ليس عقدًا قديمًا.`;
    case "ALREADY_TAKEN": return `عقد المورد ${d.vendorReference ?? ""} مسجل أصلًا كعقد أسعار ${check.message.match(/rate contract (\S+?)\.?$/)?.[1] ?? ""}.`;
    case "OVERLAPS": return `يوجد عقد أسعار آخر مع هذا المورد في المدة نفسها (${check.message.match(/Rate contract (\S+)/)?.[1] ?? ""}).`;
    case "PRODUCT": return `لا يطابق ${name} أي منتج اشتريته سابقًا؛ اختره.`;
    case "PRICE": return `${name} بلا سعر؛ أدخله.`;
    case "QUANTITY": return `${name} بلا أقصى كمية في العقد؛ أدخل أقصى ما تتوقع طلبه.`;
    case "DEARER": return `${name}: ${n(line?.unitPrice)} أعلى بنسبة ${pct}% من آخر سعر دفعته (${n(line?.lastPrice)}${line?.lastPriceDate ? ` في ${day(line.lastPriceDate)}` : ""}).`;
    case "OTHER_CONTRACT": return `${name} بسعر ${n(line?.contractPrice)} في عقد الأسعار ${line?.contractNumber ?? ""}.`;
    case "TWICE": return `${name} مكرر في العقد؛ للمنتج سعر واحد في العقد. أبقِ سطرًا واحدًا.`;
    case "NO_LINES": return "لم تُعثر على منتجات بأسعار في العقد؛ أضفها.";
    case "PRODUCTS": return count === 1 ? "منتج واحد غير موجود بين ما اشتريته؛ اختره." : `${formatNumber(count)} منتجات غير موجودة بين ما اشتريته؛ اخترها.`;
    case "MAX_VALUE": return `العقد بحد أقصى ${n(d.maxValue)}${p.currency ? ` ${p.currency}` : ""} إجمالًا.`;
    case "PENALTIES": return d.penalties.length === 1 ? "في العقد غرامة واحدة؛ تُضاف إلى الملاحظات." : `في العقد ${formatNumber(d.penalties.length)} غرامات؛ تُضاف إلى الملاحظات.`;
    case "RENEWS": return `يتجدد العقد تلقائيًا ما لم يُبلَّغ المورد${d.noticeDays != null ? ` قبل ${formatNumber(d.noticeDays)} يومًا من انتهائه` : ""}.`;
    case "NOTICE": return check.level === "WARN"
      ? `كان يجب إبلاغ المورد بحلول ${day(tellBy)} (إشعار ${formatNumber(d.noticeDays ?? 0)} يومًا)؛ مضى ذلك اليوم.`
      : `يجب إبلاغ المورد بحلول ${day(tellBy)} (إشعار ${formatNumber(d.noticeDays ?? 0)} يومًا). يصل تذكير قبل ${formatNumber(Math.max(30, (d.noticeDays ?? 0) + 14))} يومًا من آخر يوم.`;
    default: return null;
  }
}

const LEVEL = {
  BLOCK: { box: "text-rose-700", icon: NoSymbolIcon },
  WARN: { box: "text-amber-700", icon: ExclamationTriangleIcon },
  INFO: { box: "text-slate-500", icon: InformationCircleIcon },
} as const;

export default function ContractReaderDialog({ isOpen, onClose, onUse }: {
  isOpen: boolean;
  onClose: () => void;
  onUse: (reading: ContractReading) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<ContractReading | null>(null);

  useEffect(() => {
    if (!isOpen || status) return;
    axios.get<Status>(`${RATE_CONTRACT_BASE}/reading/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, [isOpen, status]);

  const read = async () => {
    if (!text.trim() && !file) return;
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      const { data } = await axios.post<ContractReading>(`${RATE_CONTRACT_BASE}/reading/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      setReading(data);
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      ToasterService.error(ct("The vendor's contract couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setReading(null);
    setText("");
    setFile(null);
  };
  const close = () => {
    reset();
    onClose();
  };
  const use = () => {
    if (!reading) return;
    onUse(reading);
    close();
  };

  const ready = status?.configured && status.enabled && !status.message;
  const doc = reading?.document;
  const proposal = reading?.checked.proposal;
  const checkText = (c: ContractCheck, line: ContractLineProposal | null) =>
    (language() === "ar" && reading ? contractCheckArabic(c, line, reading) ?? c.message : c.message);
  const money = (v: number | null) => (v == null ? "—" : formatNumber(v, 3));
  const checkList = (list: ContractCheck[], line: ContractLineProposal | null) => list.map((c) => {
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
      title={ct("Read a vendor's contract")}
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
                    ? ct("{used} of {limit} AI uses this month.", { used: status.usedThisMonth, limit: status.monthlyLimit })
                    : ct("{used} AI uses this month.", { used: status.usedThisMonth })
                  : t(status.message ?? "AI reading isn't available.")}
              </div>
            )}

            {!reading && (
              <>
                <p className="text-sm text-slate-600 dark:text-gray-300">{ct("Upload the vendor's contract or price agreement, or paste its text. Claude (Anthropic's AI) reads the vendor, dates, prices, notice and penalties; the vendor and products are matched to those you bought, and each price is compared with what you last paid. Nothing is saved: the contract form is filled for you to check and save.")}</p>
                <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {ct("The vendor's contract")}
                  <textarea className={`${INPUT} mt-1 min-h-[8rem]`} dir="auto" maxLength={40000} value={text} placeholder={ct("Paste the contract or its price schedule here")}
                    onChange={(e) => setText(e.target.value)} />
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-200 px-4 py-3 text-center text-sm text-slate-500"
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }}>
                  <ArrowUpTrayIcon className="h-5 w-5" />
                  <span>{file ? file.name : ct("Drop the PDF or photo here, or choose a file")}</span>
                  <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setFile(f); }} />
                </label>
                {file && (
                  <button type="button" className="flex items-center gap-1 text-xs text-slate-500 underline decoration-dotted" onClick={() => setFile(null)}>
                    <XMarkIcon className="h-3 w-3" />{file.name}
                  </button>
                )}
                <p className="text-xs text-slate-400">{ct("The words and file are sent to Anthropic to be read and aren't kept in MyTrade.")}</p>
              </>
            )}

            {reading && doc && proposal && (
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-slate-200 px-3 py-2 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-slate-500">{ct("Vendor")}</dt>
                    <dd dir="auto">{proposal.vendor?.name ?? doc.vendorName ?? "—"}{!proposal.vendor && <span className="block text-xs text-amber-700">{ct("Not found: choose it")}</span>}</dd>
                  </div>
                  <div><dt className="text-xs text-slate-500">{ct("Vendor's contract no.")}</dt><dd dir="auto">{doc.vendorReference ?? "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{ct("Dates")}</dt><dd>{doc.validFrom ? formatDate(doc.validFrom) : "—"} – {doc.validTo ? formatDate(doc.validTo) : "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{ct("Currency")}</dt><dd>{proposal.currency ?? "—"}</dd></div>
                  <div><dt className="text-xs text-slate-500">{ct("Payment terms")}</dt><dd dir="auto">{doc.paymentTerms ?? "—"}</dd></div>
                  <div>
                    <dt className="text-xs text-slate-500">{ct("Notice")}</dt>
                    <dd>{doc.noticeDays != null ? ct("{n} days before the last day", { n: formatNumber(doc.noticeDays) }) : "—"}
                      {doc.autoRenews && <span className="block text-xs text-amber-700">{ct("Renews by itself")}</span>}</dd>
                  </div>
                </dl>

                {reading.checked.checks.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">{checkList(reading.checked.checks, null)}</ul>
                )}

                {doc.penalties.length > 0 && (
                  <div className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                    <div className="mb-1 text-xs font-semibold text-slate-600">{ct("Penalties")}</div>
                    <ul className="space-y-0.5">
                      {doc.penalties.map((p, i) => <li key={i}><span className="text-xs text-slate-500">{ct(PENALTY[p.kind] ?? "Other")}:</span> <bdi>{p.text}</bdi></li>)}
                    </ul>
                  </div>
                )}

                {proposal.lines.length > 0 && (
                  <table className="w-full text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-2 py-1.5 text-start">{ct("On the contract")}</th>
                        <th className="px-2 py-1.5 text-start">{ct("Product")}</th>
                        <th className="px-2 py-1.5 text-end">{ct("Most to order")}</th>
                        <th className="px-2 py-1.5 text-end">{ct("Agreed price")}</th>
                        <th className="px-2 py-1.5 text-end">{ct("Last paid")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {proposal.lines.map((l) => (
                        <tr key={l.line} data-line={l.line} className="align-top">
                          <td className="px-2 py-1.5" dir="auto">{[l.productCode, l.description].filter(Boolean).join(" · ") || "—"}</td>
                          <td className="px-2 py-1.5">
                            {l.productName ?? <span className="text-amber-700">{ct("Choose it in the form")}</span>}
                            {l.checks.length > 0 && <ul className="mt-1 space-y-0.5 text-xs">{checkList(l.checks, l)}</ul>}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-end">{l.quantity == null ? "—" : <bdi>{`${formatNumber(l.quantity, 3)}${l.unit ? ` ${l.unit}` : ""}`}</bdi>}</td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-end">{money(l.unitPrice)}</td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-end text-slate-500">{money(l.lastPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {reading.unreadable.length > 0 && (
                  <p className="text-xs text-amber-700">{ct("Couldn't be read: {fields}", {
                    fields: reading.unreadable.map((f) => (language() === "ar" ? FIELDS[f] ?? f : f)).join(language() === "ar" ? "، " : ", "),
                  })}</p>
                )}
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            {reading ? (
              <>
                <button type="button" onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">{ct("Start again")}</button>
                <button type="button" onClick={use} className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700">{ct("Fill the contract form")}</button>
              </>
            ) : (
              <button type="button" onClick={read} disabled={busy || !ready || (!text.trim() && !file)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? ct("Reading…") : ct("Read it")}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
