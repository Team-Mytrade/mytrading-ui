// Receipt reading for expenses (ap.receipt-reading): photos or PDFs of receipts, usually a month's petty cash receipts
// laid side by side, read with AI (invoice-service) and checked without AI: recorded already as an expense or a bill,
// read twice, a closed month, not paid yet, another currency at the company's own rate. The person corrects a line and
// ticks; one expense is recorded per ticked receipt through the usual endpoint, so each posts like one typed in.
import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowUpTrayIcon, CheckCircleIcon, ExclamationTriangleIcon, SparklesIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { GeneralAccount, INVOICE_API, Option, PAYMENT_METHOD_OPTIONS, accountLabel, apiError, dateLabel, labelOf, money, todayInput } from "./invoiceShared";
import { BankAccount, defaultBankAccountId } from "./bankShared";
import BankAccountField from "./BankAccountField";
import { companyCurrency, moneyDecimals } from "../../company/format";
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "Read receipts": "قراءة الإيصالات",
  "Upload photos or PDFs of the receipts: several side by side, or one per photo. Claude (Anthropic's AI) reads each receipt's shop, date, amount and what was bought; then each is checked here: not recorded already, not read twice, in an open month, paid and not a bill. Nothing is saved until you record the ticked receipts.":
    "ارفع صورًا أو ملفات PDF للإيصالات: عدة إيصالات جنبًا إلى جنب أو إيصال في كل صورة. يقرأ Claude (الذكاء الاصطناعي من Anthropic) المتجر والتاريخ والمبلغ وما اشتُري في كل إيصال، ثم يُفحص كل إيصال هنا: غير مسجّل من قبل، ولم يُقرأ مرتين، وفي شهر مفتوح، ومدفوع وليس فاتورة مستحقة. لا يُحفظ شيء حتى تسجّل الإيصالات المحددة.",
  "Drop photos or PDFs here, or choose files": "أفلت الصور أو ملفات PDF هنا، أو اختر ملفات",
  "Up to {n} files, 10 MB each. Each file is one AI use.": "حتى {n} ملفات، 10 ميغابايت لكل ملف. كل ملف استخدام واحد للذكاء الاصطناعي.",
  "Read the receipts": "اقرأ الإيصالات",
  "Reading {name} ({n} of {total})…": "جارٍ قراءة {name} ({n} من {total})…",
  "Checking…": "جارٍ الفحص…",
  "The files are sent to Anthropic to be read and aren't kept in MyTrade: keep the paper receipts.": "تُرسل الملفات إلى Anthropic لقراءتها ولا تُحفظ في MyTrade: احتفظ بالإيصالات الورقية.",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "AI reading isn't available.": "القراءة بالذكاء الاصطناعي غير متاحة.",
  "AI reading isn't set up on this server yet: an administrator adds an Anthropic API key.": "لم تُفعَّل القراءة بالذكاء الاصطناعي على هذا الخادم بعد: يضيف المسؤول مفتاح Anthropic.",
  "{name} couldn't be read": "تعذّرت قراءة {name}",
  "The receipts couldn't be checked": "تعذّر فحص الإيصالات",
  "No receipts were found.": "لم يُعثر على إيصالات.",
  "Date": "التاريخ",
  "What it was for": "الغرض",
  "Category": "الفئة",
  "Ledger account": "حساب الأستاذ",
  "Purchases and expenses": "المشتريات والمصروفات",
  "Amount": "المبلغ",
  "Paid by": "طريقة الدفع",
  "Checks": "الفحوص",
  "Choose a category": "اختر الفئة",
  "As in {n} earlier entries like it": "كما في {n} بنود سابقة مشابهة",
  "Cash receipts paid from": "الإيصالات النقدية دُفعت من",
  "Other receipts paid from": "الإيصالات الأخرى دُفعت من",
  "Receipt no.": "رقم الإيصال",
  "Recorded as {n}": "سُجّل برقم {n}",
  "{n} ticked": "{n} محدد",
  "Start again": "البدء من جديد",
  "Record {n} expenses": "تسجيل {n} مصروفات",
  "Recording…": "جارٍ التسجيل…",
  "Each ticked receipt needs a date, what it was for, a category and an amount.": "يحتاج كل إيصال محدد إلى تاريخ وغرض وفئة ومبلغ.",
  "{n} expenses recorded": "سُجّل {n} مصروفات",
  "{n} receipts couldn't be recorded: see the lines in red.": "تعذّر تسجيل {n} إيصالات: راجع الأسطر باللون الأحمر.",
  "Not read": "لم تُقرأ",
  "Close": "إغلاق",
  "Your company's currency isn't known right now, so receipts in other currencies can't be told apart: check each amount.":
    "عملة شركتك غير معروفة الآن، فلا يمكن تمييز الإيصالات بعملات أخرى: تحقّق من كل مبلغ.",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** The button's label on Expenses & Revenue. */
export const readReceiptsLabel = () => qt("Read receipts");

const ENTRIES = `${INVOICE_API}/expenses-revenue`;
const API = `${ENTRIES}/receipts`;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
const MAX_FILES = 6;
// Reading, checking and the entries' own messages: one summary toast instead
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Receipt {
  kind: string; merchant: string | null; merchantTaxNumber: string | null; receiptNumber: string | null; receiptDate: string | null;
  currency: string | null; total: number | null; subtotal: number | null; tax: number | null; paidBy: string | null; altered: boolean | null;
  description: string | null; category: string | null; accountId: number | null; likeBefore: number | null;
  /** Only for a receipt in another currency: what the person typed, in the company's. */
  amount: number | null; source: string | null;
}
interface Check { code: string; level: "BLOCK" | "WARN" | "INFO"; message: string }
interface CheckedReceipt {
  line: number; receipt: Receipt; amount: number | null; rate: number | null; rateDate: string | null; duplicate: string | null; repeats: number | null;
  checks: Check[]; ready: boolean;
}
interface Checked { receipts: CheckedReceipt[]; companyCurrency: string | null; lockedUpTo: string | null; warnings: string[] }
interface Reading { source: string; checked: Checked; unreadable: string[]; warnings: string[]; usedThisMonth: number; monthlyLimit: number | null }
interface Outcome { referenceNumber?: string; error?: string }

// The check in Arabic, from the receipt's own values; the server's English otherwise
const AR_CHECKS: Record<string, string> = {
  NOT_PAID: "هذه فاتورة لم تُدفع بعد. أدخلها كفاتورة مورد لتبقى مستحقة حتى تدفعها.",
  REFUND: "هذا استرداد: عاد المال إليك. سجّله كإيراد أو خفّض المصروف الذي يخصه.",
  NOT_A_RECEIPT: "لا يبدو هذا إيصالًا.",
  CARD_SLIP: "قسيمة البطاقة فقط: اطلب الإيصال نفسه، ففيه ما اشتُري والضريبة.",
  NO_DATE: "تعذّرت قراءة التاريخ: أدخله.",
  FUTURE: "مؤرخ في {date} ولم يحن بعد: تحقّق من اليوم والشهر.",
  LOCKED: "الدفاتر مقفلة حتى {locked}: استخدم تاريخًا لاحقًا، أو اطلب من مسؤول المالية تعديل تاريخ الإقفال.",
  OLD: "مؤرخ في {date}، منذ أكثر من 90 يومًا: تحقّق من السنة ومن أنه لم يُصرف من قبل.",
  CONVERTED: "{total} بسعر {rate}. إن خُصم من بطاقتك أو نقدك مبلغ آخر بعملة {base} فاكتبه.",
  NO_RATE: "المبلغ {total} ولا يوجد سعر لعملة {currency} في ذلك اليوم: اكتب المبلغ بعملة {base} أو أضف السعر في أسعار الصرف.",
  NO_AMOUNT: "تعذّرت قراءة المبلغ: أدخله.",
  TOTAL_DIFFERS: "المبلغ قبل الضريبة {subtotal} والضريبة {tax} لا يساويان الإجمالي {total}: تحقّق من المبلغ.",
  ALTERED: "كُتب فوق شيء فيه أو عُدّل بخط اليد: قارن المبلغ والتاريخ بالإيصال.",
  NO_DESCRIPTION: "تعذّرت قراءة اسم المتجر: اكتب الغرض منه.",
  NO_CATEGORY: "اختر الفئة.",
  PAID_BY_UNKNOWN: "طريقة الدفع غير ظاهرة فيه: عُدّ نقدًا.",
  REPEATED: "مطابق للسطر {repeats}: ربما قُرئ مرتين.",
  RECORDED: "يبدو أن {duplicate} هو الإيصال نفسه.",
  SAME_AMOUNT: "البند {duplicate} بالمبلغ واليوم نفسيهما: تحقّق أنه ليس هذا الإيصال.",
  BILLED: "فاتورة المورد {duplicate} بالرقم والمبلغ نفسيهما: هي في الدفاتر بالفعل.",
  TAX: "فيه ضريبة قدرها {tax}. لا يمكن استردادها عبر بند مصروف: لاستردادها أدخله كفاتورة مورد.",
};

const LEVEL_TONE: Record<string, string> = {
  BLOCK: "text-rose-700 dark:text-rose-400",
  WARN: "text-amber-700 dark:text-amber-400",
  INFO: "text-cyan-700 dark:text-cyan-400",
};

export default function ExpenseReceiptReader({ isOpen, onClose, accounts, bankAccounts, categories, onRecorded }: {
  isOpen: boolean;
  onClose: () => void;
  accounts: GeneralAccount[];
  bankAccounts: BankAccount[] | null;
  categories: Option[];
  /** After expenses were recorded: the page reloads its list. */
  onRecorded: () => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [checked, setChecked] = useState<Checked | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [ticked, setTicked] = useState<Record<number, boolean>>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [unreadable, setUnreadable] = useState<string[]>([]);
  // null: the company's default for the method, until the person chooses
  const [cashFrom, setCashFrom] = useState<string | null>(null);
  const [otherFrom, setOtherFrom] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});

  useEffect(() => {
    if (!isOpen || status) return;
    axios.get<Status>(`${API}/status`, QUIET).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, [isOpen, status]);

  const cashAccount = cashFrom ?? defaultBankAccountId(bankAccounts ?? [], "CASH");
  const otherAccount = otherFrom ?? defaultBankAccountId(bankAccounts ?? [], "CARD");
  const paidBy = (r: Receipt) => r.paidBy ?? "CASH";

  const addFiles = (list: FileList | null) => {
    // Copied at once: the picker is emptied right after, and its list with it
    const picked = Array.from(list ?? []);
    if (picked.length) setFiles((current) => [...current, ...picked].slice(0, MAX_FILES));
  };

  // A new check: lines whose readiness changed are ticked or unticked by it; the rest keep the person's choice
  const applyChecked = (next: Checked, before: Checked | null, done: Record<number, Outcome>) => {
    setChecked(next);
    setReceipts(next.receipts.map((r) => r.receipt));
    setTicked((current) => {
      const out: Record<number, boolean> = {};
      next.receipts.forEach((r) => {
        const was = before?.receipts.find((b) => b.line === r.line);
        out[r.line] = done[r.line]?.referenceNumber ? false : was && was.ready === r.ready ? current[r.line] ?? r.ready : r.ready;
      });
      return out;
    });
  };

  const check = async (list: Receipt[], before: Checked | null, done: Record<number, Outcome> = outcomes) => {
    try {
      const { data } = await axios.post<Checked>(`${API}/check`, { receipts: list }, QUIET);
      applyChecked(data, before, done);
    } catch (err) {
      ToasterService.error(qt("The receipts couldn't be checked"), apiError(err, t("Please try again.")));
    }
  };

  const read = async () => {
    if (!files.length) return;
    setBusy(true);
    const all: Receipt[] = [];
    const notes: string[] = [];
    const missing: string[] = [];
    let anyRead = false;
    for (let i = 0; i < files.length; i++) {
      setProgress(qt("Reading {name} ({n} of {total})…", { name: files[i].name, n: i + 1, total: files.length }));
      try {
        const body = new FormData();
        body.append("file", files[i]);
        const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
        anyRead = true;
        all.push(...data.checked.receipts.map((r) => r.receipt));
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
      // All files together: a receipt photographed twice shows as read twice
      setProgress(qt("Checking…"));
      await check(all, null, {});
    } else if (anyRead) {
      setChecked({ receipts: [], companyCurrency: null, lockedUpTo: null, warnings: [] });
      setReceipts([]);
    }
    setProgress("");
    setBusy(false);
  };

  const patched = (line: number, patch: Partial<Receipt>) => receipts.map((r, i) => (i === line - 1 ? { ...r, ...patch } : r));
  const setField = (line: number, patch: Partial<Receipt>) => setReceipts(patched(line, patch));
  // After a field is left, or something chosen from a list: checked again, no AI
  const recheck = (list: Receipt[] = receipts) => check(list, checked);
  const choose = (line: number, patch: Partial<Receipt>) => {
    const next = patched(line, patch);
    setReceipts(next);
    void recheck(next);
  };

  const rows = checked?.receipts ?? [];
  const base = checked?.companyCurrency ?? companyCurrency();
  const isForeign = (r: Receipt) => !!r.currency && !!checked?.companyCurrency && r.currency !== checked.companyCurrency;
  // What would be recorded: the typed or read figure, or the receipt's total at the company's rate
  const amountOf = (row: CheckedReceipt) => {
    const r = receipts[row.line - 1] ?? row.receipt;
    return isForeign(r) ? r.amount ?? row.amount : r.total ?? (row.receipt.total == null ? row.amount : null);
  };
  const chosen = rows.filter((r) => ticked[r.line] && !outcomes[r.line]?.referenceNumber);
  const total = chosen.reduce((sum, r) => sum + (Number(amountOf(r)) || 0), 0);
  const step = 1 / 10 ** moneyDecimals(base);

  // Expense accounts when there are any, and the line's own
  const accountsFor = (r: Receipt) => {
    const usable = accounts.filter((a) => a.isActive !== false || a.id === r.accountId);
    const expense = usable.filter((a) => a.accountType === "EXPENSE" || a.id === r.accountId);
    return expense.length ? expense : usable;
  };

  const checkText = (k: Check, row: CheckedReceipt) => {
    const ar = language() === "ar" ? AR_CHECKS[k.code] : undefined;
    if (!ar) return k.message;
    const r = row.receipt;
    const vars: Record<string, string | number> = {
      date: dateLabel(r.receiptDate),
      locked: dateLabel(checked?.lockedUpTo),
      total: r.total != null ? money(r.total, r.currency ?? base) : "—",
      subtotal: r.subtotal != null ? money(r.subtotal, r.currency ?? base) : "—",
      tax: r.tax != null ? money(r.tax, r.currency ?? base) : "—",
      rate: row.rate ?? "—",
      currency: r.currency ?? "",
      base,
      repeats: row.repeats ?? "—",
      duplicate: row.duplicate ?? "",
    };
    return ar.replace(/\{(\w+)\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
  };

  const record = async () => {
    if (!chosen.length) return;
    const incomplete = chosen.find((row) => {
      const r = receipts[row.line - 1];
      return !r.receiptDate || !r.description?.trim() || !r.category || !(Number(amountOf(row)) > 0);
    });
    if (incomplete) {
      ToasterService.error(qt("Each ticked receipt needs a date, what it was for, a category and an amount."));
      return;
    }
    setBusy(true);
    const results: Record<number, Outcome> = { ...outcomes };
    let made = 0;
    let failed = 0;
    for (const row of chosen) {
      const r = receipts[row.line - 1];
      const from = paidBy(r) === "CASH" ? cashAccount : otherAccount;
      try {
        const { data } = await axios.post<{ referenceNumber?: string }>(ENTRIES, {
          revenueExpenseType: "EXPENSE",
          revenueExpenseCategory: r.category,
          description: r.description!.trim(),
          amount: Number(amountOf(row)),
          transactionDate: r.receiptDate,
          paymentMethod: paidBy(r),
          generalAccount: r.accountId ? { id: r.accountId } : null,
          bankAccountId: from ? Number(from) : null,
          // The person's default branch (BR-1)
          branchId: null,
          oneOff: false,
        }, QUIET);
        results[row.line] = { referenceNumber: data?.referenceNumber ?? "✓" };
        made++;
      } catch (err) {
        results[row.line] = { error: apiError(err, t("Please try again.")) };
        failed++;
      }
    }
    setOutcomes(results);
    setTicked((current) => {
      const out = { ...current };
      Object.entries(results).forEach(([line, o]) => { if (o.referenceNumber) out[Number(line)] = false; });
      return out;
    });
    // One whose answer got lost may be saved all the same: checked again, it then shows as recorded and isn't ticked
    if (failed) await check(receipts, checked, results);
    setBusy(false);
    if (made) {
      ToasterService.success(qt("{n} expenses recorded", { n: made }));
      onRecorded();
    }
    if (failed) ToasterService.error(qt("{n} receipts couldn't be recorded: see the lines in red.", { n: failed }));
  };

  const reset = () => {
    setChecked(null);
    setReceipts([]);
    setTicked({});
    setFiles([]);
    setWarnings([]);
    setUnreadable([]);
    setOutcomes({});
  };
  const close = () => {
    reset();
    onClose();
  };

  const ready = status?.configured && status.enabled && !status.message;
  const allNotes = [...warnings, ...(checked?.warnings ?? [])];
  const allDone = rows.length > 0 && rows.every((r) => outcomes[r.line]?.referenceNumber);

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={qt("Read receipts")}
      onClose={close}
      maxWidthClassName="max-w-7xl"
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
                  : qt(status.message ?? "AI reading isn't available.")}
              </div>
            )}

            {!checked && (
              <>
                <p className="text-sm text-slate-600 dark:text-gray-300">{qt("Upload photos or PDFs of the receipts: several side by side, or one per photo. Claude (Anthropic's AI) reads each receipt's shop, date, amount and what was bought; then each is checked here: not recorded already, not read twice, in an open month, paid and not a bill. Nothing is saved until you record the ticked receipts.")}</p>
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
                {progress && <p className="text-sm text-cyan-700">{progress}</p>}
                <p className="text-xs text-slate-400">{qt("The files are sent to Anthropic to be read and aren't kept in MyTrade: keep the paper receipts.")}</p>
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
                  <p className="text-sm text-slate-500">{qt("No receipts were found.")}</p>
                ) : (
                  <>
                    <div className="grid gap-3 empty:hidden sm:grid-cols-2 lg:max-w-3xl">
                      <BankAccountField accounts={bankAccounts} label={qt("Cash receipts paid from")} value={cashAccount} onChange={setCashFrom} />
                      <BankAccountField accounts={bankAccounts} label={qt("Other receipts paid from")} value={otherAccount} onChange={setOtherFrom} />
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[60rem] text-sm" data-receipts>
                        <thead className="text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="w-8 px-2 py-1.5" />
                            <th className="w-8 px-2 py-1.5 text-start">#</th>
                            <th className="w-36 px-2 py-1.5 text-start">{qt("Date")}</th>
                            <th className="w-64 px-2 py-1.5 text-start">{qt("What it was for")}</th>
                            <th className="w-56 px-2 py-1.5 text-start">{qt("Category")}</th>
                            <th className="w-32 px-2 py-1.5 text-end">{qt("Amount")}</th>
                            <th className="w-32 px-2 py-1.5 text-start">{qt("Paid by")}</th>
                            <th className="px-2 py-1.5 text-start">{qt("Checks")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 align-top dark:divide-gray-800">
                          {rows.map((row) => {
                            const r = receipts[row.line - 1] ?? row.receipt;
                            const done = outcomes[row.line]?.referenceNumber;
                            const error = outcomes[row.line]?.error;
                            const off = !!done || busy;
                            const foreign = isForeign(r);
                            return (
                              <tr key={row.line} data-line={row.line} data-ready={row.ready} className={done ? "bg-emerald-50/60 dark:bg-emerald-900/10" : error ? "bg-rose-50/60 dark:bg-rose-900/10" : ""}>
                                <td className="px-2 py-1.5">
                                  {done ? <CheckCircleIcon className="h-5 w-5 text-emerald-600" /> : (
                                    <input type="checkbox" aria-label={`${qt("Read receipts")} ${row.line}`} checked={!!ticked[row.line]} disabled={busy}
                                      onChange={(e) => setTicked((current) => ({ ...current, [row.line]: e.target.checked }))} />
                                  )}
                                </td>
                                <td className="px-2 py-1.5 text-slate-500">{row.line}</td>
                                <td className="px-2 py-1.5">
                                  <input type="date" className={INPUT} value={r.receiptDate ?? ""} max={todayInput()} disabled={off} aria-label={qt("Date")}
                                    onChange={(e) => setField(row.line, { receiptDate: e.target.value || null })} onBlur={() => recheck()} />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input className={INPUT} dir="auto" maxLength={240} value={r.description ?? ""} disabled={off} aria-label={qt("What it was for")}
                                    onChange={(e) => setField(row.line, { description: e.target.value })} onBlur={() => recheck()} />
                                  {r.receiptNumber && <span className="block text-[11px] text-slate-400">{qt("Receipt no.")} <bdi>{r.receiptNumber}</bdi></span>}
                                </td>
                                <td className="space-y-1 px-2 py-1.5">
                                  <select className={`${INPUT} pe-8 ${r.category ? "" : "border-amber-400"}`} value={r.category ?? ""} disabled={off} aria-label={qt("Category")}
                                    onChange={(e) => choose(row.line, { category: e.target.value || null, likeBefore: null })}>
                                    <option value="">{qt("Choose a category")}</option>
                                    {categories.map((c) => <option key={c.id} value={c.id}>{labelOf(c.id)}</option>)}
                                  </select>
                                  {accounts.length > 0 && (
                                    <select className={`${INPUT} pe-8`} value={r.accountId ?? ""} disabled={off} aria-label={qt("Ledger account")} title={qt("Ledger account")}
                                      onChange={(e) => setField(row.line, { accountId: e.target.value ? Number(e.target.value) : null, likeBefore: null })}>
                                      <option value="">{qt("Purchases and expenses")}</option>
                                      {accountsFor(r).map((a) => <option key={a.id} value={a.id}>{accountLabel(a)}</option>)}
                                    </select>
                                  )}
                                  {r.likeBefore != null && <span className="block text-[11px] text-cyan-700 dark:text-cyan-400">{qt("As in {n} earlier entries like it", { n: r.likeBefore })}</span>}
                                </td>
                                <td className="px-2 py-1.5 text-end">
                                  <input type="number" min={0} step={step} className={`${INPUT} text-right`} value={amountOf(row) ?? ""} disabled={off} aria-label={qt("Amount")}
                                    onChange={(e) => {
                                      const value = e.target.value === "" ? null : Number(e.target.value);
                                      setField(row.line, foreign ? { amount: value } : { total: value });
                                    }} onBlur={() => recheck()} />
                                  <span className="text-[11px] text-slate-400">{base}</span>
                                  {foreign && r.total != null && <span className="block text-[11px] text-slate-400"><bdi>{money(r.total, r.currency)}</bdi></span>}
                                </td>
                                <td className="px-2 py-1.5">
                                  <select className={`${INPUT} pe-8`} value={paidBy(r)} disabled={off} aria-label={qt("Paid by")} onChange={(e) => choose(row.line, { paidBy: e.target.value })}>
                                    {PAYMENT_METHOD_OPTIONS.map((m) => <option key={m.id} value={m.id}>{t(m.name)}</option>)}
                                  </select>
                                </td>
                                <td className="px-2 py-1.5 text-xs">
                                  {done ? <span className="font-medium text-emerald-700">{qt("Recorded as {n}", { n: done })}</span> : (
                                    <ul className="space-y-0.5">
                                      {error && <li className="font-medium text-rose-700">{error}</li>}
                                      {row.checks.map((k) => <li key={k.code} data-check={k.code} className={LEVEL_TONE[k.level] ?? ""} dir="auto">{checkText(k, row)}</li>)}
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
                    {qt("{n} ticked", { n: chosen.length })} · <strong className="text-slate-800 dark:text-white">{money(total, base)}</strong>
                  </span>
                )}
                <button type="button" onClick={reset} disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">{qt("Start again")}</button>
                {allDone ? (
                  <button type="button" onClick={close} className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700">{qt("Close")}</button>
                ) : rows.length > 0 && (
                  <button type="button" onClick={record} disabled={busy || chosen.length === 0}
                    className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                    {busy ? qt("Recording…") : qt("Record {n} expenses", { n: chosen.length })}
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={read} disabled={busy || !ready || files.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? progress || qt("Checking…") : qt("Read the receipts")}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
