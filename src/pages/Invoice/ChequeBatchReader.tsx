// Cheque reading (bank.cheque-reading): photos or PDFs of several cheques, usually a customer's set of post-dated
// cheques, read with AI (invoice-service) and checked without AI: amount in words against figures, payee, signed,
// date, already recorded, read twice. The person corrects a line, chooses the customer and ticks; one receipt is
// recorded per ticked cheque through the usual receipt endpoint (dated after the payment date: a post-dated cheque in hand).
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { ArrowUpTrayIcon, CheckCircleIcon, ExclamationTriangleIcon, SparklesIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { INVOICE_API, Invoice, apiError, dateLabel, isOpenInvoice, money, todayInput } from "./invoiceShared";
import { defaultBankAccountId, useBankAccounts } from "./bankShared";
import BankAccountField from "./BankAccountField";
import { companyCurrency } from "../../company/format";
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Read cheques": "قراءة الشيكات",
  "Upload photos or PDFs of the cheques: several on one page, or one per photo. Claude (Anthropic's AI) reads each cheque's number, date, bank, amount, payee and drawer; then each is checked here: the amount in words against the figures, the payee is your company, signed, not stale, not recorded already. Nothing is saved until you record the ticked cheques.":
    "ارفع صورًا أو ملفات PDF للشيكات: عدة شيكات في صفحة واحدة أو شيك في كل صورة. يقرأ Claude (الذكاء الاصطناعي من Anthropic) رقم كل شيك وتاريخه والبنك والمبلغ والمستفيد والساحب، ثم يُفحص كل شيك هنا: المبلغ كتابةً مقابل الأرقام، وأن المستفيد شركتك، وأنه موقّع وغير منتهي الصلاحية وغير مسجّل من قبل. لا يُحفظ شيء حتى تسجّل الشيكات المحددة.",
  "Drop photos or PDFs here, or choose files": "أفلت الصور أو ملفات PDF هنا، أو اختر ملفات",
  "Up to {n} files, 10 MB each. Each file is one AI use.": "حتى {n} ملفات، 10 ميغابايت لكل ملف. كل ملف استخدام واحد للذكاء الاصطناعي.",
  "Customer (if all are from one)": "العميل (إن كانت كلها من عميل واحد)",
  "Find each from the drawer": "يُعرف كل شيك من الساحب",
  "Read the cheques": "اقرأ الشيكات",
  "Reading {name} ({n} of {total})…": "جارٍ قراءة {name} ({n} من {total})…",
  "Checking…": "جارٍ الفحص…",
  "The files are sent to Anthropic to be read and aren't kept in MyTrade.": "تُرسل الملفات إلى Anthropic لقراءتها ولا تُحفظ في MyTrade.",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{name} couldn't be read": "تعذّرت قراءة {name}",
  "The cheques couldn't be checked": "تعذّر فحص الشيكات",
  "No cheques were found.": "لم يُعثر على شيكات.",
  "Cheque no.": "رقم الشيك",
  "Cheque date": "تاريخ الشيك",
  "Bank": "البنك",
  "Amount": "المبلغ",
  "Customer": "العميل",
  "Checks": "الفحوص",
  "Choose the customer": "اختر العميل",
  "Post-dated": "مؤجل",
  "Recorded as {n}": "سُجّل برقم {n}",
  "Received on": "تاريخ الاستلام",
  "Deposit into": "الإيداع في",
  "Put each cheque on the customer's oldest open invoices": "خصّص كل شيك لأقدم فواتير العميل المفتوحة",
  "Otherwise each cheque is kept as the customer's credit, to apply later.": "وإلا يُحفظ كل شيك رصيدًا دائنًا للعميل لتطبيقه لاحقًا.",
  "{n} ticked": "{n} محدد",
  "Start again": "البدء من جديد",
  "Record {n} receipts": "تسجيل {n} سندات قبض",
  "Recording…": "جارٍ التسجيل…",
  "Each ticked cheque needs a customer, a number and an amount.": "يحتاج كل شيك محدد إلى عميل ورقم ومبلغ.",
  "{n} receipts recorded": "سُجّل {n} سندات قبض",
  "{n} cheques couldn't be recorded: see the lines in red.": "تعذّر تسجيل {n} شيكات: راجع الأسطر باللون الأحمر.",
  "{name}'s open invoices couldn't be read: their cheques are kept as credit.": "تعذّرت قراءة فواتير {name} المفتوحة: تُحفظ شيكاته رصيدًا دائنًا.",
  "Cheque {number} read with AI from {source}": "الشيك {number} مقروء بالذكاء الاصطناعي من {source}",
  "drawn by {name}": "الساحب {name}",
  "Not read": "لم تُقرأ",
  "Words": "كتابةً",
  "Payee": "المستفيد",
  "Drawer": "الساحب",
  "Close": "إغلاق",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** The button's label on Payment Receipts. */
export const readChequesLabel = () => qt("Read cheques");

const API = `${INVOICE_API}/receipts/cheques`;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
const MAX_FILES = 6;
// Reading, checking and the receipts' own messages: one summary toast instead
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Cheque {
  chequeNumber: string | null; chequeDate: string | null; bank: string | null; amount: number | null; amountInWords: number | null;
  amountWordsText: string | null; currency: string | null; payee: string | null; drawer: string | null; signed: string | null;
  corrected: boolean | null; customerId: number | null; source: string | null;
}
interface CustomerMatch { id: number; code: string | null; name: string | null; currency: string | null; matchedBy: string }
interface Check { code: string; level: "BLOCK" | "WARN" | "INFO"; message: string }
interface CheckedCheque { line: number; cheque: Cheque; customer: CustomerMatch | null; postDated: boolean; duplicateReceipt: string | null; checks: Check[]; ready: boolean }
interface Checked { cheques: CheckedCheque[]; readyTotals: Record<string, number>; companyName: string | null; staleAfterMonths: number; warnings: string[] }
interface Reading { source: string; checked: Checked; unreadable: string[]; warnings: string[]; usedThisMonth: number; monthlyLimit: number | null }
interface Outcome { receiptNumber?: string; error?: string }
interface ReceiptMade { receiptNumber: string }

const alnum = (s?: string | null) => (s ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
const round2 = (n: number) => Math.round(n * 100) / 100;

// The check in Arabic, from the cheque's own values; the server's English otherwise
const AR_CHECKS: Record<string, string> = {
  NO_AMOUNT: "تعذّرت قراءة المبلغ: أدخله.",
  WORDS_UNREAD: "تعذّرت قراءة المبلغ كتابةً: قارنه بالأرقام بنفسك.",
  WORDS_DIFFER: "كتابةً {words}، وبالأرقام {figures}: قد يرفضه البنك أو يصرف المبلغ المكتوب. اطلب من العميل شيكًا جديدًا.",
  NO_DATE: "تعذّرت قراءة تاريخ الشيك: أدخله. لا يُصرف شيك بلا تاريخ.",
  STALE: "مؤرخ في {date}، منذ أكثر من {months} أشهر: لن يصرفه البنك. اطلب من العميل شيكًا جديدًا.",
  FAR_AHEAD: "مؤرخ في {date}، بعد أكثر من سنة: تحقّق من السنة.",
  POST_DATED: "مؤجل إلى {date}: يُحفظ كشيك في اليد حتى ذلك الحين.",
  NO_NUMBER: "تعذّرت قراءة رقم الشيك: أدخله.",
  REPEATED: "الشيك {number} موجود أيضًا في السطر {first}: ربما قُرئ الشيك نفسه مرتين.",
  PAYEE_UNREAD: "تعذّرت قراءة اسم المستفيد: تحقّق أنه شركتك.",
  PAYEE_CASH: "محرر لـ«{payee}»: يمكن لأي حامل صرفه. احفظه بأمان أو اطلب شيكًا باسم شركتك.",
  PAYEE_OTHER: "محرر لـ«{payee}» وليس {company}: قد لا يودعه البنك في حسابك.",
  NOT_SIGNED: "غير موقّع: لن يصرفه البنك.",
  SIGNATURE_UNCLEAR: "تعذّر التحقق من التوقيع: افحصه.",
  CORRECTED: "فيه تصحيحات أو كتابة فوق الكتابة: كثيرًا ما ترفض البنوك الشيك المعدّل ما لم يُوقّع كل تعديل.",
  NO_CUSTOMER: "تعذّرت مطابقة الساحب بعميل: اختر العميل.",
  DUPLICATE: "سند القبض {receipt} يحمل الشيك {number} بالفعل: ربما سُجّل من قبل.",
  CURRENCY: "الشيك بعملة {currency}، والعميل {name} يُفوتر بعملة {theirs}.",
};

const LEVEL_TONE: Record<string, string> = {
  BLOCK: "text-rose-700 dark:text-rose-400",
  WARN: "text-amber-700 dark:text-amber-400",
  INFO: "text-cyan-700 dark:text-cyan-400",
};

export default function ChequeBatchReader({ isOpen, onClose, customers, onRecorded }: {
  isOpen: boolean;
  onClose: () => void;
  customers: { id: string; name: string }[];
  /** After receipts were recorded: the page reloads its list. */
  onRecorded: () => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [checked, setChecked] = useState<Checked | null>(null);
  const [cheques, setCheques] = useState<Cheque[]>([]);
  const [ticked, setTicked] = useState<Record<number, boolean>>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [unreadable, setUnreadable] = useState<string[]>([]);
  const [paymentDate, setPaymentDate] = useState(todayInput());
  const [bankAccountId, setBankAccountId] = useState("");
  const [allocate, setAllocate] = useState(true);
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});
  const batch = useRef("");
  const bankAccounts = useBankAccounts();

  useEffect(() => {
    if (!isOpen || status) return;
    axios.get<Status>(`${API}/status`, QUIET).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, [isOpen, status]);

  useEffect(() => {
    if (bankAccounts && !bankAccountId) setBankAccountId(defaultBankAccountId(bankAccounts, "CHEQUE"));
  }, [bankAccounts, bankAccountId]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((current) => [...current, ...Array.from(list)].slice(0, MAX_FILES));
  };

  // A new check: lines whose readiness changed are ticked or unticked by it; the rest keep the person's choice
  const applyChecked = (next: Checked, before: Checked | null) => {
    setChecked(next);
    setCheques(next.cheques.map((c) => c.cheque));
    setTicked((current) => {
      const out: Record<number, boolean> = {};
      next.cheques.forEach((c) => {
        const was = before?.cheques.find((b) => b.line === c.line);
        out[c.line] = outcomes[c.line]?.receiptNumber ? false : was && was.ready === c.ready ? current[c.line] ?? c.ready : c.ready;
      });
      return out;
    });
  };

  const check = async (list: Cheque[], before: Checked | null) => {
    try {
      const { data } = await axios.post<Checked>(`${API}/check`, { customerId: customerId ? Number(customerId) : null, cheques: list }, QUIET);
      applyChecked(data, before);
    } catch (err) {
      ToasterService.error(qt("The cheques couldn't be checked"), apiError(err, t("Please try again.")));
    }
  };

  const read = async () => {
    if (!files.length) return;
    setBusy(true);
    batch.current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const all: Cheque[] = [];
    const notes: string[] = [];
    const missing: string[] = [];
    let anyRead = false;
    for (let i = 0; i < files.length; i++) {
      setProgress(qt("Reading {name} ({n} of {total})…", { name: files[i].name, n: i + 1, total: files.length }));
      try {
        const body = new FormData();
        body.append("file", files[i]);
        if (customerId) body.append("customerId", customerId);
        const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
        anyRead = true;
        all.push(...data.checked.cheques.map((c) => c.cheque));
        notes.push(...data.warnings);
        missing.push(...data.unreadable.map((u) => (files.length > 1 ? `${data.source} · ${u}` : u)));
        setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
      } catch (err) {
        ToasterService.error(qt("{name} couldn't be read", { name: files[i].name }), apiError(err, t("Please try again.")));
      }
    }
    setWarnings(notes);
    setUnreadable(missing);
    setOutcomes({});
    if (all.length) {
      // All files together: a cheque photographed twice shows as read twice
      setProgress(qt("Checking…"));
      await check(all, null);
    } else if (anyRead) {
      setChecked({ cheques: [], readyTotals: {}, companyName: null, staleAfterMonths: 6, warnings: [] });
      setCheques([]);
    }
    setProgress("");
    setBusy(false);
  };

  const setField = (line: number, patch: Partial<Cheque>) =>
    setCheques((current) => current.map((c, i) => (i === line - 1 ? { ...c, ...patch } : c)));

  // After a field is left or a customer chosen: checked again, no AI
  const recheck = (list: Cheque[] = cheques) => check(list, checked);

  const chooseCustomer = (line: number, value: string) => {
    const next = cheques.map((c, i) => (i === line - 1 ? { ...c, customerId: value ? Number(value) : null } : c));
    setCheques(next);
    recheck(next);
  };

  const rows = checked?.cheques ?? [];
  const customerOf = (row: CheckedCheque) => cheques[row.line - 1]?.customerId ?? row.customer?.id ?? null;
  const nameOf = (id: number | null, row?: CheckedCheque) =>
    id == null ? "" : customers.find((c) => c.id === String(id))?.name ?? (row?.customer?.id === id ? row.customer.name ?? `#${id}` : `#${id}`);
  const chosen = rows.filter((r) => ticked[r.line] && !outcomes[r.line]?.receiptNumber);
  const totals: Record<string, number> = {};
  chosen.forEach((r) => {
    const c = cheques[r.line - 1];
    const cur = c?.currency || r.customer?.currency || companyCurrency();
    totals[cur] = round2((totals[cur] ?? 0) + (Number(c?.amount) || 0));
  });

  const checkText = (k: Check, row: CheckedCheque) => {
    const ar = language() === "ar" ? AR_CHECKS[k.code] : undefined;
    if (!ar) return k.message;
    const c = row.cheque;
    const first = rows.find((r) => r.line < row.line && alnum(r.cheque.chequeNumber) === alnum(c.chequeNumber))?.line;
    const vars: Record<string, string | number> = {
      words: c.amountInWords != null ? money(c.amountInWords) : "—",
      figures: c.amount != null ? money(c.amount) : "—",
      date: dateLabel(c.chequeDate),
      months: checked?.staleAfterMonths ?? 6,
      number: c.chequeNumber ?? "",
      first: first ?? "—",
      payee: c.payee ?? "",
      company: checked?.companyName ?? "شركتك",
      receipt: row.duplicateReceipt ?? "",
      currency: c.currency ?? "",
      name: row.customer?.name ?? "",
      theirs: row.customer?.currency ?? "",
    };
    return ar.replace(/\{(\w+)\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
  };

  // Oldest due first, cheque by cheque in date order, one currency per receipt; what is left stays as credit
  const allocationsFor = async (list: CheckedCheque[]) => {
    const out: Record<number, { invoiceId: number; allocatedAmount: number; currency: string | null }[]> = {};
    if (!allocate) return out;
    const byCustomer = new Map<number, CheckedCheque[]>();
    list.forEach((r) => {
      const id = customerOf(r);
      if (id != null) byCustomer.set(id, [...(byCustomer.get(id) ?? []), r]);
    });
    for (const [id, theirs] of byCustomer) {
      let open: Invoice[];
      try {
        const res = await axios.get<Invoice[]>(`${INVOICE_API}/invoices/outstanding`, { ...QUIET, params: { customerId: id } });
        open = (Array.isArray(res.data) ? res.data : [])
          .filter((invoice) => isOpenInvoice(invoice.status) && Number(invoice.balanceAmount || 0) > 0)
          .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
      } catch {
        ToasterService.error(qt("{name}'s open invoices couldn't be read: their cheques are kept as credit.", { name: nameOf(id, theirs[0]) }));
        continue;
      }
      const left = new Map(open.map((invoice) => [invoice.id, Number(invoice.balanceAmount || 0)]));
      const inOrder = [...theirs].sort((a, b) => String(cheques[a.line - 1]?.chequeDate).localeCompare(String(cheques[b.line - 1]?.chequeDate)) || a.line - b.line);
      for (const r of inOrder) {
        const c = cheques[r.line - 1];
        let rest = Number(c.amount) || 0;
        let currency: string | null = c.currency ? c.currency.toUpperCase() : null;
        const lines: { invoiceId: number; allocatedAmount: number; currency: string | null }[] = [];
        for (const invoice of open) {
          const theirsIn = invoice.currencyCode ? invoice.currencyCode.toUpperCase() : null;
          if (currency && theirsIn && theirsIn !== currency) continue;
          const take = round2(Math.min(rest, left.get(invoice.id) ?? 0));
          if (take <= 0) continue;
          lines.push({ invoiceId: invoice.id, allocatedAmount: take, currency: theirsIn });
          left.set(invoice.id, round2((left.get(invoice.id) ?? 0) - take));
          rest = round2(rest - take);
          currency = currency ?? theirsIn;
          if (rest <= 0) break;
        }
        out[r.line] = lines;
      }
    }
    return out;
  };

  const record = async () => {
    if (!chosen.length) return;
    const incomplete = chosen.find((r) => {
      const c = cheques[r.line - 1];
      return customerOf(r) == null || !(Number(c?.amount) > 0) || !alnum(c?.chequeNumber);
    });
    if (incomplete) {
      ToasterService.error(qt("Each ticked cheque needs a customer, a number and an amount."));
      return;
    }
    setBusy(true);
    const allocations = await allocationsFor(chosen);
    const results: Record<number, Outcome> = { ...outcomes };
    let made = 0;
    let failed = 0;
    for (const r of chosen) {
      const c = cheques[r.line - 1];
      const lines = allocations[r.line] ?? [];
      const currency = (lines.find((l) => l.currency)?.currency ?? c.currency ?? r.customer?.currency ?? companyCurrency()).toUpperCase();
      const notes = [
        qt("Cheque {number} read with AI from {source}", { number: c.chequeNumber ?? "", source: c.source ?? "" }),
        c.drawer ? qt("drawn by {name}", { name: c.drawer }) : null,
      ].filter(Boolean).join(" · ");
      try {
        const { data } = await axios.post<ReceiptMade>(`${INVOICE_API}/receipts`, {
          customerId: customerOf(r),
          paymentDate: paymentDate || null,
          totalAmountReceived: round2(Number(c.amount)),
          paymentMethod: "CHEQUE",
          bankAccountId: bankAccountId ? Number(bankAccountId) : null,
          currency,
          referenceNumber: (c.chequeNumber ?? "").trim(),
          chequeDate: c.chequeDate || null,
          chequeBank: c.bank?.trim() || null,
          notes: notes.slice(0, 500),
          // The same cheque sent again (a lost answer) is the same receipt
          clientReference: `chq-${batch.current}-${r.line}`,
          allocations: lines.map((l) => ({ invoiceId: l.invoiceId, allocatedAmount: l.allocatedAmount })),
        }, QUIET);
        results[r.line] = { receiptNumber: data.receiptNumber };
        made++;
      } catch (err) {
        results[r.line] = { error: apiError(err, t("Please try again.")) };
        failed++;
      }
    }
    setOutcomes(results);
    setTicked((current) => {
      const out = { ...current };
      Object.entries(results).forEach(([line, o]) => { if (o.receiptNumber) out[Number(line)] = false; });
      return out;
    });
    setBusy(false);
    if (made) {
      ToasterService.success(qt("{n} receipts recorded", { n: made }));
      onRecorded();
    }
    if (failed) ToasterService.error(qt("{n} cheques couldn't be recorded: see the lines in red.", { n: failed }));
  };

  const reset = () => {
    setChecked(null);
    setCheques([]);
    setTicked({});
    setFiles([]);
    setWarnings([]);
    setUnreadable([]);
    setOutcomes({});
    setCustomerId("");
  };
  const close = () => {
    reset();
    onClose();
  };

  const ready = status?.configured && status.enabled && !status.message;
  const allNotes = [...warnings, ...(checked?.warnings ?? [])];
  const allDone = rows.length > 0 && rows.every((r) => outcomes[r.line]?.receiptNumber);

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={qt("Read cheques")}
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

            {!checked && (
              <>
                <p className="text-sm text-slate-600 dark:text-gray-300">{qt("Upload photos or PDFs of the cheques: several on one page, or one per photo. Claude (Anthropic's AI) reads each cheque's number, date, bank, amount, payee and drawer; then each is checked here: the amount in words against the figures, the payee is your company, signed, not stale, not recorded already. Nothing is saved until you record the ticked cheques.")}</p>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500"
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
                  <ArrowUpTrayIcon className="h-5 w-5" />
                  <span>{qt("Drop photos or PDFs here, or choose files")}</span>
                  <span className="text-xs text-slate-400">{qt("Up to {n} files, 10 MB each. Each file is one AI use.", { n: MAX_FILES })}</span>
                  <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                </label>
                {files.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {files.map((f, i) => (
                      <button key={`${f.name}-${i}`} type="button" className="flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-600"
                        onClick={() => setFiles((current) => current.filter((_, j) => j !== i))} disabled={busy}>
                        <XMarkIcon className="h-3 w-3" />{f.name}
                      </button>
                    ))}
                  </div>
                )}
                <label className="block max-w-md text-xs font-semibold text-slate-600 dark:text-gray-300">
                  {qt("Customer (if all are from one)")}
                  <select className={`${INPUT} mt-1 py-2`} value={customerId} onChange={(e) => setCustomerId(e.target.value)} disabled={busy}>
                    <option value="">{qt("Find each from the drawer")}</option>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                {progress && <p className="text-sm text-cyan-700">{progress}</p>}
                <p className="text-xs text-slate-400">{qt("The files are sent to Anthropic to be read and aren't kept in MyTrade.")}</p>
              </>
            )}

            {checked && (
              <>
                {allNotes.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {allNotes.map((w, i) => <li key={`${i}-${w}`} className="flex gap-1.5"><ExclamationTriangleIcon className="mt-0.5 h-3.5 w-3.5 flex-none" /><span dir="auto">{qt(w)}</span></li>)}
                  </ul>
                )}
                {rows.length === 0 ? (
                  <p className="text-sm text-slate-500">{qt("No cheques were found.")}</p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                        {qt("Received on")}
                        <input type="date" className={`${INPUT} mt-1 py-2`} value={paymentDate} max={todayInput()} onChange={(e) => setPaymentDate(e.target.value)} />
                      </label>
                      <div className="min-w-[16rem]">
                        <BankAccountField accounts={bankAccounts} label={qt("Deposit into")} value={bankAccountId} onChange={setBankAccountId} />
                      </div>
                      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
                        <input type="checkbox" className="mt-1" checked={allocate} onChange={(e) => setAllocate(e.target.checked)} />
                        <span>{qt("Put each cheque on the customer's oldest open invoices")}
                          <span className="block text-xs text-slate-400">{qt("Otherwise each cheque is kept as the customer's credit, to apply later.")}</span>
                        </span>
                      </label>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm" data-cheques>
                        <thead className="text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="w-8 px-2 py-1.5" />
                            <th className="w-8 px-2 py-1.5 text-start">#</th>
                            <th className="w-28 px-2 py-1.5 text-start">{qt("Cheque no.")}</th>
                            <th className="w-36 px-2 py-1.5 text-start">{qt("Cheque date")}</th>
                            <th className="w-36 px-2 py-1.5 text-start">{qt("Bank")}</th>
                            <th className="w-32 px-2 py-1.5 text-end">{qt("Amount")}</th>
                            <th className="w-48 px-2 py-1.5 text-start">{qt("Customer")}</th>
                            <th className="px-2 py-1.5 text-start">{qt("Checks")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 align-top dark:divide-gray-800">
                          {rows.map((r) => {
                            const c = cheques[r.line - 1] ?? r.cheque;
                            const done = outcomes[r.line]?.receiptNumber;
                            const error = outcomes[r.line]?.error;
                            const customer = customerOf(r);
                            return (
                              <tr key={r.line} data-line={r.line} data-ready={r.ready} className={done ? "bg-emerald-50/60 dark:bg-emerald-900/10" : error ? "bg-rose-50/60 dark:bg-rose-900/10" : ""}>
                                <td className="px-2 py-1.5">
                                  {done ? <CheckCircleIcon className="h-5 w-5 text-emerald-600" /> : (
                                    <input type="checkbox" aria-label={`${qt("Cheque no.")} ${c.chequeNumber ?? r.line}`} checked={!!ticked[r.line]} disabled={busy}
                                      onChange={(e) => setTicked((current) => ({ ...current, [r.line]: e.target.checked }))} />
                                  )}
                                </td>
                                <td className="px-2 py-1.5 text-slate-500">{r.line}</td>
                                <td className="px-2 py-1.5">
                                  <input className={INPUT} value={c.chequeNumber ?? ""} disabled={!!done || busy} aria-label={qt("Cheque no.")}
                                    onChange={(e) => setField(r.line, { chequeNumber: e.target.value })} onBlur={() => recheck()} />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input type="date" className={INPUT} value={c.chequeDate ?? ""} disabled={!!done || busy} aria-label={qt("Cheque date")}
                                    onChange={(e) => setField(r.line, { chequeDate: e.target.value || null })} onBlur={() => recheck()} />
                                  {r.postDated && <span className="mt-0.5 inline-block rounded-full bg-cyan-50 px-1.5 text-[11px] font-medium text-cyan-700">{qt("Post-dated")}</span>}
                                </td>
                                <td className="px-2 py-1.5">
                                  <input className={INPUT} dir="auto" value={c.bank ?? ""} disabled={!!done || busy} aria-label={qt("Bank")}
                                    onChange={(e) => setField(r.line, { bank: e.target.value })} onBlur={() => recheck()} />
                                </td>
                                <td className="px-2 py-1.5 text-end">
                                  <input type="number" min={0} step="0.01" className={`${INPUT} text-right`} value={c.amount ?? ""} disabled={!!done || busy} aria-label={qt("Amount")}
                                    onChange={(e) => setField(r.line, { amount: e.target.value === "" ? null : Number(e.target.value) })} onBlur={() => recheck()} />
                                  <span className="text-[11px] text-slate-400">{c.currency ?? r.customer?.currency ?? companyCurrency()}</span>
                                  {c.amountWordsText && <span className="block text-[11px] text-slate-400" dir="auto" title={c.amountWordsText}>{qt("Words")}: {c.amountInWords != null ? money(c.amountInWords) : qt("Not read")}</span>}
                                </td>
                                <td className="px-2 py-1.5">
                                  <select className={`${INPUT} ${customer == null ? "border-amber-400" : ""}`} value={customer != null ? String(customer) : ""} disabled={!!done || busy}
                                    aria-label={qt("Customer")} onChange={(e) => chooseCustomer(r.line, e.target.value)}>
                                    <option value="">{qt("Choose the customer")}</option>
                                    {customer != null && !customers.some((x) => x.id === String(customer)) && <option value={String(customer)}>{nameOf(customer, r)}</option>}
                                    {customers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                                  </select>
                                  {c.drawer && <span className="block text-[11px] text-slate-400" dir="auto">{qt("Drawer")}: {c.drawer}</span>}
                                  {c.payee && <span className="block text-[11px] text-slate-400" dir="auto">{qt("Payee")}: {c.payee}</span>}
                                </td>
                                <td className="px-2 py-1.5 text-xs">
                                  {done ? <span className="font-medium text-emerald-700">{qt("Recorded as {n}", { n: done })}</span> : (
                                    <ul className="space-y-0.5">
                                      {error && <li className="font-medium text-rose-700">{error}</li>}
                                      {r.checks.map((k) => <li key={k.code} data-check={k.code} className={LEVEL_TONE[k.level] ?? ""} dir="auto">{checkText(k, r)}</li>)}
                                    </ul>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {unreadable.length > 0 && <p className="text-xs text-slate-400">{qt("Not read")}: {unreadable.join(" · ")}</p>}
                  </>
                )}
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            {checked ? (
              <>
                {chosen.length > 0 && (
                  <span className="me-auto text-sm text-slate-500">
                    {qt("{n} ticked", { n: chosen.length })} · <strong className="text-slate-800 dark:text-white">{Object.entries(totals).map(([cur, sum]) => money(sum, cur)).join(" + ")}</strong>
                  </span>
                )}
                <button type="button" onClick={reset} disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">{qt("Start again")}</button>
                {allDone ? (
                  <button type="button" onClick={close} className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700">{qt("Close")}</button>
                ) : rows.length > 0 && (
                  <button type="button" onClick={record} disabled={busy || chosen.length === 0}
                    className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                    {busy ? qt("Recording…") : qt("Record {n} receipts", { n: chosen.length })}
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={read} disabled={busy || !ready || files.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? progress || qt("Checking…") : qt("Read the cheques")}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
